import * as THREE from 'three'

// Les petits objets 3D des pages : tous construits en code, dans la même matière mate à facettes
// et les trois teintes du site. Aucun fichier de modèle à charger.

export type ModelKind = 'relief' | 'mousqueton' | 'ecran' | 'sac' | 'loupe' | 'bouclier' | 'blocs' | 'boussole' | 'avion' | 'balise' | 'logo'

const INK = '#03303a'
const GLOW = '#19f7e0'
const TEAL = '#0aa39d'
const WHITE = '#ffffff'
const ICE = '#d9f5f2'

const matte = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.6, metalness: 0.05, ...extra })

const mesh = (geometry: THREE.BufferGeometry, color: string, position: [number, number, number] = [0, 0, 0], extra?: THREE.MeshStandardMaterialParameters) => {
  const object = new THREE.Mesh(geometry, matte(color, extra))
  object.position.set(...position)
  return object
}

interface Built {
  object: THREE.Object3D
  /** Mouvement propre au modèle, en plus du flottement commun */
  animate?: (time: number) => void
}

async function loadDem(url: string, width: number, height: number) {
  const response = await fetch(url)
  let buffer = await response.arrayBuffer()
  const head = new Uint8Array(buffer, 0, 2)
  if (head[0] === 0x1f && head[1] === 0x8b) buffer = await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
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

/** Une maquette de la Barre des Écrins, taillée dans le vrai relief. */
async function relief(): Promise<Built> {
  const meta = await (await fetch('/terrain/terrain.json')).json()
  const [width, height] = meta.zone.grille as [number, number]
  const grid = await loadDem('/terrain/formes.dem', width, height)
  const { xMin, xMax, yMin, yMax } = meta.zone
  const N = 56
  const half = 2900
  const size = 2.7
  const at = (i: number, j: number) => {
    const x = -half + (2 * half * i) / (N - 1) - 150
    const y = half - (2 * half * j) / (N - 1) + 250
    const c = Math.round(((x - xMin) / (xMax - xMin)) * (width - 1))
    const r = Math.round(((yMax - y) / (yMax - yMin)) * (height - 1))
    return grid[Math.min(height - 1, Math.max(0, r)) * width + Math.min(width - 1, Math.max(0, c))]
  }
  const heights: number[] = []
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) heights.push(at(i, j))
  const low = Math.min(...heights)
  const span = Math.max(...heights) - low
  const top = new THREE.PlaneGeometry(size, size, N - 1, N - 1).rotateX(-Math.PI / 2)
  const position = top.getAttribute('position')
  for (let k = 0; k < position.count; k++) position.setY(k, ((heights[k] - low) / span) * 1.35)
  const flat = top.toNonIndexed()
  flat.computeVertexNormals()
  // Neige en haut, roche turquoise à mi-pente, encre au fond des vallées.
  const colors = new Float32Array(flat.getAttribute('position').count * 3)
  const [snow, rock, deep, tint] = [new THREE.Color(WHITE), new THREE.Color(TEAL), new THREE.Color(INK), new THREE.Color()]
  const points = flat.getAttribute('position')
  const normals = flat.getAttribute('normal')
  for (let k = 0; k < points.count; k += 3) {
    const level = (points.getY(k) + points.getY(k + 1) + points.getY(k + 2)) / 3 / 1.35
    const steep = 1 - normals.getY(k)
    if (level > 0.5 && steep < 0.42) tint.copy(snow)
    else tint.lerpColors(deep, rock, Math.min(level * 1.7, 1))
    for (let v = 0; v < 3; v++) tint.toArray(colors, (k + v) * 3)
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const group = new THREE.Group()
  group.add(new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75 })))
  group.add(mesh(new THREE.BoxGeometry(size, 0.36, size), INK, [0, -0.18, 0]))
  const pin = mesh(new THREE.SphereGeometry(0.06, 12, 8), GLOW, [0.07, 1.43, -0.12], { emissive: GLOW, emissiveIntensity: 0.8 })
  group.add(pin)
  group.position.y = -0.55
  group.scale.setScalar(0.95)
  return { object: group, animate: (time) => pin.scale.setScalar(1 + Math.sin(time * 3) * 0.3) }
}

