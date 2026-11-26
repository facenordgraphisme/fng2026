// Morceaux de shaders partagés entre le relief et ce qui se pose dessus.

export const SKY_GLSL = /* glsl */ `
  uniform vec3 uSun, uZenith, uHorizon, uHorizonSun;
  uniform vec4 uBelt;
  vec3 skyColor(vec3 dir) {
    float up = clamp(dir.y, 0., 1.);
    float toSun = pow(dot(normalize(vec3(dir.x, 1e-4, dir.z)), normalize(vec3(uSun.x, 0., uSun.z))) * .5 + .5, 4.);
    vec3 horizon = mix(uHorizon, uHorizonSun, toSun);
    vec3 color = mix(horizon, uZenith, smoothstep(0., .42, up));
    // À l'opposé du soleil, une bande rose monte au-dessus de l'horizon : la ceinture de Vénus.
    float band = smoothstep(.01, .09, up) * (1. - smoothstep(.1, .3, up)) * (1. - toSun);
    return mix(color, uBelt.rgb, band * uBelt.a);
  }
`

export const NOISE_GLSL = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash21(i), hash21(i + vec2(1., 0.)), f.x), mix(hash21(i + vec2(0., 1.)), hash21(i + 1.), f.x), f.y);
  }

  float hash31(vec3 p) {
    p = fract(p * vec3(.1031, .103, .0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  // En volume : le motif ne s'étire pas sur les parois raides.
  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3. - 2. * f);
    vec2 o = vec2(0., 1.);
    return mix(
      mix(mix(hash31(i), hash31(i + o.yxx), f.x), mix(hash31(i + o.xyx), hash31(i + o.yyx), f.x), f.y),
      mix(mix(hash31(i + o.xxy), hash31(i + o.yxy), f.x), mix(hash31(i + o.xyy), hash31(i + o.yyy), f.x), f.y),
      f.z);
  }

  // Le même bruit avec sa pente (x : valeur, yz : dérivées) : de quoi sculpter un relief fin sans texture.
  vec3 noised(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3. - 2. * f);
    vec2 du = 6. * f * (1. - f);
    float a = hash21(i);
    float b = hash21(i + vec2(1., 0.));
    float c = hash21(i + vec2(0., 1.));
    float d = hash21(i + 1.);
    float k1 = b - a;
    float k2 = c - a;
    float k4 = a - b - c + d;
    return vec3(a + k1 * u.x + k2 * u.y + k4 * u.x * u.y, du * vec2(k1 + k4 * u.y, k2 + k4 * u.x));
  }
`

// Lumière naturelle : le ciel éclaire tout, le soleil seulement ce que le relief ne lui cache pas.
// À placer après SKY_GLSL. « horizon » est la tangente de l'angle du relief vu vers le soleil.
export const NATURAL_GLSL = /* glsl */ `
  uniform float uSunTan;
  uniform vec3 uSunColor;
  vec3 naturalLight(vec3 albedo, vec3 n, float horizon, float dawn) {
    float direct = max(dot(n, uSun), 0.);
    float exposed = smoothstep(-.015, .035, uSunTan - horizon);
    vec3 ambient = mix(uHorizon, uZenith, n.y * .5 + .5);
    float moon = max(dot(n, normalize(vec3(-.72, .55, .42))), 0.) * (1. - smoothstep(.1, .5, dawn));
    return albedo * (ambient * mix(.95, .68, dawn) + uSunColor * direct * exposed + vec3(.12, .34, .38) * moon);
  }
`

// La mer de nuages qui remplit les vallées autour du massif. À placer après SKY_GLSL et NOISE_GLSL.
// Elle n'a pas de géométrie : chaque point du relief situé sous sa surface calcule où le regard la traverse.
export const CLOUD_GLSL = /* glsl */ `
  uniform float uTime;
  const float CLOUD_TOP = 27.5; // environ 2 250 m

  /** Couleur (rgb) et opacité (a) de la mer de nuages entre la caméra et un point du relief. */
  vec4 cloudSea(vec3 point, vec3 eye, vec3 sunColor, float dawn) {
    vec3 ray = point - eye;
    float len = length(ray);
    vec3 dir = ray / max(len, 1e-4);
    if (dir.y > -.004 || point.y > CLOUD_TOP + 2.5) return vec4(0.);
    vec2 hit = eye.xz + dir.xz * ((eye.y - CLOUD_TOP) / -dir.y);
    vec2 drift = vec2(uTime * .05, uTime * .018);
    vec3 big = noised(hit * .05 + drift);
    vec3 small = noised(hit * .17 - drift * 1.7 + 31.);
    float billow = big.x * .68 + small.x * .32;
    float top = CLOUD_TOP + (billow - .5) * 4.2;
    float depth = top - point.y;
    if (depth <= 0.) return vec4(0.);
    // Le massif reste dégagé : la mer commence aux vallées qui l'entourent.
    float away = smoothstep(54., 92., max(abs(hit.x), abs(hit.y) * 1.12));
    float opacity = (1. - exp(-depth / max(-dir.y, .12) * .5)) * away;
    // Les bosses accrochent la lumière du côté du soleil.
    vec2 slope = big.yz * .05 * .68 + small.yz * .17 * .32;
    vec3 normal = normalize(vec3(-slope.x * 7., 1., -slope.y * 7.));
    float lit = max(dot(normal, uSun) * .5 + .5, 0.);
    vec3 shade = mix(uHorizon, uZenith, .35) * mix(1.15, .92, dawn);
    vec3 color = shade * (.62 + .38 * billow) + sunColor * pow(lit, 3.) * smoothstep(.05, .45, dawn) * .55;
    color += vec3(.1, .3, .32) * billow * (1. - smoothstep(.1, .5, dawn));
    return vec4(color, opacity);
  }
`

// Un ruban de largeur constante à l'écran, quelle que soit la distance.
export const RIBBON_VERTEX = /* glsl */ `
  attribute vec3 aPrev, aNext;
  attribute float aSide, aT;
  uniform float uWidth, uAspect;
  varying float vT, vSide, vDepth;
  void main() {
    mat4 pv = projectionMatrix * viewMatrix;
    vec4 clip = pv * vec4(position, 1.);
    vec4 a = pv * vec4(aPrev, 1.);
    vec4 b = pv * vec4(aNext, 1.);
    vec2 dir = b.xy / max(b.w, .001) - a.xy / max(a.w, .001);
    dir.x *= uAspect;
    vec2 normal = normalize(vec2(-dir.y, dir.x) + 1e-5);
    normal.x /= uAspect;
    clip.xy += normal * aSide * uWidth * clip.w;
    clip.z -= .0012 * clip.w;
    vT = aT;
    vSide = aSide;
    vDepth = clip.w;
    gl_Position = clip;
  }
`
