#!/usr/bin/env python3
"""Trace les courbes de niveau de la Barre des Écrins, pour le décor des pages.

Usage : python scripts/terrain/trace_courbes.py --out public/terrain

Part du relief détaillé (relief.dem, à générer avant avec build.py) et écrit courbes.svg et courbes-teinte.svg :
une courbe tous les 100 m, les courbes maîtresses (tous les 500 m) en trait plus épais.
Le fichier sert de masque CSS : seule sa forme compte, la couleur vient de la page.
"""
import argparse
import gzip
import json
import pathlib

import contourpy
import numpy as np

DEMI_COTE = 4200  # mètres autour du sommet
CENTRE = (-200.0, 300.0)
TAILLE = 1000  # côté du dessin, en unités SVG


def lit_dem(fichier: pathlib.Path, w: int, h: int) -> np.ndarray:
    brut = np.frombuffer(gzip.decompress(fichier.read_bytes()), dtype="<i2").reshape(h, w).astype(np.int64)
    return np.cumsum(np.cumsum(brut, axis=1), axis=0) / 2.0


def simplifie(points: np.ndarray, pas: float) -> np.ndarray:
    """Ne garde un point que lorsqu'il s'éloigne assez du précédent."""
    garde = [points[0]]
    for p in points[1:-1]:
        if np.hypot(*(p - garde[-1])) >= pas:
            garde.append(p)
    garde.append(points[-1])
    return np.array(garde)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True, type=pathlib.Path)
    args = ap.parse_args()
    meta = json.loads((args.out / "terrain.json").read_text(encoding="utf-8"))
    w, h = meta["detail"]
    zone = meta["zone"]
    alt = lit_dem(args.out / "relief.dem", w, h)
    xs = np.linspace(zone["xMin"], zone["xMax"], w)
    ys = np.linspace(zone["yMax"], zone["yMin"], h)
    # Un léger flou : les courbes d'un décor doivent être souples, pas fidèles au mètre.
    for _ in range(3):
        alt[1:-1, 1:-1] = (alt[1:-1, 1:-1] * 4 + alt[:-2, 1:-1] + alt[2:, 1:-1] + alt[1:-1, :-2] + alt[1:-1, 2:]) / 8
    colonnes = (xs > CENTRE[0] - DEMI_COTE) & (xs < CENTRE[0] + DEMI_COTE)
    lignes = (ys > CENTRE[1] - DEMI_COTE) & (ys < CENTRE[1] + DEMI_COTE)
    alt, xs, ys = alt[np.ix_(lignes, colonnes)][::2, ::2], xs[colonnes][::2], ys[lignes][::2]
    generateur = contourpy.contour_generator(xs, ys, alt)

    echelle = TAILLE / (2 * DEMI_COTE)
    fines, maitresses = [], []
    for niveau in range(2000, 4200, 100):
        for ligne in generateur.lines(niveau):
            if len(ligne) < 12:
                continue
            x = (ligne[:, 0] - (CENTRE[0] - DEMI_COTE)) * echelle
            y = ((CENTRE[1] + DEMI_COTE) - ligne[:, 1]) * echelle
            points = simplifie(np.column_stack([x, y]), 3.2)
            trace = "M" + "L".join(f"{px:.0f} {py:.0f}" for px, py in points)
            (maitresses if niveau % 500 == 0 else fines).append(trace)

    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {TAILLE} {TAILLE}" fill="none" stroke="#000" stroke-linejoin="round">'
        f'<path stroke-width="1" d="{"".join(fines)}"/>'
        f'<path stroke-width="2.4" d="{"".join(maitresses)}"/>'
        "</svg>"
    )
    (args.out / "courbes.svg").write_text(svg, encoding="utf-8")
    # La même, déjà teintée, pour servir d'image de fond (un masque à redessiner coûte cher au défilement).
    (args.out / "courbes-teinte.svg").write_text(svg.replace('stroke="#000"', 'stroke="#05908c"'), encoding="utf-8")
    print(f"courbes.svg : {len(fines)} courbes fines, {len(maitresses)} maîtresses, {len(svg) // 1024} Ko")


if __name__ == "__main__":
    main()
