// nutri.ai: a milk carton that gets scanned. The pear is expecting, and the claim on the front has a footnote.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export default function carton(kit) {
  const { THREE, paint, part, canvas, box, rod, donut, cut, plate } = kit;
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  body.rotation.y = -0.22;                       // a little extra turn so the barcode side is well in view
  const W = 0.8, H = 0.98, TOP = -0.66, h = W / 2, CY = TOP - H / 2;

  // A rounded box with true flats. RoundedBoxGeometry leans its face normals unless every side is 1,
  // so take the unit one and push its corners out to size.
  const block = (w, h, d, r, s = 5) => {
    const g = box(1, 1, 1, 0.1, s), p = g.attributes.position, n = g.attributes.normal;
    const at = (v, m, size) => Math.sign(v) * (size / 2 - r) + m * r;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, at(p.getX(i), n.getX(i), w), at(p.getY(i), n.getY(i), h), at(p.getZ(i), n.getZ(i), d));
    return g;
  };

  // ---- printed wrap: front panel | barcode panel, repeated on the far sides as real cartons do
  const PW = 768, PH = 941;
  const pear = (c, x, y, s) => {
    c.save(); c.translate(x, y); c.scale(s, s); c.beginPath(); c.moveTo(0, -150);
    c.bezierCurveTo(52, -150, 62, -104, 72, -62); c.bezierCurveTo(86, -12, 146, 18, 146, 92);
    c.bezierCurveTo(146, 168, 78, 196, 0, 196); c.bezierCurveTo(-72, 196, -118, 160, -118, 96);
    c.bezierCurveTo(-118, 30, -78, -4, -66, -62); c.bezierCurveTo(-58, -108, -50, -150, 0, -150); c.closePath(); c.restore();
  };
  const wrap = canvas(PW * 2, PH, (c) => {
    c.fillStyle = "#fffdf7"; c.fillRect(0, 0, PW * 2, PH);
    // leaf ground with one long wave that carries on round the corner
    c.fillStyle = "#12a470"; c.beginPath(); c.moveTo(0, PH); c.lineTo(0, 690);
    c.bezierCurveTo(180, 590, 440, 640, 768, 800); c.bezierCurveTo(960, 870, 1300, 850, 1536, 690); c.lineTo(1536, PH); c.fill();
    c.fillStyle = "#20202b"; c.textAlign = "center"; c.textBaseline = "alphabetic";
    c.font = "158px 'Gasoek One', sans-serif"; const w = c.measureText("nutri.ai").width, k = Math.min(1, 610 / w);
    c.save(); c.translate(PW / 2 - 14, 205); c.scale(k, k); c.fillText("nutri.ai", 0, 0); c.restore();
    c.font = "800 78px 'Rethink Sans', sans-serif"; c.fillText("1", PW / 2 + (w * k) / 2 + 10, 128);
    // the pear, cut open
    const x = PW / 2 - 6, y = 560; c.lineJoin = c.lineCap = "round";
    c.strokeStyle = "#20202b"; c.lineWidth = 20; c.beginPath(); c.moveTo(x, y - 200); c.quadraticCurveTo(x + 4, y - 250, x + 30, y - 278); c.stroke();
    c.fillStyle = "#12a470"; c.beginPath(); c.moveTo(x + 18, y - 236); c.quadraticCurveTo(x + 70, y - 312, x + 160, y - 262); c.quadraticCurveTo(x + 100, y - 190, x + 18, y - 236); c.fill(); c.lineWidth = 11; c.stroke();
    pear(c, x, y, 1.42); c.fillStyle = "#ff9dc4"; c.fill(); c.lineWidth = 11; c.stroke();
    pear(c, x + 3, y + 8, 1.14); c.fillStyle = "#fffdf7"; c.fill();
    c.fillStyle = "#ffc21c"; pear(c, x + 14, y + 112, 0.5); c.fill(); c.lineWidth = 9; c.stroke();
    c.beginPath(); c.moveTo(x + 14, y + 36); c.lineTo(x + 24, y + 16); c.stroke();
    // barcode panel
    const bx = PW + 74, by = 74, bw = PW - 148, bh = 580;
    c.fillStyle = "#20202b"; const bars = [2, 1, 1, 3, 2, 2, 1, 1, 3, 1, 1, 2, 2, 1, 3, 2, 1, 1, 1, 3, 2, 1, 2, 2, 1, 1, 2], u = bw / bars.reduce((a, b) => a + b);
    let at = bx; bars.forEach((n, i) => { if (i % 2 === 0) c.fillRect(at, by, n * u, i < 3 || i > 23 || i === 12 || i === 14 ? bh + 60 : bh); at += n * u; });
    c.font = "700 62px 'Rethink Sans', sans-serif"; c.fillText("4 0 1 9", bx + bw * 0.27, by + bh + 68); c.fillText("7 2 8 5", bx + bw * 0.74, by + bh + 68);
    c.fillStyle = "#fffdf7"; c.textAlign = "left"; c.font = "800 44px 'Rethink Sans', sans-serif"; c.fillText("1", bx + 118, PH - 58); c.font = "700 60px 'Rethink Sans', sans-serif"; c.fillText("sources cited", bx + 146, PH - 36);
  });
  const g = block(W, H, W, 0.035, 3), uv = g.attributes.uv, p = g.attributes.position;
  g.groups.forEach((grp, i) => {                // groups: +x -x +y -y +z -z
    for (let n = grp.start; n < grp.start + grp.count; n++) {
      if (i === 2 || i === 3) { uv.setXY(n, 0.005, 0.01); continue; }
      const a = [-p.getZ(n), p.getZ(n), 0, 0, p.getX(n), -p.getX(n)][i] / W + 0.5;
      uv.setXY(n, (Math.min(Math.max(a, 0.002), 0.998) + (i < 2 ? 1 : 0)) / 2, p.getY(n) / H + 0.5);
    }
  });
  part(g, paint("#fff", { map: wrap }), { parent: body, at: [0, CY, 0] });

  // ---- gable: two slopes, ends folded inwards, a pressed ridge with a punched hole
  const e = 0.03, Y1 = TOP - 0.012, Y2 = -0.3, q = h - 0.004, inn = 0.25, v = (x, y, z) => [x, y, z], tri = [];
  const quad = (a, b, c, d) => tri.push(...a, ...b, ...c, ...a, ...c, ...d);
  quad(v(-q, Y1, q), v(q, Y1, q), v(q, Y2, e), v(-q, Y2, e)); quad(v(q, Y1, -q), v(-q, Y1, -q), v(-q, Y2, -e), v(q, Y2, -e));
  for (const s of [1, -1]) {
    const P = v(s * (q - inn), Y2, 0), f = [[v(s * q, Y1, q), v(s * q, Y1, -q), P], [v(s * q, Y1, q), P, v(s * q, Y2, e)], [v(s * q, Y1, -q), v(s * q, Y2, -e), P]];
    for (const [a, b, c] of f) s > 0 ? tri.push(...a, ...b, ...c) : tri.push(...a, ...c, ...b);
  }
  const roof = new THREE.BufferGeometry(); roof.setAttribute("position", new THREE.Float32BufferAttribute(tri, 3)); roof.computeVertexNormals();
  const fin = plate(W, 0.22, 0.02), punch = new THREE.Path(); punch.absarc(0, 0.035, 0.045, 0, Math.PI * 2, true); fin.holes.push(punch);
  const ridge = cut(fin, 0.05, 0.008, 20); ridge.translate(0, Y2 + 0.1, 0);
  const join = (l) => mergeGeometries(l.map((x) => { const n = x.index ? x.toNonIndexed() : x; for (const k of Object.keys(n.attributes)) if (k !== "position" && k !== "normal") n.deleteAttribute(k); return n; }));
  part(join([roof, ridge]), paint("bubble", { side: THREE.DoubleSide }), { parent: body });
  const seal = [-1, 1].flatMap((s) => [0, 1].map((i) => { const b = box(W - 0.02, 0.014, 0.012, 0.003, 1); b.translate(0, Y2 + 0.022 + i * 0.034, s * 0.038); return b; }));
  part(join(seal), paint("#e26a9f", { flat: 1 }), { parent: body, line: 0, cast: false });
  const loop = donut(0.095, 0.02, 32); loop.rotateY(Math.PI / 2);
  part(loop, paint("steel", { gloss: 0.3 }), { parent: body, at: [0, -0.115, 0] });

  // ---- screw cap on the front slope: collar, then a ribbed lid
  const slope = Math.atan2(q - e, Y2 - Y1), cap = new THREE.Group();
  cap.position.set(0, (Y1 + Y2) / 2 - 0.015, (q + e) / 2 + 0.01); cap.rotation.x = slope; body.add(cap);
  const knurl = kit.shape((s) => { for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2, r = 0.118 + 0.007 * Math.cos(a * 16); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(r, 0); } });
  const lid = cut(knurl, 0.09, 0.014, 4); lid.rotateX(-Math.PI / 2);
  part(rod(0.165, 0.012, 0.165, 36), paint("#23232f", { flat: 1 }), { parent: cap, at: [0, 0.007, 0], line: 0, cast: false });
  part(rod(0.155, 0.034, 0.15, 36), "milk", { parent: cap, at: [0, 0.027, 0] });
  part(lid, "leaf", { parent: cap, at: [0, 0.09, 0] });

  // ---- scanner line and the verdict
  const beam = part(box(0.016, 0.036, W + 0.12, 0.005, 2), paint("#ff2a1f", { emit: 1, flat: 1 }), { parent: body, line: 0, cast: false });
  const ok = new THREE.Group(); body.add(ok);
  const disc = rod(0.27, 0.025, 0.27, 48); disc.rotateX(Math.PI / 2);
  const rim = rod(0.279, 0.014, 0.279, 48); rim.rotateX(Math.PI / 2);
  part(rim, paint("#23232f", { flat: 1 }), { parent: ok, at: [0, 0, -0.015], line: 0, cast: false });
  part(disc, "milk", { parent: ok });
  const tick = canvas(512, 512, (c) => {
    c.clearRect(0, 0, 512, 512); c.fillStyle = "#12a470"; c.beginPath(); c.arc(256, 256, 250, 0, 7); c.fill();
    c.strokeStyle = "#fffdf7"; c.lineWidth = 62; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.moveTo(142, 268); c.lineTo(226, 350); c.lineTo(376, 172); c.stroke();
  });
  part(new THREE.PlaneGeometry(0.47, 0.47), paint("#fff", { map: tick, flat: 1 }), { parent: ok, at: [0, 0, 0.0165], line: 0, cast: false });
  beam.visible = ok.visible = false;

  let t = 9, sq = 0, sv = 0, k = 0, kv = 0, kicked = true, thud = true;
  const SWEEP = 0.6, STICK = 0.72, PEEL = 1.95;
  return {
    group, mass: 1.2, reach: 0.9, radius: 0.95, yaw: -0.42,
    play() { t = 0; kicked = thud = false; },
    update(dt) {
      dt = Math.min(dt, 1 / 30);
      t += dt;
      beam.visible = t < SWEEP;
      if (beam.visible) { const f = t / SWEEP; beam.position.set(h + 0.012, TOP - 0.05 - (H - 0.26) * f * f * (3 - 2 * f), 0); }
      if (!kicked && t > SWEEP - 0.06) { kicked = true; sv -= 2.1; }
      if (!thud && t > STICK + 0.07) { thud = true; sv += 0.9; }
      sv += (-sq * 420 - sv * 15) * dt; sq += sv * dt;
      body.scale.set(1 - sq * 0.55, 1 + sq, 1 - sq * 0.55);
      const want = t > STICK && t < PEEL ? 1 : 0;
      kv += ((want - k) * 520 - kv * (want ? 22 : 40)) * dt; k += kv * dt;
      if (!want && k < 0.02) { k = 0; kv = 0; }
      ok.visible = k > 0.02;
      if (ok.visible) { ok.scale.setScalar(k); ok.rotation.set(0, Math.PI / 2, 0.14 + (1 - k) * 0.7); ok.position.set(h + 0.024 + Math.max(1 - k, 0) * 0.3, CY + 0.08, 0); }
    },
  };
}
