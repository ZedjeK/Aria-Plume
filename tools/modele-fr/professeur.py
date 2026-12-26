"""Le professeur : CamemBERTa v2, un grand modèle déjà instruit du français, affiné sur la même tâche que le petit.

Il lit mieux la phrase, mais pèse dix fois plus : il ne sert qu'à fabriquer. etiqueter.py garde son avis sur chaque mot, et
le petit modèle apprend à l'imiter (entrainer.py --etiquettes).
"""

from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from torch import nn
from transformers import AutoModel, AutoTokenizer

from modele import Norme, additionner_les_traits, ajouter_les_sorties, nombre_de, vecteurs_initiaux

MORCEAUX = 6  # au plus par mot
COUCHES_FIGEES = 3
VECTEUR = 256
# Ce que CamemBERTa lit pour les huit mots spéciaux de commun.mjs ; un texte vide devient [UNK].
SPECIAUX = {0: "", 1: "[CLS]", 2: "[SEP]", 3: "10", 4: "", 5: "", 6: "[UNK]", 7: "[UNK]"}
CASSES = (str, lambda mot: mot[:1].upper() + mot[1:], str.upper)  # telle quelle, majuscule initiale, capitales


def morceaux_des_mots(donnees, camembert):
    """Chaque mot de noms.txt, dans ses trois casses, en numéros de morceaux de CamemBERTa : (mots, 3, 6), 0 = rien."""
    donnees = Path(donnees)
    garde = donnees / "t-morceaux.npy"
    noms = donnees / "noms.txt"
    if garde.exists() and garde.stat().st_mtime > noms.stat().st_mtime:
        return np.load(garde, allow_pickle=False)
    decoupeur = AutoTokenizer.from_pretrained(camembert, local_files_only=True)
    mots = noms.read_text(encoding="utf-8").split("\n")
    table = np.zeros((len(mots), len(CASSES), MORCEAUX), np.int32)
    for rang, habiller in enumerate(CASSES):
        habilles = [SPECIAUX.get(numero, habiller(mot)) or "[UNK]" for numero, mot in enumerate(mots)]
        for debut in range(0, len(mots), 100_000):
            paquet = habilles[debut : debut + 100_000]
            for k, numeros in enumerate(decoupeur(paquet, add_special_tokens=False)["input_ids"]):
                numeros = (numeros or [3])[:MORCEAUX]
                table[debut + k, rang, : len(numeros)] = numeros
    np.save(garde, table)
    return table


class Professeur(nn.Module):
    """Mêmes entrées et mêmes sorties que Modele ; la lecture passe par CamemBERTa."""

    def __init__(self, tailles, camembert, morceaux):
        super().__init__()
        self.cfg = {}
        self.max = tailles["max"]
        self.morceaux = morceaux
        self.lm = AutoModel.from_pretrained(camembert, local_files_only=True, use_safetensors=True, dtype=torch.float32)
        # Les premières couches savent déjà lire : les figer garde ce savoir et ménage la mémoire.
        figes = ("embeddings", *(f"encoder.layer.{i}." for i in range(COUCHES_FIGEES)))
        for nom, poids in self.lm.named_parameters():
            if nom.startswith(figes):
                poids.requires_grad_(False)
        largeur = self.lm.config.hidden_size
        # L'ordre de création décide des tirages de départ, comme dans Modele.
        self.formes = vecteurs_initiaux(tailles["nFormes"], VECTEUR)
        self.lemmes = vecteurs_initiaux(tailles["nLemmes"], VECTEUR)
        self.etiq = vecteurs_initiaux(tailles["nEtiq"], VECTEUR)
        self.tri = vecteurs_initiaux(tailles["nTri"], VECTEUR)
        self.mot = nn.Linear(largeur, VECTEUR)
        self.prep = nn.Linear(largeur, largeur)
        self.n = Norme(largeur)
        ajouter_les_sorties(self, largeur, VECTEUR, len(tailles["insertions"]))

    def plonger(self, traits, numeros):
        """Les vecteurs des mots : leurs traits, plus la moyenne de leurs morceaux chez CamemBERTa."""
        morceaux = self.morceaux[numeros, 0]
        table = self.lm.embeddings.word_embeddings.weight
        somme = F.embedding_bag(morceaux, table, mode="sum", padding_idx=0)
        return additionner_les_traits(self, traits) + self.mot(somme / nombre_de(morceaux))

    def lire(self, _vecteurs, numeros, casse, plein):
        """Lit les phrases en morceaux, et rend pour chaque mot ce que CamemBERTa a compris à son premier morceau."""
        phrases, mots = numeros.shape
        # Les mots mêlés (casse 3) se lisent en capitales.
        morceaux = torch.where(plein[..., None], self.morceaux[numeros, casse.clamp(max=2)], 0)
        existe = (morceaux > 0).reshape(phrases, -1)
        longueurs = existe.sum(1)
        largeur = int(longueurs.max())
        # On serre les morceaux de chaque phrase à gauche ; places : le rang de chacun dans sa phrase serrée.
        places = existe.cumsum(1) - 1
        lignes, colonnes = existe.nonzero(as_tuple=True)
        entrees = torch.zeros((phrases, largeur), dtype=torch.long, device=numeros.device)
        entrees[lignes, places[lignes, colonnes]] = morceaux.reshape(phrases, -1)[lignes, colonnes].long()
        attention = torch.arange(largeur, device=numeros.device)[None] < longueurs[:, None]
        lecture = self.lm(input_ids=entrees, attention_mask=attention.long()).last_hidden_state
        premiers = places.view(phrases, mots, -1)[:, :, 0].clamp(min=0)
        lecture = lecture.gather(1, premiers[..., None].expand(-1, -1, lecture.shape[-1]))
        return self.n(F.gelu(self.prep(lecture)))


def ouvrir_professeur(donnees, camembert, tables, appareil):
    """Un professeur neuf, prêt à être affiné ou à recevoir ses poids."""
    morceaux = torch.from_numpy(morceaux_des_mots(donnees, camembert)).to(appareil)
    return Professeur(tables.tailles, camembert, morceaux).to(appareil)