/** Un mousqueton et sa corde : on avance encordés. */
function mousqueton(): Built {
  const group = new THREE.Group()
  const clip = new THREE.Group()
  const outline: [number, number][] = [[-0.6, -0.9], [-0.62, 0], [-0.6, 0.95], [-0.35, 1.35], [0.2, 1.5], [0.75, 1.3], [0.9, 0.85], [0.7, 0], [0.42, -0.9], [0.2, -1.3], [-0.15, -1.42], [-0.48, -1.25]]
  const path = new THREE.CatmullRomCurve3(outline.map(([x, y]) => new THREE.Vector3(x, y, 0)), true)
  clip.add(mesh(new THREE.TubeGeometry(path, 96, 0.12, 10, true), GLOW, [0, 0, 0], { metalness: 0.35, roughness: 0.35 }))
  // Le doigt, côté ouverture, et sa bague de verrouillage.
  const [from, to] = [new THREE.Vector3(0.88, 0.8, 0), new THREE.Vector3(0.47, -0.72, 0)]
  const along = to.clone().sub(from)
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize())
  const gate = mesh(new THREE.CylinderGeometry(0.145, 0.145, along.length(), 10), INK, [0, 0, 0], { metalness: 0.3, roughness: 0.4 })
  gate.position.copy(from).addScaledVector(along, 0.5)
  gate.quaternion.copy(turn)
  clip.add(gate)
  const ring = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 10), WHITE)
  ring.quaternion.copy(turn)
  clip.add(ring)
  clip.rotation.set(0, -0.5, 0.22)
  group.add(clip)
  // La corde passe dans le mousqueton et repart de chaque côté.
  const rope = new THREE.CatmullRomCurve3([[-2.1, -1.5, -1.9], [-1.3, 0.1, -1.2], [-0.45, 0.95, -0.45], [0.2, 1.05, 0.05], [0.75, 0.7, 0.6], [1.15, -0.4, 1.2], [1.3, -1.7, 1.7]].map(([x, y, z]) => new THREE.Vector3(x, y, z)))
  group.add(mesh(new THREE.TubeGeometry(rope, 80, 0.115, 8, false), WHITE, [0, 0, 0], { roughness: 0.9 }))
  // Les brins de couleur de la corde.
  for (const at of [0.12, 0.2, 0.8, 0.88]) {
    const band = mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.13, 8), TEAL)
    band.position.copy(rope.getPointAt(at))
    band.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rope.getTangentAt(at))
    group.add(band)
  }
  group.position.y = -0.05
  group.scale.setScalar(0.98)
  return {
    object: group,
    animate: (time) => {
      clip.rotation.z = 0.22 + Math.sin(time * 1.3) * 0.07
      ring.position.copy(from).addScaledVector(along, 0.5 + Math.sin(time * 0.9) * 0.16)
    },
  }
}

