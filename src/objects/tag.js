// Where to find me, on a luggage tag. Click and it turns over; the back is a list you can press.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const ROWS = [["Email", "GitHub", "LinkedIn"], ["X", "Devpost", "Résumé"]];
export default function tag(kit) {
  const { THREE, paint, part, canvas, donut, ball, worm, cut, shape } = kit;
  const group = new THREE.Group(), turn = new THREE.Group(); group.add(turn);
  const W = 2.0, H = 1.34, CLIP = 0.3, EAR = 0.24, D = 0.05, HOLE = -0.245, TOP = 0.165, CY = HOLE + TOP - H / 2, BLUE = "#2a4bf0";

  const fuse = (...list) => mergeGeometries(list.map((g) => {
    g = g.index ? g.toNonIndexed() : g;
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g;
  }));
  // the outline: clipped shoulders, one corner missing (it is folded over), every corner eased
  const outline = (inset) => shape((s) => {
    const x = W / 2 - inset, y = H / 2 - inset, k = inset * 0.41;
    const p = [[-x, -y, 0.07], [x - EAR + k, -y, 0.012], [x, -y + EAR - k, 0.012], [x, y - CLIP + k, 0.07], [x - CLIP + k, y, 0.07], [-x + CLIP - k, y, 0.07], [-x, y - CLIP + k, 0.07]];
    p.forEach(([a, b, r], i) => {
      const q = p[(i + p.length - 1) % p.length], n = p[(i + 1) % p.length], c = new THREE.Vector2(a, b);
      const u = new THREE.Vector2(q[0], q[1]).sub(c).setLength(r).add(c), v = new THREE.Vector2(n[0], n[1]).sub(c).setLength(r).add(c);
      i ? s.lineTo(u.x, u.y) : s.moveTo(u.x, u.y); s.quadraticCurveTo(a, b, v.x, v.y);
    });
    s.closePath(); const h = new THREE.Path(); h.absarc(0, H / 2 - TOP, 0.075, 0, Math.PI * 2, true); s.holes.push(h);
  });
  const card = new THREE.Group(); card.position.y = CY; turn.add(card);
  part(cut(outline(0.01), D - 0.02, 0.01, 12), "cobalt", { parent: card, line: 1.5 });

  const fit = (c, text, x, y, w, font) => { c.font = font(100); const k = (100 * w) / c.measureText(text).width; c.font = font(k); c.fillText(text, x, y); return k; };
  const gasoek = (s) => `400 ${s}px 'Gasoek One'`, sans = (s) => `600 ${s}px 'Rethink Sans', sans-serif`;
  const tall = (c, text, x, y, w, k) => { c.save(); c.translate(x, y); c.scale(1, k); fit(c, text, 0, 0, w, gasoek); c.restore(); };
  const PX = 560, sheet = (draw) => canvas(Math.round(W * PX), Math.round(H * PX), (c, w, h) => {
    c.fillStyle = BLUE; c.fillRect(0, 0, w, h); c.fillStyle = c.strokeStyle = "#fffdf7"; c.textAlign = "center"; c.textBaseline = "alphabetic"; draw(c, w, h);
  });
  const front = sheet((c, w, h) => {
    tall(c, "SOCIALS", w / 2, h * 0.84, w * 0.87, 1.78);
  });
  const list = (lit) => sheet((c, w, h) => {
    c.textAlign = "left"; c.font = sans(w * 0.092);
    ROWS.forEach((col, i) => col.forEach((name, j) => {
      const x = w * (0.09 + i * 0.47), y = h * (0.43 + j * 0.2); c.fillText(name, x, y);
      if (name === lit) c.fillRect(x, y + h * 0.028, c.measureText(name).width, h * 0.014);
    }));
  });
  const back = list(null), sheets = { null: back };
  const face = (side) => {      // the same outline front and back; only the print is mirrored
    const g = new THREE.ShapeGeometry(outline(0.022), 12), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (side * p.getX(i)) / W + 0.5, p.getY(i) / H + 0.5);
    if (side < 0) { const x = g.index.array; for (let i = 0; i < x.length; i += 3) [x[i], x[i + 1]] = [x[i + 1], x[i]]; g.computeVertexNormals(); }
    return g;
  };
  part(face(1), paint("#ffffff", { map: front }), { parent: card, at: [0, 0, D / 2 + 0.004], line: 0, cast: false });
  const rear = paint("#ffffff", { map: back }), behind = part(face(-1), rear, { parent: card, at: [0, 0, -D / 2 - 0.004], line: 0, cast: false });

  // the dog-ear
  const hw = (EAR * Math.SQRT2) / 2 - 0.012;
  const ear = cut(shape((s) => { s.moveTo(-hw, 0); s.lineTo(hw, 0); s.lineTo(0.02, hw - 0.02); s.quadraticCurveTo(0, hw, -0.02, hw - 0.02); s.closePath(); }), 0.02, 0.008);
  ear.rotateX(0.42).rotateZ(Math.PI / 4).translate(W / 2 - EAR / 2 - 0.004, -H / 2 + EAR / 2 + 0.004, D / 2 + 0.006);
  part(ear, "#7f95ff", { parent: card, line: 1.2, cast: false });

  // grommet: ink washer, steel eyelet, both faces
  const hy = H / 2 - TOP;
  part(fuse(...[1, -1].map((s) => donut(0.112, 0.036, 40).scale(1, 1, 0.35).translate(0, hy, s * 0.03))), "ink", { parent: card, line: 1, cast: false });
  part(fuse(...[1, -1].map((s) => donut(0.083, 0.016, 36).translate(0, hy, s * 0.032))), paint("steel", { gloss: 0.6 }), { parent: card, line: 1, cast: false });
  part(donut(0.125, 0.018, 40), paint("steel", { gloss: 0.6 }), { parent: turn, at: [0, -0.143, 0], rot: [0, 1.2, 0], line: 1.2 });

  // a spare loop of string, knotted at the eyelet, free to swing
  const loop = new THREE.Group(); loop.position.set(0, HOLE - 0.03, 0); turn.add(loop);
  part(fuse(
    worm([[0, 0, -0.05], [0.02, -0.02, 0.05], [0.12, 0.0, 0.1], [0.34, 0.01, 0.12], [0.58, -0.13, 0.1], [0.69, -0.33, 0.07], [0.6, -0.42, 0.07], [0.46, -0.27, 0.09], [0.24, -0.07, 0.12], [0.1, -0.02, 0.11]], 0.015, { seg: 80, sides: 10 }),
    ball(0.04, 18).scale(1.25, 0.95, 1).translate(0.13, -0.01, 0.105),
  ), "yolk", { parent: loop, line: 1.1 });

  let turned = false, lit = null, a = 0, v = 0, s = 0, sv = 0;
  return {
    group, mass: 0.6, reach: 0.75, radius: 1.05, yaw: -0.22,
    play() { turned = !turned; },
    get turned() { return turned; }, close() { turned = false; },
    /** which name on the back is under this ray */
    row(ray) {
      const hit = turned && Math.abs(a - Math.PI) < 0.5 && ray.intersectObject(behind, false)[0];
      const down = hit ? 1 - hit.uv.y : 0, name = down > 0.27 ? ROWS[hit.uv.x < 0.5 ? 0 : 1][Math.min(2, Math.floor((down - 0.27) / 0.2))] : null;
      if (name !== lit) { lit = name; rear.uniforms.uMap.value = sheets[name] ||= list(name); }
      return name;
    },
    update(dt) {
      const want = turned ? Math.PI - 0.1 : 0, f = (want - a) * 75 - v * 10.5;
      v += f * dt; a += v * dt; turn.rotation.y = a;
      sv += (-s * 120 - sv * 7 - f * 0.12) * dt; s += sv * dt; loop.rotation.z = s;
    },
  };
}
