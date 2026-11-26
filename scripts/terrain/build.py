#!/usr/bin/env python3
"""Prépare les données de la carte 3D de la Barre des Écrins.

Usage : python scripts/terrain/build.py --cache <dossier temporaire> --out public/terrain
        ajouter --relief pour ne refaire que le relief détaillé (relief.dem), sans retélécharger la photo

Sources (mention obligatoire dans le pied de page) :
  - relief RGE ALTI et photographies aériennes © IGN, licence ouverte Etalab 2.0

Sortie : relief détaillé à 20 m, relief simplifié et alentours (.dem), masque de neige (WebP) et terrain.json.
Format .dem : gzip d'entiers 16 bits little-endian, en demi-mètres, après un
prédicteur 2D (différence sur les lignes, puis sur les colonnes).
L'extension n'est volontairement pas .gz : un serveur ajouterait sinon un
Content-Encoding et le navigateur décompresserait le fichier une fois de trop.
"""
import argparse
import gzip
import io
import json
import math
import pathlib
import time
import urllib.parse
import urllib.request

import numpy as np
from PIL import Image, ImageFilter

# Origine du repère : le sommet. x vers l'est, y vers le nord, en mètres.
LON0, LAT0 = 6.359547, 44.92216
M_LON = 111320 * math.cos(math.radians(LAT0))
M_LAT = 111132.0

ZONE = (6.27, 44.86, 6.47, 44.99)  # le massif, en détail
VALLEE = (6.02, 44.72, 6.72, 45.14)  # les alentours, pour l'horizon
PAS_ZONE, PAS_VALLEE = 20, 120
SOURCE_ORTHO = 4096
LARGEUR_CALCUL_NEIGE = 2048

SOMMETS = [
    ("Barre des Écrins", 6.359547, 44.92216, 4102),
    ("Dôme de Neige", 6.3535413, 44.9243102, 4015),
    ("Pelvoux", 6.3959542, 44.8972813, 3943),
    ("Barre Noire", 6.3686177, 44.9282196, 3751),
    ("Roche Faurio", 6.3574411, 44.9418237, 3730),
    ("Pic de Neige Cordier", 6.3892109, 44.9562934, 3613),
    ("L'Ailefroide", 6.3559521, 44.884701, 3953),
    ("Pic Sans Nom", 6.3835152, 44.8933155, 3913),
    ("Pic Coolidge", 6.3570573, 44.9099462, 3775),
    ("La Grande Ruine", 6.3290693, 44.9676421, 3765),
    ("Montagne des Agneaux", 6.4300476, 44.9504213, 3664),
    ("Roche Paillon", 6.3801179, 44.9523357, 3636),
    ("Pointe Cézanne", 6.4108978, 44.9502893, 3365),
]

# Étapes de la voie normale. Tracé indicatif, à ne pas utiliser pour s'orienter.
ETAPES = {
    "pre": ("Pré de Madame Carle", 6.4156203, 44.9177196, 1874),
    "gb": ("Refuge du Glacier Blanc", 6.4116281, 44.9375434, 2542),
    "ec": ("Refuge des Écrins", 6.3830235, 44.9473205, 3170),
    "dome": ("Dôme de Neige", 6.3535413, 44.9243102, 4015),
    "barre": ("Barre des Écrins", 6.359547, 44.92216, 4102),
}
TRACE = [
    "pre", (6.4135, 44.9235), (6.4085, 44.9290), (6.4095, 44.9345), "gb",
    (6.4020, 44.9400), (6.3930, 44.9430), "ec",
    (6.3790, 44.9420), (6.3730, 44.9355), (6.3650, 44.9290), "dome",
    (6.3565, 44.9228), "barre",
]

WMS = "https://data.geopf.fr/wms-r/wms"
COUCHE_ALTI = "ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES"
COUCHE_ORTHO = "ORTHOIMAGERY.ORTHOPHOTOS"


def xy(lon, lat):
    return ((lon - LON0) * M_LON, (lat - LAT0) * M_LAT)


def telecharge(cache: pathlib.Path, nom: str, couche: str, bbox, w: int, h: int, fmt: str) -> bytes:
    fichier = cache / nom
    if fichier.exists():
        return fichier.read_bytes()
    params = urllib.parse.urlencode({
        "SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap", "LAYERS": couche, "STYLES": "",
        "CRS": "CRS:84", "BBOX": ",".join(map(str, bbox)), "WIDTH": w, "HEIGHT": h, "FORMAT": fmt,
    })
    for essai in range(4):
        try:
            with urllib.request.urlopen(f"{WMS}?{params}", timeout=180) as r:
                donnees = r.read()
                if "xml" in r.headers.get("Content-Type", ""):
                    raise RuntimeError(donnees[:300])
            fichier.write_bytes(donnees)
            return donnees
        except Exception as e:  # le service IGN coupe parfois les grosses requêtes
            print(f"  nouvel essai ({essai + 1}) : {e}")
            time.sleep(3 * (essai + 1))
    raise SystemExit(f"Téléchargement impossible : {nom}")