/** Un ordinateur portable ; son écran montre une vraie réalisation quand une image est fournie. */
function ecran(image?: string): Built {
  const group = new THREE.Group()
  group.add(mesh(new THREE.BoxGeometry(2.5, 0.09, 1.6), INK, [0, -0.6, 0.35]))
  group.add(mesh(new THREE.BoxGeometry(0.9, 0.012, 0.5), TEAL, [0, -0.55, 0.75]))
  const lid = new THREE.Group()
  lid.add(mesh(new THREE.BoxGeometry(2.5, 1.6, 0.07), INK))
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.32, 1.42), new THREE.MeshBasicMaterial({ color: ICE }))
  screen.position.z = 0.04
  lid.add(screen)
  if (image) {
    new THREE.TextureLoader().load(image, (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace
      // L'image remplit l'écran, calée en haut.
      const ratio = texture.image.width / texture.image.height / (2.32 / 1.42)
      if (ratio < 1) {
        texture.repeat.set(1, ratio)
        texture.offset.set(0, 1 - ratio)
      } else {
        texture.repeat.set(1 / ratio, 1)
      }
      screen.material = new THREE.MeshBasicMaterial({ map: texture })
    })
  } else {
    for (let i = 0; i < 4; i++) lid.add(mesh(new THREE.BoxGeometry(1.5 - i * 0.28, 0.1, 0.02), i ? TEAL : INK, [-0.3 - i * 0.14 + 0.2, 0.42 - i * 0.24, 0.05]))
  }
  lid.position.set(0, 0.2, -0.42)
  lid.rotation.x = -0.2
  group.add(lid)
  const cursor = mesh(new THREE.ConeGeometry(0.13, 0.34, 4), GLOW, [0.95, 0.1, 0.35], { emissive: GLOW, emissiveIntensity: 0.35 })
  cursor.rotation.set(0.5, 0, 0.7)
  group.add(cursor)
  const chip = mesh(new THREE.BoxGeometry(0.62, 0.3, 0.06), GLOW, [-1.25, 0.75, 0.25])
  group.add(chip)
  return {
    object: group,
    animate: (time) => {
      cursor.position.x = 0.95 + Math.sin(time * 1.3) * 0.22
      cursor.position.y = 0.1 + Math.cos(time * 1.7) * 0.16
      chip.position.y = 0.75 + Math.sin(time * 1.1 + 1) * 0.1
    },
  }
}

/** Un sac de boutique et ses pièces. */
function sac(): Built {
  const group = new THREE.Group()
  group.add(mesh(new THREE.CylinderGeometry(0.95, 0.8, 1.7, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.62), GLOW, [0, -0.1, 0]))
  for (const z of [-0.2, 0.2]) {
    const handle = mesh(new THREE.TorusGeometry(0.36, 0.045, 6, 14, Math.PI), INK, [0, 0.74, z])
    group.add(handle)
  }
  group.add(mesh(new THREE.BoxGeometry(0.5, 0.5, 0.03), WHITE, [0, -0.15, 0.45]))
  const coins = [0, 1, 2].map((i) => {
    const coin = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 14).rotateX(Math.PI / 2), i === 1 ? INK : WHITE, [-1.15 + i * 1.15, 1.2, 0.2])
    group.add(coin)
    return coin
  })
  return {
    object: group,
    animate: (time) =>
      coins.forEach((coin, i) => {
        coin.position.y = 1.15 + Math.sin(time * 1.6 + i * 2) * 0.22 + (i === 1 ? 0.25 : 0)
        coin.rotation.y = time * 1.4 + i
      }),
  }
}

/** Une loupe devant des barres qui montent : le référencement. */
function loupe(): Built {
  const group = new THREE.Group()
  const bars = [0.5, 0.85, 1.25, 1.75].map((h, i) => {
    const bar = mesh(new THREE.BoxGeometry(0.36, 1, 0.36), [ICE, TEAL, GLOW, INK][i], [-0.95 + i * 0.5, 0, -0.35])
    bar.userData.h = h
    group.add(bar)
    return bar
  })
  const lens = new THREE.Group()
  lens.add(mesh(new THREE.TorusGeometry(0.62, 0.09, 8, 28), INK))
  lens.add(mesh(new THREE.CircleGeometry(0.6, 28), GLOW, [0, 0, 0], { transparent: true, opacity: 0.3, side: THREE.DoubleSide }))
  const handle = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.8, 8), INK, [0.5, -0.86, 0])
  handle.rotation.z = 0.52
  lens.add(handle)
  lens.position.set(0.45, 0.35, 0.55)
  group.add(lens)
  group.position.y = 0.1
  return {
    object: group,
    animate: (time) => {
      bars.forEach((bar, i) => {
        const h = bar.userData.h * (0.82 + 0.18 * Math.sin(time * 1.4 + i))
        bar.scale.y = h
        bar.position.y = -0.95 + h / 2
      })
      lens.position.x = 0.35 + Math.sin(time * 0.9) * 0.35
      lens.position.y = 0.3 + Math.cos(time * 0.7) * 0.18
    },
  }
}

