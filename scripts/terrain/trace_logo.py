"""Trace les contours du logo (public/assets/logo.png) pour l'extruder en 3D dans la scène.

Usage : python scripts/terrain/trace_logo.py
Sortie : public/terrain/logo.json, une liste de formes {"o": contour, "h": [trous]}, l'axe y vers le haut.
"""
import json
import pathlib

import numpy as np
from PIL import Image

RACINE = pathlib.Path(__file__).resolve().parents[2]
SOURCE = RACINE / "public/assets/logo.png"
SORTIE = RACINE / "public/terrain/logo.json"
TOLERANCE = 0.3  # écart maximal au tracé, en pixels de l'image source


def encre(chemin: pathlib.Path) -> np.ndarray:
    """Couverture de 0 à 1 : noir opaque = 1, blanc ou transparent = 0."""
    rgba = np.asarray(Image.open(chemin).convert("RGBA"), dtype=np.float32) / 255
    luminance = rgba[..., :3].mean(axis=2)
    return np.pad((1 - luminance) * rgba[..., 3], 1)


def contours(a: np.ndarray, seuil: float = 0.5) -> list[list[tuple[float, float]]]:
    """Carrés marchants : des courbes fermées, positionnées au sous-pixel grâce à l'anticrénelage."""
    h, w = a.shape
    plein = a >= seuil
    code = plein[:-1, :-1] * 8 + plein[:-1, 1:] * 4 + plein[1:, 1:] * 2 + plein[1:, :-1] * 1

    def point(arete):
        r, c, sens = arete
        if sens == "h":  # entre (r, c) et (r, c + 1)
            t = (seuil - a[r, c]) / (a[r, c + 1] - a[r, c])
            return (c + float(t), float(r))
        t = (seuil - a[r, c]) / (a[r + 1, c] - a[r, c])
        return (float(c), r + float(t))

    suivant = {}
    for r, c in zip(*np.nonzero((code > 0) & (code < 15))):
        r, c, k = int(r), int(c), int(code[r, c])
        haut, droite, bas, gauche = (r, c, "h"), (r, c + 1, "v"), (r + 1, c, "h"), (r, c, "v")
        # Segments orientés, l'encre à droite du sens de parcours.
        table = {
            1: [(bas, gauche)], 2: [(droite, bas)], 3: [(droite, gauche)], 4: [(haut, droite)],
            6: [(haut, bas)], 7: [(haut, gauche)], 8: [(gauche, haut)], 9: [(bas, haut)],
            11: [(droite, haut)], 12: [(gauche, droite)], 13: [(bas, droite)], 14: [(gauche, bas)],
            5: [(gauche, haut), (droite, bas)], 10: [(haut, droite), (bas, gauche)],
        }
        for debut, fin in table[k]:
            suivant[debut] = fin

    boucles = []
    while suivant:
        depart, courant = next(iter(suivant.items()))
        del suivant[depart]
        boucle = [point(depart)]
        while courant != depart:
            boucle.append(point(courant))
            courant = suivant.pop(courant)
        boucles.append(boucle)
    return boucles


def simplifie(points: np.ndarray, tolerance: float) -> np.ndarray:
    """Douglas-Peucker sur une polyligne ouverte, sans récursion."""
    garde = np.zeros(len(points), dtype=bool)
    garde[[0, -1]] = True
    pile = [(0, len(points) - 1)]
    while pile:
        i, j = pile.pop()
        if j <= i + 1:
            continue
        a, b = points[i], points[j]
        d = b - a
        n = np.hypot(*d)
        rel = points[i + 1:j] - a
        ecart = np.abs(d[0] * rel[:, 1] - d[1] * rel[:, 0]) / n if n > 1e-9 else np.hypot(rel[:, 0], rel[:, 1])
        k = int(np.argmax(ecart))
        if ecart[k] > tolerance:
            k += i + 1
            garde[k] = True
            pile += [(i, k), (k, j)]
    return points[garde]


def simplifie_boucle(boucle) -> np.ndarray:
    p = np.array(boucle)
    # On coupe la boucle à son point le plus éloigné du départ : deux polylignes ouvertes.
    k = int(np.argmax(np.hypot(*(p - p[0]).T)))
    a = simplifie(p[: k + 1], TOLERANCE)
    b = simplifie(np.vstack([p[k:], p[:1]]), TOLERANCE)
    return np.vstack([a[:-1], b[:-1]])


def aire(p: np.ndarray) -> float:
    x, y = p.T
    return float((x * np.roll(y, -1) - np.roll(x, -1) * y).sum() / 2)


def dedans(pt, poly: np.ndarray) -> bool:
    x, y = pt
    x0, y0 = poly.T
    x1, y1 = np.roll(x0, -1), np.roll(y0, -1)
    croise = (y0 > y) != (y1 > y)
    with np.errstate(divide="ignore", invalid="ignore"):
        return bool((x < x0 + (y - y0) / (y1 - y0) * (x1 - x0))[croise].sum() % 2)


def main():
    a = encre(SOURCE)
    boucles = [simplifie_boucle(b) for b in contours(a) if len(b) > 12]
    boucles = [b for b in boucles if abs(aire(b)) > 6]
    boucles.sort(key=lambda b: -abs(aire(b)))
    formes: list[dict] = []
    for b in boucles:
        parent = next((f for f in formes if dedans(b[0], f["o"])), None)
        if parent is None:
            formes.append({"o": b, "h": []})
        else:
            parent["h"].append(b)

    H = a.shape[0]
    arrondi = lambda p: [[round(float(x), 2), round(float(H - y), 2)] for x, y in p]
    sortie = [{"o": arrondi(f["o"]), "h": [arrondi(t) for t in f["h"]]} for f in formes]
    SORTIE.write_text(json.dumps(sortie, separators=(",", ":")), encoding="utf-8")
    n = sum(len(f["o"]) + sum(map(len, f["h"])) for f in sortie)
    print(f"{len(sortie)} formes, {sum(len(f['h']) for f in sortie)} trous, {n} points, {SORTIE.stat().st_size} octets")


if __name__ == "__main__":
    main()
