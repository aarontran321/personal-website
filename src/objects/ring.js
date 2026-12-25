// MarryMap: an engagement ring. "yes" is engraved inside the band twice, once for each of them.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export default function ring(kit) {
  const { THREE, paint, part, canvas, cut, donut, ball, worm, lathe, shape } = kit;
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  const join = (list) => mergeGeometries(list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== "position" && k !== "normal") n.deleteAttribute(k);
    return n;
  }));

  // ---- band: a comfort-fit section (soft inside, domed outside), wider at the shoulders
  const CY = -1.235, R = 0.5, A = 0.095, B = 0.165;
  const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e, section = [];
  for (let i = 0; i <= 44; i++) {
    const a = Math.PI + (i / 44) * Math.PI * 2;
    section.push([R + A * pow(Math.cos(a), 0.8), B * pow(Math.sin(a), 0.72)]);
  }
  const taper = (y) => 1 + 0.16 * (y / R);
  const band = lathe(section, 96); band.rotateX(Math.PI / 2);
  const bp = band.attributes.position;
  for (let i = 0; i < bp.count; i++) bp.setZ(i, bp.getZ(i) * taper(bp.getY(i)));
  part(band, paint("yolk", { gloss: 0.6 }), { parent: body, at: [0, CY, 0] });

  // ---- the engraving, upright on each inner wall: a half turn shows the other one
  const yes = canvas(512, 512, (c, w) => {
    c.clearRect(0, 0, w, w); c.fillStyle = "#9c6700"; c.textAlign = "center"; c.textBaseline = "middle";
    c.font = "700 250px 'Rethink Sans', sans-serif";
    c.fillText("yes", w / 2, w / 2);
  });
  const wall = (s) => {
    const g = new THREE.PlaneGeometry(0.29, 0.29, 12, 12), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = p.getY(i) / (R - A), z = -s * p.getX(i), n = Math.abs(z / B) ** (1 / 0.72);
      const rad = R - A * Math.sqrt(1 - n * n) ** 0.8 - 0.003;       // lies on the comfort-fit curve
      p.setXYZ(i, s * -rad * Math.cos(a), rad * Math.sin(a), z);
    }
    g.computeVertexNormals(); return g;
  };
  part(mergeGeometries([wall(1), wall(-1)]), paint("#fff", { map: yes, flat: 1, side: THREE.DoubleSide }), { parent: body, at: [0, CY, 0], line: 0, cast: false });

  // ---- stone: a simplified round brilliant. Every facet has its own normal and its own swatch.
  const GY = -0.42, r = 0.43, TINT = ["#ffffff", "#e6f5ff", "#c2e6ff", "#8bd0ff", "#5fb4f5", "#ffd3e4"];
  const swatch = canvas(TINT.length * 16, 16, (c) => TINT.forEach((t, i) => { c.fillStyle = t; c.fillRect(i * 16, 0, 16, 16); }));
  swatch.magFilter = swatch.minFilter = THREE.NearestFilter; swatch.generateMipmaps = false;
  const pos = [], nor = [], uv = [], v3 = (a, rad, y) => new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad);
  const mid = new THREE.Vector3(0, GY - 0.05, 0), S = Math.PI / 4, off = S / 2;
  const facet = (tint, ...p) => {
    const n = new THREE.Vector3().subVectors(p[1], p[0]).cross(new THREE.Vector3().subVectors(p[2], p[0])).normalize();
    if (n.dot(p[0].clone().sub(mid)) < 0) { n.negate(); p.reverse(); }
    for (let i = 1; i < p.length - 1; i++) for (const q of [p[0], p[i], p[i + 1]]) {
      pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); uv.push((tint + 0.5) / TINT.length, 0.5);
    }
  };
  const top = GY + 0.17, g1 = GY + 0.018, g2 = GY - 0.018, cu = GY - 0.37, rt = 0.255, rs = 0.352, rm = 0.2, k = Math.cos(off);
  const sy = top + ((g1 - top) * (rs * k - rt)) / (r - rt), my = cu + ((g2 - cu) * rm * k) / r;
  const T = (i) => v3(off + i * S, rt, top), C = (i) => v3(off + i * S, rs, sy), M = (i) => v3(off + i * S, rm, my);
  const G = (i, y) => v3(off + i * S, r, y), tip = new THREE.Vector3(0, cu, 0);
  facet(0, ...Array.from({ length: 8 }, (_, i) => T(i)));
  for (let i = 0; i < 8; i++) {
    const h = i + 0.5, a = i % 2;
    facet(i === 5 ? 5 : 1, T(i), T(i + 1), C(h));
    facet(a ? 2 : 0, T(i), C(i - 0.5), G(i, g1), C(h));
    facet(3, C(h), G(i, g1), G(h, g1)); facet(a ? 1 : 2, C(h), G(h, g1), G(i + 1, g1));
    facet(0, G(i, g1), G(h, g1), G(h, g2), G(i, g2)); facet(0, G(h, g1), G(i + 1, g1), G(i + 1, g2), G(h, g2));
    facet(a ? 1 : 3, tip, M(i - 0.5), G(i, g2), M(h));
    facet(i === 1 || i === 6 ? 5 : 0, M(h), G(i, g2), G(h, g2)); facet(4, M(h), G(h, g2), G(i + 1, g2));
  }
  const stone = new THREE.BufferGeometry();
  stone.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  stone.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  stone.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  part(stone, paint("#fff", { map: swatch, gloss: 0.9, emit: 0.3 }), { parent: body });

  // ---- setting: six claws rising out of the band through a gallery rail
  const setting = (x) => {                 // x: extra thickness, so the same shape can be its own ink line against the stone
    const metal = [], rail = donut(0.275, 0.034 + x, 48); rail.rotateX(Math.PI / 2); rail.translate(0, GY - 0.165, 0); metal.push(rail);
  for (let i = 0; i < 6; i++) {
    const claw = worm([[0.13, GY - 0.33, 0], [0.235, GY - 0.225, 0], [0.34, GY - 0.12, 0], [0.445, GY - 0.012, 0], [0.45, GY + 0.032, 0], [0.4, GY + 0.07, 0]],
      (t) => 0.046 + x - 0.01 * t, { seg: 28, sides: 12 });
    const bead = ball(0.042 + x, 16); bead.translate(0.4, GY + 0.07, 0);
    for (const g of [claw, bead]) { g.rotateY((i * Math.PI) / 3); metal.push(g); }
  }
    return join(metal);
  };
  part(setting(0), paint("yolk", { gloss: 0.5 }), { parent: body });
  part(setting(0.008), paint("#23232f", { flat: 1, side: THREE.BackSide }), { parent: body, line: 0, cast: false });

  // ---- a wire bail, pinned to the two side claws, carries the whole thing
  const arch = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [Math.cos(a) * 0.515, GY - 0.03 + Math.sin(a) ** 0.85 * 0.325, 0]; });
  const wire = [worm(arch, 0.019, { seg: 60, sides: 10 }), donut(0.054, 0.018, 28)];
  wire[1].rotateY(Math.PI / 2); wire[1].translate(0, -0.072, 0);
  for (const s of [-1, 1]) { const pin = ball(0.042, 16); pin.translate(s * 0.505, GY - 0.03, 0); wire.push(pin); }
  part(join(wire), paint("steel", { gloss: 0.3 }), { parent: body });

  // ---- glints: they stay facing you while the ring turns
  const star = cut(shape((s) => {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2, b = a + Math.PI / 2, q = 0.16;
      if (!i) s.moveTo(0, 1);
      s.quadraticCurveTo(Math.sin(a + Math.PI / 4) * q, Math.cos(a + Math.PI / 4) * q, Math.sin(b), Math.cos(b));
    }
  }), 0.12, 0);
  const GLINT = [[-0.3, -0.2, 0.46, 0.17, "milk"], [0.36, -0.12, 0.42, 0.23, "yolk"], [-0.57, -0.36, 0.38, 0.13, "sky"], [0.08, -0.4, 0.56, 0.2, "milk"], [0.62, -0.52, 0.36, 0.14, "yolk"]];
  const glints = GLINT.map(([x, y, z, s, c]) => {
    const m = part(star, paint(c, { emit: 1, flat: 1 }), { parent: group, at: [x, y, z], cast: false }); m.visible = false; return { m, s, y };
  });

  let t = 9, spin = 0, v = 0, rest = 0;
  return {
    group, mass: 0.8, reach: 0.95, radius: 0.92, yaw: -0.4,
    play() { t = 0; rest += Math.PI * 2; v += 3; },
    update(dt) {
      dt = Math.min(dt, 1 / 30);
      t += dt;
      v += ((rest - spin) * 13 - v * 4.6) * dt; spin += v * dt;       // the string winds up, then settles
      if (rest && Math.abs(rest - spin) < 1e-3 && Math.abs(v) < 1e-3) { spin = rest = v = 0; }
      body.rotation.y = spin;
      glints.forEach(({ m, s, y }, i) => {
        const p = (t - 0.12 - i * 0.2) / 0.5; m.visible = p > 0 && p < 1; if (!m.visible) return;
        const pop = p < 0.35 ? 1 - (1 - p / 0.35) ** 3 : 1 - ((p - 0.35) / 0.65) ** 2;
        m.scale.setScalar(Math.max(pop, 0.02) * s); m.rotation.z = (p - 0.35) * 0.9; m.position.y = y + p * 0.05;
      });
    },
  };
}