/** Un bouclier et sa coche : la maintenance. */
function bouclier(): Built {
  const shape = new THREE.Shape()
  shape.moveTo(0, 1.15)
  shape.lineTo(0.95, 0.8)
  shape.lineTo(0.95, 0.05)
  shape.quadraticCurveTo(0.9, -0.85, 0, -1.25)
  shape.quadraticCurveTo(-0.9, -0.85, -0.95, 0.05)
  shape.lineTo(-0.95, 0.8)
  shape.closePath()
  const group = new THREE.Group()
  group.add(mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 }).translate(0, 0, -0.15), INK))
  group.add(mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).scale(0.8, 0.8, 1).translate(0, 0, 0.2), GLOW))
  const check = new THREE.Group()
  const short = mesh(new THREE.BoxGeometry(0.42, 0.13, 0.1), WHITE, [-0.26, -0.17, 0])
  short.rotation.z = -0.8
  const long = mesh(new THREE.BoxGeometry(0.85, 0.13, 0.1), WHITE, [0.14, 0.02, 0])
  long.rotation.z = 0.85
  check.add(short, long)
  check.position.z = 0.34
  group.add(check)
  const ring = mesh(new THREE.TorusGeometry(1.55, 0.02, 6, 60), TEAL)
  ring.rotation.x = 1.25
  group.add(ring)
  return { object: group, animate: (time) => { ring.rotation.z = time * 0.6; check.position.z = 0.34 + Math.sin(time * 2) * 0.03 } }
}

/** Des modules qui s'assemblent : l'application sur-mesure. */
function blocs(): Built {
  const group = new THREE.Group()
  const cubes: THREE.Mesh[] = []
  const palette = [INK, GLOW, WHITE, TEAL, ICE]
  for (let x = 0; x < 3; x++) {
    for (let z = 0; z < 3; z++) {
      const cube = mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), palette[(x * 2 + z * 3) % palette.length], [(x - 1) * 0.72, 0, (z - 1) * 0.72])
      cube.userData.phase = x * 1.7 + z * 0.9
      group.add(cube)
      cubes.push(cube)
    }
  }
  group.rotation.x = 0.35
  return {
    object: group,
    animate: (time) =>
      cubes.forEach((cube) => {
        const lift = Math.max(0, Math.sin(time * 1.1 + cube.userData.phase))
        cube.position.y = lift * 0.75
        cube.rotation.y = lift * lift * Math.PI * 0.5
      }),
  }
}

/** Une boussole dont l'aiguille cherche le nord. */
function boussole(): Built {
  const group = new THREE.Group()
  group.add(mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.28, 40), INK))
  group.add(mesh(new THREE.CylinderGeometry(1.08, 1.08, 0.3, 40), WHITE))
  for (let i = 0; i < 12; i++) {
    const tick = mesh(new THREE.BoxGeometry(0.04, 0.02, i % 3 ? 0.12 : 0.24), i % 3 ? TEAL : INK, [Math.sin((i * Math.PI) / 6) * 0.9, 0.16, Math.cos((i * Math.PI) / 6) * 0.9])
    tick.rotation.y = (i * Math.PI) / 6
    group.add(tick)
  }
  const needle = new THREE.Group()
  needle.add(mesh(new THREE.ConeGeometry(0.14, 0.82, 4).rotateX(Math.PI / 2).translate(0, 0, 0.41), GLOW, [0, 0, 0], { emissive: GLOW, emissiveIntensity: 0.3 }))
  needle.add(mesh(new THREE.ConeGeometry(0.14, 0.82, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.41), INK))
  needle.add(mesh(new THREE.SphereGeometry(0.09, 10, 8), INK))
  needle.position.y = 0.24
  group.add(needle)
  const loop = mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 16), INK, [0, 0, -1.4])
  loop.rotation.x = Math.PI / 2
  group.add(loop)
  group.rotation.x = 1.05
  return { object: group, animate: (time) => { needle.rotation.y = Math.sin(time * 0.8) * 1.1 + Math.sin(time * 2.3) * 0.25 } }
}

