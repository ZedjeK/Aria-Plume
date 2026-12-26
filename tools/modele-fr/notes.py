"""Note, pour chaque mot d'un lot, toutes les réparations possibles. Commun à l'entraînement, au tri et aux annotations.

Colonnes d'une note, les mêmes que dans preparation.js :
  0            garder le mot
  1 à 44       ses formes possibles
  45 à 50      les fusions avec le mot suivant
  51 et après  les petits mots oubliés devant lui
  la dernière  le mot est de trop
"""

from typing import NamedTuple

import torch
import torch.nn.functional as F

from modele import FIN, FUSION, GARDER, INCONNU, INSERTION, SUPPRESSION

FORMES = 44
FUSIONS = 6
IMPOSSIBLE = -1e4  # la note d'une colonne qui n'existe pas pour ce mot
IGNOREE = -1  # la cible d'un mot dont on n'attend rien


class Notes(NamedTuple):
    """places : les mots notés, dans le lot ; notes : une ligne par mot noté ; le reste sert aux mots cachés."""

    places: torch.Tensor
    notes: torch.Tensor
    vecteurs: torch.Tensor
    numeros: torch.Tensor
    questions: torch.Tensor


def formes_possibles(tables, mots):
    """Les formes de tables.mjs pour chaque mot, sur 44 colonnes : (existe, premier, second, sorte, coût)."""
    debuts = tables.debuts[mots]
    nombres = (tables.debuts[mots + 1] - debuts).clamp(max=FORMES)
    rangs = torch.arange(FORMES, device=mots.device)[None]
    existe = rangs < nombres[:, None]
    places = torch.where(existe, debuts[:, None] + rangs, 0)
    premiers = torch.where(existe, tables.premiers[places], 0)
    seconds = torch.where(existe, tables.seconds[places], 0)
    return existe, premiers, seconds, tables.sortes[places].long(), tables.couts[places]


def ranger_les_fusions(fusions, places, taille):
    """Les fusions d'un lot, [place, premier, second, rang], sur 6 colonnes par mot noté : (existe, premier, second)."""
    nombre = int(places.sum())
    premiers = torch.zeros((nombre, FUSIONS), dtype=torch.int32, device=places.device)
    seconds = premiers.clone()
    existe = premiers.bool()
    if len(fusions):
        ligne_de = torch.full((taille,), -1, dtype=torch.long, device=places.device)
        ligne_de[places.reshape(-1)] = torch.arange(nombre, device=places.device)
        lignes = ligne_de[fusions[:, 0]]
        notees = lignes >= 0
        ou = lignes[notees], fusions[notees, 3]
        premiers[ou] = fusions[notees, 1].int()
        seconds[ou] = fusions[notees, 2].int()
        existe[ou] = True
    return existe, premiers, seconds


def noter(modele, tables, types, casse, fusions, caches=None):
    """Note les mots de `types` (phrases, mots). `caches` : mots à lire comme inconnus, pour apprendre à les deviner."""
    appareil = types.device
    plein = types > 0
    places = plein & (types > FIN)  # ni le début, ni la fin
    mots = types[places]
    lus = types if caches is None else torch.where(caches, torch.full_like(types, INCONNU), types)
    existe, premiers, seconds, sortes, couts = formes_possibles(tables, mots)
    fusion_existe, fusion_premiers, fusion_seconds = ranger_les_fusions(fusions, places, types.numel())

    # Un même mot revient cent fois dans un lot : on ne calcule son vecteur qu'une fois, puis chacun lit le sien.
    demandes = (lus, mots, premiers, seconds, fusion_premiers, fusion_seconds, tables.insertions)
    numeros, rangs = torch.unique(torch.cat([d.reshape(-1).int() for d in demandes]), return_inverse=True)
    par_demande = rangs.split([d.numel() for d in demandes])
    r_lus, r_mots, r_premiers, r_seconds, r_fusion1, r_fusion2, r_insertions = (
        rang.view(d.shape) for rang, d in zip(par_demande, demandes, strict=True)
    )

    with torch.autocast(appareil.type, torch.float16, enabled=appareil.type == "cuda"):
        vecteurs = modele.plonger(tables.traits[numeros.long()], numeros.long())
        lecture = modele.lire(F.embedding(r_lus, vecteurs), lus, casse, plein)[places]
        q1, q2, qi, par_sorte = modele.q1(lecture), modele.q2(lecture), modele.qi(lecture), modele.s(lecture)

    # Les notes se calculent en précision pleine : sur 16 bits, leurs écarts se perdraient.
    q1, q2, qi, par_sorte, vecteurs = (x.float() for x in (q1, q2, qi, par_sorte, vecteurs))
    frequences = tables.frequences
    poids = modele.poids

    def accord(question, rang):
        return torch.einsum("ne,nke->nk", question, F.embedding(rang, vecteurs))

    garder = (q1 * F.embedding(r_mots, vecteurs)).sum(-1) + par_sorte[:, GARDER] + poids[GARDER, 1] * frequences[mots]
    deux = seconds > 0
    indices = torch.stack((couts, frequences[premiers.long()], frequences[seconds.long()] * deux), -1)
    formes = (
        accord(q1, r_premiers)
        + accord(q2, r_seconds) * deux
        + par_sorte.gather(1, sortes)
        + (F.embedding(sortes, poids) * indices).sum(-1)
    )
    ensemble = (
        accord(q1, r_fusion1)
        + accord(q2, r_fusion2) * (fusion_seconds > 0)
        + par_sorte[:, FUSION : FUSION + 1]
        + poids[FUSION, 1] * frequences[fusion_premiers.long()]
    )
    oublis = (
        qi @ F.embedding(r_insertions, vecteurs).T + par_sorte[:, INSERTION : INSERTION + 1] + modele.biais_ins
    )
    de_trop = par_sorte[:, SUPPRESSION : SUPPRESSION + 1]

    # Un mot hors dictionnaire qui a des corrections est une faute : le garder n'est pas une réponse.
    a_corriger = (mots >= tables.hors_dictionnaire) & existe.any(1)
    colonnes = (
        garder.masked_fill(a_corriger, IMPOSSIBLE)[:, None],
        formes.masked_fill(~existe, IMPOSSIBLE),
        ensemble.masked_fill(~fusion_existe, IMPOSSIBLE),
        oublis,
        de_trop,
    )
    return Notes(places, torch.cat(colonnes, 1), vecteurs, numeros, q1)


def colonnes_visees(cibles, notes, insertions):
    """Traduit les codes de bruiter.mjs en colonnes ; IGNOREE quand la colonne voulue n'existe pas pour ce mot."""
    premiere_fusion = 1 + FORMES
    premier_oubli = premiere_fusion + FUSIONS
    colonnes = torch.where(cibles < 300, cibles - 200 + premier_oubli, premier_oubli + insertions)
    colonnes = torch.where(cibles < 200, cibles - 100 + premiere_fusion, colonnes)
    colonnes = torch.where(cibles < 100, cibles, colonnes)
    colonnes = torch.where(cibles < 0, IGNOREE, colonnes)
    notes_visees = notes.detach().gather(1, colonnes.clamp(min=0)[:, None])[:, 0]
    return torch.where((colonnes >= 0) & (notes_visees > 0.9 * IMPOSSIBLE), colonnes, IGNOREE)
