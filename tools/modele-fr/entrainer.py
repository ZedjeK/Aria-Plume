"""Entraîne le petit modèle, ou affine le professeur, à choisir la forme juste de chaque mot.

Usage : python -X utf8 entrainer.py <données> <sortie.pt> --lots "g3-*" [--reprise <modèle.pt>] [--rythme 1.5e-3]
        … --etiquettes --part 0.8                       le petit modèle imite aussi l'avis gardé par etiqueter.py
        … --professeur <dossier de CamemBERTa v2>       affine le professeur au lieu du petit modèle

La sortie est récrite à chaque contrôle : on peut arrêter quand les notes ne montent plus. Le contrôle porte sur les lots
« juge », que l'entraînement ne voit jamais.
"""

import argparse
import math
import queue
import random
import sys
import threading
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

from donnees import Lot, envoyer, grouper_au_hasard, grouper_par_longueur, lire_colonnes, trouver_les_lots
from modele import PREMIER_MOT, Modele, Tables, charger_poids, choisir_appareil
from notes import IGNOREE, colonnes_visees, noter

PAS_DE_CHAUFFE = 1000
# Un pas sur trois cache 15 % des mots, à retrouver d'après la phrase : c'est là que le modèle apprend la langue.
UN_PAS_SUR = 3
PART_CACHEE = 0.15
POIDS_DES_CACHES = 0.05
AUTRES_MOTS = 6000
# CamemBERTa connaît déjà le français : ses poids bougent cinquante fois moins vite que ce qu'on lui ajoute.
RYTHME_DE_CAMEMBERT = 0.02
SUR = 2  # écart, en logarithme, au-delà duquel le modèle est « sûr » d'une faute
UN_PAQUET_JUGE_SUR = 6


def lire_options():
    analyseur = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    analyseur.add_argument("donnees", type=Path)
    analyseur.add_argument("sortie", type=Path)
    analyseur.add_argument("--lots", required=True, help="lots d'entraînement, par exemple g3-*")
    analyseur.add_argument("--reprise", type=Path, help="modèle dont on repart")
    analyseur.add_argument("--rythme", type=float, default=2e-3, help="taille des pas au plus fort")
    analyseur.add_argument("--passes", type=int, default=1, help="lectures de tous les lots")
    analyseur.add_argument("--max", type=int, default=10**9, help="nombre de pas, au plus")
    analyseur.add_argument("--mots", type=int, default=9000, help="cases par paquet, selon la mémoire de la carte")
    analyseur.add_argument("--phrases", type=int, default=10**6, help="phrases par paquet, au plus")
    analyseur.add_argument("--fraction", type=float, default=0.62, help="part de la mémoire de la carte")
    analyseur.add_argument("--etiquettes", action="store_true", help="apprendre aussi l'avis du professeur")
    analyseur.add_argument("--part", type=float, default=0.5, help="poids de l'avis du professeur, de 0 à 1")
    analyseur.add_argument("--professeur", type=Path, help="dossier de CamemBERTa v2 : affine le professeur")
    options = analyseur.parse_args()
    if options.etiquettes and options.professeur:
        analyseur.error("--etiquettes sert au petit modèle : il ne va pas avec --professeur.")
    return options


def paquets_d_entrainement(lots, options, appareil):
    """Les paquets de toutes les passes : (types, casses, cibles, fusions), puis l'avis du professeur s'il sert."""
    for _ in range(options.passes):
        random.shuffle(lots)
        for base in lots:
            lot = Lot(base)
            cibles = np.fromfile(base + ".y", np.int16)
            avis = []
            if options.etiquettes:
                avis = [lire_colonnes(base + suffixe, np.uint8, 4) for suffixe in (".c", ".v")]
            for phrases in grouper_au_hasard(lot.longueurs, options.mots, options.phrases):
                types, casses, fusions = lot.entrees(phrases)
                tableaux = [types, casses, lot.remplir(phrases, cibles, IGNOREE), fusions]
                tableaux += [lot.remplir(phrases, valeurs, genre=np.uint8) for valeurs in avis]
                yield envoyer(tableaux, appareil)


def preparer_d_avance(paquets, nombre=12):
    """Prépare les paquets dans un autre fil, pour que la carte n'attende pas."""
    file = queue.Queue(nombre)
    fin = object()

    def remplir():
        for paquet in paquets:
            file.put(paquet)
        file.put(fin)

    threading.Thread(target=remplir, daemon=True).start()
    while (paquet := file.get()) is not fin:
        yield paquet


