// Sundays with friends: an 18-panel volleyball on a pull cord. Real panels over a dark core, so every seam is a clean line.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export default function volleyball(kit) {
  const { THREE, paint, part, canvas, donut, ball, rod, lathe } = kit;
  const V = (...a) => new THREE.Vector3(...a);
  const group = new THREE.Group(), R = 0.76, CY = -0.98;

  const flat = (g, u = 0) => {      // same attributes everywhere; u picks a swatch
    g = g.index ? g.toNonIndexed() : g;
    g.setAttribute("uv", new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count * 2 }, (_, i) => (i % 2 ? 0.5 : u)), 2));
    return g;
  };

  // A pillow lying on the sphere. n = face, b = long axis; (cu, hu) (cv, hv) centre and half size in face units (-1..1).
  function pillow(n, b, cu, hu, cv, hv, { corner = 0.07, puff = 0.024, round = 0.09, base = 0, nu = 14, nv = 26, warp = Math.PI / 4 } = {}) {
    const a = b.clone().cross(n), pos = [], idx = [];
    const ease = (k) => Math.sign(k) * (1 - (1 - Math.abs(k)) ** 1.8);   // more rows near the edges
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const y = ease((j / nv) * 2 - 1) * hv, cut = Math.max(0, Math.abs(y) - (hv - corner));
      const ext = hu - corner + Math.sqrt(Math.max(0, corner * corner - cut * cut)), x = ease((i / nu) * 2 - 1) * ext;
      const f = Math.min(1, Math.min(ext - Math.abs(x), hv - Math.abs(y)) / round), h = base + puff * Math.sqrt(1 - (1 - f) ** 2);
      const p = n.clone().addScaledVector(a, Math.tan((cu + x) * warp)).addScaledVector(b, Math.tan((cv + y) * warp)).setLength(R + h);
      pos.push(p.x, p.y, p.z);
      if (i < nu && j < nv) { const q = j * (nu + 1) + i, r = q + nu + 1; idx.push(q, q + 1, r + 1, q, r + 1, r); }
    }
    const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals(); return g;
  }

  const bounce = new THREE.Group(); bounce.position.y = CY; group.add(bounce);       // squash happens here
  const spin = new THREE.Group(); bounce.add(spin);
  const skin = new THREE.Group(); spin.add(skin); skin.rotation.set(0.62, -0.62, 0.2);

  part(ball(R + 0.004, 56), "ink", { parent: skin, line: 1.2 });
  const AX = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)], G = 0.021;
  ["cobalt", "yolk", "milk"].forEach((color, k) => {
    const list = [];
    for (const s of [1, -1]) for (const c of [-1, 0, 1]) list.push(flat(pillow(AX[k].clone().multiplyScalar(s), AX[(k + 1) % 3], c * (2 / 3), 1 / 3 - G, 0, 1 - G)));
    part(mergeGeometries(list), paint(color, { gloss: 0.7 }), { parent: skin, line: 1.4 });
  });

  // the plaster it earned, and the valve
  const sw = canvas(256, 8, (c) => ["#ff9dc4", "#ffd3e4", "#20202b", "#cfd4de"].forEach((f, i) => { c.fillStyle = f; c.fillRect(i * 64, 0, 64, 8); }));
  const inv = new THREE.Quaternion().setFromEuler(skin.rotation).invert();
  const n = V(0.34, -0.33, 0.9).normalize().applyQuaternion(inv), b = V(0.8, 0.52, 0).applyQuaternion(inv); b.addScaledVector(n, -b.dot(n)).normalize();
  part(mergeGeometries([
    flat(pillow(n, b, 0, 0.111, 0, 0.301, { corner: 0.105, puff: 0.005, round: 0.01, base: 0.026, nu: 10, nv: 22, warp: 1 }), 0.62),
    flat(pillow(n, b, 0, 0.1, 0, 0.29, { corner: 0.095, puff: 0.018, round: 0.02, base: 0.03, nu: 10, nv: 22, warp: 1 }), 0.12),
    flat(pillow(n, b, 0, 0.075, 0, 0.09, { corner: 0.02, puff: 0.012, round: 0.02, base: 0.044, nu: 8, nv: 8, warp: 1 }), 0.37),
  ]), paint("#ffffff", { map: sw }), { parent: skin, line: 1.1, cast: false });
  const vn = V(-0.42, 0.62, 0.66).normalize().applyQuaternion(inv), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), vn);
  const valve = part(mergeGeometries([flat(donut(0.032, 0.009, 24), 0.87), flat(ball(0.024, 16).scale(1, 1, 0.5), 0.62)]), paint("#ffffff", { map: sw }), { parent: skin, line: 0.8, cast: false });
  valve.position.copy(vn).multiplyScalar(R + 0.022); valve.quaternion.copy(q);

  // steel cap rides with the ball; ring and cord stay with the string
  part(lathe([[0.15, R - 0.02], [0.15, R + 0.03], [0.135, R + 0.05], [0.06, R + 0.062], [0.05, R + 0.075], [0.022, R + 0.075]], 36), paint("steel", { gloss: 0.5 }), { parent: bounce, line: 1.2 });
  part(mergeGeometries([flat(donut(0.06, 0.02, 28).translate(0, -0.08, 0)), flat(rod(0.016, 0.5, 0.016, 12).translate(0, -0.385, 0))]), paint("steel", { gloss: 0.5 }), { parent: group, line: 1.2 });

  const TAU = Math.PI * 2;
  let y = 0, v = 0, sq = 0, sv = 0, ang = 0, w = 0, goal = 0;
  return {
    group, mass: 0.7, reach: 0.98, radius: 0.8, yaw: 0.25,
    play() { v -= 2.6; sv -= 7; goal = (Math.round(goal / TAU) + 1) * TAU; w += 6; },
    update(dt) {
      // hangs on an elastic cord: drops, then is flung up until the cap knocks on the ring
      v += (-y * 230 - v * 4.6) * dt; y += v * dt;
      if (y > 0.035 && v > 0) { sv -= v * 3.2; v *= -0.45; y = 0.035; }
      sv += (-sq * 420 - sv * 13) * dt; sq += sv * dt;
      const k = Math.max(-0.2, Math.min(0.2, sq + -y * 0.5));
      w += ((goal - ang) * 26 - w * 8.6) * dt; ang += w * dt;
      if (goal > TAU * 4 && Math.abs(goal - ang) < 1e-3) { ang -= goal; goal = 0; }
      bounce.position.y = CY + y - k * 0.4; bounce.scale.set(1 - k * 0.5, 1 + k, 1 - k * 0.5); spin.rotation.y = ang;
    },
  };
}
