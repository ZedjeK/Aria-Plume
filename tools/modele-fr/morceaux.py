"""Étape 1 — tire des corpus des phrases et de petits groupes de phrases bien écrites, un par ligne.

Usage : python -X utf8 morceaux.py <corpus> <sortie> [--processus 7]

<corpus> contient :
  web/train0.parquet, web/test.parquet         FineWeb-2, partie française
  wikipedia/0.parquet, wikipedia/1.parquet     Wikipédia en français, 20231101
  tatoeba/fra_sentences.tsv.bz2                phrases de Tatoeba
<sortie> reçoit web-*.txt, wiki-*.txt, tatoeba-00.txt pour l'entraînement, et webjuge-00.txt, à part, pour le juger.
"""

import argparse
import bz2
import random
import re
import sys
from dataclasses import dataclass
from multiprocessing import Pool
from pathlib import Path

import pyarrow.parquet as pq

FIN_DE_PHRASE = re.compile(r'(?<=[.!?…])["»”)]*\s+(?=[A-ZÀ-ÖØ-Þ«"“(—–-])')
DEBUT_DE_PHRASE = re.compile(r'[«"“(—–A-ZÀ-ÖØ-Þ]')
# Adresses, code, balises, signes de page web, mots anglais : la ligne n'est pas une phrase française ordinaire.
INDESIRABLE = re.compile(
    r"https?:|www\.|[{}<>\\|=_@#~^©®™•►→]|\.(?:com|fr|net|org)\b|\.\.\.\."
    r"|\b(?:the|and|with|this|you|cookies?|javascript)\b",
    re.I,
)
MOTS_EN_CAPITALES = re.compile(r"(?:\b[A-ZÀ-Þ]{3,}\b\s*){3}")
AUTRE_ECRITURE = re.compile("[\u0400-\u9fff]")  # du cyrillique au chinois

LETTRES_MIN, LETTRES_MAX = 12, 380
MOTS_MIN, MOTS_MAX = 3, 60
PAR_DOCUMENT = 25  # un long document ne doit pas imposer son sujet
PHRASES_PAR_MORCEAU = (1, 1, 1, 2, 3, 4)


def est_bonne(phrase):
    """La phrase commence, finit et se lit comme une phrase française."""
    n = len(phrase)
    if not LETTRES_MIN <= n <= LETTRES_MAX or not DEBUT_DE_PHRASE.match(phrase):
        return False
    if INDESIRABLE.search(phrase) or MOTS_EN_CAPITALES.search(phrase) or AUTRE_ECRITURE.search(phrase):
        return False
    if phrase[-1] not in '.!?…»"”)' or not MOTS_MIN <= len(phrase.split()) <= MOTS_MAX:
        return False
    lettres = sum(c.isalpha() or c.isspace() for c in phrase)
    chiffres = sum(c.isdigit() for c in phrase)
    return lettres / n > 0.88 and chiffres / n < 0.06


def decouper(texte, alea):
    """Rend les morceaux d'un document : une à quatre bonnes phrases qui se suivent, 60 mots au plus."""
    for ligne in texte.split("\n"):
        ligne = re.sub(r"\s+", " ", ligne).strip()
        if len(ligne) < LETTRES_MIN:
            continue
        groupe = []
        mots = 0
        cible = alea.choice(PHRASES_PAR_MORCEAU)
        for phrase in FIN_DE_PHRASE.split(ligne):
            phrase = phrase.strip()
            longueur = len(phrase.split())
            bonne = est_bonne(phrase)
            if not bonne or mots + longueur > MOTS_MAX:
                if groupe:
                    yield " ".join(groupe)
                groupe = []
                mots = 0
                cible = alea.choice(PHRASES_PAR_MORCEAU)
                if not bonne:
                    continue
            groupe.append(phrase)
            mots += longueur
            if len(groupe) >= cible:
                yield " ".join(groupe)
                groupe = []
                mots = 0
                cible = alea.choice(PHRASES_PAR_MORCEAU)
        if groupe:
            yield " ".join(groupe)


@dataclass
class Tache:
    """Une part d'un fichier Parquet : un groupe de lignes sur `pas`, à partir de `premier`."""

    nom: str
    source: Path
    premier: int
    pas: int
    part: int
    plafond: int
    sortie: Path


def extraire(tache):
    """Écrit les morceaux d'une part, sans doublon dans cette part."""
    fichier = pq.ParquetFile(tache.source)
    alea = random.Random(f"{tache.nom}{tache.part}")
    # Deux morceaux qui commencent pareil sont des copies. On garde l'empreinte du début, pas le texte, pour la mémoire.
    vus = set()
    ecrits = 0
    with open(tache.sortie / f"{tache.nom}-{tache.part:02d}.txt", "w", encoding="utf-8", newline="\n") as sortie:
        for groupe in range(tache.premier, fichier.metadata.num_row_groups, tache.pas):
            for texte in fichier.read_row_group(groupe, columns=["text"]).column(0).to_pylist():
                du_document = 0
                for morceau in decouper(texte, alea):
                    empreinte = hash(morceau[:60])
                    if empreinte in vus:
                        continue
                    vus.add(empreinte)
                    sortie.write(morceau + "\n")
                    ecrits += 1
                    du_document += 1
                    if du_document >= PAR_DOCUMENT:
                        break
            if ecrits >= tache.plafond:
                break
    return tache.nom, tache.part, ecrits


def repartir(corpus, sortie):
    """Le découpage du travail. Il fixe aussi ce que chaque fichier contient : il ne dépend pas de --processus."""
    parts_web = 7
    parts_wiki = 4
    taches = [
        Tache("web", corpus / "web/train0.parquet", i, parts_web, i, 900_000, sortie) for i in range(parts_web)
    ]
    for k in (0, 1):
        source = corpus / f"wikipedia/{k}.parquet"
        taches += [Tache("wiki", source, i, parts_wiki, k * parts_wiki + i, 300_000, sortie) for i in range(parts_wiki)]
    taches.append(Tache("webjuge", corpus / "web/test.parquet", 0, 1, 0, 200_000, sortie))
    return taches


def extraire_tatoeba(corpus, sortie):
    """Les phrases de Tatoeba, déjà une par ligne : on les mélange, car elles y sont rangées par date."""
    with bz2.open(corpus / "tatoeba/fra_sentences.tsv.bz2", "rt", encoding="utf-8") as lignes:
        phrases = [ligne.split("\t")[2].strip() for ligne in lignes if ligne.count("\t") == 2]
    random.Random(5).shuffle(phrases)
    gardees = [phrase for phrase in phrases if 6 <= len(phrase) <= LETTRES_MAX]
    with open(sortie / "tatoeba-00.txt", "w", encoding="utf-8", newline="\n") as fichier:
        fichier.writelines(phrase + "\n" for phrase in gardees)
    return len(gardees)


def main():
    analyseur = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    analyseur.add_argument("corpus", type=Path)
    analyseur.add_argument("sortie", type=Path)
    analyseur.add_argument("--processus", type=int, default=7)
    options = analyseur.parse_args()
    options.sortie.mkdir(parents=True, exist_ok=True)
    with Pool(options.processus) as equipe:
        for nom, part, ecrits in equipe.imap_unordered(extraire, repartir(options.corpus, options.sortie)):
            print(f"{nom}-{part:02d} : {ecrits} morceaux", flush=True)
    print(f"tatoeba-00 : {extraire_tatoeba(options.corpus, options.sortie)} phrases")


if __name__ == "__main__":
    sys.exit(main())
