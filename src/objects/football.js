// Plotboard: an American football with tonight's play chalked on its flank. Throw it and the route draws itself.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export default function football(kit) {
  const { THREE, paint, part, canvas, donut, ball, worm } = kit;
  const V = (...a) => new THREE.Vector3(...a);
  const group = new THREE.Group();
  const LEATHER = "#a4552f", L = 0.93, R = 0.515, TILT = 0.3, CY = -0.98;
  const SEAM = 1.02, Q = Math.PI / 2;           // angle of the laced seam (0 = facing us, + = up); four panels

  const fuse = (...list) => mergeGeometries(list.map((g) => {
    g = g.index ? g.toNonIndexed() : g;
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    return g;
  }));

  // The skin: x runs tip to tip, th runs around. Each panel is a little pillow, pulled in at its seams.
  const S = (x, th, off = 0) => {
    const k = Math.max(0, 1 - (x / L) ** 2), pil = Math.sqrt(Math.abs(Math.sin(2 * (th - SEAM))));
    const r = R * k ** 0.7 * (1 - 0.03 * (1 - pil)) + off * Math.min(1, k * 8);
    return V(x, r * Math.sin(th), r * Math.cos(th));
  };
  function skin(x0, x1, t0, t1, off, nx, nt, lip = 0) {
    const pos = [], nor = [], uv = [], idx = [], e = 1e-3;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nt; j++) {
      const x = x0 + (x1 - x0) * (i / nx), th = t0 + (t1 - t0) * (j / nt), cx = Math.min(Math.max(x, -L + 0.004), L - 0.004);
      const p = S(x, th, off), n = S(cx + e, th, off).sub(S(cx - e, th, off)).cross(S(cx, th + 0.03, off).sub(S(cx, th - 0.03, off))).normalize();
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(i / nx, j / nt);
      if (i < nx && j < nt) { const a = i * (nt + 1) + j, b = a + nt + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
    }
    if (lip) for (const [x, s] of [[x0, -1], [x1, 1]]) for (let j = 0; j <= nt; j++) {   // turned-down edges
      const th = t0 + (t1 - t0) * (j / nt), n = pos.length / 3;
      for (const o of [-lip, off]) { const p = S(x, th, o); pos.push(p.x, p.y, p.z); nor.push(s, 0, 0); uv.push(0, 0); }
      if (j < nt) s < 0 ? idx.push(n, n + 1, n + 3, n, n + 3, n + 2) : idx.push(n, n + 3, n + 1, n, n + 2, n + 3);
    }
    const g = new THREE.BufferGeometry(); g.setIndex(idx);
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return g;
  }

  const tilt = new THREE.Group(); tilt.position.y = CY; tilt.rotation.z = TILT; group.add(tilt);
  const spin = new THREE.Group(); tilt.add(spin);
  part(skin(-L, L, 0, Math.PI * 2, 0, 64, 88), LEATHER, { parent: spin, line: 1.5 });

  const seams = [0, 1, 2, 3].map((k) => worm(Array.from({ length: 21 }, (_, i) => S((i / 10 - 1) * (L - 0.02), SEAM + k * Q, -0.001).toArray()), 0.0075, { seg: 50, sides: 6 }));
  part(fuse(...seams), "ink", { parent: spin, line: 0, cast: false });
  part(fuse(...[-1, 1].map((s) => skin(Math.min(s * 0.52, s * 0.635), Math.max(s * 0.52, s * 0.635), 0, Math.PI * 2, 0.016, 4, 88, 0.02))), "milk", { parent: spin, line: 1.1, cast: false });

  // laces: one long strand, six fat stitches over it
  const laces = [worm([-0.335, -0.31, -0.15, 0, 0.15, 0.31, 0.335].map((x, i) => S(x, SEAM, i % 6 ? 0.016 : -0.03).toArray()), 0.02, { seg: 40, sides: 10 })];
  for (let i = 0; i < 6; i++) {
    const x = -0.25 + i * 0.1;
    laces.push(worm([-0.235, -0.2, -0.1, 0, 0.1, 0.2, 0.235].map((d, k) => S(x, SEAM + d, [-0.03, 0.012, 0.036, 0.046, 0.036, 0.012, -0.03][k]).toArray()), 0.026, { seg: 20, sides: 10 }));
  }
  part(fuse(...laces), "milk", { parent: spin, line: 1.1, cast: false });

  // the chalk. Bezier for the route so a part of it can be drawn.
  const P = [[275, 590], [470, 690], [610, 560], [640, 400], [665, 270], [740, 190], [880, 168]];
  const bez = (a, b, c, d, t) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); };
  const route = Array.from({ length: 61 }, (_, i) => (i <= 30 ? bez(P[0], P[1], P[2], P[3], i / 30) : bez(P[3], P[4], P[5], P[6], (i - 30) / 30)));
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dust = Array.from({ length: 1500 }, () => [rnd() * 1024, rnd() * 768, 1 + rnd() * 2.6]);
  const chalk = (upto) => (c, w, h) => {
    c.fillStyle = LEATHER; c.fillRect(0, 0, w, h);
    c.strokeStyle = "#fffdf7"; c.lineCap = c.lineJoin = "round"; c.lineWidth = 25;
    const line = (...p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
    for (const [x, y, a] of [[195, 205, 0.3], [150, 380, 2], [180, 560, 1]]) { c.beginPath(); c.ellipse(x, y, 48, 54, a, a, a + 6.5); c.stroke(); }
    for (const [x, y] of [[455, 220], [480, 465], [815, 450]]) { line([x - 44, y - 48], [x + 46, y + 46]); line([x + 44, y - 50], [x - 42, y + 50]); }
    const n = Math.round(upto * 60);
    if (n > 0) {
      c.strokeStyle = "#ffc21c"; c.lineWidth = 30; const p = route.slice(0, Math.max(2, n + 1)); line(...p);
      const [bx, by] = p[p.length - 1], [ax, ay] = p[Math.max(0, p.length - 5)], d = Math.atan2(by - ay, bx - ax);
      line(...[2.45, 0, -2.45].map((q) => (q ? [bx + Math.cos(d + q) * 78, by + Math.sin(d + q) * 78] : [bx, by])));
    }
    c.fillStyle = LEATHER; for (const [x, y, r] of dust) c.fillRect(x, y, r * 2, r);
  };
  const board = canvas(1024, 768, chalk(1));
  const flank = (k) => skin(-0.47, 0.47, SEAM - Q * k - Q + 0.06, SEAM - Q * k - 0.06, 0.004, 24, 20);
  part(fuse(flank(0), flank(2)), paint("#ffffff", { map: board }), { parent: spin, line: 1.5, cast: false });

  // the cradle: two wire collars it can spin in, a cable up to the ring
  const XC = 0.725, rc = S(XC, SEAM + Q / 2).setX(0).length() + 0.012;
  const up = (s) => V(s * XC, rc + 0.02, 0).applyAxisAngle(V(0, 0, 1), TILT).add(V(0, CY, 0));
  const collar = (s) => donut(rc, 0.02, 40).rotateY(Q).translate(s * XC, 0, 0).rotateZ(TILT).translate(0, CY, 0);
  const cable = (s) => { const a = up(s), b = V(s * 0.012, -0.125, 0); return worm([a.toArray(), a.clone().lerp(b, 0.5).toArray(), b.toArray()], 0.013, { seg: 8, sides: 8 }); };
  const bead = (s) => { const a = up(s); return ball(0.036, 16).translate(a.x, a.y, a.z); };
  part(fuse(collar(1), collar(-1), cable(1), cable(-1), bead(1), bead(-1), donut(0.06, 0.02, 28).translate(0, -0.08, 0), ball(0.034, 16).translate(0, -0.15, 0)), paint("steel", { gloss: 0.5 }), { parent: group, line: 1.2 });

  const TAU = Math.PI * 2;
  let t = 9, ang = 0, from = 0, to = 0, drawn = 20, nod = 0, nv = 0;
  return {
    group, mass: 1.0, reach: 0.95, radius: 0.92, yaw: 0.22,
    play() { t = 0; from = ang; to = (Math.floor(ang / TAU + 0.02) + 5) * TAU; nv += 1.5; },
    update(dt) {
      if (t < 9) {
        t += dt;
        const k = Math.min(1, t / 1.35), e = 1 - (1 - k) ** 3;
        ang = from + (to - from) * e;
        if (k === 1) ang = to % TAU;
        if (k === 1) from = to = ang;
        const n = Math.max(0, Math.min(20, Math.floor((t - 0.95) / 0.055)));
        if (n !== drawn) { drawn = n; board.redraw(chalk(n / 20)); }
        if (t > 2.4) t = 9;
      }
      nv += (-nod * 150 - nv * 9) * dt; nod += nv * dt;
      spin.rotation.x = -ang; spin.position.x = nod * 0.35;     // it lunges a touch in its collars
    },
  };
}
