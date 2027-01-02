"""Repère dans les corpus les phrases où un premier modèle est sûr de voir une faute : elles n'enseigneraient que l'erreur.

Usage : python -X utf8 trier.py <données> <modèle.pt> <seuil>
Lit les lots « propre » de lots.mjs, écrit <données>/jetees.bin : un bit par phrase des corpus, dans l'ordre où lots.mjs
les lit. <seuil> : l'écart entre la meilleure réparation et « garder » au-delà duquel la phrase est écartée.
"""

import argparse
import sys
from pathlib import Path

import numpy as np
import torch

from donnees import Lot, envoyer, grouper_par_longueur, trouver_les_lots
from modele import Modele, Tables, charger_poids, choisir_appareil
from notes import noter

OCTETS = 1_500_000  # un bit par phrase : douze millions de phrases
MOTS_PAR_PAQUET = 14000


def pires_ecarts(modele, tables, lot, phrases, appareil):
    """Pour chaque phrase, le plus grand écart entre une réparation et « garder », sur tous ses mots."""
    types, casses, fusions = envoyer(lot.entrees(phrases), appareil)
    with torch.no_grad():
        resultat = noter(modele, tables, types, casses, fusions)
    ecarts = resultat.notes[:, 1:].max(1).values - resultat.notes[:, 0]
    # Un nom propre ou un mot rare n'est pas une faute du corpus.
    ecarts[types[resultat.places] >= tables.hors_dictionnaire] = -9
    lignes = resultat.places.nonzero()[:, 0]
    depart = torch.full((len(phrases),), -99.0, device=appareil)
    return depart.scatter_reduce(0, lignes, ecarts, "amax").cpu().numpy()


def main():
    analyseur = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    analyseur.add_argument("donnees", type=Path)
    analyseur.add_argument("modele", type=Path)
    analyseur.add_argument("seuil", type=float)
    options = analyseur.parse_args()

    appareil = choisir_appareil(0.62)
    tables = Tables(options.donnees, appareil)
    sauvegarde = charger_poids(options.modele, appareil)
    modele = Modele(tables.tailles, **sauvegarde["cfg"]).to(appareil)
    modele.load_state_dict(sauvegarde["m"])
    modele.eval()

    lots = trouver_les_lots(options.donnees, "p-*")
    if not lots:
        sys.exit(f"Aucun lot « propre » dans {options.donnees / 'lots'} : lance d'abord lots.mjs --genre propre.")
    ecartees = []
    lues = 0
    for base in lots:
        lot = Lot(base)
        rangs = np.fromfile(base + ".i", np.uint32)
        for phrases in grouper_par_longueur(lot.longueurs, MOTS_PAR_PAQUET):
            ecarts = pires_ecarts(modele, tables, lot, phrases, appareil)
            ecartees.append(rangs[np.array(phrases)[ecarts > options.seuil]])
        lues += len(lot.longueurs)
        print(f"{Path(base).name} : {lues} phrases lues, {sum(map(len, ecartees))} écartées", flush=True)

    rangs = np.concatenate(ecartees)
    if len(rangs) and rangs.max() >= 8 * OCTETS:
        sys.exit(f"La phrase {rangs.max()} dépasse les {8 * OCTETS} prévues : augmente OCTETS.")
    bits = np.zeros(OCTETS, np.uint8)
    np.bitwise_or.at(bits, rangs >> 3, (1 << (rangs & 7)).astype(np.uint8))
    bits.tofile(options.donnees / "jetees.bin")
    return 0


if __name__ == "__main__":
    sys.exit(main())
