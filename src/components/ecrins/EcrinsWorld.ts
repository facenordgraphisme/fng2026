import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { NATURAL_GLSL, RIBBON_VERTEX, SKY_GLSL } from './ecrinsShaders'

// Ce qui se pose sur le relief, d'après OpenStreetMap (scripts/terrain/build_monde.py).
// Tout est volontairement plus grand que nature : à plusieurs kilomètres, un vrai mélèze ferait moins d'un pixel.

export interface WorldData {
  arbres: number[]
  rochers: number[]
  seracs: number[]
  lacs: { alt: number; o: number[] }[]
  routes: number[][]
  sentiers: number[][]
  ruisseaux: number[][]
  /** x, y, largeur, profondeur, angle (degrés), refuge (0 ou 1), à la suite */
  batiments: number[]
}

export interface WorldContext {
  data: WorldData
  shared: Record<string, THREE.IUniform>
  isLight: boolean
  /** Tangente de l'horizon vers le soleil, en un point */
  horizonAt: (x: number, y: number) => number
  heightAt: (x: number, y: number) => number
  toWorld: (x: number, y: number, alt: number) => THREE.Vector3
}

interface Box { xMin: number; xMax: number; yMin: number; yMax: number }

const PROP_VERTEX = /* glsl */ `
  attribute float aTint;
  #ifdef KIND_CHALET
    attribute vec3 aColor;
    attribute float aEmit;
    varying vec3 vColor;
    varying float vEmit;
  #endif
  attribute float aHorizon;
  varying float vHorizon;
  uniform float uTime;
  varying vec3 vWorld;
  varying vec3 vN;
  varying float vTint;
  void main() {
    vec3 local = position;
    #ifdef KIND_CHALET
      // Le fanion (repéré par une émission négative) claque au vent, tenu par sa hampe.
      if (aEmit < -.5) {
        float free = clamp((position.x - FLAG_POLE) / FLAG_LENGTH, 0., 1.);
        local.z += sin(position.x * 26. - uTime * 7. + instanceMatrix[3].x) * .028 * free;
        local.y += cos(position.x * 19. - uTime * 5.) * .01 * free - free * free * .02;
      }
    #endif
    vec4 world = instanceMatrix * vec4(local, 1.);
    vWorld = world.xyz;
    vN = normalize(mat3(instanceMatrix) * normal);
    vTint = aTint;
    #ifdef KIND_CHALET
      vColor = aColor;
      vEmit = aEmit;
    #endif
    vHorizon = aHorizon;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const PROP_FRAGMENT = /* glsl */ `
  uniform float uDawn, uFog, uExag;
  varying vec3 vWorld;
  varying vec3 vN;
  varying float vTint;
  #ifdef KIND_CHALET
    varying vec3 vColor;
    varying float vEmit;
  #endif
  varying float vHorizon;
  ${SKY_GLSL}
  ${NATURAL_GLSL}

  vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }

  void main() {
    vec3 n = normalize(vN);
    float alt = vWorld.y * 100. / uExag;
    #if defined(KIND_TREE)
      vec3 albedo = srgb(vec3(.05, .3, .24)) * (.8 + .4 * vTint);
    #elif defined(KIND_ROCK)
      vec3 albedo = srgb(vec3(.4, .43, .46)) * (.84 + .32 * vTint);
    #elif defined(KIND_SERAC)
      vec3 albedo = srgb(vec3(.76, .95, .97));
    #elif defined(KIND_CHALET)
      vec3 albedo = vColor;
    #else
      vec3 albedo = n.y > .35 ? srgb(vec3(.1, .3, .33)) : srgb(vec3(.9, .9, .86));
    #endif
    vec3 color = naturalLight(albedo, n, vHorizon, uDawn);

    #ifdef KIND_CHALET
      // Les fenêtres sont allumées la nuit et s'éteignent quand le jour se lève.
      color += vec3(1., .66, .26) * max(vEmit, 0.) * 1.9 * (1. - smoothstep(.42, .72, uDawn));
    #endif

    vec3 toCamera = vWorld - cameraPosition;
    float cameraDistance = length(toCamera);
    vec3 air = skyColor(toCamera / max(cameraDistance, 1e-4));
    color = mix(color, air, smoothstep(2300., 1450., alt) * .35);
    color = mix(color, air, 1. - exp(-pow(cameraDistance * uFog, 2.)));
    gl_FragColor = vec4(color, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const WATER_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vWorld = position;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
  }
`

const WATER_FRAGMENT = /* glsl */ `
  uniform float uDawn, uFog, uTime;
  varying vec3 vWorld;
  ${SKY_GLSL}
  vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }
  void main() {
    vec3 toCamera = vWorld - cameraPosition;
    float cameraDistance = length(toCamera);
    vec3 view = toCamera / max(cameraDistance, 1e-4);
    float fresnel = pow(1. - max(-view.y, 0.), 3.);
    vec3 deep = mix(srgb(vec3(0., .42, .5)), srgb(vec3(0., .86, .82)), uDawn);
    vec3 color = mix(deep, skyColor(reflect(view, vec3(0., 1., 0.))), .2 + .65 * fresnel);
    float glint = sin(vWorld.x * 14. + uTime * .9) * sin(vWorld.z * 11. - uTime * .7);
    color += vec3(.6, 1., .95) * smoothstep(.86, 1., glint) * .3;
    color = mix(color, skyColor(view), 1. - exp(-pow(cameraDistance * uFog, 2.)));
    gl_FragColor = vec4(color, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const LINE_FRAGMENT = /* glsl */ `
  uniform vec3 uLineColor;
  uniform float uAlpha;
  varying float vSide, vDepth;
  void main() {
    // Les lignes s'effacent au loin : un réseau trop serré ne ferait que du bruit.
    float alpha = (1. - smoothstep(.55, 1., abs(vSide))) * uAlpha * (1. - smoothstep(45., 130., vDepth));
    if (alpha < .01) discard;
    gl_FragColor = vec4(uLineColor, alpha);
    #include <colorspace_fragment>
  }
`

const random = (x: number, y: number, salt: number) => {
  const v = Math.sin(x * 12.9898 + y * 78.233 + salt * 37.719) * 43758.5453
  return v - Math.floor(v)
}

function faceted(geometry: THREE.BufferGeometry) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  flat.deleteAttribute('uv')
  flat.computeVertexNormals()
  return flat
}

function treeGeometry() {
  const lower = new THREE.ConeGeometry(0.34, 0.68, 5, 1, true).translate(0, 0.34, 0)
  const upper = new THREE.ConeGeometry(0.24, 0.62, 5, 1, true).translate(0, 0.78, 0)
  return mergeGeometries([faceted(lower), faceted(upper)])
}

/** Déplace chaque sommet d'un polyèdre, de la même façon sur toutes les faces qui le partagent. */
function jittered(geometry: THREE.BufferGeometry, amount: number) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  const position = flat.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < position.count; i++) {
    const x = Math.round(position.getX(i) * 1000)
    const y = Math.round(position.getY(i) * 1000)
    const z = Math.round(position.getZ(i) * 1000)
    position.setXYZ(
      i,
      position.getX(i) * (1 + (random(x, y + z, 1) - 0.5) * amount),
      position.getY(i) * (1 + (random(y, z + x, 2) - 0.5) * amount),
      position.getZ(i) * (1 + (random(z, x + y, 3) - 0.5) * amount),
    )
  }
  return faceted(flat)
}

