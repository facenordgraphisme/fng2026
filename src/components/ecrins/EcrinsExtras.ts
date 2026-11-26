import * as THREE from 'three'

// Ce qui s'ajoute à la montagne pour raconter l'agence : les projets plantés sur les sommets,
// le faisceau qui désigne un lieu au survol d'un service, et le fanion de l'arrivée.

const TURQUOISE = '#19f7e0'
const PANEL_ASPECT = 1.6
// Hauteur du mât de chaque panneau, en part de la distance à la caméra : ils ne se chevauchent pas.
const STEMS = [0.03, 0.1, 0.02]
// Décalage latéral, pour le dernier qui frôlerait l'altimètre
const SHIFTS = [0, 0, -0.045]

const backOut = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2

export interface PanelView {
  x: number
  y: number
  width: number
  height: number
  visible: boolean
}

/** Les réalisations : des écrans plantés sur les sommets, toujours tournés vers la caméra. */
export class ProjectPanels {
  readonly views: PanelView[]
  private meshes: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = []
  private masts: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>[] = []
  private hover: number[]
  private focus: number | null = null
  private centers: THREE.Vector3[]
  private textures: THREE.Texture[] = []

  constructor(scene: THREE.Scene, images: string[], private anchors: THREE.Vector3[], time: THREE.IUniform) {
    this.hover = images.map(() => 0)
    this.centers = images.map(() => new THREE.Vector3())
    this.views = images.map(() => ({ x: 0, y: 0, width: 0, height: 0, visible: false }))
    const geometry = new THREE.PlaneGeometry(PANEL_ASPECT, 1)
    const loader = new THREE.TextureLoader()
    images.forEach((url) => {
      const material = new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D tMap;
          uniform float uImageAspect, uHover, uOpacity, uLoaded, uTime;
          varying vec2 vUv;
          float roundedBox(vec2 p, vec2 half_, float radius) {
            vec2 q = abs(p) - half_ + radius;
            return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - radius;
          }
          void main() {
            float distance_ = roundedBox((vUv - .5) * vec2(${PANEL_ASPECT.toFixed(1)}, 1.), vec2(${(PANEL_ASPECT / 2).toFixed(2)}, .5), .075);
            float pixel = fwidth(distance_);
            float inside = 1. - smoothstep(-pixel, pixel, distance_);
            float frame = smoothstep(-.036 - pixel, -.036 + pixel, distance_);
            // L'image remplit le cadre, calée en haut : c'est le haut d'une page qu'on reconnaît.
            vec2 uv = vUv;
            if (uImageAspect > ${PANEL_ASPECT.toFixed(1)}) uv.x = (uv.x - .5) * ${PANEL_ASPECT.toFixed(1)} / uImageAspect + .5;
            else uv.y = 1. - (1. - uv.y) * uImageAspect / ${PANEL_ASPECT.toFixed(1)};
            vec3 image = mix(vec3(.004, .03, .04), texture2D(tMap, uv).rgb, uLoaded) * (.8 + .12 * uHover);
            // Un reflet traverse l'écran pendant le survol.
            float sweep = fract(uTime * .45) * 2.4 - .6;
            image += smoothstep(.13, 0., abs(vUv.x + vUv.y * .35 - sweep)) * uHover * .16;
            vec3 border = mix(vec3(.01, .93, .74) * .78, vec3(.9), uHover * .7);
            gl_FragColor = vec4(mix(image, border, frame), inside * uOpacity);
            #include <colorspace_fragment>
          }
        `,
        uniforms: {
          tMap: { value: null },
          uImageAspect: { value: PANEL_ASPECT },
          uHover: { value: 0 },
          uOpacity: { value: 0 },
          uLoaded: { value: 0 },
          uTime: time,
        },
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
      loader.load(url, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace
        texture.anisotropy = 8
        this.textures.push(texture)
        material.uniforms.tMap.value = texture
        material.uniforms.uImageAspect.value = texture.image.width / texture.image.height
        material.uniforms.uLoaded.value = 1
      })
      const mesh = new THREE.Mesh(geometry, material)
      mesh.frustumCulled = false
      mesh.renderOrder = 7
      mesh.visible = false
      scene.add(mesh)
      this.meshes.push(mesh)

      const line = new THREE.BufferGeometry()
      line.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3))
      const mast = new THREE.Line(line, new THREE.LineBasicMaterial({ color: TURQUOISE, transparent: true, opacity: 0, depthTest: false }))
      mast.frustumCulled = false
      mast.renderOrder = 6
      scene.add(mast)
      this.masts.push(mast)
    })
  }

  setFocus(index: number | null) {
    this.focus = index
  }

  /** Le panneau survolé attire la caméra : son centre et la force de l'attraction. */
  pull() {
    let best = -1
    for (let i = 0; i < this.hover.length; i++) if (this.hover[i] > 0.002 && (best < 0 || this.hover[i] > this.hover[best])) best = i
    return best < 0 ? null : { center: this.centers[best], level: this.hover[best] }
  }

  /** `presence` va de 0 à 1 autour du chapitre des réalisations. */
  update(dt: number, camera: THREE.PerspectiveCamera, presence: number, pointer: THREE.Vector2, time: number, width: number, height: number) {
    const tilt = new THREE.Quaternion()
    const projected = new THREE.Vector3()
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
    this.meshes.forEach((mesh, i) => {
      const view = this.views[i]
      // Les panneaux se déplient l'un après l'autre.
      const local = THREE.MathUtils.clamp(presence * 1.4 - i * 0.2, 0, 1)
      const grown = local <= 0 ? 0 : backOut(local)
      this.hover[i] += ((this.focus === i && local > 0.6 ? 1 : 0) - this.hover[i]) * (1 - Math.exp(-dt * 7))
      mesh.visible = local > 0.001
      this.masts[i].visible = mesh.visible
      if (!mesh.visible) {
        view.visible = false
        return
      }
      const anchor = this.anchors[i]
      const distance = camera.position.distanceTo(anchor)
      const size = distance * 0.135 * (1 + 0.26 * this.hover[i]) * grown
      const stem = distance * STEMS[i % STEMS.length] * Math.min(local * 1.6, 1)
      const center = this.centers[i].copy(anchor)
      center.y += stem + size / 2 + Math.sin(time * 0.9 + i * 2.1) * distance * 0.0025
      center.addScaledVector(right, distance * SHIFTS[i % SHIFTS.length] * Math.min(local * 1.6, 1))
      mesh.position.copy(center)
      mesh.scale.setScalar(Math.max(size, 1e-4))
      tilt.setFromEuler(new THREE.Euler(pointer.y * 0.16, pointer.x * 0.3 + (1 - local) * 2.4 + Math.sin(time * 0.6 + i) * 0.05, 0))
      mesh.quaternion.copy(camera.quaternion).multiply(tilt)
      mesh.material.uniforms.uHover.value = this.hover[i]
      mesh.material.uniforms.uOpacity.value = Math.min(local * 2.5, 1)

      const mast = this.masts[i]
      const attribute = mast.geometry.getAttribute('position') as THREE.BufferAttribute
      attribute.setXYZ(0, anchor.x, anchor.y - distance * 0.004, anchor.z)
      attribute.setXYZ(1, center.x, center.y - size / 2, center.z)
      attribute.needsUpdate = true
      mast.material.opacity = Math.min(local * 2.5, 1) * 0.9

      projected.copy(center).project(camera)
      view.height = (size / (2 * distance * tan)) * height
      view.width = view.height * PANEL_ASPECT
      view.x = (projected.x * 0.5 + 0.5) * width
      view.y = (-projected.y * 0.5 + 0.5) * height
      view.visible = local > 0.75 && projected.z < 1
    })
  }

  dispose() {
    this.textures.forEach((texture) => texture.dispose())
  }
}

/** Un faisceau de lumière qui désigne un lieu de la carte. */
export class Beacon {
  readonly base = new THREE.Vector3()
  level = 0
  private on = false
  private mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>

  constructor(scene: THREE.Scene, time: THREE.IUniform) {
    const material = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        uniform vec3 uBase;
        uniform float uLevel;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          // Le faisceau pivote autour de son axe pour toujours se présenter de face.
          vec3 toCamera = normalize(vec3(cameraPosition.x - uBase.x, 0., cameraPosition.z - uBase.z));
          vec3 right = vec3(toCamera.z, 0., -toCamera.x);
          float reach = distance(cameraPosition, uBase);
          vec3 p = uBase + right * position.x * reach * .035 + vec3(0., position.y * reach * .42 * uLevel, 0.);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uLevel, uTime;
        varying vec2 vUv;
        void main() {
          float across = clamp(1. - abs(vUv.x - .5) * 2., 0., 1.); // une valeur négative donnerait un pixel noir une fois élevée à la puissance
          float core = pow(across, 9.);
          float halo = pow(across, 2.2) * .3;
          float along = pow(clamp(1. - vUv.y, 0., 1.), 1.5);
          float pulse = .72 + .28 * sin(vUv.y * 22. - uTime * 6.);
          float strength = (core + halo) * along * pulse * uLevel;
          gl_FragColor = vec4(mix(vec3(.02, .93, .76), vec3(1.), core) * strength, strength);
          #include <colorspace_fragment>
        }
      `,
      uniforms: { uBase: { value: this.base }, uLevel: { value: 0 }, uTime: time },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
    this.mesh.visible = false
    scene.add(this.mesh)
  }

  set(position: THREE.Vector3 | null) {
    this.on = position !== null
    if (!position) return
    // D'un lieu à l'autre, le faisceau repart du sol au lieu de glisser.
    if (position.distanceTo(this.base) > 0.01) this.level = 0
    this.base.copy(position)
  }

  update(dt: number) {
    this.level += ((this.on ? 1 : 0) - this.level) * (1 - Math.exp(-dt * (this.on ? 6 : 4)))
    this.mesh.visible = this.level > 0.004
    this.mesh.material.uniforms.uLevel.value = this.level
  }
}

/** Le fanion planté au sommet à la fin de l'ascension, et l'éclat qui salue l'arrivée. */
export class SummitFlag {
  private group = new THREE.Group()
  private flash: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
  private grown = 0
  private burst = 0

  constructor(scene: THREE.Scene, base: THREE.Vector3, shared: Record<string, THREE.IUniform>, pixelRatio: number) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.018, 1.25, 6).translate(0, 0.625, 0),
      new THREE.MeshBasicMaterial({ color: '#dfe9ec' }),
    )
    const pennant = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.34, 14, 4).translate(0.31 + 0.014, 1.06, 0),
      new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `
          uniform float uTime;
          varying float vShade;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            // Le tissu ne bouge pas le long de la hampe, et claque de plus en plus vers la pointe.
            float free = uv.x;
            float wave = sin(uv.x * 9. - uTime * 8.) + sin(uv.x * 4.3 - uTime * 5.1 + 1.) * .6;
            vec3 p = position;
            p.z += wave * .055 * free;
            p.y += cos(uv.x * 7. - uTime * 6.) * .018 * free - free * free * .05;
            vShade = cos(uv.x * 9. - uTime * 8.) * free;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uDawn;
          varying float vShade;
          varying vec2 vUv;
          void main() {
            // Un fanion taillé en pointe, aux couleurs de l'agence.
            if (abs(vUv.y - .5) > .5 - vUv.x * .34) discard;
            vec3 color = mix(vec3(.01, .93, .74), vec3(.95), step(vUv.x, .11));
            gl_FragColor = vec4(color * (.62 + .2 * vShade) * mix(.5, 1., uDawn), 1.);
            #include <colorspace_fragment>
          }
        `,
        uniforms: { uTime: shared.uTime, uDawn: shared.uDawn },
        side: THREE.DoubleSide,
      }),
    )
    this.group.add(pole, pennant)
    this.group.position.copy(base)
    this.group.rotation.y = -0.95 // le fanion se présente de côté à la caméra de l'arrivée
    this.group.visible = false
    this.group.traverse((object) => {
      object.frustumCulled = false
    })
    scene.add(this.group)

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([base.x, base.y + 1.8, base.z]), 3))
    this.flash = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `
          uniform float uBurst, uPixelRatio;
          void main() {
            gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
            gl_PointSize = (60. + 260. * uBurst) * uPixelRatio;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uBurst;
          void main() {
            vec2 p = (gl_PointCoord - .5) * 2.;
            float d = length(p);
            // Une étoile à quatre branches, plus un halo rond.
            float rays = max(1. - abs(p.x) * 14., 0.) * max(1. - abs(p.y), 0.) + max(1. - abs(p.y) * 14., 0.) * max(1. - abs(p.x), 0.);
            float a = (pow(max(1. - d, 0.), 3.) * .8 + rays * .7) * uBurst;
            if (a < .004) discard;
            gl_FragColor = vec4(vec3(1., .96, .86) * a, a);
            #include <colorspace_fragment>
          }
        `,
        uniforms: { uBurst: { value: 0 }, uPixelRatio: { value: pixelRatio } },
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    this.flash.frustumCulled = false
    this.flash.renderOrder = 6
    this.flash.visible = false
    scene.add(this.flash)
  }

  /** L'instant de l'arrivée. */
  celebrate() {
    this.burst = 1
  }

  update(dt: number, progress: number) {
    // Le fanion se dresse sur les derniers mètres.
    const target = THREE.MathUtils.smoothstep(progress, 0.93, 0.985)
    this.grown += (target - this.grown) * (1 - Math.exp(-dt * 5))
    this.group.visible = this.grown > 0.003
    this.group.scale.setScalar(Math.max(backOut(this.grown) * 1.7, 1e-3))
    this.burst = Math.max(0, this.burst - dt * 0.9)
    this.flash.visible = this.burst > 0.004
    this.flash.material.uniforms.uBurst.value = this.burst * this.burst
  }
}