def juger(modele, tables, lots_juges, options, appareil):
    """Note le modèle sur des phrases qu'il n'apprend pas, et le dit en une ligne."""
    modele.eval()
    perte = mots = fautes = trouvees = sures = fausses = 0
    for base in lots_juges:
        lot = Lot(base)
        cibles = np.fromfile(base + ".y", np.int16)
        for phrases in grouper_par_longueur(lot.longueurs, options.mots, options.phrases)[::UN_PAQUET_JUGE_SUR]:
            types, casses, fusions = lot.entrees(phrases)
            tableaux = (types, casses, fusions, lot.remplir(phrases, cibles, IGNOREE))
            types, casses, fusions, visees = envoyer(tableaux, appareil)
            with torch.no_grad():
                resultat = noter(modele, tables, types, casses, fusions)
            colonnes = colonnes_visees(visees[resultat.places], resultat.notes, len(tables.insertions))
            jugees = colonnes >= 0
            notes, colonnes = resultat.notes[jugees], colonnes[jugees]
            choix = notes.argmax(1)
            est_faute = colonnes > 0
            juste = (choix == colonnes) & est_faute
            logs = notes.log_softmax(1)
            sur = (logs.gather(1, choix[:, None])[:, 0] - logs[:, 0]) > SUR
            perte += F.cross_entropy(notes, colonnes, reduction="sum").item()
            mots += len(colonnes)
            fautes += est_faute.sum().item()
            trouvees += juste.sum().item()
            sures += (juste & sur).sum().item()
            fausses += ((choix > 0) & sur & ~est_faute).sum().item()
    modele.train()
    if not fautes:
        return "aucune phrase pour juger"
    return (
        f"perte {perte / mots:.4f} · fautes {fautes} · juste en tête {trouvees / fautes:.3f}"
        f" · sûres {sures / fautes:.3f} · fausses sûres pour 1000 mots {1000 * fausses / (mots - fautes):.2f}"
    )


def cacher_des_mots(types, cibles, tables):
    """Tire les mots à cacher, parmi les mots justes du dictionnaire."""
    tires = torch.rand(types.shape, device=types.device) < PART_CACHEE
    return tires & (types >= PREMIER_MOT) & (types < tables.hors_dictionnaire) & (cibles == 0)


def perte_du_professeur(notes, colonnes, octets):
    """Écart entre les notes et l'avis gardé par etiqueter.py : quatre colonnes et leurs probabilités par mot."""
    probabilites = octets.float() / 255
    connues = probabilites.sum(1) > 0.5
    logs = notes.log_softmax(1).gather(1, colonnes.long()).clamp(min=-30)
    return -(probabilites * logs).sum(1)[connues].mean()


def perte_des_caches(resultat, types, caches, tables):
    """Retrouver chaque mot caché parmi quelques milliers d'autres mots du paquet."""
    numeros, vecteurs = resultat.numeros, resultat.vecteurs
    questions = resultat.questions[caches[resultat.places]]
    au_vocabulaire = (tables.traits[numeros.long(), 0] > 0) & (numeros < tables.hors_dictionnaire)
    autres = au_vocabulaire.nonzero()[:, 0]
    autres = autres[torch.randperm(len(autres), device=autres.device)[:AUTRES_MOTS]]
    vrais = types[caches].int()
    note_du_vrai = (questions * F.embedding(torch.searchsorted(numeros, vrais), vecteurs)).sum(-1, keepdim=True)
    notes_des_autres = questions @ F.embedding(autres, vecteurs).T
    # Le mot juste est déjà en première colonne : il ne compte pas aussi parmi les autres.
    notes_des_autres = notes_des_autres.masked_fill(numeros[autres][None] == vrais[:, None], -1e4)
    notes = torch.cat((note_du_vrai, notes_des_autres), 1)
    return F.cross_entropy(notes, torch.zeros(len(notes), dtype=torch.long, device=notes.device))


def calculer_la_perte(modele, tables, paquet, avec_caches, part):
    """La perte d'un paquet, et celle des seuls mots cachés (None s'il n'y en a pas)."""
    types, casses, cibles, fusions, *avis = paquet
    caches = cacher_des_mots(types, cibles, tables) if avec_caches else None
    resultat = noter(modele, tables, types, casses, fusions, caches)
    colonnes = colonnes_visees(cibles[resultat.places], resultat.notes, len(tables.insertions))
    # Un mot caché n'a pas à être réparé : on ne peut pas juger ce qu'on n'a pas lu.
    visibles = torch.ones_like(colonnes, dtype=torch.bool) if caches is None else ~caches[resultat.places]
    notes = resultat.notes[visibles]
    perte = F.cross_entropy(notes, colonnes[visibles], ignore_index=IGNOREE)
    if avis:
        preferees, probabilites = (tableau[resultat.places][visibles] for tableau in avis)
        perte = (1 - part) * perte + part * perte_du_professeur(notes, preferees, probabilites)
    if caches is None:
        return perte, None
    des_caches = perte_des_caches(resultat, types, caches, tables)
    return perte + POIDS_DES_CACHES * des_caches, des_caches.item()