function houseGeometry() {
  const walls = new THREE.BoxGeometry(1, 0.62, 1).translate(0, 0.31, 0)
  const roof = new THREE.ConeGeometry(Math.SQRT1_2, 0.55, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.895, 0)
  return mergeGeometries([faceted(walls), faceted(roof)])
}

const FLAG_POLE = 0.69
const FLAG_LENGTH = 0.3

/**
 * Le refuge : terrasse de pierre, soubassement, étage en bois, toit de lauzes sous la neige, appentis,
 * auvent, balcon, cheminée et fanion. Ses fenêtres s'allument la nuit, pas toutes : certains dorment déjà.
 */
export function chaletGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const add = (geometry: THREE.BufferGeometry, hex: string, emit = 0) => {
    const flat = faceted(geometry)
    const count = flat.getAttribute('position').count
    const color = new THREE.Color(hex)
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3)
    flat.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
    flat.setAttribute('aEmit', new THREE.BufferAttribute(new Float32Array(count).fill(emit), 1))
    parts.push(flat)
  }
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: string, emit = 0) =>
    add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, emit)

  const STONE = '#8d979c'
  const WOOD = '#9c6239'
  const WOOD_DARK = '#583622'
  const SLATE = '#37424a'
  const SNOW = '#f3f8fb'
  const FRAME = '#efe7d6'
  const GLASS = '#1c3842'
  const SHUTTER = '#12707a'
  const METAL = '#cfd9dd'

  // La terrasse déborde largement et s'enfonce dans la pente : le refuge est posé, pas planté.
  // Un éperon rocheux qui s'élargit vers le bas, de la couleur de la roche alentour.
  add(jittered(new THREE.CylinderGeometry(0.86, 1.3, 1.1, 7), 0.14).scale(1, 1, 0.74).translate(0.06, -0.61, 0.08), '#7b848b')
  box(1.2, 0.05, 0.035, 0.06, -0.035, 0.6, STONE)

  box(1, 0.7, 0.64, 0, -0.13, 0, STONE)
  // Chaînages d'angle plus clairs, comme sur les vieux refuges.
  for (const x of [-0.5, 0.5]) for (const z of [-0.32, 0.32]) box(0.05, 0.3, 0.05, x, 0.07, z, '#a7b0b4')
  box(0.97, 0.4, 0.61, 0, 0.42, 0, WOOD)
  for (const y of [0.3, 0.4, 0.5, 0.6]) box(0.976, 0.007, 0.616, 0, y, 0, WOOD_DARK)

  // Pignons en bois, fermés par un prisme.
  const gable = new THREE.BufferGeometry()
  const [L, W, H] = [0.97, 0.61, 0.26]
  const c = {
    a: [-L / 2, 0, -W / 2], b: [L / 2, 0, -W / 2], d: [L / 2, 0, W / 2], e: [-L / 2, 0, W / 2], f: [-L / 2, H, 0], g: [L / 2, H, 0],
  }
  gable.setAttribute('position', new THREE.Float32BufferAttribute(
    [c.a, c.f, c.g, c.a, c.g, c.b, c.e, c.d, c.g, c.e, c.g, c.f, c.a, c.e, c.f, c.b, c.g, c.d].flat(), 3))
  add(gable.translate(0, 0.62, 0), WOOD)

  // Toit à deux pans très débordants ; la neige s'y entasse en deux couches et arrondit le faîte.
  const angle = Math.atan2(0.34, 0.43)
  const panel = (length: number, thickness: number, width: number, side: number, lift: number, hex: string, x = 0, slide = 0) =>
    add(
      new THREE.BoxGeometry(length, thickness, width)
        .rotateX(side * angle)
        .translate(x, 0.77 + lift * Math.cos(angle) - slide * Math.sin(angle), side * (0.215 - lift * Math.sin(angle) * 0.1 + slide * Math.cos(angle))),
      hex,
    )
  for (const side of [1, -1]) {
    panel(1.26, 0.04, 0.6, side, 0, SLATE)
    panel(1.2, 0.06, 0.54, side, 0.048, SNOW)
    panel(0.98, 0.05, 0.34, side, 0.1, SNOW, 0, -0.06)
    // Chevrons apparents sous le débord.
    for (const x of [-0.6, 0.6]) panel(0.03, 0.03, 0.6, side, -0.03, WOOD_DARK, x)
  }
  box(1.22, 0.07, 0.11, 0, 0.965, 0, SNOW)
  // Panneau solaire sur le pan sud, dégagé de sa neige.
  panel(0.3, 0.014, 0.2, 1, 0.085, '#14304a', -0.28, 0.07)

  // Cheminée de pierre, coiffée et enneigée.
  box(0.12, 0.4, 0.12, 0.26, 0.99, 0.12, STONE)
  box(0.17, 0.03, 0.17, 0.26, 1.2, 0.12, SLATE)
  box(0.14, 0.03, 0.14, 0.26, 1.23, 0.12, SNOW)

  // Appentis adossé au pignon ouest : le local d'hiver.
  box(0.32, 0.4, 0.46, -0.65, 0.03, -0.05, STONE)
  add(new THREE.BoxGeometry(0.42, 0.035, 0.56).rotateZ(0.38).translate(-0.67, 0.3, -0.05), SLATE)
  add(new THREE.BoxGeometry(0.38, 0.05, 0.5).rotateZ(0.38).translate(-0.68, 0.34, -0.05), SNOW)
  box(0.012, 0.16, 0.1, -0.815, 0.02, -0.05, WOOD_DARK)

  let lit = 0
  const glow = () => [1, 0.75, 0, 1, 0.55, 1, 0, 0.9][lit++ % 8]
  const windowOnLong = (x: number, y: number, z: number, shutters = true) => {
    const sign = Math.sign(z)
    box(0.13, 0.15, 0.012, x, y, z, FRAME)
    box(0.09, 0.11, 0.014, x, y, z + sign * 0.003, GLASS, glow())
    box(0.006, 0.11, 0.016, x, y, z + sign * 0.004, FRAME)
    box(0.09, 0.006, 0.016, x, y, z + sign * 0.004, FRAME)
    if (shutters) for (const offset of [-0.09, 0.09]) box(0.05, 0.14, 0.012, x + offset, y, z + sign * 0.002, SHUTTER)
  }
  const windowOnGable = (x: number, y: number) => {
    const sign = Math.sign(x)
    box(0.012, 0.13, 0.12, x, y, 0, FRAME)
    box(0.014, 0.09, 0.08, x + sign * 0.003, y, 0, GLASS, glow())
  }
  for (const side of [1, -1]) {
    for (const x of [-0.3, 0, 0.3]) windowOnLong(x, 0.44, side * 0.31)
    for (const x of [-0.22, 0.22]) windowOnLong(x, 0.1, side * 0.325, false)
    windowOnGable(side * 0.49, 0.72)
  }
  windowOnGable(-0.49, 0.42)

  // Porte d'entrée sur le pignon est, sous son auvent, avec une lanterne qui reste allumée.
  box(0.014, 0.25, 0.16, 0.505, 0.03, 0, FRAME)
  box(0.018, 0.22, 0.13, 0.508, 0.02, 0, WOOD_DARK)
  box(0.1, 0.025, 0.26, 0.55, -0.095, 0, STONE)
  add(new THREE.BoxGeometry(0.17, 0.02, 0.3).rotateZ(-0.3).translate(0.58, 0.2, 0), SLATE)
  add(new THREE.BoxGeometry(0.15, 0.03, 0.27).rotateZ(-0.3).translate(0.585, 0.223, 0), SNOW)
  for (const z of [-0.13, 0.13]) box(0.016, 0.26, 0.016, 0.64, 0.05, z, WOOD_DARK)
  box(0.03, 0.04, 0.03, 0.535, 0.13, 0.115, '#ffd9a0', 1.6)

  // Balcon sur la grande façade.
  box(1.04, 0.02, 0.11, 0, 0.245, 0.375, WOOD_DARK)
  box(1.04, 0.012, 0.012, 0, 0.335, 0.425, WOOD)
  for (let x = -0.5; x <= 0.5001; x += 0.125) box(0.012, 0.09, 0.012, x, 0.29, 0.425, WOOD)
  for (const x of [-0.45, 0, 0.45]) box(0.02, 0.2, 0.02, x, 0.14, 0.42, WOOD_DARK)

  // Sur la terrasse : le tas de bois, une table et son banc, des skis plantés dans la neige.
  box(0.34, 0.09, 0.07, -0.28, -0.015, 0.37, WOOD_DARK)
  box(0.2, 0.012, 0.1, 0.4, 0.0, 0.46, WOOD)
  for (const x of [0.32, 0.48]) box(0.012, 0.06, 0.08, x, -0.03, 0.46, WOOD_DARK)
  box(0.012, 0.3, 0.02, -0.56, 0.09, 0.46, '#e0473a')
  box(0.012, 0.3, 0.02, -0.535, 0.09, 0.46, '#e0473a')

  // Le mât et son fanion, à l'angle de la terrasse.
  box(0.014, 0.86, 0.014, FLAG_POLE - 0.007, 0.37, 0.52, METAL)
  add(new THREE.BoxGeometry(FLAG_LENGTH, 0.16, 0.004, 8, 1, 1).translate(FLAG_POLE + FLAG_LENGTH / 2, 0.7, 0.52), '#19f7e0', -1)

  return mergeGeometries(parts)
}