/** Un avion en papier qui file : le message part. */
function avion(): Built {
  const v = [
    [0, 0, 1.3], [-1.05, 0.12, -0.9], [0, 0, -0.55],
    [0, 0, 1.3], [0, 0, -0.55], [1.05, 0.12, -0.9],
    [0, 0, 1.3], [0, -0.42, -0.75], [0, 0, -0.55],
  ].flat()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  geometry.computeVertexNormals()
  const plane = new THREE.Group()
  plane.add(new THREE.Mesh(geometry, matte(GLOW, { side: THREE.DoubleSide })))
  const keel = new THREE.BufferGeometry()
  keel.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 1.3, -1.05, 0.12, -0.9, 0, 0, -0.55].map((n, i) => (i % 3 === 1 ? n - 0.012 : n)), 3))
  keel.computeVertexNormals()
  plane.add(new THREE.Mesh(keel, matte(INK, { side: THREE.DoubleSide })))
  const group = new THREE.Group()
  group.add(plane)
  const trail = Array.from({ length: 7 }, (_, i) => {
    const dot = mesh(new THREE.SphereGeometry(0.05 - i * 0.004, 8, 6), i % 2 ? TEAL : INK)
    group.add(dot)
    return dot
  })
  const path = (t: number) => new THREE.Vector3(Math.sin(t) * 0.55, Math.sin(t * 2) * 0.28, Math.cos(t) * 0.3)
  return {
    object: group,
    animate: (time) => {
      const here = path(time * 1.2)
      plane.position.copy(here)
      plane.rotation.set(-0.25 + Math.cos(time * 2.4) * 0.22, -0.9 + Math.cos(time * 1.2) * 0.35, Math.sin(time * 1.2) * -0.35)
      trail.forEach((dot, i) => dot.position.copy(path(time * 1.2 - 0.28 - i * 0.16)).add(new THREE.Vector3(-0.75 - i * 0.2, -0.05, 0.75 + i * 0.2)))
    },
  }
}

/** Un repère de carte planté sur ses courbes de niveau : la ville. */
function balise(): Built {
  const group = new THREE.Group()
  const pin = new THREE.Group()
  pin.add(mesh(new THREE.SphereGeometry(0.62, 18, 12), GLOW, [0, 1.05, 0]))
  pin.add(mesh(new THREE.ConeGeometry(0.5, 1.05, 18).rotateX(Math.PI), GLOW, [0, 0.38, 0]))
  pin.add(mesh(new THREE.SphereGeometry(0.24, 12, 8), WHITE, [0, 1.05, 0.5]))
  group.add(pin)
  const rings = [0.55, 0.95, 1.4, 1.9].map((radius, i) => {
    const ring = mesh(new THREE.TorusGeometry(radius, 0.022, 6, 48), i % 2 ? TEAL : INK, [0, -0.2 - i * 0.07, 0])
    ring.rotation.x = Math.PI / 2
    ring.scale.set(1, 1 - i * 0.06, 1)
    group.add(ring)
    return ring
  })
  group.position.y = -0.35
  return {
    object: group,
    animate: (time) => {
      pin.position.y = Math.abs(Math.sin(time * 1.8)) * 0.3
      rings.forEach((ring, i) => ring.scale.setScalar(1 + Math.sin(time * 1.8 - i * 0.6) * 0.05))
    },
  }
}

/** Le logo, en relief. */
async function logo(): Promise<Built> {
  const data = (await (await fetch('/terrain/logo.json')).json()) as { o: [number, number][]; h: [number, number][][] }[]
  const toPoints = (list: [number, number][]) => list.map(([x, y]) => new THREE.Vector2(x, y))
  const shapes = data.map((form) => {
    const shape = new THREE.Shape(toPoints(form.o))
    shape.holes = form.h.map((hole) => new THREE.Path(toPoints(hole)))
    return shape
  })
  const geometry = new THREE.ExtrudeGeometry(shapes, { depth: 26, bevelEnabled: false })
  geometry.center()
  geometry.computeBoundingBox()
  const width = geometry.boundingBox!.max.x - geometry.boundingBox!.min.x
  const object = new THREE.Mesh(geometry, [matte(INK), matte(GLOW)])
  object.scale.setScalar(2.9 / width)
  return { object }
}

