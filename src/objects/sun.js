// Magic Hour: a sheet-metal sun going down behind its own blinds. The rays ride a film-sprocket track, four holes a frame.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export default function sun(kit) {
  const { THREE, paint, part, canvas, donut, rod, cut, plate, shape } = kit;
  const group = new THREE.Group(), body = new THREE.Group(); body.position.y = -1.0; group.add(body);
  const R = 0.6, BEV = 0.014, PITCH = Math.PI / 7;

  const flat = (g, u = 0) => {
    g = g.index ? g.toNonIndexed() : g;
    g.setAttribute("uv", new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count * 2 }, (_, i) => (i % 2 ? 0.5 : u)), 2));
    return g;
  };

  // a slice of the disc between two heights
  const slice = (top, bot) => shape((s) => {
    const r = R - BEV, a = Math.asin(Math.max(-1, (bot + BEV) / r)), b = Math.asin(Math.min(1, (top - BEV) / r));
    if (top < R) { s.absarc(0, 0, r, a, b, false); s.absarc(0, 0, r, Math.PI - b, Math.PI - a, false); } else s.absarc(0, 0, r, a, Math.PI - a, false);
    s.closePath();
  });
  const dome = cut(slice(R, 0.0), 0.13, BEV, 48), dp = dome.attributes.position;
  for (let i = 0; i < dp.count; i++) dome.attributes.normal.getZ(i) > 0.999 ? dome.attributes.uv.setXY(i, dp.getX(i) / (2 * R) + 0.5, dp.getY(i) / R) : dome.attributes.uv.setXY(i, 0.5, 0.1);
  const shine = canvas(1024, 512, (c, w, h) => {
    c.fillStyle = "#ffc21c"; c.fillRect(0, 0, w, h); c.strokeStyle = "#fff0b8"; c.lineWidth = 34; c.lineCap = "round";
    c.beginPath(); c.arc(w / 2, h, 425, -2.72, -2.02); c.stroke(); c.beginPath(); c.arc(w / 2, h, 425, -1.86, -1.83); c.stroke();
  });
  part(dome, paint("#ffffff", { map: shine }), { parent: body, line: 1.5 });

  const slats = [];
  let y = -0.034;
  [[0.132, "#ffab1f"], [0.1, "#ff8b25"], [0.074, "#fb6a28"], [0.052, "tomato"], [0.034, "tomato"]].forEach(([h, color], i) => {
    const m = part(cut(slice(y, y - h), 0.022, BEV, 20).translate(0, h / 2 - y, 0), color, { parent: body, at: [0, y - h / 2, 0], line: 1.3 });
    slats.push({ m, a: 0, v: 0, i }); y -= h + 0.029 + i * 0.003;
  });

  // the track, its rails and the strap up to the ring: one weldment
  const IN = 0.636, OUT = 0.732, A0 = -0.13, A1 = Math.PI + 0.13;
  const track = shape((s) => {
    s.absarc(0, 0, OUT, A0, A1, false); s.absarc(0, 0, IN, A1, A0, true); s.closePath();
    for (let i = 0; i < 28; i++) {
      if (i === 13 || i === 14) continue;                 // the strap bolts on here
      const a = (i + 0.5) * (PITCH / 4), p = new THREE.Path(), at = (r, d) => [Math.cos(a + d / r) * r, Math.sin(a + d / r) * r], w = 0.019;
      p.moveTo(...at(0.664, -w)); p.lineTo(...at(0.704, -w)); p.lineTo(...at(0.704, w)); p.lineTo(...at(0.664, w)); p.closePath(); s.holes.push(p);
    }
  });
  const sw = canvas(128, 8, (c) => ["#20202b", "#cfd4de"].forEach((f, i) => { c.fillStyle = f; c.fillRect(i * 64, 0, 64, 8); }));
  const INK = 0.25, STEEL = 0.75, bits = [flat(cut(track, 0.01, 0.003, 64).translate(0, 0, -0.05), STEEL)];
  for (const s of [-1, 1]) {
    bits.push(flat(cut(plate(0.05, 0.96, 0.02), 0.03, 0.006).translate(s * 0.13, -0.09, -0.13), STEEL));
    bits.push(flat(rod(0.026, 0.03, 0.02, 16).rotateX(-Math.PI / 2).translate(s * 0.13, 0.34, -0.155), INK));
    bits.push(flat(rod(0.026, 0.03, 0.02, 16).rotateX(-Math.PI / 2).translate(s * 0.13, 0.12, -0.155), INK));
    bits.push(flat(rod(0.026, 0.03, 0.02, 16).rotateX(-Math.PI / 2).translate(s * 0.62, 0.3, -0.12), INK));
  }
  bits.push(flat(cut(plate(1.3, 0.05, 0.02), 0.03, 0.006).translate(0, 0.3, -0.1), STEEL));
  bits.push(flat(cut(plate(0.12, 0.27, 0.035), 0.03, 0.006).translate(0, 0.765, -0.1), STEEL));
  bits.push(flat(donut(0.06, 0.02, 28).translate(0, 0.92, -0.09), STEEL));
  part(mergeGeometries(bits), paint("#ffffff", { map: sw }), { parent: body, line: 1.1 });

  // nine rays, eight up, one below the horizon waiting for its turn
  const bar = cut(shape((s) => {
    const r = 0.036, l = 0.215;
    s.absarc(l - r, 0, r, -Math.PI / 2, Math.PI / 2, false); s.absarc(r, 0, r, Math.PI / 2, Math.PI * 1.5, false); s.closePath();
  }), 0.07, 0.012, 14);
  const rays = Array.from({ length: 9 }, () => part(bar, "tomato", { parent: body, line: 1.3 }));
  let phase = 0, pv = 0, goal = 0, t = 9;
  const place = () => rays.forEach((m, k) => {
    let s = (((k + phase) % 9) + 9) % 9; if (s > 8.02) s -= 9;
    const a = s * PITCH, d = Math.max(0, -s, s - 7), q = Math.min(1, d / 0.75), k1 = 1 - q * q * (3 - 2 * q);
    m.visible = k1 > 0.08; m.position.set(Math.cos(a) * 0.74, Math.sin(a) * 0.74, 0); m.rotation.z = a; m.scale.setScalar(Math.max(k1, 0.01));
  });
  place();

  return {
    group, mass: 1.2, reach: 0.98, radius: 0.96, yaw: -0.3,
    play() { t = 0; goal += 1; },
    update(dt) {
      if (t < 9) t += dt;
      for (const s of slats) {
        const d = t - s.i * 0.085, want = d > 0 && d < 0.62 ? 1.45 : 0;
        s.v += ((want - s.a) * 210 - s.v * 15) * dt; s.a += s.v * dt; s.m.rotation.x = s.a;
      }
      if (goal || pv) {
        pv += ((goal - phase) * 330 - pv * 17) * dt; phase += pv * dt;
        if (Math.abs(goal - phase) < 1e-4 && Math.abs(pv) < 1e-3) { phase = goal = goal % 9; pv = 0; }
        place();
      }
    },
  };
}
