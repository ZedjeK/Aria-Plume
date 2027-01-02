"""Le modèle : un petit transformeur qui lit la phrase mot par mot et note, pour chaque mot, les formes possibles.

Les noms des poids (formes, lemmes, blocs.0.qkv, q1…) sont ceux du fichier livré : extension/core/fr/modele/reseau.js les
relit et refait les mêmes calculs. Les renommer casse la lecture de tous les modèles déjà entraînés.
"""

import json
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from torch import nn

# Raisons de proposer une forme : Candidats.SORTE dans candidats.js, de « garder » à « suppression ».
SORTES = 11
GARDER, FUSION, INSERTION, SUPPRESSION = 0, 7, 9, 10
# Numéros des mots, fixés par numeroter() dans commun.mjs.
FIN, INCONNU, PREMIER_MOT = 2, 7, 34


def choisir_appareil(fraction):
    """La carte graphique s'il y en a une, sinon le processeur. `fraction` : part de sa mémoire qu'on se permet."""
    if torch.cuda.device_count() == 0:
        return torch.device("cpu")
    torch.cuda.set_per_process_memory_fraction(fraction)
    return torch.device("cuda")


class Tables:
    """Les tables de tables.mjs, sur l'appareil de calcul."""

    def __init__(self, donnees, appareil):
        donnees = Path(donnees)

        def lire(nom, genre):
            return torch.from_numpy(np.fromfile(donnees / f"t-{nom}.bin", genre))

        self.tailles = json.loads((donnees / "tables.json").read_text(encoding="utf-8"))
        self.traits = lire("traits", np.uint16).to(torch.int32).view(-1, self.tailles["larg"]).to(appareil)
        self.frequences = (lire("freq", np.uint8).float() / 100).to(appareil)
        # Les formes possibles du mot n occupent les places debuts[n] à debuts[n + 1] des quatre tables suivantes.
        self.debuts = lire("off", np.uint32).to(torch.int64).to(appareil)
        self.premiers = lire("p1", np.uint32).to(torch.int32).to(appareil)
        self.seconds = lire("p2", np.uint32).to(torch.int32).to(appareil)
        self.sortes = lire("sorte", np.uint8).to(appareil)
        self.couts = ((lire("cout", np.uint8).float() - 64) / 40).to(appareil)  # inverse de quantifier, tables.mjs
        self.insertions = torch.tensor(self.tailles["insertions"], device=appareil)
        # À partir de ce numéro, les mots sont hors du dictionnaire.
        self.hors_dictionnaire = self.tailles["baseTotal"]


class Norme(nn.Module):
    """Ramène chaque vecteur à la même longueur, puis pèse chaque dimension (RMSNorm)."""

    def __init__(self, largeur):
        super().__init__()
        self.g = nn.Parameter(torch.ones(largeur))

    def forward(self, x):
        return x * self.g * torch.rsqrt(x.float().pow(2).mean(-1, keepdim=True) + 1e-6).to(x.dtype)


def tourner(x, cosinus, sinus):
    """Encode la place d'un mot par une rotation (RoPE) : l'attention ne dépend que de l'écart entre deux mots."""
    a, b = x[..., ::2], x[..., 1::2]
    return torch.stack((a * cosinus - b * sinus, a * sinus + b * cosinus), -1).flatten(-2)


