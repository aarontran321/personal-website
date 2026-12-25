// The workshop: paint, line and shadow shared by every piece on the mobile.
//
// Every solid is drawn three times from the same geometry:
//   1. the painted surface (two flat tones and a crisp highlight, no gradients)
//   2. a hull pushed out along smoothed normals, which reads as an ink line
//   3. its own silhouette, projected down the light onto the wall behind
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export const PAINT = {
  tomato: "#ea3d20", cobalt: "#2a4bf0", yolk: "#ffb71b", ink: "#20202b",
  milk: "#fffdf7", bubble: "#ff9dc4", sky: "#8bd0ff", leaf: "#12a470",
  steel: "#cfd4de", brown: "#8b6b52", sand: "#d9c3a4",
};

export const WALL_Z = -2.6;

// One set of light values for the whole room; stage.js moves them.
export const light = {
  uTime: { value: 0 },
  uL: { value: new THREE.Vector3(0.42, -0.5, -0.76).normalize() }, // the way light travels
  uLit: { value: new THREE.Color("#ffffff") },
  uShade: { value: new THREE.Color("#b9bbe6") },
  uLine: { value: new THREE.Color("#23232f") },
  uGlow: { value: 0 },                     // how much of a paint's `glow` shows (night)
  uWall: { value: new THREE.Color("#f3f4f7") },
  uPatch: { value: new THREE.Color("#ffffff") },
  uCast: { value: new THREE.Color("#d5daea") },  // wall colour multiplied inside a cast shadow
  uRes: { value: new THREE.Vector2(1, 1) },      // drawing buffer, px
  uPx: { value: 1 },                             // device pixels per css pixel
  uWindow: { value: new THREE.Vector4(1.2, 0.6, 9.5, 11.5) }, // light patch on the wall: x, y, w, h
};

export const WALL_GLSL = /* glsl */ `
  uniform vec3 uWall, uPatch; uniform vec4 uWindow; uniform vec3 uL;
  float bar(float v, float at, float half_) { float d = abs(v - at) - half_; return smoothstep(-fwidth(v), fwidth(v), d); }
  vec3 wallColor(vec2 p) {
    vec2 q = (p - uWindow.xy);
    q.x -= q.y * (uL.x / uL.y) * -0.55;          // the patch leans with the light
    q.x = mod(q.x + 14., 28.) - 14.;              // further along the wall there is another window
    vec2 u = q / uWindow.zw + 0.5;
    vec2 w = fwidth(u);
    vec2 e = smoothstep(vec2(0.), w, u) * smoothstep(vec2(0.), w, 1. - u);
    float inside = e.x * e.y * bar(u.x, .5, .012) * bar(u.y, .345, .008) * bar(u.y, .69, .008);
    return mix(uWall, uPatch, inside);
  }`;

const VERT_HEAD = /* glsl */ `
  attribute vec3 aSmooth;
  uniform float uTime;
  uniform vec2 uBend;   // how far the free end is dragged in x and z
  uniform vec4 uWave;   // amplitude, length, speed, free end (y at which it is at full swing; 0 = off)
  vec3 deform(vec3 p) {
    if (uWave.w == 0.) return p;
    float k = clamp(p.y / uWave.w, 0., 1.); k = k * k;
    float a = p.y * uWave.y + uTime * uWave.z;
    p.z += sin(a) * uWave.x * k;
    p.x += cos(a * .7 + 1.) * uWave.x * .45 * k;
    p.xz += uBend * k;
    return p;
  }`;

