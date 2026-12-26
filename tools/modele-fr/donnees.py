"""Lit les lots de lots.mjs et les découpe en paquets : des phrases de longueur voisine, complétées par des zéros."""

import glob
import random
from pathlib import Path

import numpy as np
import torch


def trouver_les_lots(donnees, motif):
    """Les lots dont le nom suit le motif (« g3-* »), sans leur extension."""
    return sorted(fichier[:-2] for fichier in glob.glob(f"{Path(donnees).as_posix()}/lots/{motif}.t"))


def lire_colonnes(fichier, genre, largeur):
    return np.fromfile(fichier, genre).reshape(-1, largeur)


class Lot:
    """Un lot : ses phrases, bout à bout. Voir lots.mjs pour le contenu de chaque fichier."""

    def __init__(self, base):
        self.types = np.fromfile(base + ".t", np.uint32).astype(np.int64)
        self.casses = np.fromfile(base + ".k", np.uint8)
        self.debuts = np.fromfile(base + ".o", np.uint32).astype(np.int64)
        self.longueurs = np.diff(self.debuts)
        self.fusions = lire_colonnes(base + ".f", np.uint32, 4).astype(np.int64)
        # Les fusions sont rangées par place : celles de la phrase i vont de debuts_fusions[i] à debuts_fusions[i + 1].
        self.debuts_fusions = np.searchsorted(self.fusions[:, 0], self.debuts)

    def remplir(self, phrases, valeurs, vide=0, genre=np.int64):
        """Les valeurs de ces phrases, une phrase par ligne, `vide` après la fin de chacune."""
        largeur = max(self.longueurs[i] for i in phrases)
        tableau = np.full((len(phrases), largeur, *valeurs.shape[1:]), vide, genre)
        for ligne, i in enumerate(phrases):
            tableau[ligne, : self.longueurs[i]] = valeurs[self.debuts[i] : self.debuts[i + 1]]
        return tableau

    def fusions_de(self, phrases):
        """Les fusions de ces phrases, leur place comptée dans le paquet et non dans le lot."""
        largeur = max(self.longueurs[i] for i in phrases)
        parts = []
        for ligne, i in enumerate(phrases):
            part = self.fusions[self.debuts_fusions[i] : self.debuts_fusions[i + 1]].copy()
            part[:, 0] += ligne * largeur - self.debuts[i]
            parts.append(part)
        return np.concatenate(parts)

    def entrees(self, phrases):
        """Ce que le modèle lit : types, casses, fusions."""
        return self.remplir(phrases, self.types), self.remplir(phrases, self.casses), self.fusions_de(phrases)


def grouper(longueurs, ordre, mots, phrases):
    """Groupe les phrases dans cet ordre, `mots` cases et `phrases` lignes au plus par paquet, zéros compris."""
    groupes = []
    groupe = []
    largeur = 0
    for i in ordre:
        largeur = max(largeur, longueurs[i])
        if groupe and (largeur * (len(groupe) + 1) > mots or len(groupe) >= phrases):
            groupes.append(groupe)
            groupe = []
            largeur = longueurs[i]
        groupe.append(i)
    if groupe:
        groupes.append(groupe)
    return groupes


def grouper_par_longueur(longueurs, mots, phrases=10**6):
    """Les paquets d'une lecture simple, des phrases courtes aux longues."""
    return grouper(longueurs, np.argsort(longueurs, kind="stable"), mots, phrases)


def grouper_au_hasard(longueurs, mots, phrases):
    """Les paquets de l'entraînement : des longueurs voisines, à quatre mots près, dans un ordre mélangé."""
    ordre = np.argsort(longueurs + np.random.rand(len(longueurs)) * 4, kind="stable")
    groupes = grouper(longueurs, ordre, mots, phrases)
    random.shuffle(groupes)
    return groupes


def envoyer(tableaux, appareil):
    """Passe des tableaux à l'appareil de calcul, sans attendre la copie s'il s'agit d'une carte graphique."""
    tenseurs = [torch.from_numpy(tableau) for tableau in tableaux]
    if appareil.type == "cpu":
        return tenseurs
    return [tenseur.pin_memory().to(appareil, non_blocking=True) for tenseur in tenseurs]
