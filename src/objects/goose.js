// Waterloo's unofficial head of security. Stands on the top wire, watches you, honks when touched.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const mixRow = (S, u) => { // smooth walk through a table of numbers
  const f = Math.min(u, 0.99999) * (S.length - 1), i = Math.floor(f), g = (k) => S[Math.max(0, Math.min(S.length - 1, k))];
  return S[0].map((_, n) => cr(g(i - 1)[n], g(i)[n], g(i + 1)[n], g(i + 2)[n], f - i));
};
const ss = (d, w) => { const x = Math.max(0, Math.min(1, d / w + 0.5)); return x * x * (3 - 2 * x); };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export default function goose(kit) {
  const { THREE, paint, part, canvas, rod, ball } = kit;
  const group = new THREE.Group();

  // --- skins -------------------------------------------------------------------------------------------------------
  /** A closed skin over a grid of rings: at(i/seg, angle, out). refresh() re-reads it, normals and ink line included. */
  function skin(seg, sides, at) {
    const row = sides + 1, n = (seg + 1) * row, P = new Float32Array(n * 3), N = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
    const g = new THREE.BufferGeometry(), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) for (let j = 0; j <= sides; j++) {
      const k = i * row + j; uv[k * 2] = i / seg; uv[k * 2 + 1] = j / sides;
      if (i < seg && j < sides) idx.push(k, k + 1, k + row, k + 1, k + row + 1, k + row);
    }
    g.setIndex(idx); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("aSmooth", new THREE.BufferAttribute(N, 3));
    const get = (o, i, j) => o.fromArray(P, (i * row + ((j + sides) % sides)) * 3);
    g.refresh = () => {
      for (let i = 0; i <= seg; i++) for (let j = 0; j <= sides; j++) { at(i / seg, ((j % sides) / sides) * Math.PI * 2, v); v.toArray(P, (i * row + j) * 3); }
      for (let i = 0; i <= seg; i++) for (let j = 0; j <= sides; j++) {
        // step past the poles, where a whole ring shares one point
        const i0 = Math.max(0, i - 1), i1 = Math.min(seg, i + 1), m = clamp(i, 1, seg - 1);
        get(a, i1, j).sub(get(v, i0, j)); get(b, m, j + 1).sub(get(v, m, j - 1));
        b.cross(a);
        if (i === 0 || i === seg) { get(a, i, 0).sub(get(v, i ? seg - 1 : 1, 0)); get(b, i, sides / 2).sub(get(v, i ? seg - 1 : 1, sides / 2)); b.add(a); }
        b.normalize().toArray(N, (i * row + j) * 3);
      }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.aSmooth.needsUpdate = true;
    };
    g.refresh(); return g;
  }
  /** Solid of stations [x, y, up, down, halfWidth]. */
  const loft = (S, seg = 48, sides = 36, bend) => skin(seg, sides, (u, a, o) => {
    const [x, y, up, dn, w] = mixRow(S, u), c = Math.cos(a);
    o.set(x, y + c * Math.max(0, c > 0 ? up : dn), Math.sin(a) * Math.max(0, w)); bend?.(o, u, a);
  });
  /** Paint a skin by asking for a colour at each point in space, so markings follow the form and stay razor sharp. */
  const markings = (g, seg, sides, w, h, base, layers) => canvas(w, h, (c) => {
    const img = c.createImageData(w, h), P = g.attributes.position.array, rgb = (s) => [1, 3, 5].map((k) => parseInt(s.slice(k, k + 2), 16));
    const B = rgb(base), L = layers.map(([s, d]) => [rgb(s), d]);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const fi = ((px + 0.5) / w) * seg, fj = (1 - (py + 0.5) / h) * sides, i = Math.min(seg - 1, fi | 0), j = Math.min(sides - 1, fj | 0), s = fi - i, t = fj - j;
      const k = (i * (sides + 1) + j) * 3, r = (sides + 1) * 3, q = [0, 1, 2].map((n) => (P[k + n] * (1 - t) + P[k + 3 + n] * t) * (1 - s) + (P[k + r + n] * (1 - t) + P[k + r + 3 + n] * t) * s);
      let R = B[0], G = B[1], Bl = B[2];
      for (const [col, d] of L) { const m = ss(d(q[0], q[1], q[2], (px + 0.5) / w), 0.006); R += (col[0] - R) * m; G += (col[1] - G) * m; Bl += (col[2] - Bl) * m; }
      img.data.set([R, G, Bl, 255], (py * w + px) * 4);
    }
    c.putImageData(img, 0, 0);
  });

  const INK = "#262631", BILL = "#454554", BROWN = "#8b6b52", FLANK = "#b99a7b", CHEST = "#f3e6d0", MILK = "#fffdf7";

  // --- legs: planted on the wire, never move ----------------------------------------------------------------------
  const legs = [], webs = [];
  for (const [x, z] of [[0.09, 0.055], [-0.15, -0.055]]) {
    // the leg swings in from the hip to find the wire
    legs.push(kit.worm([[x - 0.01, 0.6, z * 2.2], [x - 0.02, 0.36, z * 1.8], [x - 0.045, 0.22, z * 1.1], [x - 0.012, 0.03, 0]], (t) => 0.0215 + 0.04 * Math.pow(1 - t, 5) + 0.008 * Math.exp(-(((t - 0.6) / 0.08) ** 2)), { seg: 36, sides: 14 }));
    // three toes with skin between them, draped over the wire like a wet towel
    const drape = (l, a) => { const X = Math.cos(a) * l, Zz = Math.sin(a) * l; return [x - 0.02 + X, 0.02 - Zz * Zz * 4.6, Zz * 0.92]; };
    for (const a of [-0.62, 0, 0.62]) legs.push(kit.worm([0, 0.33, 0.66, 1].map((k) => drape(k * (a ? 0.2 : 0.215), a)), (t) => 0.021 - 0.004 * t + 0.004 * Math.exp(-(((t - 0.9) / 0.1) ** 2)) - 0.016 * Math.max(0, (t - 0.93) / 0.07) ** 2, { seg: 20, sides: 10 }));
    legs.push(kit.worm([[x - 0.015, 0.03, 0], [x - 0.05, 0.022, 0], [x - 0.085, 0.012, 0]], (t) => 0.017 * Math.sqrt(1.02 - t), { seg: 10, sides: 10 }));
    const n = 24, m = 8, P = [], I = [];
    for (let top = 0; top < 2; top++) for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const a = -0.62 + (1.24 * i) / n, l = (0.185 - 0.034 * Math.abs(Math.sin((a / 0.62) * Math.PI))) * (j / m), q = drape(l, a); P.push(q[0], q[1] + (top ? 0.006 : -0.006), q[2]);
    }
    const w = m + 1, o = (n + 1) * w;
    for (let i = 0; i < n; i++) { for (let j = 0; j < m; j++) { const k = i * w + j; I.push(k, k + w, k + 1, k + 1, k + w, k + w + 1, o + k, o + k + 1, o + k + w, o + k + 1, o + k + w + 1, o + k + w); }
      const k = i * w + m; I.push(k, k + w, o + k, o + k, k + w, o + k + w); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); webs.push(g);
  }
  const strip = (g) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
  const join = (list) => mergeGeometries(list.map(strip));
  part(join([...legs, ...webs]), paint(BILL), { parent: group });
  // banded, like any goose with a file on it
  part(rod(0.037, 0.062, 0.037, 24), paint("yolk", { gloss: 0.5 }), { parent: group, at: [0.058, 0.29, 0.081], rot: [0.24, 0, -0.14] });

  // --- body -------------------------------------------------------------------------------------------------------
  const body = new THREE.Group(), HIP = [-0.02, 0.6, 0]; body.position.set(...HIP); group.add(body);
  const inner = new THREE.Group(); inner.position.set(-HIP[0], -HIP[1], 0); body.add(inner);
  const BODY = [ // x, y, up, down, halfWidth
    [-0.7, 0.74, 0, 0, 0], [-0.665, 0.742, 0.045, 0.055, 0.065], [-0.53, 0.742, 0.115, 0.135, 0.15], [-0.34, 0.728, 0.2, 0.235, 0.235], [-0.12, 0.72, 0.268, 0.3, 0.295],
    [0.1, 0.728, 0.298, 0.312, 0.312], [0.31, 0.75, 0.285, 0.29, 0.29], [0.47, 0.772, 0.232, 0.238, 0.228], [0.557, 0.785, 0.145, 0.155, 0.145], [0.585, 0.79, 0, 0, 0]];
  const bodyGeo = loft(BODY, 60, 44);
  const bodyMap = markings(bodyGeo, 60, 44, 1024, 512, FLANK, [
    [BROWN, (x, y) => y - (0.86 + 0.12 * x)],
    [CHEST, (x, y) => x - 0.17 + (y - 0.72) * 0.3 - 1.1 * (y - 0.72) ** 2],
    [MILK, (x, y) => -(y - 0.5 - 0.45 * (x - 0.05) ** 2)],
    [MILK, (x, y) => -x - 0.46 + (y - 0.75) * 0.3],
  ]);
  part(bodyGeo, paint("#ffffff", { map: bodyMap }), { parent: inner });

  const flip = (g, side) => { if (side < 0) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } const n = g.attributes.normal.array; for (let k = 0; k < n.length; k++) n[k] = -n[k]; } return g; };
  // tail: three blunt black feathers
  const tail = new THREE.Group(); tail.position.set(-0.61, 0.755, 0); tail.rotation.z = -0.12; inner.add(tail);
  const quill = (l, w, y, a) => { const g = loft([[0, 0, 0, 0, 0], [-0.04, 0, 0.03, 0.03, w * 0.6], [-l * 0.5, 0, 0.028, 0.028, w], [-l * 0.86, 0, 0.02, 0.02, w * 0.86], [-l * 0.97, 0, 0.014, 0.014, w * 0.45], [-l, 0, 0, 0, 0]], 24, 18); flip(g, -1); g.rotateY(a); g.translate(0, y, 0); return g; };
  part(join([quill(0.26, 0.07, 0.012, 0), quill(0.235, 0.065, -0.004, 0.38), quill(0.235, 0.065, -0.004, -0.38)]), paint(INK), { parent: tail });

  // wings: a round shoulder over three long feathers, moulded to the body's side
  const sideAt = (x, y) => { // half width of the body here
    let lo = 0, hi = 1; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; mixRow(BODY, m)[0] < x ? (lo = m) : (hi = m); }
    const [, cy, up, dn, w] = mixRow(BODY, lo), q = clamp((y - cy) / Math.max(0.05, y > cy ? up : dn), -0.93, 0.93); return w * Math.sqrt(1 - q * q);
  };
  const SH = [0.25, 0.815]; // the shoulder joint
  const feather = (S, lift, thick, angle) => (side) => {
    const ca = Math.cos(angle), sa = Math.sin(angle);
    return skin(40, 24, (u, a, o) => {
      const [x, y, up, dn] = mixRow(S, u), c = Math.cos(a), X0 = x, Y0 = y + c * Math.max(0, c > 0 ? up : dn), X = SH[0] + X0 * ca - Y0 * sa, Y = SH[1] + X0 * sa + Y0 * ca;
      const z = Math.max(0.15, sideAt(clamp(X, -0.55, 0.44), Y)) + lift + Math.sin(a) * thick * Math.min(1, Math.sin(Math.PI * clamp(u, 0, 1)) * 2.2);
      o.set(X - SH[0], Y - SH[1], side * z);
    });
  };
  const leaf = (l, w, back = 0) => [[back, 0, 0, 0], [back - 0.03, 0, w * 0.45, w * 0.45], [-l * 0.25, 0, w * 0.9, w * 0.9], [-l * 0.55, 0, w, w], [-l * 0.8, 0.0, w * 0.8, w * 0.78], [-l * 0.95, 0.0, w * 0.4, w * 0.38], [-l, 0, 0, 0]];
  const primaries = [feather(leaf(1.02, 0.07), 0.03, 0.018, 0.03), feather(leaf(0.86, 0.09), 0.048, 0.018, 0.15), feather(leaf(0.69, 0.11), 0.066, 0.018, 0.29)];
  const covert = feather([[0.1, -0.02, 0, 0], [0.085, -0.02, 0.08, 0.09], [0, -0.02, 0.15, 0.18], [-0.14, -0.03, 0.165, 0.185], [-0.3, -0.035, 0.135, 0.145], [-0.43, -0.04, 0.08, 0.08], [-0.48, -0.045, 0, 0]], 0.1, 0.034, 0.1);
  const quills = canvas(512, 768, (c, w, H) => { // a tone per feather, and the cut between them drawn along each lower edge
    const h = H / 3;
    ["#8a6750", "#6f5141", "#543d33"].forEach((tone, k) => {
      c.save(); c.translate(0, k * h); c.fillStyle = tone; c.fillRect(0, 0, w, h); c.fillStyle = "#33251f";
      c.beginPath(); c.moveTo(w * 0.2, h / 2); c.lineTo(w * 0.6, h * 0.435); c.lineTo(w * 0.93, h * 0.41); c.lineTo(w * 0.985, 0); c.lineTo(w, 0); c.lineTo(w, h); c.lineTo(w * 0.985, h); c.lineTo(w * 0.93, h * 0.59); c.lineTo(w * 0.6, h * 0.565); c.fill(); c.restore();
    });
  });
  const wings = [1, -1].map((side) => {
    const w = new THREE.Group(); w.position.set(SH[0], SH[1], 0); inner.add(w);
    part(join(primaries.map((f, k) => { const g = flip(f(side), -side), t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setY(i, (t.getY(i) + k) / 3); return g; })), paint("#ffffff", { map: quills }), { parent: w });
    part(flip(covert(side), -side), paint("#9c7a5e"), { parent: w });
    return w;
  });

  // --- neck: one S curve, re-skinned as it moves -------------------------------------------------------------------
  const A = new THREE.Vector3(0.21, 0.72, 0), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), c0 = new THREE.Vector3(), T = new THREE.Vector3(), Nn = new THREE.Vector3(), Z = new THREE.Vector3();
  const RAD = [[0.2], [0.2], [0.19], [0.146], [0.108], [0.09], [0.083], [0.081], [0.08], [0.05]];
  let tuck = 0.25; // how far the throat hides inside the breast
  let ring = -1, rad = 0;
  const neckAt = (u, a, o) => {
    if (u !== ring) { // the frame is shared by the whole ring
      const s = 1 - u; ring = u; rad = mixRow(RAD, u)[0];
      c0.set(0, 0, 0).addScaledVector(A, s * s * s).addScaledVector(B, 3 * s * s * u).addScaledVector(C, 3 * s * u * u).addScaledVector(D, u * u * u);
      T.set(0, 0, 0).addScaledVector(A, -s * s).addScaledVector(B, s * s - 2 * s * u).addScaledVector(C, 2 * s * u - u * u).addScaledVector(D, u * u).normalize();
      Z.set(0, 0, 1).addScaledVector(T, -T.z).normalize(); Nn.crossVectors(Z, T);
    }
    const r = rad * (1 - tuck * Math.max(0, -Math.cos(a)) * Math.max(0, 1 - u / 0.45));
    o.copy(c0).addScaledVector(Nn, Math.cos(a) * r).addScaledVector(Z, Math.sin(a) * r);
  };
  /** Where throat meets breast, light it as the breast, so the shade runs across the join unbroken. */
  const settle = (g) => {
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let k = 0; k < P.length; k += 3) {
      const m = 1 - ss(((k / 3 / 29) | 0) / 44 - 0.3, 0.26); if (m <= 0) continue;
      T.set((P[k] - 0.16) / 0.19, (P[k + 1] - 0.76) / 0.1, P[k + 2] / 0.09).normalize();
      Z.fromArray(N, k).lerp(T, m).normalize().toArray(N, k);
    }
  };
  const head = new THREE.Group(); head.rotation.order = "YZX"; inner.add(head);
  function pose(e, turn) { // e: 0 upright, 1 thrust forward, <0 pulled back
    const f = clamp(e, -0.4, 1.25);
    D.set(0.36 + f * 0.37, 1.53 - f * 0.42 - Math.max(0, -f) * 0.1, Math.sin(-turn) * 0.03);
    B.set(0.76 - f * 0.04, 0.97 - Math.max(0, f) * 0.13, 0);
    C.set(0.07 + f * 0.52, 1.17 - f * 0.03, 0);
    tuck = 0.25 - 0.22 * clamp(f, 0, 1);
    head.position.set(D.x + Math.cos(turn) * 0.045, D.y, D.z - Math.sin(turn) * 0.045); head.rotation.set(0, turn, e * 0.02);
  }
  pose(0, 0);
  const neckGeo = skin(44, 28, neckAt);
  const neckMap = canvas(1024, 256, (c, w, h) => { // the black stocking; its hem dips at the nape
    c.fillStyle = CHEST; c.fillRect(0, 0, w, h); c.fillStyle = INK; c.beginPath(); c.moveTo(w, 0);
    for (let y = 0; y <= h; y += 4) c.lineTo(w * (0.475 + 0.02 * Math.cos((y / h) * Math.PI * 2)), y);
    c.lineTo(w, h); c.fill();
  });
  part(neckGeo, paint("#ffffff", { map: neckMap }), { parent: inner });

  // --- head ---------------------------------------------------------------------------------------------------------
  const skullGeo = loft([[-0.145, 0.03, 0, 0, 0], [-0.13, 0.03, 0.055, 0.065, 0.06], [-0.075, 0.03, 0.105, 0.125, 0.112], [0, 0.03, 0.122, 0.15, 0.13], [0.08, 0.02, 0.108, 0.13, 0.12], [0.15, 0.0, 0.082, 0.09, 0.092], [0.2, -0.012, 0.05, 0.055, 0.06], [0.215, -0.015, 0, 0, 0]], 44, 36);
  const strap = (x, y) => { // the chinstrap: broad under the jaw, a rounded finger up behind the eye
    const X = x + 0.02 + (y + 0.03) * 0.35, top = 0.055, hw = 0.062 - 0.012 * clamp((y + 0.1) / 0.15, 0, 1), yy = Math.max(0, y - (top - hw));
    return hw - Math.hypot(X, yy);
  };
  part(skullGeo, paint("#ffffff", { map: markings(skullGeo, 44, 36, 512, 512, INK, [[MILK, strap]]) }), { parent: head });
  // bill: a proper wedge with a nail at the tip; the lower half is hinged at the jaw
  const billTop = loft([[0.1, 0, 0, 0, 0], [0.115, 0.0, 0.07, 0.03, 0.074], [0.185, -0.012, 0.066, 0.026, 0.072], [0.255, -0.024, 0.044, 0.022, 0.06], [0.32, -0.034, 0.031, 0.02, 0.048], [0.36, -0.041, 0.022, 0.022, 0.032], [0.375, -0.046, 0, 0, 0]], 32, 24);
  part(billTop, paint(BILL), { parent: head });
  const tint = (g, v) => { const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, 0.5, v); return g; }; // borrow one colour of the eye's paint
  const face = [1, -1].map((s) => tint(ball(0.012, 12).scale(1.7, 0.7, 0.5).rotateZ(-0.2).translate(0.235, 0, s * 0.056), 0.98));
  const jaw = new THREE.Group(); jaw.position.set(0.1, -0.03, 0); head.add(jaw);
  part(loft([[0, 0, 0, 0, 0], [0.02, -0.014, 0.01, 0.036, 0.062], [0.1, -0.018, 0.008, 0.03, 0.056], [0.19, -0.022, 0.008, 0.022, 0.042], [0.228, -0.024, 0.006, 0.012, 0.026], [0.24, -0.024, 0, 0, 0]], 28, 20), paint(BILL), { parent: jaw });
  const tongue = loft([[0, -0.012, 0, 0, 0], [0.02, -0.01, 0.013, 0.012, 0.038], [0.1, -0.012, 0.016, 0.01, 0.036], [0.165, -0.008, 0.013, 0.01, 0.026], [0.2, 0, 0, 0, 0]], 20, 14);
  const lick = part(tongue, paint("tomato"), { parent: jaw, line: 0, cast: false });

  // eyes: a bead, and the lid that says it has seen your code
  const lids = [];
  for (const s of [1, -1]) {
    const eye = new THREE.Group(); eye.position.set(0.078, 0.06, s * 0.073); eye.rotation.set(0, s * 0.42, 0); head.add(eye);
    eye.updateMatrix();
    face.push(ball(0.051, 32).rotateX(s * (Math.PI / 2 + 0.16)).rotateY(s * 0.24).applyMatrix4(eye.matrix), tint(ball(0.0085, 12).scale(1, 1, 0.4).translate(0.007, 0.003, s * 0.0495), 0.2).rotateY(s * 0.24).applyMatrix4(eye.matrix));
    const lid = part(new THREE.SphereGeometry(0.054, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), paint("#4b4b5b", { side: THREE.DoubleSide }), { parent: eye, cast: false, line: 0 });
    lids.push([lid, s]);
  }
  const bead = canvas(16, 256, (c, w, h) => { c.fillStyle = MILK; c.fillRect(0, 0, w, h); c.fillStyle = "#20202b"; c.fillRect(0, 0, w, h * 0.135); });
  part(join(face), paint("#ffffff", { map: bead, flat: 1 }), { parent: head, line: 0, cast: false });

  // --- life ---------------------------------------------------------------------------------------------------------
  const spring = (k, d) => ({ x: 0, v: 0, to(want, dt) { this.v += ((want - this.x) * k - this.v * d) * dt; return (this.x += this.v * dt); } });
  const thrust = spring(260, 15), open = spring(900, 38), flare = spring(170, 11), turn = spring(46, 12.5), rock = spring(150, 8);
  const REST = -0.3; turn.x = REST; let want = REST, honk = 9, air = 0, airTo = 0, beat = 0;
  return {
    group, mass: 1.3, reach: -0.9, radius: 1.05, yaw: -0.35,
    play() { honk = 0; },
    flap(on) { airTo = on; },
    /** x -1..1: where to look, left to right */
    look(x) { const k = (clamp(x, -1, 1) + 1) / 2; want = -2.3 + k * 2.4; },
    update(dt, t) {
      dt = Math.min(dt, 1 / 30); honk += dt; const h = honk, n = dt > 1 / 90 ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const d = dt / n;
        thrust.to(h < 0.13 ? -0.3 : h < 0.72 ? 1 : 0, d);
        open.to((h > 0.17 && h < 0.4) || (h > 0.48 && h < 0.72) ? 1 : 0, d);   // honk, honk
        flare.to(h > 0.12 && h < 0.7 ? 1 : 0, d);
        rock.to(h < 0.13 ? 0.6 : h < 0.7 ? -1 : 0, d);
        turn.to(h < 0.8 ? want * 0.3 : want, d);
      }
      const breath = Math.sin(t * 1.7);
      pose(thrust.x + breath * 0.008, turn.x); neckGeo.refresh(); settle(neckGeo);
      head.rotation.z += open.x * 0.16; head.rotation.x = 0;
      jaw.rotation.z = -Math.max(0, open.x) * 0.8; lick.visible = open.x > 0.06;
      body.rotation.z = rock.x * 0.05; body.position.x = HIP[0] - Math.max(0, thrust.x) * 0.045;
      inner.scale.set(1, 1 + breath * 0.004, 1 + breath * 0.008);
      air += (airTo - air) * Math.min(1, dt * 14); beat += dt * 27; const f = Math.max(0, flare.x) * (1 - air), k = air * (0.75 + Math.sin(beat) * 0.6); // the body stops the wings on the way back
      wings.forEach((w, i) => { const s = i ? -1 : 1; w.rotation.set(s * (-f * 0.1 - k * 1.15), s * (f * 0.26 + k * 0.2), -f * 0.16); });
      tail.rotation.z = -0.12 - flare.x * 0.25;
      const b = (t + 1.5) % 6.1, shut = b < 0.42 ? Math.sin((b / 0.42) * Math.PI) ** 0.6 : 0, wide = Math.max(0, open.x);
      for (const [lid, s] of lids) lid.rotation.set(s * (-0.17 + shut * 1.22 - wide * 0.45), 0, -0.13 - wide * 0.1);
    },
  };
}