const paintVert = /* glsl */ `${VERT_HEAD}
  varying vec3 vN, vW; varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = deform(position);
    vec3 n = normal;
    if (uWave.w != 0.) {   // bend the normal with the cloth
      float h = .02; vec3 t = deform(position + vec3(0., h, 0.)) - p;
      n = normalize(n - vec3(0., 1., 0.) * dot(n, normalize(t)));
    }
    vN = normalize(mat3(modelMatrix) * n);
    vec4 w = modelMatrix * vec4(p, 1.);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const paintFrag = /* glsl */ `
  uniform vec3 uColor, uL, uLit, uShade, uWall; uniform float uGloss, uFlat, uEmit, uGlow, uHasMap, uFocus, uVideo;
  uniform sampler2D uMap;
  varying vec3 vN, vW; varying vec2 vUv;
  float edge(float v, float at) { float w = max(fwidth(v), 1e-4) * .8; return smoothstep(at - w, at + w, v); }
  void main() {
    vec4 tex = uHasMap > .5 ? texture2D(uMap, vUv) : vec4(1.);
    if (tex.a < .4) discard;
    if (uVideo > .5) tex.rgb = mix(tex.rgb / 12.92, pow((tex.rgb + .055) / 1.055, vec3(2.4)), step(.04045, tex.rgb));   // video frames arrive still encoded
    vec3 base = uColor * tex.rgb;
    vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
    vec3 V = normalize(cameraPosition - vW);
    float ndl = dot(N, -uL);
    float lit = mix(edge(ndl, .12), 1., uFlat);
    vec3 col = base * mix(uShade, uLit, lit);
    vec3 H = normalize(V - uL);
    float spec = edge(dot(N, H), mix(1.01, .965, uGloss)) * step(.01, uGloss) * lit;
    col = mix(col, uLit, spec * .92);
    // light bounced back off the wall along the dark side
    float rim = edge(1. - max(dot(N, V), 0.), .74) * (1. - lit) * step(.01, uGloss);
    col = mix(col, base * mix(uShade, uLit, .55), rim);
    col = mix(col, base, max(uEmit, uEmit * uGlow));
    // out of focus: the piece goes back to being a drawing on the wall
    float g = dot(col, vec3(.3, .59, .11));
    vec3 pale = mix(uWall, uWall * mix(uShade, uLit, .35), 1. - smoothstep(.1, .95, g));
    col = mix(pale, col, uFocus);
    gl_FragColor = vec4(col, 1.);
    #include <colorspace_fragment>
  }`;

const lineVert = /* glsl */ `${VERT_HEAD}
  uniform float uWidth, uPx; uniform vec2 uRes;
  void main() {
    vec3 p = deform(position);
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    vec4 c = projectionMatrix * mv, back = projectionMatrix * (mv - vec4(0., 0., .02, 0.));
    vec4 n = projectionMatrix * modelViewMatrix * vec4(aSmooth, 0.);
    vec2 d = n.xy * uRes; d /= max(length(d), 1e-5);
    c.xy += d * uWidth * uPx * 2. / uRes * c.w;
    c.z = back.z / back.w * c.w;   // tuck the line .02 units behind its own surface
    gl_Position = c;
  }`;
const lineFrag = /* glsl */ `
  uniform vec3 uLine, uWall, uShade; uniform float uFocus;
  void main() { gl_FragColor = vec4(mix(mix(uWall, uLine, .3), uLine, uFocus), 1.);
    #include <colorspace_fragment>
  }`;

const castVert = /* glsl */ `${VERT_HEAD}
  uniform vec3 uL; uniform float uWallZ; varying vec2 vP;
  void main() {
    vec4 w = modelMatrix * vec4(deform(position), 1.);
    w.xyz += uL * ((uWallZ - w.z) / uL.z);
    w.z = uWallZ + .01; vP = w.xy;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const castFrag = /* glsl */ `${WALL_GLSL}
  uniform vec3 uCast; varying vec2 vP;
  void main() { gl_FragColor = vec4(wallColor(vP) * uCast, 1.);
    #include <colorspace_fragment>
  }`;

const NO_WAVE = new THREE.Vector4(0, 0, 0, 0), NO_BEND = new THREE.Vector2(0, 0);
const pick = (...k) => Object.fromEntries(k.map((n) => [n, light[n]]));

/** Normals averaged over every face that meets at a point, so hulls never split at hard edges. */
export function withSmooth(geo) {
  if (geo.attributes.aSmooth) return geo;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const pos = geo.attributes.position, nor = geo.attributes.normal, sum = new Map(), keys = [];
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 2e3)},${Math.round(pos.getY(i) * 2e3)},${Math.round(pos.getZ(i) * 2e3)}`;
    keys.push(k);
    const s = sum.get(k) || sum.set(k, []).get(k), n = [nor.getX(i), nor.getY(i), nor.getZ(i)];
    if (!s.some((m) => m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.999)) s.push(n);
  }
  const out = new Float32Array(pos.count * 3), v = new THREE.Vector3();
  keys.forEach((k, i) => {
    v.set(0, 0, 0); for (const n of sum.get(k)) v.add({ x: n[0], y: n[1], z: n[2] });
    v.normalize().toArray(out, i * 3);
  });
  geo.setAttribute("aSmooth", new THREE.BufferAttribute(out, 3));
  if (!geo.attributes.uv) geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  return geo;
}

/** A kit per piece: everything made with it dims and lights up together through `focus`. */
export function makeKit() {
  const focus = { value: 1 };

  /** opts: gloss 0..1 · map texture · flat (no shading) · emit 0..1 (ignores room light) · wave Vector4 · side */
  function paint(color = "#fff", { gloss = 0, map = null, flat = 0, emit = 0, wave = NO_WAVE, bend = NO_BEND, side = THREE.FrontSide } = {}) {
    const m = new THREE.ShaderMaterial({
      vertexShader: paintVert, fragmentShader: paintFrag, side,
      uniforms: {
        ...pick("uTime", "uL", "uLit", "uShade", "uWall", "uGlow"),
        uColor: { value: new THREE.Color(PAINT[color] || color) }, uGloss: { value: gloss }, uFlat: { value: flat },
        uEmit: { value: emit }, uHasMap: { value: map ? 1 : 0 }, uMap: { value: map }, uVideo: { value: 0 }, uWave: { value: wave }, uBend: { value: bend }, uFocus: focus,
      },
    });
    m.userData.wave = wave; m.userData.bend = bend; m.userData.map = map;
    return m;
  }

  /** opts: line = px width of the ink line (0 for none) · cast = throws a shadow · at, rot, scale · parent */
  function part(geo, material, { line = 1.3, cast = true, at, rot, scale, parent } = {}) {
    withSmooth(geo);
    if (typeof material === "string") material = paint(material);
    const mesh = new THREE.Mesh(geo, material);
    const wave = { value: material.userData.wave || NO_WAVE }, bend = { value: material.userData.bend || NO_BEND };
    if (line) {
      const o = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        vertexShader: lineVert, fragmentShader: lineFrag, side: THREE.BackSide,
        uniforms: { ...pick("uTime", "uLine", "uWall", "uShade", "uRes", "uPx"), uWidth: { value: line }, uWave: wave, uBend: bend, uFocus: focus },
      }));
      o.raycast = () => {}; o.frustumCulled = false; o.userData.line = true; mesh.add(o);
    }
    if (cast) {
      const s = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        vertexShader: castVert, fragmentShader: castFrag, side: THREE.DoubleSide,
        uniforms: { ...pick("uTime", "uL", "uWall", "uPatch", "uCast", "uWindow"), uWallZ: { value: WALL_Z }, uWave: wave, uBend: bend },
      }));
      s.raycast = () => {}; s.frustumCulled = false; s.renderOrder = -5; s.userData.cast = true; mesh.add(s);
    }
    if (at) mesh.position.set(...at);
    if (rot) mesh.rotation.set(...rot);
    if (scale) Array.isArray(scale) ? mesh.scale.set(...scale) : mesh.scale.setScalar(scale);
    if (parent) parent.add(mesh);
    return mesh;
  }

  /** A canvas you draw on; call .redraw(fn) again to change it. fn(ctx, w, h) */
  function canvas(w, h, draw) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const ctx = c.getContext("2d"), t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true;
    t.redraw = (fn = draw) => { ctx.save(); fn(ctx, w, h); ctx.restore(); t.needsUpdate = true; };
    t.redraw(); return t;
  }

  return { THREE, focus, paint, part, canvas, ...geo };
}

/** Geometry helpers */
export const geo = {
  // three's rounded box only gets its normals right as a unit cube, so build that and push the corners out
  box: (w, h, d, r = 0.08, s = 5) => {
    r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
    const g = new RoundedBoxGeometry(1, 1, 1, s, 0.1), p = g.attributes.position, n = g.attributes.normal;
    const at = (v, m, size) => Math.sign(v) * (size / 2 - r) + m * r;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, at(p.getX(i), n.getX(i), w), at(p.getY(i), n.getY(i), h), at(p.getZ(i), n.getZ(i), d));
    return g;
  },
  ball: (r, s = 40) => new THREE.SphereGeometry(r, s, Math.round(s * 0.7)),
  rod: (r, h, r2 = r, s = 28) => new THREE.CylinderGeometry(r2, r, h, s),
  donut: (R, r, s = 48) => new THREE.TorusGeometry(R, r, 14, s),
  /** points: [[radius, y], ...] from bottom to top, turned around y */
  lathe: (points, s = 48) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(Math.max(x, 1e-4), y)), s),
  /** shape: THREE.Shape, centred in depth, with a soft bevel */
  cut: (shape, depth = 0.1, bevel = 0.02, curve = 24) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: curve });
    g.translate(0, 0, -depth / 2); return g;
  },
  /** a tube through points whose thickness can change along it: r = number or t => radius */
  worm: (points, r = 0.05, { seg = 64, sides = 16, closed = false } = {}) => {
    const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed);
    const g = new THREE.TubeGeometry(c, seg, 1, sides, closed), f = typeof r === "function" ? r : () => r;
    const p = g.attributes.position, v = new THREE.Vector3(), o = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) {
      c.getPointAt((closed ? i % seg : i) / seg, o); const k = f(i / seg);
      for (let j = 0; j <= sides; j++) { const n = i * (sides + 1) + j; v.fromBufferAttribute(p, n).sub(o).multiplyScalar(k).add(o); p.setXYZ(n, v.x, v.y, v.z); }
    }
    const m = mergeVertices((g.deleteAttribute("normal"), g.deleteAttribute("uv"), g), 1e-5); m.computeVertexNormals(); return m;
  },
  shape: (fn) => { const s = new THREE.Shape(); fn(s); return s; },
  /** rounded rectangle outline, centred */
  plate: (w, h, r) => { const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; },
};
