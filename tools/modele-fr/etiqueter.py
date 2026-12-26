"""Garde sur disque l'avis du professeur sur chaque mot des lots, pour que le petit modèle apprenne à l'imiter.

Usage : python -X utf8 etiqueter.py <données> <professeur.pt> <dossier de CamemBERTa v2> "g5-*" [--mots 5000]
Écrit à côté de chaque lot : .c, ses quatre colonnes préférées par mot ; .v, leurs probabilités, sur un octet.
Un lot déjà annoté est passé : une annotation interrompue se reprend en relançant la commande. Un lot refait garde donc
l'ancien avis tant que ses fichiers .c et .v sont là.
"""

import argparse
import sys
import time
from pathlib import Path

import numpy as np
import torch

from donnees import Lot, envoyer, grouper_par_longueur, trouver_les_lots
from modele import Tables, charger_poids, choisir_appareil
from notes import noter
from professeur import ouvrir_professeur

PREFEREES = 4
PHRASES_PAR_PAQUET = 90


def annoter(professeur, tables, lot, mots_par_paquet, appareil):
    """Rend (colonnes, probabilités sur 0 à 255), quatre par mot du lot, et le nombre de mots notés."""
    colonnes = np.zeros((len(lot.types), PREFEREES), np.uint8)
    probabilites = np.zeros((len(lot.types), PREFEREES), np.uint8)
    rangs = np.arange(len(lot.types))
    notes_en_tout = 0
    for phrases in grouper_par_longueur(lot.longueurs, mots_par_paquet, PHRASES_PAR_PAQUET):
        types, casses, fusions = envoyer(lot.entrees(phrases), appareil)
        with torch.no_grad():
            resultat = noter(professeur, tables, types, casses, fusions)
            meilleures = resultat.notes.softmax(1).topk(PREFEREES, 1)
        ou = lot.remplir(phrases, rangs)[resultat.places.cpu().numpy()]
        colonnes[ou] = meilleures.indices.cpu().numpy()
        probabilites[ou] = (meilleures.values * 255).round().byte().cpu().numpy()
        notes_en_tout += len(ou)
    return colonnes, probabilites, notes_en_tout


def main():
    analyseur = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    analyseur.add_argument("donnees", type=Path)
    analyseur.add_argument("professeur", type=Path)
    analyseur.add_argument("camembert", type=Path)
    analyseur.add_argument("motif", help="lots à annoter, par exemple g5-*")
    analyseur.add_argument("--mots", type=int, default=5000, help="cases par paquet, selon la mémoire de la carte")
    options = analyseur.parse_args()

    appareil = choisir_appareil(0.9)
    tables = Tables(options.donnees, appareil)
    professeur = ouvrir_professeur(options.donnees, options.camembert, tables, appareil)
    # Sur le processeur d'abord : la carte ne tiendrait pas deux fois les poids.
    professeur.load_state_dict(charger_poids(options.professeur, "cpu")["m"])
    professeur.eval()

    lots = trouver_les_lots(options.donnees, options.motif)
    if not lots:
        sys.exit(f"Aucun lot « {options.motif} » dans {options.donnees / 'lots'}.")
    debut = time.time()
    total = 0
    for base in lots:
        if Path(base + ".v").exists():
            continue
        colonnes, probabilites, notes_du_lot = annoter(professeur, tables, Lot(base), options.mots, appareil)
        # .v en dernier : sa présence dit que le lot est entier.
        colonnes.tofile(base + ".c")
        probabilites.tofile(base + ".v")
        total += notes_du_lot
        print(f"{Path(base).name} : {total} mots, {total / (time.time() - debut):.0f} par seconde", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