const BUILDERS: Record<ModelKind, (image?: string) => Built | Promise<Built>> = { relief, mousqueton, ecran, sac, loupe, bouclier, blocs, boussole, avion, balise, logo }

export async function mountModel(canvas: HTMLCanvasElement, kind: ModelKind, image?: string) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50)
  camera.position.set(0, 1.5, 7.4)
  camera.lookAt(0, 0, 0)
  scene.add(new THREE.HemisphereLight('#ffffff', '#7fe3d8', 1.9))
  const sun = new THREE.DirectionalLight('#ffffff', 2.4)
  sun.position.set(3, 5, 4)
  scene.add(sun)
  const rim = new THREE.DirectionalLight(GLOW, 1.4)
  rim.position.set(-4, 1.5, -3)
  scene.add(rim)

  const stage = new THREE.Group()
  scene.add(stage)
  const built = await BUILDERS[kind](image)
  stage.add(built.object)

  let disposed = false
  let visible = true
  let raf = 0
  let grown = 0
  let last = performance.now()
  let time = 0
  let scrollTurn = 0
  let lastScroll = window.scrollY
  const pointer = new THREE.Vector2()
  const turn = new THREE.Vector2()
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const resize = () => {
    const { clientWidth, clientHeight } = canvas
    if (!clientWidth || !clientHeight) return
    renderer.setSize(clientWidth, clientHeight, false)
    camera.aspect = clientWidth / clientHeight
    // Sur un cadre étroit, on recule pour garder l'objet entier.
    camera.position.z = camera.aspect < 1 ? 7.4 / camera.aspect : 7.4
    camera.updateProjectionMatrix()
  }
  let skipped = false
  const tick = (now: number) => {
    raf = 0
    if (disposed || !visible) return
    // Les petits objets se contentent d'une image sur deux : à cette taille, la différence ne se voit pas.
    if (canvas.clientWidth < 220 && (skipped = !skipped)) {
      raf = requestAnimationFrame(tick)
      return
    }
    const dt = Math.min((now - last) / 1000, 0.1)
    last = now
    if (!calm) time += dt
    grown += (1 - grown) * (1 - Math.exp(-dt * 4))
    // L'objet arrive en tournant sur lui-même, avec un léger dépassement.
    const s = 1 + 2.2 * (grown - 1) ** 3 + 1.2 * (grown - 1) ** 2
    stage.scale.setScalar(Math.max(s, 0.001))
    const scrolled = window.scrollY - lastScroll
    lastScroll = window.scrollY
    scrollTurn += scrolled * 0.004
    scrollTurn *= Math.exp(-dt * 1.6)
    turn.lerp(pointer, 1 - Math.exp(-dt * 4))
    stage.rotation.y = turn.x * 0.7 + Math.sin(time * 0.45) * 0.28 + scrollTurn + (1 - grown) * 4
    stage.rotation.x = turn.y * 0.3 + Math.sin(time * 0.6) * 0.05
    stage.position.y = Math.sin(time * 1.1) * 0.09
    built.animate?.(time)
    renderer.render(scene, camera)
    raf = requestAnimationFrame(tick)
  }
  const start = () => {
    if (!raf && visible && !disposed) {
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }
  }
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    const box = canvas.getBoundingClientRect()
    pointer.set(THREE.MathUtils.clamp((event.clientX - box.left - box.width / 2) / window.innerWidth, -1, 1) * 2, THREE.MathUtils.clamp((event.clientY - box.top - box.height / 2) / window.innerHeight, -1, 1) * 2)
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    start()
  })
  observer.observe(canvas)
  window.addEventListener('pointermove', onPointer, { passive: true })
  window.addEventListener('resize', resize)
  resize()
  start()

  return {
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      observer.disconnect()
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('resize', resize)
      scene.traverse((object) => {
        const item = object as THREE.Mesh
        item.geometry?.dispose()
        const materials = Array.isArray(item.material) ? item.material : item.material ? [item.material] : []
        materials.forEach((material) => {
          ;(material as THREE.MeshBasicMaterial).map?.dispose()
          material.dispose()
        })
      })
      renderer.dispose()
    },
  }
}
