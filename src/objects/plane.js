// TowerAI: a jetliner wearing the controller's headset. The headset hangs from the string and the plane rolls inside it.
// Built nose to -x, wings along z; `pose` then turns the nose towards the room.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export default function plane(kit) {
  const { THREE, paint, part, canvas, donut, rod, lathe, cut, worm, ball } = kit;
  const fuse = (...list) => mergeGeometries(list.map((g) => {
    g = g.index ? g.toNonIndexed() : g;
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    return g;
  }));
  const RED = "#e8261c", INK = "#20202b", R = 0.33, NOSE = -0.66, LEN = 1.54, AXIS = -0.52;
  const group = new THREE.Group(), pose = new THREE.Group(), jet = new THREE.Group();
  group.add(pose); pose.rotation.order = "YZX"; pose.scale.setScalar(0.85); jet.position.y = AXIS; pose.add(jet);

  // ---- fuselage: one skin, so everything printed on it wraps
  const girth = (s) => {
    if (s < 0.36) return R * (1 - (1 - s / 0.36) ** 2.9) ** 0.5;
    if (s < 0.55) return R;
    const k = (s - 0.55) / 0.45; return R * (1 - 0.86 * k ** 1.9) * (k > 0.95 ? Math.sqrt(Math.max(0, 1 - ((k - 0.95) / 0.05) ** 2)) : 1);
  };
  const rise = (s) => (s < 0.55 ? 0 : R * 0.62 * ((s - 0.55) / 0.45) ** 1.8);
  const skin = (() => {
    const N = 90, K = 64, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const q = i / N, s = q < 0.35 ? 0.36 * (1 - Math.cos(q / 0.35 * Math.PI / 2)) : q > 0.9 ? 0.93 + 0.07 * Math.sin((q - 0.9) / 0.1 * Math.PI / 2) : 0.36 + (q - 0.35) / 0.55 * 0.57;
      for (let j = 0; j <= K; j++) { const a = j / K * 2 * Math.PI, r = Math.max(girth(s), 1e-4); pos.push(NOSE + s * LEN, rise(s) - Math.cos(a) * r, Math.sin(a) * r); uv.push(s, j / K); }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) { const a = i * (K + 1) + j, b = a + K + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const n = g.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3();
    for (let i = 0; i <= N; i++) { const a = i * (K + 1), b = a + K; v.fromBufferAttribute(n, a).add(w.fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
    for (let j = 0; j <= K; j++) { n.setXYZ(j, -1, 0, 0); n.setXYZ(N * (K + 1) + j, 1, 0, 0); }
    return g;
  })();
  const print = canvas(2048, 1024, (c, w, h) => {
    c.fillStyle = "#fffdf7"; c.fillRect(0, 0, w, h);
    for (const side of [0, 1]) {               // lower half of the canvas is the +z side; the other is the same, turned over
      c.save(); if (side) { c.translate(0, h); c.scale(1, -1); }
      const y = (v) => h * (1 - v);
      c.fillStyle = RED; c.beginPath(); c.moveTo(0, h);
      for (let i = 0; i <= 400; i++) { const s = i / 400, q = (rise(s) + 0.225) / Math.max(girth(s), 1e-4); c.lineTo(s * w, q < 1 ? y(Math.acos(q) / 2 / Math.PI) : h); }   // a level waterline
      c.lineTo(w, h); c.fill();
      c.save(); c.translate(470, y(0.212)); c.scale(side ? -1 : 1, side ? -0.4 : 0.4); if (side) c.scale(1, -1);
      c.fillStyle = INK; c.font = "76px 'Gasoek One', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("TowerAI", 0, 0); c.restore();
                                     // belly
      c.fillStyle = INK;
      for (let i = 0; i < 9; i++) { const x = 1010 + i * 78; c.beginPath(); c.roundRect(x, y(0.3), 34, 50, 16); c.fill(); }
      for (let i = 0; i < 3; i++) { c.beginPath(); c.roundRect(505 + i * 78, y(0.3), 34, 50, 16); c.fill(); }
      // windscreen: one wide pane to the centre post and a small one at the side
      c.beginPath(); c.moveTo(150, y(0.488)); c.lineTo(255, y(0.488)); c.lineTo(290, y(0.372)); c.lineTo(168, y(0.372)); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(170, y(0.36)); c.lineTo(294, y(0.36)); c.quadraticCurveTo(330, y(0.3), 318, y(0.272)); c.lineTo(222, y(0.272)); c.closePath(); c.fill();
      c.restore();
    }
  });
  part(skin, paint("#fff", { map: print, gloss: 0.35 }), { parent: jet });

  // ---- wings
  const slab = (pts, d, bevel) => { const s = new THREE.Shape(); const n = pts.length;
    pts.forEach((p, i) => { const q = pts[(i + n - 1) % n], m = pts[(i + 1) % n], k = (u) => { const l = Math.hypot(u[0] - p[0], u[1] - p[1]); return Math.min(p[2] / l, 0.5); }, a = k(q), b = k(m);
      const A = [p[0] + (q[0] - p[0]) * a, p[1] + (q[1] - p[1]) * a], Z = [p[0] + (m[0] - p[0]) * b, p[1] + (m[1] - p[1]) * b]; i ? s.lineTo(...A) : s.moveTo(...A); s.quadraticCurveTo(p[0], p[1], ...Z); });
    s.closePath(); return cut(s, d, bevel, 10); };
  const flat = (g, side, lift) => (side > 0 ? g.rotateX(Math.PI / 2) : g.rotateX(-Math.PI / 2)).rotateX(-side * lift);
  const wing = (side) => flat(slab([[0.2, 0.1, 0], [0.62, 0.1, 0], [0.62, 0.42, 0.08], [0.82, 0.9, 0.07], [0.64, 0.9, 0.1], [0.24, 0.26, 0.05]], 0.03, 0.026), side, 0.13).translate(0, -0.17, 0);
  part(fuse(wing(1), wing(-1)), paint("#dfe3ec"), { parent: jet });
  const stab = (side) => flat(slab([[0.68, 0.02, 0], [0.92, 0.02, 0], [1.0, 0.36, 0.06], [0.88, 0.36, 0.06]], 0.02, 0.02), side, 0.12).translate(0, 0.13, 0);
  const fin = slab([[0.52, 0.2, 0], [0.88, 0.16, 0], [1.06, 0.66, 0.06], [0.87, 0.66, 0.08], [0.7, 0.36, 0.14]], 0.03, 0.025);
  const winglet = (side) => slab([[0.68, 0, 0.03], [0.82, 0, 0.03], [0.9, 0.19, 0.04], [0.81, 0.19, 0.04]], 0.012, 0.014).rotateX(side * 0.25).translate(0, -0.055, side * 0.905);
  const EZ = 0.47, EY = -0.31, EX = 0.13;
  const alongX = (g, x, y, z) => g.rotateZ(-Math.PI / 2).translate(x, y, z);
  const lip = (z) => donut(0.128, 0.03, 40).rotateY(Math.PI / 2).translate(EX + 0.02, EY, z);
  part(fuse(stab(1), stab(-1), fin, winglet(1), winglet(-1), lip(EZ), lip(-EZ)), paint(RED, { gloss: 0.3 }), { parent: jet });

  // ---- engines
  const pod = (z) => alongX(lathe([[0.125, 0], [0.152, 0.02], [0.166, 0.08], [0.166, 0.13], [0.156, 0.2], [0.136, 0.27], [0.108, 0.33], [0.095, 0.33]], 40), EX + 0.01, EY, z);
  const pylon = (z) => slab([[0.24, 0, 0.02], [0.46, 0, 0.02], [0.54, 0.055, 0], [0.38, 0.055, 0]], 0.03, 0.012).translate(0, EY + 0.12, z);
  part(fuse(pod(EZ), pod(-EZ), pylon(EZ), pylon(-EZ)), "milk", { parent: jet });
  const core = (z) => alongX(lathe([[0, 0], [0.094, 0], [0.085, 0.025], [0.05, 0.035], [0.035, 0.07], [0, 0.085]], 28), EX + 0.33, EY, z);
  part(fuse(core(EZ), core(-EZ)), "ink", { parent: jet });
  const blades = canvas(256, 256, (c, w) => {
    c.fillStyle = INK; c.fillRect(0, 0, w, w); c.translate(w / 2, w / 2);
    c.strokeStyle = "#7d8296"; c.lineWidth = 8; c.lineCap = "round";
    for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(52, 0); c.quadraticCurveTo(84, 4, 112, 26); c.stroke(); }
    c.fillStyle = INK; c.beginPath(); c.arc(0, 0, 58, 0, 7); c.fill();
    c.fillStyle = "#fffdf7"; c.beginPath();    // the white comma painted on every spinner
    for (let i = 0; i <= 40; i++) { const a = i / 40 * 4.4, r = 6 + i / 40 * 44; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    for (let i = 40; i >= 0; i--) { const a = i / 40 * 4.4, k = i / 40, r = 6 + k * 44 - 22 * Math.sin(Math.min(1, k * 1.15) * Math.PI); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.fill();
  });
  const fan = new THREE.CircleGeometry(0.126, 40, 0, Math.PI * 2);
  const fans = [EZ, -EZ].map((z) => part(fan, paint("#fff", { map: blades, flat: 1 }), { parent: jet, at: [EX + 0.03, EY, z], rot: [0, -Math.PI / 2, 0], line: 0, cast: false }));

  // ---- wingtip lights: red to port, white to starboard
  const lamp = (z, col) => part(ball(0.03, 16), paint(col, { emit: 1 }), { parent: jet, at: [0.635, -0.07, z], line: 1, cast: false });
  const lamps = [lamp(0.9, "#ff3b2e"), lamp(-0.9, "#ffffff")], dim = [new THREE.Color("#8d1f1b"), new THREE.Color("#8f93a6")], lit = [new THREE.Color("#ff3b2e"), new THREE.Color("#ffffff")];

  // ---- a control tower on the fin
  const badge = canvas(256, 256, (c) => {
    c.clearRect(0, 0, 256, 256); c.fillStyle = "#fffdf7";
    c.beginPath(); c.moveTo(56, 74); c.lineTo(200, 74); c.lineTo(172, 138); c.lineTo(84, 138); c.closePath(); c.fill();
    c.beginPath(); c.roundRect(76, 44, 104, 20, 8); c.fill(); c.fillRect(121, 12, 14, 34);
    c.beginPath(); c.moveTo(102, 148); c.lineTo(154, 148); c.lineTo(166, 244); c.lineTo(90, 244); c.closePath(); c.fill();
  });
  const tag = (s) => new THREE.PlaneGeometry(0.2, 0.2).rotateY(s > 0 ? 0 : Math.PI).translate(0.86, 0.42, s * 0.0435);
  part(fuse(tag(1), tag(-1)), paint("#fff", { map: badge, flat: 1 }), { parent: jet, line: 0, cast: false });

  // ---- headset: does not roll
  const set = new THREE.Group(); set.position.y = AXIS; pose.add(set);
  const arc = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI; arc.push([0, Math.sin(a) * 0.372, Math.cos(a) * 0.372]); }
  const cup = (side) => lathe([[0, 0], [0.13, 0], [0.15, 0.02], [0.15, 0.06], [0.13, 0.08], [0, 0.08]], 40).rotateX(side * Math.PI / 2).translate(0, 0, side * 0.325);
  part(fuse(
    worm(arc, 0.036, { seg: 60, sides: 12 }), cup(1), cup(-1),
    worm([[0, -0.06, 0.39], [-0.12, -0.17, 0.39], [-0.32, -0.25, 0.34], [-0.52, -0.25, 0.2]], 0.017, { seg: 40, sides: 10 }),
    ball(0.055, 24).scale(1.25, 0.9, 0.9).translate(-0.55, -0.245, 0.175),
  ), "ink", { parent: set });
  const cap = (side) => lathe([[0, 0], [0.095, 0], [0.095, 0.02], [0.08, 0.035], [0, 0.035]], 36).rotateX(side * Math.PI / 2).translate(0, 0, side * 0.4);
  part(fuse(cap(1), cap(-1)), paint(RED, { gloss: 0.3 }), { parent: set, line: 1 });
  part(fuse(donut(0.06, 0.02, 28).translate(0, -0.08, 0), rod(0.05, 0.05, 0.036, 20).translate(0, -0.142, 0)), "steel", { parent: pose });

  const TAU = Math.PI * 2, T = 1.35;
  let from = 0, goal = 0, t = 9, roll = 0, v = 0, dip = 0, dv = 0, spin = 0, rate = 1.2;
  return {
    group, mass: 1.0, reach: 0.55, radius: 1.0, yaw: 0.15,
    play() { from = roll; t = 0; goal = (Math.floor(roll / TAU + 0.3) + 1) * TAU; },
    update(dt, time) {
      const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
      for (let i = 0; i < n; i++) {
        t += h; const u = Math.min(t / T, 1), e = u * u * u * (u * (6 * u - 15) + 10);
        v += ((from + (goal - from) * e - roll) * 190 - v * 21) * h; roll += v * h;
        const want = u < 1 ? Math.sin(u * TAU) * 0.3 * (1 - u * 0.35) : 0;     // nose drops going in, climbs coming out
        dv += ((want - dip) * 70 - dv * 10) * h; dip += dv * h;
        rate += ((t < T ? 34 : 1.2) - rate) * (1 - Math.exp(-h * (t < T ? 7 : 2))); spin += rate * h;
      }
      if (t > 4 && goal) { roll -= goal; from = goal = 0; }
      jet.rotation.x = -roll;
      pose.rotation.set(-0.36, 0.6, -0.16 + dip);
      fans[0].rotation.z = spin; fans[1].rotation.z = spin + 1;
      const b = time % 1.8, on = [b < 0.14 || (b > 0.28 && b < 0.42), b > 0.9 && b < 1.04];
      lamps.forEach((l, i) => l.material.uniforms.uColor.value.copy(on[i] ? lit[i] : dim[i]));
    },
  };
}