def creer_l_optimiseur(modele, rythme):
    """AdamW en quatre groupes : CamemBERTa ou le reste, matrices (freinées vers zéro) ou simples vecteurs."""
    groupes = []
    for de_camembert, facteur in ((True, RYTHME_DE_CAMEMBERT), (False, 1.0)):
        poids = [p for nom, p in modele.named_parameters() if nom.startswith("lm.") == de_camembert]
        for matrices in (True, False):
            choisis = [p for p in poids if p.requires_grad and (p.ndim > 1) == matrices]
            groupes.append({"params": choisis, "weight_decay": 0.01 * matrices, "facteur": facteur})
    return torch.optim.AdamW(groupes, lr=rythme, betas=(0.9, 0.98), fused=True)


def rythme_du_pas(pas, pas_en_tout, plus_fort):
    """Montée en mille pas, puis descente en cosinus jusqu'à presque rien."""
    montee = min(1, (pas + 1) / PAS_DE_CHAUFFE)
    descente = 0.5 + 0.5 * math.cos(math.pi * min(1, pas / pas_en_tout))
    return plus_fort * montee * descente + 2e-6


def ouvrir_le_modele(options, tables, appareil):
    if options.professeur:
        # Importé ici : le petit modèle s'entraîne sans la bibliothèque transformers.
        from professeur import ouvrir_professeur

        modele = ouvrir_professeur(options.donnees, options.professeur, tables, appareil)
    else:
        modele = Modele(tables.tailles).to(appareil)
    if options.reprise:
        modele.load_state_dict(charger_poids(options.reprise, appareil)["m"])
    return modele


def lisser(moyenne, valeur, memoire):
    """Moyenne qui oublie peu à peu ; la première valeur la fixe."""
    return memoire * moyenne + (1 - memoire) * valeur if moyenne else valeur


def main():
    options = lire_options()
    appareil = choisir_appareil(options.fraction)
    torch.manual_seed(1)
    random.seed(1)
    torch.backends.cuda.matmul.allow_tf32 = True

    lots = trouver_les_lots(options.donnees, options.lots)
    if not lots:
        sys.exit(f"Aucun lot « {options.lots} » dans {options.donnees / 'lots'}.")
    lots_juges = trouver_les_lots(options.donnees, "juge-*")[:1]
    tables = Tables(options.donnees, appareil)
    modele = ouvrir_le_modele(options, tables, appareil)
    optimiseur = creer_l_optimiseur(modele, options.rythme)
    # Les calculs sur 16 bits perdent les gradients trop petits : on les agrandit avant, on les rétrécit après.
    echelle = torch.amp.GradScaler(appareil.type, enabled=appareil.type == "cuda")

    mots = sum(int(np.fromfile(base + ".o", np.uint32)[-1]) for base in lots) * options.passes
    # Les zéros en fin de phrase prennent environ 6 % des cases.
    pas_en_tout = min(options.max, int(mots / options.mots * 1.06))
    print(f"{sum(p.numel() for p in modele.parameters()) / 1e6} M paramètres", flush=True)
    print(f"{len(lots)} lots, {mots / 1e6} M mots, {pas_en_tout} pas", flush=True)

    def sauver():
        torch.save({"m": modele.state_dict(), "cfg": modele.cfg}, options.sortie)

    controle = 1500 if options.professeur else 2500
    debut = time.time()
    moyenne = moyenne_cachee = 0
    paquets = preparer_d_avance(paquets_d_entrainement(lots, options, appareil))
    # zip s'arrête au dernier pas prévu, ou au dernier paquet si les lots s'épuisent avant.
    for pas, paquet in zip(range(pas_en_tout), paquets, strict=False):
        for groupe in optimiseur.param_groups:
            groupe["lr"] = rythme_du_pas(pas, pas_en_tout, options.rythme) * groupe["facteur"]
        avec_caches = pas % UN_PAS_SUR == 0 and not options.professeur
        perte, perte_cachee = calculer_la_perte(modele, tables, paquet, avec_caches, options.part)
        if perte_cachee is not None:
            moyenne_cachee = lisser(moyenne_cachee, perte_cachee, 0.98)
        optimiseur.zero_grad(set_to_none=True)
        echelle.scale(perte).backward()
        echelle.unscale_(optimiseur)
        torch.nn.utils.clip_grad_norm_(modele.parameters(), 1.0)
        echelle.step(optimiseur)
        echelle.update()

        faits = pas + 1
        if faits % 50 == 0:
            moyenne = lisser(moyenne, perte.item(), 0.9)
        if faits in (200, 1000) or faits % controle == 0:
            jugement = juger(modele, tables, lots_juges, options, appareil)
            print(
                f"{faits}/{pas_en_tout} {time.time() - debut:.0f}s perte {moyenne:.4f} cachés {moyenne_cachee:.2f}"
                f" · {jugement}",
                flush=True,
            )
            sauver()
    print("fin", juger(modele, tables, lots_juges, options, appareil))
    sauver()
    return 0


if __name__ == "__main__":
    sys.exit(main())