def grille(cache, nom, bbox, w, h) -> np.ndarray:
    brut = telecharge(cache, nom, COUCHE_ALTI, bbox, w, h, "image/x-bil;bits=32")
    a = np.frombuffer(brut, dtype="<f4").reshape(h, w).copy()
    trous = (a < 200) | (a > 5000)  # l'Italie n'est pas couverte par l'IGN
    if trous.any():
        print(f"  {nom} : {int(trous.sum())} points sans donnée, comblés par diffusion")
        a[trous] = np.median(a[~trous])
        for _ in range(300):
            m = (np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 4
            a[trous] = m[trous]
    return a


def cale_sommets(a: np.ndarray, bbox, pas_cellules: float = 2.0) -> None:
    """L'échantillonnage écrête les pointes : on rend leur altitude exacte aux sommets."""
    h, w = a.shape
    lignes, colonnes = np.mgrid[0:h, 0:w]
    for _, lon, lat, alt in SOMMETS:
        c = (lon - bbox[0]) / (bbox[2] - bbox[0]) * (w - 1)
        r = (bbox[3] - lat) / (bbox[3] - bbox[1]) * (h - 1)
        ri, ci = int(round(r)), int(round(c))
        ecart = alt - a[ri, ci]
        poids = np.exp(-((lignes - ri) ** 2 + (colonnes - ci) ** 2) / (2 * pas_cellules ** 2))
        a += ecart * poids * (ecart > 0)


def carte_neige(cache, out, ortho, largeur_m, hauteur_m) -> list:
    """Masque de neige : luminosité de la photo, corrigée des ombres dues au relief, puis très adoucie."""
    w, h = round(largeur_m / 5) + 1, round(hauteur_m / 5) + 1
    a = grille(cache, f"zone5-{w}.bil", ZONE, w, h)
    tw = LARGEUR_CALCUL_NEIGE
    th = round(tw * hauteur_m / largeur_m)
    b = np.asarray(Image.fromarray(a.astype("f4"), "F").resize((tw, th), Image.BOX), dtype="f4")
    d_ligne, d_col = np.gradient(b, largeur_m / tw)
    az, el = math.radians(150), math.radians(52)  # soleil probable des prises de vue aériennes
    lx, ly, lz = math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)
    ombre = np.clip((-d_col * lx + d_ligne * ly + lz) / np.sqrt(d_ligne ** 2 + d_col ** 2 + 1), 0.22, 1)
    luma = np.asarray(ortho.resize((tw, th), Image.LANCZOS).convert("L"), dtype="f4") / 255
    masque = Image.fromarray(np.uint8(np.clip(luma / (ombre / 0.72) ** 0.7, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(2.2))
    hf = round(1024 * hauteur_m / largeur_m)
    masque.resize((1024, hf), Image.LANCZOS).filter(ImageFilter.GaussianBlur(9)).save(out / "neige-formes.webp", quality=70, method=6)
    print(f"  neige-formes.webp : {(out / 'neige-formes.webp').stat().st_size // 1024} Ko")
    return [1024, hf]


def encode(a: np.ndarray) -> bytes:
    q = np.round(a * 2).astype(np.int32)
    d = np.diff(np.diff(q, axis=0, prepend=0), axis=1, prepend=0)
    return gzip.compress(d.astype("<i2").tobytes(), 9, mtime=0)


def altitude(a: np.ndarray, bbox, lon, lat) -> float:
    h, w = a.shape
    fc = np.clip((lon - bbox[0]) / (bbox[2] - bbox[0]) * (w - 1), 0, w - 1.001)
    fr = np.clip((bbox[3] - lat) / (bbox[3] - bbox[1]) * (h - 1), 0, h - 1.001)
    c, r = int(fc), int(fr)
    u, v = fc - c, fr - r
    return float(a[r, c] * (1 - u) * (1 - v) + a[r, c + 1] * u * (1 - v) + a[r + 1, c] * (1 - u) * v + a[r + 1, c + 1] * u * v)


def trace_voie(a: np.ndarray):
    """Rééchantillonne la voie tous les 40 m, lissée, et situe chaque étape le long du trajet."""
    points = [ETAPES[p][1:3] if isinstance(p, str) else p for p in TRACE]
    pts = np.array([xy(*p) for p in points])
    dense = []
    for (p0, p1) in zip(pts[:-1], pts[1:]):
        n = max(2, int(np.linalg.norm(p1 - p0) / 20))
        dense.extend(p0 + (p1 - p0) * t for t in np.linspace(0, 1, n, endpoint=False))
    dense.append(pts[-1])
    dense = np.array(dense)
    noyau = np.hanning(15)
    noyau /= noyau.sum()
    lisse = np.column_stack([np.convolve(np.pad(dense[:, i], 7, "edge"), noyau, "valid") for i in (0, 1)])
    lisse[0], lisse[-1] = dense[0], dense[-1]
    long_seg = np.linalg.norm(np.diff(lisse, axis=0), axis=1)
    cumul = np.concatenate([[0], np.cumsum(long_seg)])
    pas = np.arange(0, cumul[-1], 40.0)
    px, py = np.interp(pas, cumul, lisse[:, 0]), np.interp(pas, cumul, lisse[:, 1])
    alts = [altitude(a, ZONE, LON0 + x / M_LON, LAT0 + y / M_LAT) for x, y in zip(px, py)]
    etapes, indices, ecarts = [], [], []
    for cle, (nom, lon, lat, alt) in ETAPES.items():
        ex, ey = xy(lon, lat)
        i = int(np.argmin((px - ex) ** 2 + (py - ey) ** 2))
        etapes.append({"id": cle, "nom": nom, "t": round(i / (len(px) - 1), 4), "alt": alt})
        indices.append(i)
        ecarts.append(alt - alts[i])
    # La grille lisse les altitudes : l'altimètre doit passer par les valeurs officielles.
    alts = np.array(alts) + np.interp(np.arange(len(alts)), indices, ecarts)
    voie = [[round(float(x), 1), round(float(y), 1), round(float(z), 1)] for x, y, z in zip(px, py, alts)]
    return voie, etapes, float(cumul[-1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", required=True, type=pathlib.Path)
    ap.add_argument("--out", required=True, type=pathlib.Path)
    ap.add_argument("--relief", action="store_true", help="ne refait que relief.dem et complète terrain.json")
    args = ap.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    args.out.mkdir(parents=True, exist_ok=True)

    largeur_m = (ZONE[2] - ZONE[0]) * M_LON
    hauteur_m = (ZONE[3] - ZONE[1]) * M_LAT
    w, h = round(largeur_m / PAS_ZONE) + 1, round(hauteur_m / PAS_ZONE) + 1
    print(f"Massif : {largeur_m / 1000:.1f} x {hauteur_m / 1000:.1f} km, grille {w} x {h}")
    a20 = grille(args.cache, f"zone-{w}.bil", ZONE, w, h)
    cale_sommets(a20, ZONE)
    detail = encode(a20)
    (args.out / "relief.dem").write_bytes(detail)
    print(f"  relief.dem : {w} x {h}, {len(detail) // 1024} Ko")
    if args.relief:
        fichier = args.out / "terrain.json"
        meta = json.loads(fichier.read_text(encoding="utf-8"))
        meta["detail"] = [w, h]
        fichier.write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        return
    voie, etapes, longueur = trace_voie(a20)
    a40 = a20[::2, ::2].copy()
    cale_sommets(a40, ZONE, 1.0)
    # Relief simplifié : on ne garde que les grands volumes, puis on rend leurs pointes aux sommets.
    tf = (a40.shape[1], a40.shape[0])
    formes = np.asarray(Image.fromarray(a40.astype("f4"), "F").resize((tf[0] // 2, tf[1] // 2), Image.BOX).resize(tf, Image.BICUBIC), dtype="f4").copy()
    cale_sommets(formes, ZONE, 2.5)

    lv = (VALLEE[2] - VALLEE[0]) * M_LON
    hv = (VALLEE[3] - VALLEE[1]) * M_LAT
    wv, hvv = round(lv / PAS_VALLEE) + 1, round(hv / PAS_VALLEE) + 1
    vallee = grille(args.cache, f"vallee-{wv}.bil", VALLEE, wv, hvv)

    fichiers = {"formes.dem": formes, "vallee.dem": vallee}
    for nom, g in fichiers.items():
        donnees = encode(g)
        (args.out / nom).write_bytes(donnees)
        print(f"  {nom} : {g.shape[1]} x {g.shape[0]}, {len(donnees) // 1024} Ko, {g.min():.0f} à {g.max():.0f} m")

    tw = SOURCE_ORTHO
    th = round(tw * hauteur_m / largeur_m)
    # Source sans perte : la photo ne sert plus qu'à repérer la neige.
    png = telecharge(args.cache, f"ortho-{tw}.png", COUCHE_ORTHO, ZONE, tw, th, "image/png")
    ortho = Image.open(io.BytesIO(png)).convert("RGB")
    neige = carte_neige(args.cache, args.out, ortho, largeur_m, hauteur_m)

    def boite(b):
        x0, y0 = xy(b[0], b[1])
        x1, y1 = xy(b[2], b[3])
        return {"xMin": round(x0, 1), "xMax": round(x1, 1), "yMin": round(y0, 1), "yMax": round(y1, 1)}

    meta = {
        "origine": [LON0, LAT0],
        "attribution": "Relief RGE ALTI et photographies aériennes © IGN (licence ouverte Etalab 2.0)",
        "zone": {**boite(ZONE), "grille": [formes.shape[1], formes.shape[0]]},
        "vallee": {**boite(VALLEE), "grille": [vallee.shape[1], vallee.shape[0]]},
        "detail": [w, h],
        "neige": neige,
        "sommets": [{"nom": n, "alt": alt, "xy": [round(v, 1) for v in xy(lon, lat)]} for n, lon, lat, alt in SOMMETS],
        "etapes": etapes,
        "voie": voie,
    }
    (args.out / "terrain.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Voie : {longueur / 1000:.1f} km, {len(voie)} points")
    for e in etapes:
        print(f"  {e['nom']} : t={e['t']}, {e['alt']} m")


if __name__ == "__main__":
    main()