function instances(
  geometry: THREE.BufferGeometry,
  defines: Record<string, number>,
  shared: Record<string, THREE.IUniform>,
  count: number,
  place: (index: number, position: THREE.Vector3, rotation: THREE.Euler, scale: THREE.Vector3) => number,
  shadow?: (position: THREE.Vector3) => number,
) {
  const material = new THREE.ShaderMaterial({ vertexShader: PROP_VERTEX, fragmentShader: PROP_FRAGMENT, uniforms: shared, defines, side: defines.KIND_CHALET ? THREE.DoubleSide : THREE.FrontSide })
  const tints = new Float32Array(count)
  const horizons = new Float32Array(count)
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const rotation = new THREE.Euler()
  const quaternion = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    tints[i] = place(i, position, rotation, scale)
    if (shadow) horizons[i] = shadow(position)
    mesh.setMatrixAt(i, matrix.compose(position, quaternion.setFromEuler(rotation), scale))
  }
  geometry.setAttribute('aTint', new THREE.InstancedBufferAttribute(tints, 1))
  if (shadow) geometry.setAttribute('aHorizon', new THREE.InstancedBufferAttribute(horizons, 1))
  mesh.frustumCulled = false
  return mesh
}

function lakes(context: WorldContext) {
  const positions: number[] = []
  for (const lake of context.data.lacs) {
    const contour: THREE.Vector2[] = []
    for (let i = 0; i < lake.o.length; i += 2) contour.push(new THREE.Vector2(lake.o[i], lake.o[i + 1]))
    for (const triangle of THREE.ShapeUtils.triangulateShape(contour, [])) {
      for (const k of triangle) {
        const p = context.toWorld(contour[k].x, contour[k].y, lake.alt)
        positions.push(p.x, p.y, p.z)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  const material = new THREE.ShaderMaterial({ vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT, uniforms: context.shared, side: THREE.DoubleSide })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  return mesh
}

/** Des rubans posés sur le relief, redécoupés pour en épouser les creux. */
function ribbons(context: WorldContext, lines: number[][], color: string, alpha: number) {
  const position: number[] = []
  const prev: number[] = []
  const next: number[] = []
  const side: number[] = []
  const index: number[] = []
  for (const line of lines) {
    const points: THREE.Vector3[] = []
    for (let i = 0; i + 3 < line.length; i += 2) {
      const steps = Math.max(1, Math.ceil(Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]) / 40))
      for (let s = 0; s < steps; s++) {
        const x = line[i] + ((line[i + 2] - line[i]) * s) / steps
        const y = line[i + 1] + ((line[i + 3] - line[i + 1]) * s) / steps
        points.push(context.toWorld(x, y, context.heightAt(x, y) + 8))
      }
    }
    const lastX = line[line.length - 2]
    const lastY = line[line.length - 1]
    points.push(context.toWorld(lastX, lastY, context.heightAt(lastX, lastY) + 8))
    const base = position.length / 3
    points.forEach((point, i) => {
      const before = points[Math.max(0, i - 1)]
      const after = points[Math.min(points.length - 1, i + 1)]
      for (const s of [-1, 1]) {
        position.push(point.x, point.y, point.z)
        prev.push(before.x, before.y, before.z)
        next.push(after.x, after.y, after.z)
        side.push(s)
      }
      const k = base + i * 2
      if (i < points.length - 1) index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    })
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('aPrev', new THREE.Float32BufferAttribute(prev, 3))
  geometry.setAttribute('aNext', new THREE.Float32BufferAttribute(next, 3))
  geometry.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1))
  geometry.setAttribute('aT', new THREE.Float32BufferAttribute(new Float32Array(side.length), 1))
  geometry.setIndex(index)
  const material = new THREE.ShaderMaterial({
    vertexShader: RIBBON_VERTEX,
    fragmentShader: LINE_FRAGMENT,
    uniforms: { uWidth: { value: 0.002 }, uAspect: { value: 1 }, uLineColor: { value: new THREE.Color(color) }, uAlpha: { value: alpha } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  return mesh
}

const HUT_SCALE = 1.6

/** La fumée des cheminées : quelques bouffées qui montent, s'élargissent et se couchent dans le vent. */
function smoke(context: WorldContext, huts: number[][]) {
  const PUFFS = 9
  const position = new Float32Array(huts.length * PUFFS * 3)
  const seed = new Float32Array(huts.length * PUFFS)
  huts.forEach(([x, y, , , angle], h) => {
    const turn = THREE.MathUtils.degToRad(angle)
    const base = context.toWorld(x, y, context.heightAt(x, y))
    // Le sommet de la cheminée, replacé dans le monde.
    const cx = (0.26 * Math.cos(turn) + 0.12 * Math.sin(turn)) * HUT_SCALE
    const cz = (-0.26 * Math.sin(turn) + 0.12 * Math.cos(turn)) * HUT_SCALE
    for (let i = 0; i < PUFFS; i++) {
      const k = h * PUFFS + i
      position.set([base.x + cx, base.y + 1.24 * HUT_SCALE, base.z + cz], k * 3)
      seed[k] = (i + random(x, y, i)) / PUFFS
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
  const uniforms = { uTime: context.shared.uTime, uDawn: context.shared.uDawn, uFog: context.shared.uFog, uHorizon: context.shared.uHorizon, uHalfHeight: { value: 450 } }
  const material = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime, uHalfHeight;
      varying float vAge, vDistance;
      void main() {
        float age = fract(uTime * .11 + aSeed);
        vAge = age;
        vec3 p = position;
        p.y += age * 2.1;
        p.x += age * age * 1.5 + sin(age * 7. + aSeed * 40.) * .09 * age;
        p.z += age * age * .5 + cos(age * 6. + aSeed * 31.) * .09 * age;
        vec4 mv = viewMatrix * vec4(p, 1.);
        vDistance = -mv.z;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (.16 + age * .62) * projectionMatrix[1][1] * uHalfHeight / gl_Position.w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDawn, uFog;
      uniform vec3 uHorizon;
      varying float vAge, vDistance;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.;
        float a = smoothstep(1., .2, d) * smoothstep(0., .12, vAge) * (1. - vAge) * .34;
        a *= exp(-pow(vDistance * uFog, 2.));
        if (a < .01) discard;
        // Rougie par la cheminée à la base, puis couleur du ciel.
        vec3 smoke = mix(uHorizon * 1.5 + .12, vec3(.95, .93, .9), smoothstep(.2, .8, uDawn));
        smoke = mix(vec3(1., .72, .42), smoke, smoothstep(0., .25, vAge + smoothstep(.4, .7, uDawn)));
        gl_FragColor = vec4(smoke, a);
        #include <colorspace_fragment>
      }
    `,
    uniforms,
    transparent: true,
    depthWrite: false,
  })
  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 2
  return { points, uniforms }
}

function inside(x: number, y: number, polygon: number[]) {
  let crossings = false
  for (let i = 0, j = polygon.length - 2; i < polygon.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [polygon[i], polygon[i + 1], polygon[j], polygon[j + 1]]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) crossings = !crossings
  }
  return crossings
}

/** Creuse le relief sous les lacs : la grille est trop lâche pour avoir vu leur cuvette. */
export function carveLakes(grid: Float32Array, width: number, height: number, box: Box, lacs: WorldData['lacs']) {
  const dx = (box.xMax - box.xMin) / (width - 1)
  const dy = (box.yMax - box.yMin) / (height - 1)
  for (const lake of lacs) {
    let [xMin, xMax, yMin, yMax] = [Infinity, -Infinity, Infinity, -Infinity]
    for (let i = 0; i < lake.o.length; i += 2) {
      xMin = Math.min(xMin, lake.o[i])
      xMax = Math.max(xMax, lake.o[i])
      yMin = Math.min(yMin, lake.o[i + 1])
      yMax = Math.max(yMax, lake.o[i + 1])
    }
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const x = box.xMin + c * dx
        const y = box.yMax - r * dy
        if (x < xMin - dx || x > xMax + dx || y < yMin - dy || y > yMax + dy) continue
        const touches = [[0, 0], [dx / 2, 0], [-dx / 2, 0], [0, dy / 2], [0, -dy / 2]].some(([ox, oy]) => inside(x + ox, y + oy, lake.o))
        if (touches) grid[r * width + c] = Math.min(grid[r * width + c], lake.alt - 8)
      }
    }
  }
}

export function buildWorld(context: WorldContext) {
  const { data, shared, isLight, heightAt, horizonAt, toWorld } = context
  const kind = (name: string): Record<string, number> => ({ [name]: 1, ...(name === 'KIND_CHALET' ? { FLAG_POLE, FLAG_LENGTH } : {}) })
  const shadow = (position: THREE.Vector3) => horizonAt(position.x * 100, -position.z * 100)
  const group = new THREE.Group()
  const every = (list: number[], size: number, keep: number) => {
    const out: number[] = []
    for (let i = 0; i < list.length; i += size * keep) out.push(...list.slice(i, i + size))
    return out
  }

  const trees = every(data.arbres, 2, isLight ? 3 : 1)
  group.add(
    instances(treeGeometry(), kind('KIND_TREE'), shared, trees.length / 2, (i, position, rotation, scale) => {
      const [x, y] = [trees[i * 2], trees[i * 2 + 1]]
      position.copy(toWorld(x, y, heightAt(x, y) - 12))
      rotation.set(0, random(x, y, 1) * Math.PI * 2, 0)
      const size = 0.95 + random(x, y, 2) * 0.75
      scale.set(size, size * (0.9 + random(x, y, 3) * 0.4), size)
      return random(x, y, 4)
    }, shadow),
  )

  const rocks = every(data.rochers, 2, isLight ? 4 : 2)
  group.add(
    instances(jittered(new THREE.IcosahedronGeometry(1, 0), 0.5), kind('KIND_ROCK'), shared, rocks.length / 2, (i, position, rotation, scale) => {
      const [x, y] = [rocks[i * 2], rocks[i * 2 + 1]]
      const size = 0.05 + random(x, y, 4) ** 2 * 0.2
      position.copy(toWorld(x, y, heightAt(x, y) - size * 35)) // à moitié enterré
      rotation.set(random(x, y, 1) * 0.5, random(x, y, 2) * Math.PI * 2, random(x, y, 3) * 0.5)
      scale.set(size, size * (0.4 + random(x, y, 5) * 0.35), size * (0.8 + random(x, y, 6) * 0.4))
      return random(x, y, 7)
    }, shadow),
  )

  const seracs = every(data.seracs, 2, isLight ? 4 : 2)
  group.add(
    instances(jittered(new THREE.OctahedronGeometry(1, 0), 0.4), kind('KIND_SERAC'), shared, seracs.length / 2, (i, position, rotation, scale) => {
      const [x, y] = [seracs[i * 2], seracs[i * 2 + 1]]
      const size = 0.06 + random(x, y, 4) * 0.11
      position.copy(toWorld(x, y, heightAt(x, y) - size * 20))
      rotation.set(random(x, y, 1) * 0.4, random(x, y, 2) * Math.PI * 2, random(x, y, 3) * 0.4)
      scale.set(size, size * (1.3 + random(x, y, 5) * 1.1), size * (0.7 + random(x, y, 6) * 0.5))
      return random(x, y, 7)
    }, shadow),
  )

  const houses: number[][] = []
  const huts: number[][] = []
  for (let i = 0; i < data.batiments.length; i += 6) (data.batiments[i + 5] ? huts : houses).push(data.batiments.slice(i, i + 6))
  group.add(
    instances(houseGeometry(), kind('KIND_HOUSE'), shared, houses.length, (i, position, rotation, scale) => {
      const [x, y, width, depth, angle] = houses[i]
      position.copy(toWorld(x, y, heightAt(x, y) - 3))
      rotation.set(0, THREE.MathUtils.degToRad(angle), 0)
      const w = Math.max(width * 3, 26) / 100
      const d = Math.max(depth * 3, 22) / 100
      scale.set(w, Math.min(w, d) * 1.1, d)
      return 0
    }, shadow),
  )
  group.add(
    instances(chaletGeometry(), kind('KIND_CHALET'), shared, huts.length, (i, position, rotation, scale) => {
      const [x, y, , , angle] = huts[i]
      position.copy(toWorld(x, y, heightAt(x, y)))
      rotation.set(0, THREE.MathUtils.degToRad(angle), 0)
      scale.setScalar(HUT_SCALE)
      return 0
    }, shadow),
  )

  const chimneys = smoke(context, huts)
  group.add(chimneys.points)
  group.add(lakes(context))
  // Seuls les plus longs tracés restent : le réseau entier d'OpenStreetMap griffait la neige de partout.
  const longest = (list: number[][], share: number) => {
    const length = (line: number[]) => {
      let total = 0
      for (let i = 0; i + 3 < line.length; i += 2) total += Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1])
      return total
    }
    return [...list].sort((a, b) => length(b) - length(a)).slice(0, Math.ceil(list.length * share))
  }
  const lines = [
    ribbons(context, longest(data.routes, 0.4), '#e8fff4', 0.5),
    ribbons(context, longest(data.ruisseaux, 0.22), '#5ff3ee', 0.4),
    ...(isLight ? [] : [ribbons(context, longest(data.sentiers, 0.1), '#b4fae6', 0.26)]),
  ]
  group.add(...lines)
  const widths = [1.8, 1.5, 1.1]

  return {
    group,
    setResolution(pixelRatio: number, height: number, aspect: number) {
      chimneys.uniforms.uHalfHeight.value = height / 2
      lines.forEach((line, i) => {
        const uniforms = (line.material as THREE.ShaderMaterial).uniforms
        uniforms.uWidth.value = (widths[i] * pixelRatio) / height
        uniforms.uAspect.value = aspect
      })
    },
  }
}