class Bloc(nn.Module):
    """Une couche : chaque mot regarde les autres (attention), puis se transforme seul."""

    def __init__(self, largeur, tetes, interne, abandon):
        super().__init__()
        self.tetes = tetes
        self.abandon = abandon
        self.n1, self.n2 = Norme(largeur), Norme(largeur)
        self.qkv = nn.Linear(largeur, 3 * largeur, bias=False)
        self.o = nn.Linear(largeur, largeur, bias=False)
        self.a = nn.Linear(largeur, interne)
        self.b = nn.Linear(interne, largeur, bias=False)

    def forward(self, x, cosinus, sinus, masque):
        phrases, mots, largeur = x.shape
        separes = self.qkv(self.n1(x)).view(phrases, mots, 3, self.tetes, largeur // self.tetes)
        q, k, v = separes.permute(2, 0, 3, 1, 4)
        regard = F.scaled_dot_product_attention(
            tourner(q, cosinus, sinus),
            tourner(k, cosinus, sinus),
            v,
            attn_mask=masque,
            dropout_p=self.abandon if self.training else 0.0,
        )
        regard = self.o(regard.transpose(1, 2).reshape(phrases, mots, largeur))
        x = x + F.dropout(regard, self.abandon, self.training)
        return x + F.dropout(self.b(F.relu(self.a(self.n2(x)))), self.abandon, self.training)


def vecteurs_initiaux(nombre, taille):
    """Une table de vecteurs au hasard, sauf la ligne 0, « rien », qui reste nulle."""
    return nn.Parameter(torch.cat((torch.zeros(1, taille), torch.randn(nombre - 1, taille) * 0.05)))


def nombre_de(numeros):
    """Combien de numéros non nuls par ligne, au moins 1 : on divise par ce nombre."""
    return (numeros > 0).sum(1, keepdim=True).clamp(min=1)


def additionner_les_traits(modele, traits):
    """Le vecteur d'un mot : sa forme, la moyenne de ses lemmes, ses étiquettes et ses trigrammes. (N, larg) → (N, e)"""
    fin_lemmes = 1 + modele.max["lemmes"]
    fin_etiquettes = fin_lemmes + modele.max["etiquettes"]
    forme, lemmes = traits[:, :1], traits[:, 1:fin_lemmes]
    etiquettes, trigrammes = traits[:, fin_lemmes:fin_etiquettes], traits[:, fin_etiquettes:]

    def somme(numeros, table):
        return F.embedding_bag(numeros.contiguous(), table, mode="sum", padding_idx=0)

    return (
        somme(forme, modele.formes)
        + somme(lemmes, modele.lemmes) / nombre_de(lemmes)
        + somme(etiquettes, modele.etiq) / nombre_de(etiquettes).sqrt()
        + somme(trigrammes, modele.tri) / nombre_de(trigrammes).sqrt()
    )


class Modele(nn.Module):
    """Le petit modèle, celui que l'extension embarque.

    vecteur : taille du vecteur d'un mot ; largeur : taille de ce qui circule entre les couches ; interne : taille
    intermédiaire d'une couche. reseau.js lit ces tailles dans le fichier.
    """

    def __init__(self, tailles, e=128, d=256, couches=6, h=4, f=768, abandon=0.05):
        super().__init__()
        self.cfg = {"e": e, "d": d, "couches": couches, "h": h, "f": f}
        self.max = tailles["max"]
        # L'ordre de création décide des tirages de départ : une même graine ne redonne le même modèle que s'il est gardé.
        self.formes = vecteurs_initiaux(tailles["nFormes"], e)
        self.lemmes = vecteurs_initiaux(tailles["nLemmes"], e)
        self.etiq = vecteurs_initiaux(tailles["nEtiq"], e)
        self.tri = vecteurs_initiaux(tailles["nTri"], e)
        self.entree = nn.Linear(e, d)
        self.casse = nn.Embedding(4, d)
        nn.init.normal_(self.casse.weight, std=0.02)
        self.blocs = nn.ModuleList(Bloc(d, h, f, abandon) for _ in range(couches))
        self.n = Norme(d)
        ajouter_les_sorties(self, d, e, len(tailles["insertions"]))

    def plonger(self, traits, _numeros):
        """Les vecteurs des mots, d'après leurs traits."""
        return additionner_les_traits(self, traits)

    def lire(self, vecteurs, _numeros, casse, plein):
        """Lit les phrases : (phrases, mots, e) → (phrases, mots, d). `plein` : faux après la fin d'une phrase."""
        mots = vecteurs.shape[1]
        par_tete = self.cfg["d"] // self.cfg["h"]
        rangs = torch.arange(0, par_tete, 2, device=vecteurs.device).float()
        vitesses = 1000.0 ** (-rangs / par_tete)
        angles = torch.arange(mots, device=vecteurs.device).float()[:, None] * vitesses
        cosinus, sinus = angles.cos().to(vecteurs.dtype), angles.sin().to(vecteurs.dtype)
        x = self.entree(vecteurs) + self.casse(casse)
        for bloc in self.blocs:
            x = bloc(x, cosinus, sinus, plein[:, None, None, :])
        return self.n(x)


def ajouter_les_sorties(modele, d, e, insertions):
    """Ce qui transforme la lecture d'un mot en notes, commun au petit modèle et au professeur (voir notes.py)."""
    modele.q1 = nn.Linear(d, e, bias=False)  # ce qu'on attend du premier morceau d'une forme
    modele.q2 = nn.Linear(d, e, bias=False)  # … du second
    modele.qi = nn.Linear(d, e, bias=False)  # … d'un petit mot oublié
    modele.s = nn.Linear(d, SORTES)  # une note par raison de proposer
    modele.poids = nn.Parameter(torch.zeros(SORTES, 3))  # par raison : coût, fréquence du premier, du second
    modele.biais_ins = nn.Parameter(torch.zeros(insertions))


def charger_poids(fichier, appareil):
    """Un point de sauvegarde d'entrainer.py : {"m": poids, "cfg": tailles}. weights_only : rien ne s'exécute."""
    return torch.load(fichier, map_location=appareil, weights_only=True)
