import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { CLOUD_GLSL, NATURAL_GLSL, NOISE_GLSL, RIBBON_VERTEX, SKY_GLSL } from './ecrinsShaders'
import { Beacon, ProjectPanels, SummitFlag, type PanelView } from './EcrinsExtras'
import { buildWorld, carveLakes, type WorldData } from './EcrinsWorld'

// La carte 3D de la Barre des Écrins : une ascension de nuit, jusqu'au lever du soleil au sommet.
// Repère : 1 unité = 100 m ; x vers l'est, z vers le sud, y = altitude ; origine au sommet.

const U = 100
const EXAG = 1.22
const CLEARANCE = 110 // marge minimale entre la caméra et le relief, en mètres
const WARMUP_FRAMES = 120
const SUN_AZIMUTH = 95 // degrés depuis le nord : le soleil se lève presque plein est
const SUN_START = -9 // élévation au début du parcours, en degrés
const SUN_END = 11 // élévation à l'arrivée : encore bas, la lumière reste dorée

// Le ciel au fil du scroll : nuit, heure bleue, lever, lumière dorée, matin.
const DAWN_STOPS = [0, 0.3, 0.5, 0.72, 1]
const colors = (...list: string[]) => list.map((hex) => new THREE.Color(hex))
const SKY = {
  zenith: colors('#04414e', '#0b3f66', '#2a6fa8', '#2f8fca', '#2b9bd8'),
  horizon: colors('#089a9c', '#2c7f96', '#c99ab0', '#efcdb8', '#f6dcc0'),
  horizonSun: colors('#0db5ad', '#5b8fa8', '#ff9a5c', '#ffc27a', '#ffdca8'),
  belt: colors('#f0a6a8', '#f0a6a8', '#f0a6a8', '#f4b8b0', '#f4c8b8'),
  beltAlpha: [0, 0.1, 0.6, 0.4, 0.14],
  sun: colors('#ff9a6a', '#ff9a6a', '#ff9a6a', '#ffb878', '#ffcf98'),
}

function atDawn(list: THREE.Color[], dawn: number, target: THREE.Color) {
  let i = 0
  while (i < DAWN_STOPS.length - 2 && dawn > DAWN_STOPS[i + 1]) i++
  return target.lerpColors(list[i], list[i + 1], (dawn - DAWN_STOPS[i]) / (DAWN_STOPS[i + 1] - DAWN_STOPS[i]))
}

function beltAlpha(dawn: number) {
  let i = 0
  while (i < DAWN_STOPS.length - 2 && dawn > DAWN_STOPS[i + 1]) i++
  return THREE.MathUtils.lerp(SKY.beltAlpha[i], SKY.beltAlpha[i + 1], (dawn - DAWN_STOPS[i]) / (DAWN_STOPS[i + 1] - DAWN_STOPS[i]))
}

interface Box { xMin: number; xMax: number; yMin: number; yMax: number }

/** Contours tracés depuis public/assets/logo.png (scripts/terrain/trace_logo.py) */
type LogoShape = { o: [number, number][]; h: [number, number][][] }

export interface TerrainMeta {
  zone: Box & { grille: [number, number] }
  vallee: Box & { grille: [number, number] }
  neige: [number, number]
  /** Grille du relief détaillé à 20 m (relief.dem), s'il a été généré */
  detail?: [number, number]
  relief: Record<'1024' | '2048', [number, number]>
  sommets: { nom: string; alt: number; xy: [number, number] }[]
  etapes: { id: string; nom: string; t: number; alt: number }[]
  voie: [number, number, number][]
}

export interface PeakLabel { index: number; x: number; y: number; visible: boolean }
export interface FrameState {
  altitude: number
  labels: PeakLabel[]
  /** Cap de la caméra en degrés, 0 = nord, 90 = est */
  heading: number
  chapter: number
  overLogo: boolean
  /** Les écrans des réalisations, en pixels */
  panels: PanelView[]
  /** Le pied du faisceau allumé par un service */
  beacon: { x: number; y: number; visible: boolean }
}

/** Un lieu de la carte : une étape de la voie ou un sommet nommé. */
export type Place = { stage: string } | { peak: number }
export interface SceneCallbacks {
  onFrame: (state: FrameState) => void
  onFail: () => void
}

// Une image clé par chapitre : position de la caméra et point visé, en mètres (x est, y nord, altitude).
const KEYS: { p: [number, number, number]; l: [number, number, number] }[] = [
  // Au départ, la caméra se tient au sud, dans l'axe du tracé qui file droit devant…
  { p: [5700, -5600, 4500], l: [4150, 1400, 3150] },
  { p: [5300, -1400, 3950], l: [3700, 2400, 2900] },
  // …puis elle pivote lentement vers l'ouest et la Barre.
  { p: [5400, 800, 4000], l: [1900, 2300, 3100] },
  { p: [5600, 3300, 4200], l: [900, 2470, 3500] },
  { p: [3200, 2400, 4450], l: [-300, 150, 3950] },
  { p: [2300, 1800, 4400], l: [-350, -100, 3950] },
]

// Le segment de la voie révélé à chaque chapitre (progression de 0 à 1 le long du tracé).
const ROUTE_STOPS = [0, 0.2682, 0.41, 0.55, 0.9455, 1]

const lerp = THREE.MathUtils.lerp
const smooth = THREE.MathUtils.smoothstep

const world = (x: number, y: number, alt: number) => new THREE.Vector3(x / U, (alt * EXAG) / U, -y / U)

async function loadDem(url: string, width: number, height: number): Promise<Float32Array> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(url)
  let buffer = await response.arrayBuffer()
  const head = new Uint8Array(buffer, 0, 2)
  if (head[0] === 0x1f && head[1] === 0x8b) {
    const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
    buffer = await new Response(stream).arrayBuffer()
  }
  const deltas = new Int16Array(buffer)
  const out = new Float32Array(width * height)
  const rowSum = new Int32Array(width)
  for (let r = 0; r < height; r++) {
    let acc = 0
    for (let c = 0; c < width; c++) {
      acc += deltas[r * width + c]
      rowSum[c] += acc
      out[r * width + c] = rowSum[c] / 2
    }
  }
  return out
}

function sample(grid: Float32Array, width: number, height: number, box: Box, x: number, y: number) {
  const fc = Math.min(width - 1.001, Math.max(0, ((x - box.xMin) / (box.xMax - box.xMin)) * (width - 1)))
  const fr = Math.min(height - 1.001, Math.max(0, ((box.yMax - y) / (box.yMax - box.yMin)) * (height - 1)))
  const c = Math.floor(fc)
  const r = Math.floor(fr)
  const u = fc - c
  const v = fr - r
  const k = r * width + c
  return (grid[k] * (1 - u) + grid[k + 1] * u) * (1 - v) + (grid[k + width] * (1 - u) + grid[k + width + 1] * u) * v
}

/** Ne garde qu'un point sur `step` : de grands triangles, et un relief qui leur correspond. */
function decimate(grid: Float32Array, width: number, height: number, box: Box, step: number) {
  const w = Math.floor((width - 1) / step) + 1
  const h = Math.floor((height - 1) / step) + 1
  const out = new Float32Array(w * h)
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) out[r * w + c] = grid[r * step * width + c * step]
  const dx = (box.xMax - box.xMin) / (width - 1)
  const dy = (box.yMax - box.yMin) / (height - 1)
  return {
    grid: out,
    size: [w, h] as [number, number],
    box: { xMin: box.xMin, xMax: box.xMin + (w - 1) * step * dx, yMax: box.yMax, yMin: box.yMax - (h - 1) * step * dy },
  }
}

/** Adoucit le relief : un flou de 5 cellules par passage, soit environ 100 m. */
function soften(grid: Float32Array, width: number, height: number, passes: number) {
  let current = grid
  const blur = (source: Float32Array, length: number, lines: number, at: (line: number, i: number) => number) => {
    const out = new Float32Array(source.length)
    for (let line = 0; line < lines; line++) {
      for (let i = 0; i < length; i++) {
        let sum = 0
        for (let d = -2; d <= 2; d++) sum += source[at(line, Math.min(length - 1, Math.max(0, i + d)))]
        out[at(line, i)] = sum / 5
      }
    }
    return out
  }
  for (let pass = 0; pass < passes; pass++) {
    current = blur(current, width, height, (r, c) => r * width + c)
    current = blur(current, height, width, (c, r) => r * width + c)
  }
  return current
}

