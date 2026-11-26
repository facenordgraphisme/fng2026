#!/usr/bin/env python3
"""Prépare ce qui se pose sur le relief : forêts, rochers, séracs, lacs, routes, sentiers, torrents, bâtiments.

Usage : python scripts/terrain/build_monde.py --cache <dossier temporaire> --out public/terrain
À lancer après build.py, dont il réutilise la grille du relief.

Source (mention obligatoire dans le pied de page) : données © contributeurs OpenStreetMap, licence ODbL.
Sortie : monde.json. Positions en mètres, x vers l'est et y vers le nord, origine au sommet.
"""
import argparse
import json
import math
import pathlib
import sys
import urllib.parse
import urllib.request

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build  # noqa: E402
from trace_logo import simplifie  # noqa: E402

Z = build.ZONE
REQUETE = f"""[out:json][timeout:120];
(
  way["natural"~"^(wood|water|glacier|scree|bare_rock)$"]({Z[1]},{Z[0]},{Z[3]},{Z[2]});
  relation["natural"~"^(wood|water|glacier|scree|bare_rock)$"]({Z[1]},{Z[0]},{Z[3]},{Z[2]});
  way["landuse"="forest"]({Z[1]},{Z[0]},{Z[3]},{Z[2]});
  relation["landuse"="forest"]({Z[1]},{Z[0]},{Z[3]},{Z[2]});
  way["highway"]({Z[1]},{Z[0]},{Z[3]},{Z[2]});
  way["building"]({Z[1]},{Z[0]},{Z[3]},{Z[2]});
  way["waterway"~"^(river|stream)$"]({Z[1]},{Z[0]},{Z[3]},{Z[2]});
  node["tourism"~"^(alpine_hut|wilderness_hut)$"]({Z[1]},{Z[0]},{Z[3]},{Z[2]});
  way["tourism"~"^(alpine_hut|wilderness_hut)$"]({Z[1]},{Z[0]},{Z[3]},{Z[2]});
);
out geom;
"""
ROUTES = {"secondary", "tertiary", "unclassified", "residential", "service", "track"}
SENTIERS = {"path", "footway", "steps"}
LAC_AIRE_MIN = 12000  # m² : en dessous, un lac tient entre deux points du relief et ne se verrait pas


def osm(cache: pathlib.Path) -> list[dict]:
    fichier = cache / "osm-monde.json"
    if not fichier.exists():
        corps = urllib.parse.urlencode({"data": REQUETE}).encode()
        requete = urllib.request.Request("https://overpass-api.de/api/interpreter", corps, {"User-Agent": "terrain-script/1.0"})
        with urllib.request.urlopen(requete, timeout=180) as reponse:
            fichier.write_bytes(reponse.read())
    return json.loads(fichier.read_text(encoding="utf-8"))["elements"]


def points(geometrie: list[dict]) -> list[tuple[float, float]]:
    return [(p["lon"], p["lat"]) for p in geometrie]


def xy(lonlat) -> np.ndarray:
    p = np.array(lonlat, dtype=float)
    return np.column_stack([(p[:, 0] - build.LON0) * build.M_LON, (p[:, 1] - build.LAT0) * build.M_LAT])


def anneaux(element: dict) -> tuple[list, list]:
    """Contours extérieurs et trous d'un polygone OSM ; les relations arrivent en morceaux à raccorder."""
    if element["type"] == "way":
        g = points(element.get("geometry", []))
        return ([g] if len(g) > 3 and g[0] == g[-1] else []), []
    sorties = {"outer": [], "inner": []}
    for role in sorties:
        morceaux = [points(m["geometry"]) for m in element.get("members", []) if m.get("role") == role and m.get("geometry")]
        while morceaux:
            anneau = morceaux.pop()
            change = True
            while anneau[0] != anneau[-1] and change:
                change = False
                for i, m in enumerate(morceaux):
                    if m[0] == anneau[-1]:
                        anneau += m[1:]
                    elif m[-1] == anneau[-1]:
                        anneau += m[-2::-1]
                    else:
                        continue
                    morceaux.pop(i)
                    change = True
                    break
            if anneau[0] == anneau[-1] and len(anneau) > 3:
                sorties[role].append(anneau)
    return sorties["outer"], sorties["inner"]


