"""Écrit le fichier que l'extension embarque : les poids sur 8 bits et le vocabulaire.

Usage : python -X utf8 exporter.py <modèle.pt> <vocab.json> <sortie.bin>

Le fichier : « ARIA », la taille de l'en-tête (4 octets), l'en-tête en JSON, puis les données. L'en-tête donne la place de
chacune, comptée à partir de la fin de l'en-tête. Tout est calé sur 16 octets : reseau.js lit 16 octets à la fois.
"""

import argparse
import json
import struct
import sys
from pathlib import Path

import numpy as np

from modele import charger_poids

ALIGNEMENT = 16
# Trop petites pour gagner à être réduites, ou lues telles quelles par le moteur.
JAMAIS_REDUITES = ("poids", "casse.weight")


def completer(octets, remplissage, decalage=0):
    """Allonge jusqu'au prochain multiple de 16, `decalage` octets étant déjà écrits."""
    return octets + remplissage * (-(len(octets) + decalage) % ALIGNEMENT)


class Donnees:
    """Les données du fichier, bout à bout."""

    def __init__(self):
        self.parts = []
        self.taille = 0

    def ajouter(self, octets):
        """Range ces octets et rend leur place."""
        place = self.taille
        self.parts.append(completer(octets, b"\0"))
        self.taille += len(self.parts[-1])
        return place


def reduire(poids):
    """Une matrice sur 8 bits, une échelle par ligne : la plus grande valeur de la ligne devient 127."""
    echelles = np.abs(poids).max(1) / 127
    echelles[echelles == 0] = 1
    reduits = np.clip(np.rint(poids / echelles[:, None]), -127, 127).astype(np.int8)
    colonnes_en_plus = -poids.shape[1] % ALIGNEMENT
    return np.pad(reduits, ((0, 0), (0, colonnes_en_plus))), echelles.astype(np.float32)


def en_texte(paires):
    """Les mots d'un vocabulaire, un par ligne : la ligne n porte le mot de numéro n, la ligne 0 est vide."""
    lignes = [""] * (max(numero for _, numero in paires) + 1)
    for mot, numero in paires:
        lignes[numero] = mot or ""
    return "\n".join(lignes)


def somme_de(octets):
    """Somme de contrôle lue par reseau.js : somme = somme * 31 + mot, sur des mots de 32 bits qui débordent."""
    mots = np.frombuffer(octets, np.uint32)
    puissances = np.ones(len(mots), np.uint32)
    np.multiply.accumulate(np.full(len(mots) - 1, 31, np.uint32), out=puissances[1:], dtype=np.uint32)
    return int(np.sum(mots * puissances[::-1], dtype=np.uint32).astype(np.int32))


def main():
    analyseur = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    analyseur.add_argument("modele", type=Path)
    analyseur.add_argument("vocabulaire", type=Path)
    analyseur.add_argument("sortie", type=Path)
    options = analyseur.parse_args()

    sauvegarde = charger_poids(options.modele, "cpu")
    vocabulaire = json.loads(options.vocabulaire.read_text(encoding="utf-8"))
    donnees = Donnees()
    entete = {"cfg": sauvegarde["cfg"], "matrices": {}, "reels": {}}
    for nom, tenseur in sauvegarde["m"].items():
        poids = tenseur.float().numpy()
        if poids.ndim == 2 and nom not in JAMAIS_REDUITES:
            reduits, echelles = reduire(poids)
            places = [donnees.ajouter(reduits.tobytes()), donnees.ajouter(echelles.tobytes())]
            entete["matrices"][nom] = [*poids.shape, *places]
        else:
            entete["reels"][nom] = [list(poids.shape), donnees.ajouter(poids.tobytes())]
    for nom in ("formes", "lemmes", "etiquettes"):
        texte = en_texte(vocabulaire[nom]).encode("utf-8")
        entete[nom] = [donnees.ajouter(texte), len(texte)]

    contenu = b"".join(donnees.parts)
    entete |= {"octets": len(contenu), "somme": somme_de(contenu)}

    debut = b"ARIA"
    octets_entete = json.dumps(entete, ensure_ascii=False).encode("utf-8")
    octets_entete = completer(octets_entete, b" ", decalage=len(debut) + 4)
    with open(options.sortie, "wb") as fichier:
        fichier.write(debut + struct.pack("<I", len(octets_entete)) + octets_entete)
        fichier.write(contenu)
    print(f"{options.sortie.stat().st_size / 1e6:.1f} Mo")
    return 0


if __name__ == "__main__":
    sys.exit(main())