function buildGridGeometry(
  grid: Float32Array,
  width: number,
  height: number,
  box: Box,
  options: { lower?: number; hole?: Box } = {},
) {
  const { lower = 0, hole } = options
  const dx = (box.xMax - box.xMin) / (width - 1)
  const dy = (box.yMax - box.yMin) / (height - 1)
  const positions = new Float32Array(width * height * 3)
  const normals = new Float32Array(width * height * 3)
  const uvs = new Float32Array(width * height * 2)
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const k = r * width + c
      positions[k * 3] = (box.xMin + c * dx) / U
      positions[k * 3 + 1] = ((grid[k] - lower) * EXAG) / U
      positions[k * 3 + 2] = -(box.yMax - r * dy) / U
      uvs[k * 2] = c / (width - 1)
      uvs[k * 2 + 1] = 1 - r / (height - 1)
      const west = grid[r * width + Math.max(c - 1, 0)]
      const east = grid[r * width + Math.min(c + 1, width - 1)]
      const north = grid[Math.max(r - 1, 0) * width + c]
      const south = grid[Math.min(r + 1, height - 1) * width + c]
      const gx = ((east - west) / (2 * dx)) * EXAG
      const gy = ((north - south) / (2 * dy)) * EXAG
      const len = Math.hypot(gx, 1, gy)
      normals[k * 3] = -gx / len
      normals[k * 3 + 1] = 1 / len
      normals[k * 3 + 2] = gy / len
    }
  }
  const indices: number[] | Uint32Array = new Uint32Array((width - 1) * (height - 1) * 6)
  let n = 0
  for (let r = 0; r < height - 1; r++) {
    for (let c = 0; c < width - 1; c++) {
      if (hole) {
        const x0 = box.xMin + c * dx
        const y0 = box.yMax - r * dy
        if (x0 > hole.xMin && x0 + dx < hole.xMax && y0 < hole.yMax && y0 - dy > hole.yMin) continue
      }
      const a = r * width + c
      const b = a + 1
      const d = a + width
      const e = d + 1
      indices[n++] = a
      indices[n++] = d
      indices[n++] = b
      indices[n++] = b
      indices[n++] = d
      indices[n++] = e
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.setIndex(new THREE.BufferAttribute(indices.subarray(0, n), 1))
  return geometry
}

const TERRAIN_VERTEX = /* glsl */ `
  #ifdef NEAR
    uniform vec3 uCursor;
    uniform vec4 uRipple;
    uniform float uCursorOn;
  #endif
  varying vec3 vWorld;
  varying vec3 vN;
  varying vec2 vUv;
  varying float vAlt;
  varying float vGlow;
  attribute float aHorizon, aOcc;
  varying float vHorizon, vOcc;
  #ifdef NEAR
    attribute float aWarm;
    varying float vWarm;
  #endif
  void main() {
    vUv = uv;
    vN = normal;
    vec3 p = position;
    vAlt = position.y;
    vGlow = 0.;
    #ifdef NEAR
      // Le curseur et l'onde n'agissent que sur la lumière : le relief, lui, ne bouge pas.
      float near = (1. - smoothstep(1., 5.5, distance(position.xz, uCursor.xz))) * uCursorOn;
      float wave = smoothstep(2.4, 0., abs(distance(position.xz, uRipple.xy) - uRipple.z)) * uRipple.w;
      vGlow = near * .5 + wave * .8;
    #endif
    vWorld = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    vHorizon = aHorizon;
    vOcc = aOcc;
    #ifdef NEAR
      vWarm = aWarm;
    #endif
  }
`

// La montagne sculptée : roche, neige et lumière naturelle, avec ombres portées.
const TERRAIN_FRAGMENT = /* glsl */ `
  uniform sampler2D tSnow;
  uniform float uDawn, uFog, uExag;
  uniform vec2 uSnowSize;
  varying float vHorizon, vOcc;
  #ifdef NEAR
    varying float vWarm;
    uniform vec3 uCursor;
    uniform float uCursorOn;
  #endif
  varying vec3 vWorld;
  varying vec3 vN;
  varying vec2 vUv;
  varying float vAlt;
  varying float vGlow;
  ${SKY_GLSL}
  ${NATURAL_GLSL}
  ${NOISE_GLSL}
  ${CLOUD_GLSL}

  // Lecture bicubique du masque de neige : ses bords restent nets sur les rendus lisses.
  vec4 cubic(float x) {
    float x2 = x * x;
    float x3 = x2 * x;
    return vec4(-x3 + 3. * x2 - 3. * x + 1., 3. * x3 - 6. * x2 + 4., -3. * x3 + 3. * x2 + 3. * x + 1., x3) / 6.;
  }
  float bicubic(sampler2D tex, vec2 uv, vec2 size) {
    vec2 st = uv * size - .5;
    vec2 i = floor(st);
    vec2 f = st - i;
    vec4 xc = cubic(f.x);
    vec4 yc = cubic(f.y);
    vec4 c = vec4(i.x - .5, i.x + 1.5, i.y - .5, i.y + 1.5);
    vec4 s = vec4(xc.x + xc.y, xc.z + xc.w, yc.x + yc.y, yc.z + yc.w);
    vec4 o = (c + vec4(xc.y, xc.w, yc.y, yc.w) / s) / size.xxyy;
    float sx = s.x / (s.x + s.y);
    float sy = s.z / (s.z + s.w);
    return mix(mix(texture2D(tex, o.yw).r, texture2D(tex, o.xw).r, sx), mix(texture2D(tex, o.yz).r, texture2D(tex, o.xz).r, sx), sy);
  }

  vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }

  void main() {
    float alt = vAlt * 100. / uExag;
    vec3 n = normalize(vN);
    float snow = smoothstep(3050., 3250., alt);
    #ifdef NEAR
      float edge = smoothstep(0., .07, min(min(vUv.x, 1. - vUv.x), min(vUv.y, 1. - vUv.y)));
      // Un seul seuil pour la carte de neige et la pente, déchiré par le grain de la roche : la limite reste nette.
      float reach = length(vWorld - cameraPosition);
      float tear = (noise3(vWorld * vec3(6., 8., 6.)) - .5) * .1 * (1. - smoothstep(10., 42., reach)) + (noise3(vWorld * 1.7) - .5) * .07;
      float cover = mix(snow, bicubic(tSnow, vUv, uSnowSize), edge) - smoothstep(.36, .62, 1. - n.y) * .55 + tear;
      // Le seuil se règle sur la taille du pixel : le bord reste net de près comme de loin.
      snow = clamp((cover - .47) / max(fwidth(cover) * 1.5, 1e-4) + .5, 0., 1.);
    #endif

    vec3 eyeRay = cameraPosition - vWorld;
    float eyeDistance = length(eyeRay);
    vec3 view = eyeRay / max(eyeDistance, 1e-4);
    float steep = 1. - n.y;

    // Un grain de relief calculé au pixel : la roche est taillée, la neige à peine ridée par le vent.
    float close = 1. - smoothstep(30., 115., eyeDistance);
    vec3 coarse = noised(vWorld.xz * 1.9);
    #ifdef LIGHT
      vec3 fine = vec3(.5, 0., 0.);
    #else
      vec3 fine = noised(vWorld.xz * 5.3 + 17.);
    #endif

    // Vallée végétale, éboulis, parois, puis neige : le ciel et le soleil font le reste.
    float grain = noise3(vWorld * vec3(1.3, 2.1, 1.3));
    float rocky = smoothstep(.2, .4, steep + (grain - .5) * .1);
    // Des strates presque horizontales, ondulées par le grain : la roche garde un sens de lecture.
    float layers = noise3(vWorld * vec3(.5, 3.2, .5));
    float strata = sin(alt * .06 + layers * 3.) * .5 + .5;
    vec3 rock = mix(srgb(vec3(.36, .39, .44)), srgb(vec3(.56, .55, .53)), strata * .7 + grain * .3);
    vec3 ground = mix(srgb(vec3(.14, .32, .28)), srgb(vec3(.3, .4, .43)), smoothstep(2000., 2500., alt));
    vec3 albedo = mix(ground, rock, rocky);
    // De nuit, la roche s'éclaircit : sous la lune elle reste une matière, pas un trou noir dans la neige.
    albedo = mix(albedo, srgb(vec3(.6, .68, .73)), (1. - smoothstep(.15, .55, uDawn)) * .5);
    albedo = mix(albedo, srgb(vec3(.9, .96, 1.)) * (.94 + .06 * coarse.x), snow);
    vec2 carve = (coarse.yz * .17 + fine.yz * .2) * mix(1., .22, snow) * mix(.45, 1., rocky) * close;
    n = normalize(n - vec3(carve.x, 0., carve.y));

    float exposed = smoothstep(-.015, .035, uSunTan - vHorizon);
    float wrap = .22 * snow; // la neige diffuse la lumière : son terminateur est plus doux que celui de la roche
    float direct = max((dot(n, uSun) + wrap) / (1. + wrap), 0.) * exposed;
    float occ = mix(.3, 1., vOcc);
    vec3 ambient = mix(uHorizon, uZenith, n.y * .5 + .5) * mix(.95, .68, uDawn) * occ;
    float moon = max(dot(n, normalize(vec3(-.72, .55, .42))), 0.) * (1. - smoothstep(.1, .5, uDawn));
    vec3 color = albedo * (ambient + uSunColor * direct * (.55 + .45 * occ) + vec3(.12, .34, .38) * moon * occ);
    // Les versants encore à l'ombre reçoivent un peu de la lumière que la neige d'en face renvoie.
    color += albedo * uSunColor * (1. - exposed) * smoothstep(0., .12, uSunTan) * .07 * snow;
    // La neige renvoie le ciel aux angles rasants, et scintille là où le soleil la touche.
    float grazing = pow(1. - max(dot(n, view), 0.), 5.);
    color += skyColor(reflect(-view, n)) * grazing * .16 * snow * occ;
    #ifndef LIGHT
      float glint = step(.988, hash21(floor(vWorld.xz * 34.) + floor(view.xz * 26.)));
      color += uSunColor * glint * pow(max(dot(reflect(-uSun, n), view), 0.), 6.) * direct * snow * (1. - smoothstep(18., 70., eyeDistance)) * 1.6;
    #endif
    #ifdef NEAR
      // De nuit, le curseur porte une lampe frontale : elle révèle le relief là où il passe.
      vec3 lampRay = uCursor + vec3(0., 2.4, 0.) - vWorld;
      float lamp = max(dot(n, normalize(lampRay)), 0.) * (1. - smoothstep(.8, 7.5, length(vWorld.xz - uCursor.xz)));
      color += albedo * vec3(1., .78, .5) * lamp * uCursorOn * (1. - smoothstep(.3, .62, uDawn)) * .5;
    #endif
    color += srgb(vec3(.1, .97, .88)) * vGlow * .2;
    #if defined(NEAR)
      // Les fenêtres des refuges réchauffent la neige autour d'eux.
      color += albedo * vec3(1., .6, .26) * vWarm * (1. - smoothstep(.36, .66, uDawn)) * 1.5;
    #endif

    vec3 toCamera = vWorld - cameraPosition;
    float cameraDistance = length(toCamera);
    vec3 air = skyColor(toCamera / max(cameraDistance, 1e-4));
    // Des bancs de brume traînent au fond des vallées.
    float mist = smoothstep(2300., 1450., alt) * (.42 + .4 * noise(vWorld.xz * .11 + vec2(uTime * .03, 0.)));
    color = mix(color, air, mist);
    vec4 sea = cloudSea(vWorld, cameraPosition, uSunColor, uDawn);
    color = mix(color, sea.rgb, sea.a);
    float fog = 1. - exp(-pow(cameraDistance * uFog, 2.));
    color = mix(color, air, fog);

    gl_FragColor = vec4(color, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const LOGO_VERTEX = /* glsl */ `
  varying vec3 vN;
  void main() {
    vN = normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

const LOGO_FRAGMENT = /* glsl */ `
  varying vec3 vN;
  vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }
  void main() {
    vec3 n = normalize(vN);
    // Lettres blanches, tranches turquoise éclairées par le haut.
    float light = dot(n, normalize(vec3(-.45, .75, .3))) * .5 + .5;
    vec3 side = mix(srgb(vec3(0., .2, .25)), srgb(vec3(0., .66, .66)), light);
    gl_FragColor = vec4(mix(side, vec3(.84), step(.5, n.z)), 1.); // sous le seuil du bloom : les lettres restent nettes
    #include <colorspace_fragment>
  }
`

const SKY_FRAGMENT = /* glsl */ `
  uniform float uDawn, uTime;
  uniform vec3 uMoon, uSunColor;
  varying vec3 vDir;
  ${SKY_GLSL}
  ${NOISE_GLSL}

  float hash(vec3 p) {
    p = fract(p * .3183099 + .1);
    p *= 17.;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  void main() {
    vec3 dir = normalize(vDir);
    vec3 color = skyColor(dir);
    float night = 1. - smoothstep(.15, .7, uDawn);

    vec3 scaled = dir * 460.;
    vec3 cell = floor(scaled);
    float round_ = smoothstep(.5, .12, length(fract(scaled) - .5));
    float star = step(.9975, hash(cell)) * round_ * smoothstep(.02, .28, dir.y);
    float twinkle = .55 + .45 * sin(uTime * 1.6 + hash(cell + 3.) * 40.);
    color += vec3(.85, 1., .98) * star * twinkle * night * 1.6;

    // Aurores : trois voiles ondulants, striés de rayons verticaux.
    vec2 q = dir.xz / max(dir.y + .3, .05);
    float elevation = smoothstep(0., .16, dir.y) * (1. - smoothstep(.55, .95, dir.y));
    float aurora = 0.;
    for (int i = 0; i < 3; i++) {
      float layer = float(i);
      float x = q.x * (.7 + layer * .25) + uTime * .012 * (layer + 1.);
      float wave = (noise(vec2(x, layer * 5.3)) - .5) * 1.5;
      float band = smoothstep(.34, 0., abs(mod(q.y + 1.4 - layer * .55 - wave, 1.6) - .8));
      float rays = .6 + .4 * noise(vec2(x * 16., uTime * .15 + layer));
      aurora += band * rays * (1. - layer * .25);
    }
    color += vec3(.08, 1., .84) * aurora * elevation * night * .55;

    // Cirrus : de longs voiles d'altitude, que le soleil allume par-dessous avant même de se lever.
    vec2 high = dir.xz / (dir.y + .22);
    float veil = noise(high * vec2(.9, 2.6) + vec2(uTime * .006, 0.)) * .6 + noise(high * vec2(2.3, 7.) - vec2(uTime * .01, 3.)) * .4;
    float cirrus = smoothstep(.5, .84, veil) * smoothstep(.02, .2, dir.y) * (1. - smoothstep(.5, .9, dir.y));
    float sunward = pow(max(dot(normalize(dir.xz), normalize(uSun.xz)), 0.), 2.);
    float kindled = smoothstep(.18, .55, uDawn) * (.3 + .7 * sunward);
    color = mix(color, mix(uHorizon * 1.3, uSunColor * 1.25 + .12, kindled), cirrus * mix(.2, .55, smoothstep(.2, .6, uDawn)));

    // Une étoile filante traverse le ciel du nord-ouest, de temps en temps.
    float slot = floor(uTime / 6.5);
    float since = uTime - slot * 6.5;
    vec3 from = normalize(vec3(-.8 + hash21(vec2(slot, 1.)) * 1.2, .34 + hash21(vec2(slot, 2.)) * .3, -.9 + hash21(vec2(slot, 3.)) * .6));
    vec3 travel = normalize(vec3(hash21(vec2(slot, 4.)) - .5, -.3, hash21(vec2(slot, 5.)) - .5));
    float along = dot(dir - from, travel);
    float across = length(dir - from - travel * along);
    float lead = since * .5;
    float streak = smoothstep(lead - .14, lead, along) * step(along, lead) * smoothstep(.0026, 0., across) * smoothstep(.9, .5, since);
    color += vec3(.9, 1., .97) * streak * night * 1.4;

    float moonLight = max(dot(dir, uMoon), 0.);
    float moonFade = 1. - smoothstep(.1, .5, uDawn);
    color += vec3(.72, 1., .96) * pow(moonLight, 1400.) * .22 * moonFade;
    color += vec3(.95, 1., .96) * smoothstep(.99982, .99990, moonLight) * .85 * moonFade;

    float sun = max(dot(dir, uSun), 0.);
    // À l'opposé du soleil levant, ses rayons semblent converger sous l'horizon.
    vec3 anti = -uSun;
    vec3 lifted = normalize(vec3(0., 1., 0.) - anti * anti.y);
    float around = atan(dot(dir, cross(anti, lifted)), dot(dir, lifted));
    float shafts = smoothstep(.42, .74, noise(vec2(around * 9., 2.))) * (.6 + .4 * noise(vec2(around * 31., 7.)));
    float fan = smoothstep(.015, .1, dir.y) * (1. - smoothstep(.22, .62, dir.y)) * smoothstep(1.5, .35, acos(clamp(dot(dir, anti), -1., 1.)));
    color += uSunColor * shafts * fan * smoothstep(.45, .85, uDawn) * .16;
    color += uSunColor * pow(sun, 90.) * .7;
    color += vec3(1., .96, .84) * smoothstep(.9998, .99993, sun) * 8. * smoothstep(.7, 1., uDawn);
    gl_FragColor = vec4(color, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

// Un seul pixel invalide suffirait à blanchir toute l'image une fois passé dans le bloom.
const SANITIZE = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (isnan(c.r) || isnan(c.g) || isnan(c.b) || isinf(c.r) || isinf(c.g) || isinf(c.b)) c = vec3(0.);
      // Les bords s'assombrissent un peu et un grain très fin casse les aplats du ciel.
      c *= mix(1., .74, smoothstep(.5, 1.15, length((vUv - .5) * vec2(1.25, 1.5))));
      vec2 seed = vUv * 911. + fract(uTime) * 37.;
      c *= 1. + (fract(sin(dot(seed, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .045;
      gl_FragColor = vec4(clamp(c, 0., 3.), 1.);
    }
  `,
}

const ROUTE_FRAGMENT = /* glsl */ `
  uniform float uHead, uLengthKm, uDawn, uOpacity;
  uniform vec3 uRouteColor;
  varying float vT, vSide;
  void main() {
    float ahead = step(uHead, vT);
    float km = vT * uLengthKm;
    float dash = smoothstep(.62, .5, abs(fract(km * 9.) - .5) * 2.);
    float near = smoothstep(.06, .0, uHead - vT) * (1. - ahead);
    float edge = abs(vSide);
    float alpha = (1. - smoothstep(.72, 1., edge)) * max(dash, near) * mix(1., .62, ahead);
    vec3 color = mix(uRouteColor * mix(1.6, 1.15, uDawn), vec3(1.), near);
    // Liseré sombre : le tracé se détache aussi sur la neige.
    color = mix(color, vec3(.01, .1, .12), smoothstep(.42, .68, edge));
    gl_FragColor = vec4(color, alpha * uOpacity);
    #include <colorspace_fragment>
  }
`

export class EcrinsScene {
  readonly meta: TerrainMeta
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1800)
  private lastTime = 0
  private callbacks: SceneCallbacks
  private canvas: HTMLCanvasElement
  private zoneGrid: Float32Array
  private zoneSize: [number, number]
  private zoneBox: Box
  private logo: THREE.Mesh | null = null
  private logoSpin = 0
  private logoSpinSpeed = 0
  private overLogo = false
  private cursorNdc = new THREE.Vector2()
  private cursorActive = false
  private cursorLevel = 0
  private rippleRadius = 0
  private rippleStrength = 0
  private focusAzimuth: number | null = null
  private lastFocus = 0
  private focusLevel = 0
  private arrived = false
  private huts: [number, number][] = []
  private panels: ProjectPanels | null = null
  private beacon: Beacon
  private beaconView = { x: 0, y: 0, visible: false }
  private flag: SummitFlag
  private valleyGrid: Float32Array

  private posCurve: THREE.CatmullRomCurve3
  private lookCurve: THREE.CatmullRomCurve3
  private shared: Record<string, THREE.IUniform>
  private routeUniforms: Record<string, THREE.IUniform>
  private headPoint: THREE.Points
  private skyMesh: THREE.Mesh
  private flakes: THREE.Points
  private logoHeight = 1
  private zoneHorizon: Float32Array | null = null
  private world: ReturnType<typeof buildWorld> | null = null
  private peakFocus: number | null = null
  private textZone: { left: number; right: number; top: number; bottom: number } | null = null

  private target = 0
  private progress = 0
  private pointerTarget = new THREE.Vector2()
  private pointer = new THREE.Vector2()
  private raf = 0
  private visible = true
  private disposed = false
  private frame = 0
  private labelsCache: PeakLabel[] = []
  private peakPositions: THREE.Vector3[]
  private frameTimes = 0
  private frameCount = 0
  private pixelRatio: number
  private minPixelRatio = 1
  private isLight: boolean
  private observer: IntersectionObserver
  private textures: THREE.Texture[] = []
  private composer: EffectComposer | null = null
  private bloom: UnrealBloomPass | null = null
  private finish: ShaderPass | null = null
  private team: THREE.Points
  private teamGap: number
  private baseFov = 42
  private gust = 0
  private lastProgress = 0
  private wind = new THREE.Vector3()
  private orbit = 0
  private orbitTarget = 0
  private dragging = false

  private constructor(
    canvas: HTMLCanvasElement,
    meta: TerrainMeta,
    data: {
      zone: Float32Array
      zoneSize: [number, number]
      valley: Float32Array
      snow: THREE.Texture
      world: WorldData | null
    },
    isLight: boolean,
    callbacks: SceneCallbacks,
  ) {
    this.canvas = canvas
    this.meta = meta
    this.callbacks = callbacks
    this.isLight = isLight
    // Le relief est adouci d'environ 100 m ; les appareils modestes n'en gardent qu'un point sur deux.
    const source = soften(data.zone, data.zoneSize[0], data.zoneSize[1], 1)
    const low = decimate(source, data.zoneSize[0], data.zoneSize[1], meta.zone, isLight ? 2 : 1)
    if (data.world) carveLakes(low.grid, low.size[0], low.size[1], low.box, data.world.lacs)
    this.zoneGrid = low.grid
    this.zoneSize = low.size
    this.zoneBox = low.box
    this.valleyGrid = data.valley
    const buildings = data.world?.batiments ?? []
    for (let i = 0; i < buildings.length; i += 6) if (buildings[i + 5]) this.huts.push([buildings[i], buildings[i + 1]])
    this.textures.push(data.snow)

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !isLight, powerPreference: 'high-performance' })
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, isLight ? 1.5 : 1.75)
    this.renderer.setPixelRatio(this.pixelRatio)
    const anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    data.snow.anisotropy = anisotropy
    this.minPixelRatio = isLight ? 0.75 : 1

    const sun = new THREE.Vector3()
    this.shared = {
      uSun: { value: sun },
      uCursor: { value: new THREE.Vector3() },
      uCursorOn: { value: 0 },
      uRipple: { value: new THREE.Vector4(0, 0, 0, 0) },
      uMoon: { value: new THREE.Vector3(-0.24, 0.09, -0.96).normalize() },
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uHorizonSun: { value: new THREE.Color() },
      uBelt: { value: new THREE.Vector4() },
      uSunTan: { value: 0 },
      uSunColor: { value: new THREE.Color() },
      uDawn: { value: 0 },
      uTime: { value: 0 },
      uFog: { value: 0.0048 },
      uExag: { value: EXAG },
    }

    this.buildTerrain(data.snow)
    if (data.world) {
      this.world = buildWorld({
        data: data.world,
        shared: this.shared,
        isLight,
        horizonAt: (x, y) => (this.zoneHorizon ? sample(this.zoneHorizon, this.zoneSize[0], this.zoneSize[1], this.zoneBox, x, y) : 0),
        heightAt: (x, y) => this.heightAt(x, y),
        toWorld: world,
      })
      this.scene.add(this.world.group)
    }
    void this.loadLogo()
    this.skyMesh = this.buildSky()
    this.routeUniforms = this.buildRoute()
    this.headPoint = this.buildHead()
    this.teamGap = 75 / ((meta.voie.length - 1) * 40)
    this.team = this.buildTeam()
    this.buildBirds()
    this.beacon = new Beacon(this.scene, this.shared.uTime)
    this.flag = new SummitFlag(this.scene, world(0, 0, Math.min(4102, this.heightAt(0, 0)) - 8), this.shared, this.pixelRatio)
    this.flakes = this.buildFlakes()

    this.posCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => world(...k.p)), false, 'centripetal')
    this.lookCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => world(...k.l)), false, 'centripetal')
    // Le relief adouci écrête les sommets : l'étiquette se pose sur la forme affichée.
    this.peakPositions = meta.sommets.map((s) =>
      world(s.xy[0], s.xy[1], Math.min(s.alt, this.heightAt(s.xy[0], s.xy[1])) + 45),
    )

    canvas.addEventListener('webglcontextlost', this.handleContextLost)
    document.addEventListener('visibilitychange', this.handleVisibility)
    this.observer = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting
      this.schedule()
    })
    this.observer.observe(canvas)

    if (!isLight) this.buildPostProcessing()
    this.resize()
    this.schedule()
  }

  private buildPostProcessing() {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(this.renderer, target)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.finish = new ShaderPass(SANITIZE)
    this.composer.addPass(this.finish)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.34, 0.7, 0.86)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
  }

  static async create(canvas: HTMLCanvasElement, isLight: boolean, callbacks: SceneCallbacks) {
    const response = await fetch('/terrain/terrain.json')
    if (!response.ok) throw new Error('terrain.json')
    const meta = (await response.json()) as TerrainMeta
    // Le relief détaillé à 20 m, ou à défaut le relief simplifié à 40 m.
    const zoneSize = meta.detail ?? meta.zone.grille
    const [zone, valley, snow, world] = await Promise.all([
      loadDem(meta.detail ? '/terrain/relief.dem' : '/terrain/formes.dem', zoneSize[0], zoneSize[1]),
      loadDem('/terrain/vallee.dem', meta.vallee.grille[0], meta.vallee.grille[1]),
      new THREE.TextureLoader().loadAsync('/terrain/neige-formes.webp'),
      // Le relief s'affiche même si cette couche manque.
      fetch('/terrain/monde.json')
        .then((r) => (r.ok ? (r.json() as Promise<WorldData>) : null))
        .catch(() => null),
    ])
    snow.minFilter = THREE.LinearMipmapLinearFilter
    return new EcrinsScene(canvas, meta, { zone, zoneSize, valley, snow, world }, isLight, callbacks)
  }

  setProgress(value: number) {
    this.target = THREE.MathUtils.clamp(value, 0, 1)
  }

  /** Position de la souris, de -1 à 1, l'axe y vers le bas. */
  setPointer(x: number, y: number) {
    // Pendant le survol d'un sommet, la caméra ne bouge plus : l'étiquette reste sous la souris.
    if (this.peakFocus === null) this.pointerTarget.set(x, y)
    this.cursorNdc.set(x, -y)
    this.cursorActive = true
  }

  /** Un clic ou un toucher : le logo tourne, ou une onde de lumière part du point touché. */
  tap(x: number, y: number) {
    this.cursorNdc.set(x, -y)
    if (this.overLogo) {
      this.logoSpinSpeed += 15
      return
    }
    const ground = this.pointOnTerrain()
    if (ground) this.startRipple(ground.x, ground.z)
  }

  /** Plante les écrans des réalisations sur des sommets (indices dans terrain.json). */
  setProjects(images: string[], peaks: number[]) {
    this.panels?.dispose()
    const anchors = peaks.slice(0, images.length).map((peak) => this.peakPositions[peak])
    this.panels = new ProjectPanels(this.scene, images.slice(0, anchors.length), anchors, this.shared.uTime)
  }

  /** L'écran survolé grandit et attire la caméra. */
  setProjectFocus(index: number | null) {
    this.panels?.setFocus(index)
  }

  /** Allume un faisceau sur un lieu et renvoie son nom, ou l'éteint avec null. */
  setBeacon(place: Place | null) {
    if (!place) {
      this.beacon.set(null)
      return null
    }
    if ('peak' in place) {
      const peak = this.meta.sommets[place.peak]
      if (!peak) return null
      this.beacon.set(world(peak.xy[0], peak.xy[1], this.heightAt(peak.xy[0], peak.xy[1])))
      this.startRipple(peak.xy[0] / U, -peak.xy[1] / U)
      return peak.nom
    }
    const stage = this.meta.etapes.find((item) => item.id === place.stage)
    if (!stage) return null
    const at = this.routeAt(stage.t)
    this.beacon.set(world(at.x, at.y, this.heightAt(at.x, at.y)))
    this.startRipple(at.x / U, -at.y / U)
    return stage.nom
  }

  /** Glisser horizontalement : `amount` vaut 1 pour une largeur d'écran. */
  drag(amount: number) {
    this.dragging = true
    this.orbitTarget = THREE.MathUtils.clamp(-amount * 1.5, -0.75, 0.75)
  }

  release() {
    this.dragging = false
    this.orbitTarget = 0
  }

  /** Une onde qui part de la tête du tracé. */
  rippleFromRoute() {
    const head = this.routeAt(this.routeUniforms.uHead.value as number)
    this.startRipple(head.x / U, -head.y / U)
  }

  /** Tourne le regard vers un azimut (degrés), ou le rend au parcours avec null. */
  setFocus(azimuth: number | null) {
    this.focusAzimuth = azimuth
    if (azimuth !== null) this.lastFocus = azimuth
  }

  /** Les sommets nommés, dans l'ordre des étiquettes. */
  get peaks() {
    return this.meta.sommets
  }

  /** Le sommet survolé, ou null pour rendre la main au curseur. */
  setPeakFocus(index: number | null) {
    this.peakFocus = index
  }

  /** Zone de l'écran occupée par le texte du chapitre : aucune étiquette n'y apparaît. */
  setTextZone(zone: { left: number; right: number; top: number; bottom: number }) {
    this.textZone = zone
  }

  private startRipple(x: number, z: number) {
    ;(this.shared.uRipple.value as THREE.Vector4).set(x, z, 0, 1)
    this.rippleRadius = 0
    this.rippleStrength = 1
  }

  private pointOnTerrain() {
    const origin = this.camera.position
    const direction = new THREE.Vector3(this.cursorNdc.x, this.cursorNdc.y, 0.5).unproject(this.camera).sub(origin).normalize()
    const point = new THREE.Vector3()
    for (let t = 1.5; t < 300; t += 1.5) {
      point.copy(origin).addScaledVector(direction, t)
      if (point.y < (this.heightAt(point.x * U, -point.z * U) * EXAG) / U) return point
    }
    return null
  }

  private async loadLogo() {
    try {
      const response = await fetch('/terrain/logo.json')
      if (!response.ok) throw new Error('logo.json')
      const data = (await response.json()) as LogoShape[]
      if (this.disposed) return
      const points = (list: [number, number][]) => list.map(([x, y]) => new THREE.Vector2(x, y))
      const shapes = data.map((form) => {
        const shape = new THREE.Shape(points(form.o))
        shape.holes = form.h.map((hole) => new THREE.Path(points(hole)))
        return shape
      })
      // Sans chanfrein : celui de three.js déforme les coins rentrants du E et du M.
      const geometry = new THREE.ExtrudeGeometry(shapes, { depth: 24, bevelEnabled: false })
      geometry.center()
      geometry.computeBoundingBox()
      this.logoHeight = geometry.boundingBox!.max.y - geometry.boundingBox!.min.y
      const material = new THREE.ShaderMaterial({ vertexShader: LOGO_VERTEX, fragmentShader: LOGO_FRAGMENT })
      this.logo = new THREE.Mesh(geometry, material)
      this.logo.frustumCulled = false
      this.logo.renderOrder = 5
      this.scene.add(this.logo)
    } catch (error) {
      console.warn('Logo 3D indisponible', error)
    }
  }

  private updateLogo(dt: number) {
    const logo = this.logo
    this.overLogo = false
    if (!logo) return
    const presence = 1 - smooth(this.progress, 0.015, 0.09)
    logo.visible = presence > 0.001
    if (!logo.visible) return
    const portrait = this.camera.aspect < 0.8
    const v = new THREE.Vector3(portrait ? -0.42 : 0.56, portrait ? 0.62 : 0.42, 0.5).unproject(this.camera)
    const direction = v.sub(this.camera.position).normalize()
    const distance = 8
    logo.position.copy(this.camera.position).addScaledVector(direction, distance)

    const fraction = portrait ? 0.11 : 0.3
    const worldHeight = 2 * distance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    logo.scale.setScalar(((fraction * worldHeight) / this.logoHeight) * presence)

    this.logoSpinSpeed += (Math.round(this.logoSpin / (Math.PI * 2)) * Math.PI * 2 - this.logoSpin) * 14 * dt
    this.logoSpinSpeed *= Math.exp(-dt * 2.4)
    this.logoSpin += this.logoSpinSpeed * dt

    const time = this.shared.uTime.value as number
    const tilt = new THREE.Euler(
      this.pointer.y * 0.28 + Math.sin(time * 0.5) * 0.07,
      this.pointer.x * 0.5 + Math.sin(time * 0.6) * 0.2 + this.logoSpin,
      0,
    )
    logo.quaternion.copy(this.camera.quaternion).multiply(new THREE.Quaternion().setFromEuler(tilt))

    const center = logo.position.clone().project(this.camera)
    const reach = (fraction / 2) * 1.6
    this.overLogo = Math.hypot((center.x - this.cursorNdc.x) * this.camera.aspect * 0.5, (center.y - this.cursorNdc.y) * 0.5) < reach * 0.6
  }

  resize() {
    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight
    if (!width || !height) return
    this.renderer.setSize(width, height, false)
    if (this.composer) {
      this.composer.setPixelRatio(this.pixelRatio)
      this.composer.setSize(width, height)
    }
    this.camera.aspect = width / height
    // Sur téléphone, on élargit le champ pour garder la montagne dans le cadre.
    this.baseFov = this.camera.aspect < 0.8 ? 58 : 42
    this.camera.fov = this.baseFov
    // Le texte occupe un côté de l'écran : on décale l'image pour garder la montagne visible.
    if (width >= 768) this.camera.setViewOffset(width, height, -width * 0.13, 0, width, height)
    else this.camera.setViewOffset(width, height, 0, height * 0.14, width, height)
    this.camera.updateProjectionMatrix()
    this.routeUniforms.uAspect.value = this.camera.aspect
    this.routeUniforms.uWidth.value = (5.2 * this.pixelRatio) / this.renderer.domElement.height
    this.world?.setResolution(this.pixelRatio, this.renderer.domElement.height, this.camera.aspect)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.observer.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost)
    document.removeEventListener('visibilitychange', this.handleVisibility)
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh
      if ((object as THREE.InstancedMesh).isInstancedMesh) (object as THREE.InstancedMesh).dispose()
      mesh.geometry?.dispose()
      ;(mesh.material as THREE.Material | undefined)?.dispose?.()
    })
    this.textures.forEach((t) => t.dispose())
    this.panels?.dispose()
    this.composer?.dispose()
    this.renderer.dispose()
  }

  private handleContextLost = (event: Event) => {
    event.preventDefault()
    this.callbacks.onFail()
  }

  private handleVisibility = () => this.schedule()

  private schedule() {
    cancelAnimationFrame(this.raf)
    if (this.disposed || !this.visible || document.hidden) {
      this.lastTime = 0
      return
    }
    this.raf = requestAnimationFrame(this.tick)
  }

  private heightAt(x: number, y: number) {
    const { zone, vallee } = this.meta
    if (x > zone.xMin && x < zone.xMax && y > zone.yMin && y < zone.yMax) {
      return sample(this.zoneGrid, this.zoneSize[0], this.zoneSize[1], this.zoneBox, x, y)
    }
    return sample(this.valleyGrid, vallee.grille[0], vallee.grille[1], vallee, x, y)
  }

  private buildTerrain(snow: THREE.Texture) {
    const { zone, vallee } = this.meta
    const light = this.isLight ? { LIGHT: 1 } : {}
    const near = new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VERTEX,
      fragmentShader: TERRAIN_FRAGMENT,
      uniforms: { ...this.shared, tSnow: { value: snow }, uSnowSize: { value: new THREE.Vector2(...this.meta.neige) } },
      defines: { NEAR: 1, ...light },
    })
    const geometry = buildGridGeometry(this.zoneGrid, this.zoneSize[0], this.zoneSize[1], this.zoneBox)
    // Ombres et occlusion se calculent sur une maille de 40 m, puis s'étirent sur la grille affichée.
    const [width, height] = this.zoneSize
    const step = width > 500 ? 2 : 1
    const coarse = step > 1 ? decimate(this.zoneGrid, width, height, this.zoneBox, step) : { grid: this.zoneGrid, size: this.zoneSize, box: this.zoneBox }
    const stretch = (map: Float32Array) => {
      if (step === 1) return map
      const out = new Float32Array(width * height)
      const dx = (this.zoneBox.xMax - this.zoneBox.xMin) / (width - 1)
      const dy = (this.zoneBox.yMax - this.zoneBox.yMin) / (height - 1)
      for (let r = 0; r < height; r++) {
        for (let c = 0; c < width; c++) {
          out[r * width + c] = sample(map, coarse.size[0], coarse.size[1], coarse.box, this.zoneBox.xMin + c * dx, this.zoneBox.yMax - r * dy)
        }
      }
      return out
    }
    this.zoneHorizon = stretch(this.horizonMap(coarse.grid, coarse.size[0], coarse.size[1], coarse.box, 1.15))
    geometry.setAttribute('aHorizon', new THREE.BufferAttribute(this.zoneHorizon, 1))
    geometry.setAttribute('aOcc', new THREE.BufferAttribute(stretch(this.occlusionMap(coarse.grid, coarse.size[0], coarse.size[1], coarse.box, 70)), 1))
    geometry.setAttribute('aWarm', new THREE.BufferAttribute(this.warmMap(width, height), 1))
    const main = new THREE.Mesh(geometry, near)
    main.frustumCulled = false
    this.scene.add(main)

    const far = new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VERTEX,
      fragmentShader: TERRAIN_FRAGMENT,
      uniforms: this.shared,
      defines: light,
    })
    const margin = 300
    const ringGeometry = buildGridGeometry(this.valleyGrid, vallee.grille[0], vallee.grille[1], vallee, {
      lower: 25,
      hole: {
        xMin: zone.xMin + margin,
        xMax: zone.xMax - margin,
        yMin: zone.yMin + margin,
        yMax: zone.yMax - margin,
      },
    })
    ringGeometry.setAttribute('aHorizon', new THREE.BufferAttribute(this.horizonMap(this.valleyGrid, vallee.grille[0], vallee.grille[1], vallee, 1.3), 1))
    ringGeometry.setAttribute('aOcc', new THREE.BufferAttribute(this.occlusionMap(this.valleyGrid, vallee.grille[0], vallee.grille[1], vallee, 180), 1))
    const ring = new THREE.Mesh(ringGeometry, far)
    ring.frustumCulled = false
    this.scene.add(ring)
  }

  /** Pour chaque point, la pente du relief vu vers le soleil : il est éclairé dès que le soleil passe au-dessus. */
  private horizonMap(grid: Float32Array, width: number, height: number, box: Box, growth: number) {
    const az = THREE.MathUtils.degToRad(SUN_AZIMUTH)
    const east = Math.sin(az)
    const north = Math.cos(az)
    const dx = (box.xMax - box.xMin) / (width - 1)
    const dy = (box.yMax - box.yMin) / (height - 1)
    const out = new Float32Array(width * height)
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const k = r * width + c
        const x = box.xMin + c * dx
        const y = box.yMax - r * dy
        let best = -1
        for (let d = 80; d < 30000; d *= growth) {
          const slope = ((this.heightAt(x + east * d, y + north * d) - grid[k]) * EXAG) / d
          if (slope > best) best = slope
        }
        out[k] = best
      }
    }
    return out
  }

  /** Lueur des refuges sur le terrain qui les entoure. */
  private warmMap(width: number, height: number) {
    const box = this.zoneBox
    const dx = (box.xMax - box.xMin) / (width - 1)
    const dy = (box.yMax - box.yMin) / (height - 1)
    const out = new Float32Array(width * height)
    const radius = 260
    for (const [x, y] of this.huts) {
      const c0 = Math.max(0, Math.floor((x - radius - box.xMin) / dx))
      const c1 = Math.min(width - 1, Math.ceil((x + radius - box.xMin) / dx))
      const r0 = Math.max(0, Math.floor((box.yMax - y - radius) / dy))
      const r1 = Math.min(height - 1, Math.ceil((box.yMax - y + radius) / dy))
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const d = Math.hypot(box.xMin + c * dx - x, box.yMax - r * dy - y)
          out[r * width + c] += Math.exp(-((d / 105) ** 2))
        }
      }
    }
    return out
  }

  /** Part de ciel visible depuis chaque point : les creux et les pieds de paroi s'assombrissent. */
  private occlusionMap(grid: Float32Array, width: number, height: number, box: Box, reach: number) {
    const dx = (box.xMax - box.xMin) / (width - 1)
    const dy = (box.yMax - box.yMin) / (height - 1)
    const out = new Float32Array(width * height)
    const directions = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)])
    const distances = [1, 2.2, 4.5, 9, 18].map((factor) => factor * reach)
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const k = r * width + c
        const x = box.xMin + c * dx
        const y = box.yMax - r * dy
        let open = 0
        for (const [east, north] of directions) {
          let slope = 0
          for (const d of distances) slope = Math.max(slope, ((this.heightAt(x + east * d, y + north * d) - grid[k]) * EXAG) / d)
          open += 1 - slope / Math.sqrt(1 + slope * slope)
        }
        out[k] = open / 8
      }
    }
    return out
  }

  private buildSky() {
    const material = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }
      `,
      fragmentShader: SKY_FRAGMENT,
      uniforms: this.shared,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
    })
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), material)
    mesh.renderOrder = -1
    mesh.frustumCulled = false
    this.scene.add(mesh)
    return mesh
  }

  private routeWorldPoints() {
    return this.meta.voie.map(([x, y]) => world(x, y, this.heightAt(x, y) + 28))
  }

  private buildRoute() {
    const points = this.routeWorldPoints()
    const n = points.length
    const position = new Float32Array(n * 6)
    const prev = new Float32Array(n * 6)
    const next = new Float32Array(n * 6)
    const side = new Float32Array(n * 2)
    const along = new Float32Array(n * 2)
    const index: number[] = []
    points.forEach((point, i) => {
      const before = points[Math.max(0, i - 1)]
      const after = points[Math.min(n - 1, i + 1)]
      for (let s = 0; s < 2; s++) {
        const k = i * 2 + s
        position.set([point.x, point.y, point.z], k * 3)
        prev.set([before.x, before.y, before.z], k * 3)
        next.set([after.x, after.y, after.z], k * 3)
        side[k] = s ? 1 : -1
        along[k] = i / (n - 1)
      }
      if (i < n - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    })
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geometry.setAttribute('aPrev', new THREE.BufferAttribute(prev, 3))
    geometry.setAttribute('aNext', new THREE.BufferAttribute(next, 3))
    geometry.setAttribute('aSide', new THREE.BufferAttribute(side, 1))
    geometry.setAttribute('aT', new THREE.BufferAttribute(along, 1))
    geometry.setIndex(index)
    const uniforms: Record<string, THREE.IUniform> = {
      uHead: { value: 0 },
      uLengthKm: { value: ((n - 1) * 40) / 1000 },
      uWidth: { value: 0.003 },
      uAspect: { value: 1 },
      uDawn: this.shared.uDawn,
      uRouteColor: { value: new THREE.Color('#19f7e0') },
      uOpacity: { value: 0.95 },
    }
    const material = new THREE.ShaderMaterial({
      vertexShader: RIBBON_VERTEX,
      fragmentShader: ROUTE_FRAGMENT,
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.renderOrder = 2
    this.scene.add(mesh)

    return uniforms
  }

  private buildHead() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3))
    const material = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        uniform float uTime, uPixelRatio;
        void main() {
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
          gl_PointSize = (30. + 6. * sin(uTime * 2.4)) * uPixelRatio;
        }
      `,
      fragmentShader: /* glsl */ `
        void main() {
          float d = length(gl_PointCoord - .5) * 2.;
          float core = smoothstep(.22, .12, d);
          float ring = smoothstep(.1, .0, abs(d - .62)) * .65;
          float halo = pow(max(1. - d, 0.), 2.) * .45;
          float a = max(max(core, ring), halo);
          if (a < .01) discard;
          gl_FragColor = vec4(mix(vec3(.45, 1., .95), vec3(1.), core), a);
          #include <colorspace_fragment>
        }
      `,
      uniforms: { uTime: this.shared.uTime, uPixelRatio: { value: this.pixelRatio } },
      transparent: true,
      depthWrite: false,
      depthTest: true,
    })
    const points = new THREE.Points(geometry, material)
    points.frustumCulled = false
    points.renderOrder = 3
    this.scene.add(points)
    return points
  }

  /** La cordée : trois frontales qui suivent la tête du tracé, et deviennent trois vestes de couleur au lever du jour. */
  private buildTeam() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
    geometry.setAttribute('aJacket', new THREE.BufferAttribute(new Float32Array([0.95, 0.24, 0.2, 1, 0.78, 0.16, 0.2, 0.5, 0.95]), 3))
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array([0.1, 0.5, 0.8]), 1))
    const material = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        attribute vec3 aJacket;
        attribute float aSeed;
        uniform float uTime, uPixelRatio, uDawn;
        varying vec3 vJacket;
        varying float vNight;
        void main() {
          vJacket = aJacket;
          vNight = 1. - smoothstep(.38, .66, uDawn);
          vec3 p = position;
          p.y += abs(sin(uTime * 3.2 + aSeed * 9.)) * .035; // le pas du marcheur
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
          gl_PointSize = mix(7., 19. + 3. * sin(uTime * 5. + aSeed * 20.), vNight) * uPixelRatio;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vJacket;
        varying float vNight;
        void main() {
          float d = length(gl_PointCoord - .5) * 2.;
          float lamp = smoothstep(.3, .08, d) + pow(max(1. - d, 0.), 2.4) * .55;
          float dot_ = smoothstep(1., .72, d);
          float a = mix(dot_, lamp, vNight);
          if (a < .01) discard;
          vec3 jacket = mix(vec3(.02, .09, .11), vJacket, smoothstep(.95, .6, d));
          gl_FragColor = vec4(mix(jacket, vec3(1.9, 1.5, .85), vNight), a);
          #include <colorspace_fragment>
        }
      `,
      uniforms: { uTime: this.shared.uTime, uDawn: this.shared.uDawn, uPixelRatio: { value: this.pixelRatio } },
      transparent: true,
      depthWrite: false,
      depthTest: true,
    })
    const points = new THREE.Points(geometry, material)
    points.frustumCulled = false
    points.renderOrder = 3
    this.scene.add(points)
    return points
  }

  /** Des chocards tournent autour du sommet dès que le jour se lève. */
  private buildBirds() {
    const count = this.isLight ? 9 : 18
    const local: number[] = []
    const tip: number[] = []
    const bird: number[] = []
    for (let i = 0; i < count; i++) {
      const seed = [Math.random(), 3.5 + Math.random() * 10, -4 + Math.random() * 8.5, (0.1 + Math.random() * 0.12) * (Math.random() < 0.3 ? -1 : 1)]
      // Deux ailes, chacune un triangle : bord d'attaque, queue, bout d'aile.
      for (const side of [-1, 1]) {
        local.push(0, 0, 0.32, 0, 0, -0.3, side, 0, -0.12)
        tip.push(0, 0, 1)
        for (let v = 0; v < 3; v++) bird.push(...seed)
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(local, 3))
    geometry.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1))
    geometry.setAttribute('aBird', new THREE.Float32BufferAttribute(bird, 4))
    const summit = world(0, 0, 4102)
    const material = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        attribute float aTip;
        attribute vec4 aBird;
        uniform float uTime;
        uniform vec3 uFlock;
        varying float vDistance;
        void main() {
          float angle = aBird.x * 6.2832 + uTime * aBird.w;
          vec3 center = uFlock + vec3(cos(angle) * aBird.y, aBird.z + sin(uTime * .35 + aBird.x * 9.) * .8, sin(angle) * aBird.y * .8);
          vec2 forward = normalize(vec2(-sin(angle), cos(angle) * .8)) * sign(aBird.w);
          vec2 side = vec2(forward.y, -forward.x);
          // Quelques battements, puis un long plané.
          float flap = sin(uTime * 8. + aBird.x * 30.) * smoothstep(-.1, .5, sin(uTime * .6 + aBird.x * 20.));
          float size = .3;
          vec3 p = center
            + vec3(forward.x, 0., forward.y) * position.z * size
            + vec3(side.x, 0., side.y) * position.x * size
            + vec3(0., aTip * (.12 + flap * .42) * size, 0.);
          vec4 mv = viewMatrix * vec4(p, 1.);
          vDistance = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uDawn, uFog;
        uniform vec3 uHorizon;
        varying float vDistance;
        void main() {
          float fog = 1. - exp(-pow(vDistance * uFog, 2.));
          float alpha = smoothstep(.42, .66, uDawn) * (1. - fog) * .9;
          if (alpha < .01) discard;
          gl_FragColor = vec4(mix(vec3(.012, .018, .028), uHorizon, fog), alpha);
          #include <colorspace_fragment>
        }
      `,
      uniforms: { uTime: this.shared.uTime, uDawn: this.shared.uDawn, uFog: this.shared.uFog, uHorizon: this.shared.uHorizon, uFlock: { value: summit } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.renderOrder = 3
    this.scene.add(mesh)
  }

  private buildFlakes() {
    const count = this.isLight ? 220 : 480
    const position = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      position[i * 3] = Math.random() * 8
      position[i * 3 + 1] = Math.random() * 6
      position[i * 3 + 2] = Math.random() * 8
      seed[i] = Math.random()
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    const material = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime, uPixelRatio;
        uniform vec3 uWind;
        varying float vA;
        void main() {
          vec3 box = vec3(8., 6., 8.);
          vec3 drift = vec3(.16 + aSeed * .14, -.42 - aSeed * .36, .08) * uTime + uWind * (.6 + aSeed * .8);
          drift.x += sin(uTime * .7 + aSeed * 40.) * .22;
          vec3 local = mod(position + drift - cameraPosition, box) - box * .5;
          vec4 mv = viewMatrix * vec4(cameraPosition + local, 1.);
          float dist = max(-mv.z, .05);
          vA = smoothstep(4.4, 2.6, length(local)) * smoothstep(.55, 1.05, dist);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((1.6 + aSeed * 2.4) * uPixelRatio * 5.2 / dist, 1.5 * uPixelRatio, 9. * uPixelRatio);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - .5) * 2.;
          float a = smoothstep(1., .35, d) * vA * .82;
          if (a < .01) discard;
          gl_FragColor = vec4(vec3(.92), a);
          #include <colorspace_fragment>
        }
      `,
      uniforms: { uTime: this.shared.uTime, uPixelRatio: { value: this.pixelRatio }, uWind: { value: this.wind } },
      transparent: true,
      depthWrite: false,
    })
    const points = new THREE.Points(geometry, material)
    points.frustumCulled = false
    points.renderOrder = 4
    this.scene.add(points)
    return points
  }

  /** Progression dans les chapitres, avec un léger arrêt sur chacun pour laisser lire le texte. */
  private eased(p: number) {
    const count = KEYS.length - 1
    const scaled = p * count
    const index = Math.min(Math.floor(scaled), count - 1)
    const local = scaled - index
    const held = lerp(local, smooth(local, 0, 1), 0.72)
    return { index, local: held, value: (index + held) / count }
  }

  private routeAt(t: number) {
    const { voie } = this.meta
    const f = t * (voie.length - 1)
    const i = Math.min(Math.floor(f), voie.length - 2)
    const u = f - i
    return {
      x: lerp(voie[i][0], voie[i + 1][0], u),
      y: lerp(voie[i][1], voie[i + 1][1], u),
      alt: lerp(voie[i][2], voie[i + 1][2], u),
    }
  }

  private isOccluded(from: THREE.Vector3, to: THREE.Vector3) {
    const steps = 22
    for (let i = 2; i < steps - 1; i++) {
      const k = i / steps
      const x = lerp(from.x, to.x, k) * U
      const y = -lerp(from.z, to.z, k) * U
      const rayAlt = (lerp(from.y, to.y, k) * U) / EXAG
      if (this.heightAt(x, y) > rayAlt + 12) return true
    }
    return false
  }

  private tick = () => {
    const now = performance.now()
    const dt = this.lastTime ? Math.min((now - this.lastTime) / 1000, 0.1) : 1 / 60
    this.lastTime = now
    this.update(dt)
    if (this.composer) this.composer.render(dt)
    else this.renderer.render(this.scene, this.camera)
    this.adapt(dt)
    this.schedule()
  }

  private update(dt: number) {
    this.progress += (this.target - this.progress) * (1 - Math.exp(-dt * 5.5))
    this.pointer.lerp(this.pointerTarget, 1 - Math.exp(-dt * 3))
    const { index, local, value } = this.eased(this.progress)

    const position = this.posCurve.getPoint(value)
    const look = this.lookCurve.getPoint(value)
    const floor = (this.heightAt(position.x * U, -position.z * U) + CLEARANCE) * (EXAG / U)
    if (position.y < floor) position.y = floor

    // Glisser fait tourner la caméra autour de ce qu'elle regarde ; elle revient seule en place.
    this.orbit += (this.orbitTarget - this.orbit) * (1 - Math.exp(-dt * (this.dragging ? 9 : 2.4)))
    if (Math.abs(this.orbit) > 0.0005) {
      position.sub(look).applyAxisAngle(this.camera.up, this.orbit).add(look)
      const ground = (this.heightAt(position.x * U, -position.z * U) + CLEARANCE) * (EXAG / U)
      if (position.y < ground) position.y = ground
    }

    // Le défilement lève le vent : la neige file et le champ s'ouvre un peu.
    const speed = Math.abs(this.progress - this.lastProgress) / Math.max(dt, 1e-3)
    const direction = Math.sign(this.progress - this.lastProgress)
    this.lastProgress = this.progress
    this.gust += (Math.min(speed * 9, 1) - this.gust) * (1 - Math.exp(-dt * 4))
    const fov = this.baseFov + this.gust * 3.2
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov = fov
      this.camera.updateProjectionMatrix()
    }

    // L'écran survolé attire la caméra le long du regard qui le vise : il ne bouge pas sous la souris.
    const pull = this.panels?.pull()
    if (pull) {
      const toward = pull.center.clone().sub(position).multiplyScalar(0.16 * pull.level)
      position.add(toward)
      look.add(toward)
    }
    // Le faisceau d'un service tire un peu le regard vers le lieu qu'il désigne.
    this.beacon.update(dt)
    if (this.beacon.level > 0.002) look.lerp(this.beacon.base, 0.14 * this.beacon.level)

    const right = new THREE.Vector3().subVectors(look, position).cross(this.camera.up).normalize()
    position.addScaledVector(right, this.pointer.x * 0.7)
    position.y -= this.pointer.y * 0.3

    // Le regard peut se tourner vers une ville survolée.
    this.focusLevel += ((this.focusAzimuth === null ? 0 : 1) - this.focusLevel) * (1 - Math.exp(-dt * 2.6))
    if (this.focusLevel > 0.001) {
      const az = THREE.MathUtils.degToRad(this.lastFocus)
      const reach = look.distanceTo(position)
      const target = new THREE.Vector3(position.x + Math.sin(az) * reach, look.y, position.z - Math.cos(az) * reach)
      look.lerp(target, this.focusLevel)
    }

    this.camera.position.copy(position)
    this.camera.lookAt(look)
    this.camera.updateMatrixWorld()
    this.wind.addScaledVector(this.camera.getWorldDirection(new THREE.Vector3()), -direction * this.gust * 16 * dt)
    if (this.finish) this.finish.uniforms.uTime.value = this.shared.uTime.value

    const dawn = smooth(this.progress, 0.02, 0.98)
    const s = this.shared
    s.uDawn.value = dawn
    if (this.bloom) this.bloom.strength = lerp(0.34, 0.12, dawn)
    s.uTime.value += dt
    atDawn(SKY.zenith, dawn, s.uZenith.value as THREE.Color)
    atDawn(SKY.horizon, dawn, s.uHorizon.value as THREE.Color)
    atDawn(SKY.horizonSun, dawn, s.uHorizonSun.value as THREE.Color)
    const belt = atDawn(SKY.belt, dawn, new THREE.Color())
    ;(s.uBelt.value as THREE.Vector4).set(belt.r, belt.g, belt.b, beltAlpha(dawn))
    atDawn(SKY.sun, dawn, s.uSunColor.value as THREE.Color).multiplyScalar(1.12)
    // Le soleil monte le long du parcours ; le relief décide de ce qu'il atteint.
    const elevation = THREE.MathUtils.degToRad(lerp(SUN_START, SUN_END, dawn))
    const azimuth = THREE.MathUtils.degToRad(SUN_AZIMUTH)
    ;(s.uSun.value as THREE.Vector3).set(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), -Math.cos(azimuth) * Math.cos(elevation))
    s.uSunTan.value = Math.tan(elevation)
    this.skyMesh.position.copy(position)

    const routeT = lerp(ROUTE_STOPS[index], ROUTE_STOPS[index + 1], local)
    this.routeUniforms.uHead.value = routeT
    const head = this.routeAt(routeT)
    const headWorld = world(head.x, head.y, this.heightAt(head.x, head.y) + 30)
    const attr = this.headPoint.geometry.getAttribute('position') as THREE.BufferAttribute
    attr.setXYZ(0, headWorld.x, headWorld.y, headWorld.z)
    attr.needsUpdate = true
    const team = this.team.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < 3; i++) {
      const member = this.routeAt(Math.max(0, routeT - (i + 1) * this.teamGap))
      const at = world(member.x, member.y, this.heightAt(member.x, member.y) + 22)
      team.setXYZ(i, at.x, at.y, at.z)
    }
    team.needsUpdate = true

    this.frame++
    if (this.frame % 3 === 0 || !this.labelsCache.length) this.updateLabels(position)
    this.projectLabels()
    this.updateLogo(dt)
    this.updateInteraction(dt)
    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight
    // Les écrans sont là pendant le chapitre des réalisations, le quatrième.
    const showing = smooth(this.progress, 0.5, 0.57) * (1 - smooth(this.progress, 0.66, 0.72))
    this.panels?.update(dt, this.camera, showing, this.pointer, s.uTime.value as number, width, height)
    this.flag.update(dt, this.progress)
    const foot = this.beacon.base.clone().project(this.camera)
    this.beaconView.x = (foot.x * 0.5 + 0.5) * width
    this.beaconView.y = (-foot.y * 0.5 + 0.5) * height
    this.beaconView.visible = this.beacon.level > 0.3 && foot.z < 1
    const heading = THREE.MathUtils.radToDeg(Math.atan2(look.x - position.x, position.z - look.z))
    this.callbacks.onFrame({
      altitude: head.alt,
      labels: this.labelsCache,
      heading,
      chapter: Math.round(this.progress * (KEYS.length - 1)),
      overLogo: this.overLogo,
      panels: this.panels?.views ?? [],
      beacon: this.beaconView,
    })
  }

  private updateInteraction(dt: number) {
    const s = this.shared
    let target = 0
    if (this.peakFocus !== null) {
      ;(s.uCursor.value as THREE.Vector3).copy(this.peakPositions[this.peakFocus])
      target = 1
    } else if (this.cursorActive) {
      const ground = this.pointOnTerrain()
      if (ground) {
        ;(s.uCursor.value as THREE.Vector3).copy(ground)
        target = 1
      }
    }
    this.cursorLevel += (target - this.cursorLevel) * (1 - Math.exp(-dt * 8))
    s.uCursorOn.value = this.overLogo ? 0 : this.cursorLevel

    if (this.rippleStrength > 0) {
      this.rippleRadius += dt * 34
      this.rippleStrength = Math.max(0, 1 - this.rippleRadius / 90)
      const ripple = s.uRipple.value as THREE.Vector4
      ripple.z = this.rippleRadius
      ripple.w = this.rippleStrength
    }

    // L'arrivée au sommet déclenche une onde, une seule fois par ascension.
    if (this.progress > 0.985 && !this.arrived) {
      this.arrived = true
      this.startRipple(0, 0)
      this.flag.celebrate()
    } else if (this.progress < 0.9) {
      this.arrived = false
    }
  }

  private updateLabels(cameraPosition: THREE.Vector3) {
    this.labelsCache = this.peakPositions.map((point, index) => {
      const previous = this.labelsCache[index]
      const hidden = point.distanceTo(cameraPosition) > 150 || this.isOccluded(cameraPosition, point)
      return { index, x: previous?.x ?? 0, y: previous?.y ?? 0, visible: !hidden }
    })
  }

  private projectLabels() {
    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight
    const v = new THREE.Vector3()
    const placed: PeakLabel[] = []
    this.camera.updateMatrixWorld()
    const zone = this.textZone
    const logoAt = this.logo?.visible ? this.logo.position.clone().project(this.camera) : null
    for (const label of this.labelsCache) {
      v.copy(this.peakPositions[label.index]).project(this.camera)
      label.x = (v.x * 0.5 + 0.5) * width
      label.y = (-v.y * 0.5 + 0.5) * height
      if (v.z > 1 || Math.abs(v.y) > 0.9 || label.x > width - 170 || label.x < 70) label.visible = false
      // À l'arrivée, le fanion prend la place de l'étiquette du sommet.
      if (label.index === 0 && this.progress > 0.94) label.visible = false
      // Pas d'étiquette sous le texte du chapitre.
      // L'étiquette s'élève au-dessus de son pied : environ 45 px de haut, 75 px de chaque côté.
      if (zone && label.x > zone.left - 75 && label.x < zone.right + 75 && label.y > zone.top && label.y - 45 < zone.bottom) label.visible = false
      // Ni sous le logo du départ.
      if (logoAt) {
        const logoX = (logoAt.x * 0.5 + 0.5) * width
        const logoY = (-logoAt.y * 0.5 + 0.5) * height
        if (Math.abs(label.x - logoX) < height * 0.19 + 75 && label.y > logoY - height * 0.17 && label.y - 45 < logoY + height * 0.17) label.visible = false
      }
      if (this.peakPositions[label.index].distanceTo(this.camera.position) < 5) label.visible = false
      // Sur téléphone, le logo occupe le haut de l'image au départ, et la barre de navigation le bord supérieur.
      if (width < 768 && (this.logo?.visible || label.y < 120)) label.visible = false
      // Les sommets sont classés par importance : le premier arrivé garde sa place.
      if (label.visible) {
        const crowded = placed.some((other) => Math.abs(other.x - label.x) < 150 && Math.abs(other.y - label.y) < 26)
        if (crowded) label.visible = false
        else placed.push(label)
      }
    }
  }

  /** Baisse la résolution si l'appareil ne suit pas. */
  private adapt(dt: number) {
    this.frameCount++
    // Les premières images comptent la préparation des textures : elles ne disent rien de l'appareil.
    if (this.frameCount <= WARMUP_FRAMES) return
    this.frameTimes += dt
    if (this.frameCount < WARMUP_FRAMES + 60) return
    const average = this.frameTimes / 60
    this.frameTimes = 0
    this.frameCount = WARMUP_FRAMES
    if (average > 0.036 && this.composer) {
      // Les effets partent avant la définition : l'image reste nette.
      this.composer.dispose()
      this.composer = null
      return
    }
    if (average > 0.036 && this.pixelRatio > this.minPixelRatio) {
      this.pixelRatio = Math.max(this.minPixelRatio, this.pixelRatio - 0.25)
      this.renderer.setPixelRatio(this.pixelRatio)
      this.resize()
    }
  }
}