def aire(p: np.ndarray) -> float:
    x, y = p.T
    return abs(float((x * np.roll(y, -1) - np.roll(x, -1) * y).sum() / 2))


def semis(masque: np.ndarray, pas_m: float, garde: np.ndarray | None, rng, maximum: int) -> np.ndarray:
    """Points sur une grille agitée, retenus là où le masque est vrai. Renvoie [x, y] en mètres."""
    h, w = masque.shape
    pas = pas_m / build.PAS_ZONE
    cc, rr = np.meshgrid(np.arange(pas / 2, w - 1, pas), np.arange(pas / 2, h - 1, pas))
    c = np.clip(cc.ravel() + rng.uniform(-pas / 2, pas / 2, cc.size), 0, w - 1)
    r = np.clip(rr.ravel() + rng.uniform(-pas / 2, pas / 2, cc.size), 0, h - 1)
    i, j = r.astype(int), c.astype(int)
    ok = masque[i, j]
    if garde is not None:
        ok &= rng.random(ok.size) < garde[i, j]
    c, r = c[ok], r[ok]
    if len(c) > maximum:
        choix = rng.choice(len(c), maximum, replace=False)
        c, r = c[choix], r[choix]
    lon = Z[0] + c / (w - 1) * (Z[2] - Z[0])
    lat = Z[3] - r / (h - 1) * (Z[3] - Z[1])
    return xy(np.column_stack([lon, lat]))


def plat(p: np.ndarray) -> list[int]:
    return [int(round(v)) for v in p.ravel()]


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--cache", type=pathlib.Path, required=True)
    args.add_argument("--out", type=pathlib.Path, required=True)
    args = args.parse_args()

    largeur = (Z[2] - Z[0]) * build.M_LON
    hauteur = (Z[3] - Z[1]) * build.M_LAT
    w, h = round(largeur / build.PAS_ZONE) + 1, round(hauteur / build.PAS_ZONE) + 1
    alt = build.grille(args.cache, f"zone-{w}.bil", Z, w, h)
    dy, dx = np.gradient(alt, build.PAS_ZONE)
    pente = np.hypot(dx, dy)

    calques = {n: Image.new("1", (w, h), 0) for n in ("foret", "eboulis", "roche", "glacier", "eau")}
    dessins = {n: ImageDraw.Draw(im) for n, im in calques.items()}
    pixels = lambda a: [((lon - Z[0]) / (Z[2] - Z[0]) * (w - 1), (Z[3] - lat) / (Z[3] - Z[1]) * (h - 1)) for lon, lat in a]

    lacs, routes, sentiers, ruisseaux, batiments = [], [], [], [], []
    for e in osm(args.cache):
        t = e.get("tags", {})
        nature = t.get("natural")
        calque = {"wood": "foret", "scree": "eboulis", "bare_rock": "roche", "glacier": "glacier", "water": "eau"}.get(nature)
        if t.get("landuse") == "forest":
            calque = "foret"
        if calque:
            dehors, trous = anneaux(e)
            for a in dehors:
                dessins[calque].polygon(pixels(a), fill=1)
            for a in trous:
                dessins[calque].polygon(pixels(a), fill=0)
            if calque == "eau":
                for a in dehors:
                    p = xy(a)[:-1]
                    if aire(p) < LAC_AIRE_MIN:
                        continue
                    cx, cy = pixels([a[0]])[0]
                    masque = Image.new("1", (w, h), 0)
                    ImageDraw.Draw(masque).polygon(pixels(a), fill=1)
                    dedans = alt[np.asarray(masque, dtype=bool)]
                    if not dedans.size:
                        continue
                    lacs.append({"alt": int(round(float(np.median(dedans)))), "o": plat(simplifie(np.vstack([p, p[:1]]), 5)[:-1])})
        if e["type"] == "way" and "highway" in t and "geometry" in e:
            cible = routes if t["highway"] in ROUTES else sentiers if t["highway"] in SENTIERS else None
            if cible is not None:
                cible.append(plat(simplifie(xy(points(e["geometry"])), 10)))
        if e["type"] == "way" and "waterway" in t and "geometry" in e:
            p = xy(points(e["geometry"]))
            if np.hypot(*np.diff(p, axis=0).T).sum() > 400:
                ruisseaux.append(plat(simplifie(p, 14)))
        refuge = t.get("tourism") in ("alpine_hut", "wilderness_hut")
        if e["type"] == "node" and refuge:
            x, y = xy([(e["lon"], e["lat"])])[0]
            batiments += [int(round(x)), int(round(y)), 18, 12, 0, 1]
        elif e["type"] == "way" and ("building" in t or refuge) and "geometry" in e:
            p = xy(points(e["geometry"]))
            aretes = np.diff(p, axis=0)
            k = int(np.argmax(np.hypot(*aretes.T)))
            angle = math.atan2(aretes[k, 1], aretes[k, 0])
            ca, sa = math.cos(angle), math.sin(angle)
            u = p[:, 0] * ca + p[:, 1] * sa
            v = -p[:, 0] * sa + p[:, 1] * ca
            cu, cv = (u.max() + u.min()) / 2, (v.max() + v.min()) / 2
            batiments += [int(round(cu * ca - cv * sa)), int(round(cu * sa + cv * ca)), int(round(u.max() - u.min())), int(round(v.max() - v.min())), int(round(math.degrees(angle))), int(refuge)]

    m = {n: np.asarray(im, dtype=bool) for n, im in calques.items()}
    rng = np.random.default_rng(42)
    # Des paquets plutôt qu'un semis régulier : un bruit très lâche module la densité.
    bruit = np.asarray(Image.fromarray((rng.random((h // 12, w // 12)) * 255).astype("u1")).resize((w, h), Image.BICUBIC), dtype="f4") / 255

    # OSM ne cartographie que les grands massifs : on prolonge par des mélèzes épars jusqu'à la limite des arbres.
    libre = ~m["glacier"] & ~m["eau"]
    roches = m["eboulis"] | m["roche"]
    foret = m["foret"] & (alt < 2500) & (pente < 1.1) & ~m["eau"]
    epars = libre & ~roches & ~m["foret"] & (alt < 2300) & (pente < 0.95)
    arbres = semis(foret | epars, 32, 1.0 * foret + np.clip((bruit - 0.3) * 1.6, 0, 0.85) * epars, rng, 20000)

    # Les rochers vont par paquets : hors des paquets, le terrain reste propre.
    paquets = np.clip((bruit - 0.42) / 0.3, 0, 1)
    eboulis = roches & libre & ~m["foret"] & (alt > 1700) & (pente > 0.2) & (pente < 1.8)
    ailleurs = libre & ~m["foret"] & (alt > 2350) & (alt < 3800) & (pente > 0.3) & (pente < 1.8) & ~eboulis
    rochers = semis(eboulis | ailleurs, 34, paquets * eboulis + paquets * 0.3 * ailleurs, rng, 12000)
    # Séracs : uniquement là où la glace se casse.
    seracs = semis(m["glacier"] & (pente > 0.5), 40, paquets, rng, 3500)

    sortie = {
        "arbres": plat(arbres), "rochers": plat(rochers), "seracs": plat(seracs), "lacs": lacs,
        "routes": routes, "sentiers": sentiers, "ruisseaux": ruisseaux, "batiments": batiments,
    }
    fichier = args.out / "monde.json"
    fichier.write_text(json.dumps(sortie, separators=(",", ":")), encoding="utf-8")
    print(f"{len(arbres)} arbres, {len(rochers)} rochers, {len(seracs)} séracs, {len(lacs)} lacs, {len(routes)} routes, "
          f"{len(sentiers)} sentiers, {len(ruisseaux)} torrents, {len(batiments) // 6} bâtiments, {fichier.stat().st_size // 1024} Ko")


if __name__ == "__main__":
    main()
