// BAAM: a poker chip that is also a message. It turns on two pins in a wire yoke, so a flip is a real flip.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export default function chip(kit) {
  const { THREE, paint, part, canvas, donut, rod, cut, worm, ball } = kit;
  const fuse = (...list) => mergeGeometries(list.map((g) => {
    g = g.index ? g.toNonIndexed() : g;
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    return g;
  }));
  const group = new THREE.Group();
  const R = 0.72, D = 0.2, B = 0.03, Y = -1.0, rad = Math.PI / 180;

  // ---- yoke: ring, wire, two pins
  const X = 0.87, TOP = 0.89;
  const bow = []; for (let i = 0; i <= 24; i++) { const a = Math.PI - i / 24 * Math.PI, p = 2 / 3.2; bow.push([Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** p * X, Math.max(0, Math.sin(a)) ** p * TOP, 0]); }
  part(fuse(
    donut(0.07, 0.022, 28).translate(0, -0.092, 0),
    worm(bow, 0.026, { seg: 90, sides: 12 }).translate(0, Y, 0),
    rod(0.03, 0.24, 0.03, 16).rotateZ(Math.PI / 2).translate(-X + 0.07, Y, 0), rod(0.03, 0.24, 0.03, 16).rotateZ(Math.PI / 2).translate(X - 0.07, Y, 0),
    ball(0.052, 20).translate(-X, Y, 0), ball(0.052, 20).translate(X, Y, 0),
  ), "steel", { parent: group });

  // ---- chip
  const coin = new THREE.Group(); coin.position.y = Y; group.add(coin);
  const r = R - B, at = (deg, k = r) => [Math.cos(deg * rad) * k, Math.sin(deg * rad) * k];
  const outline = new THREE.Shape();
  outline.absarc(0, 0, r, 238 * rad, (211 + 360) * rad, false);
  const tip = [-0.645, -0.645], a = at(211), b = at(238);
  outline.bezierCurveTo(a[0] - 0.015, a[1] - 0.1, -0.57, -0.55, tip[0], tip[1]);
  outline.bezierCurveTo(-0.55, -0.68, -0.43, -0.66, b[0], b[1]);
  part(cut(outline, D - B * 2, B, 72), paint("cobalt", { gloss: 0.25 }), { parent: coin });

  // edge spots: inlaid blocks that wrap over the rim
  const spots = [];
  for (let i = 0; i < 8; i++) {
    const m = (i * 45 + 22.5 - 0) * rad, w = 9.5 * rad, s = new THREE.Shape(), e = 0.006;
    s.absarc(0, 0, r + e, m - w, m + w, false); s.absarc(0, 0, 0.545, m + w, m - w, true); s.closePath();
    spots.push(cut(s, D - B * 2 + e * 2, B, 10));
  }
  part(fuse(...spots), paint("milk"), { parent: coin, cast: false });

  const INK = "#20202b", C = "#2a4bf0", M = "#fffdf7";
  const disc = (draw) => canvas(1024, 1024, (c, w) => {
    c.clearRect(0, 0, w, w); c.translate(w / 2, w / 2);
    c.fillStyle = INK; c.beginPath(); c.arc(0, 0, 508, 0, 7); c.fill();
    c.fillStyle = M; c.beginPath(); c.arc(0, 0, 496, 0, 7); c.fill();
    c.strokeStyle = C; c.lineWidth = 12; c.beginPath(); c.arc(0, 0, 452, 0, 7); c.stroke();
    draw(c);
  });
  const front = disc((c) => {
    c.fillStyle = C; c.font = "300px 'Gasoek One', sans-serif"; c.textAlign = "center"; c.textBaseline = "alphabetic";
    const m = c.measureText("BAAM"), k = 790 / m.width; c.scale(k, k * 1.55);
    c.fillText("BAAM", 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  });
  const back = disc(() => {});
  const face = (map, z, rot) => part(new THREE.CircleGeometry(0.5, 64), paint("#fff", { map, flat: 1 }), { parent: coin, at: [0, 0, z], rot, line: 0, cast: false });
  face(front, D / 2 + 0.004); face(back, -D / 2 - 0.004, [Math.PI, 0, 0]);
  // someone is typing
  const dots = [-1, 0, 1].map((i) => part(ball(0.085, 28).scale(1, 1, 0.6), paint("cobalt", { gloss: 0.5 }), { parent: coin, at: [i * 0.25, 0, -D / 2 - 0.02], cast: false }));

  const PI = Math.PI;
  let from = 0, goal = 0, t = 9, ang = 0, v = 0; const T = 1.35;
  return {
    group, mass: 0.8, reach: 1.0, radius: 0.98, yaw: -0.3,
    play() {
      from = ang; t = 0;                                     // heads or tails is decided here, and only here
      goal = (Math.ceil(ang / PI) + 8 + (Math.random() < 0.5 ? 0 : 1)) * PI;
    },
    update(dt, time) {
      const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
      for (let i = 0; i < n; i++) {
        t += h; const u = Math.min(t / T, 1), want = from + (goal - from) * (1 - (1 - u) ** 2.6);
        v += ((want - ang) * 240 - v * 9) * h; ang += v * h;  // the chip chases the throw, then settles into its detent
      }
      if (t > 4 && goal) { const k = Math.floor(goal / (2 * PI)) * 2 * PI; goal -= k; ang -= k; from = goal; }
      coin.rotation.x = ang;
      dots.forEach((d, i) => { const p = (time * 0.7 - i * 0.14) % 1; d.position.y = p > 0 && p < 0.32 ? -Math.sin(p / 0.32 * PI) * 0.055 : 0; });
    },
  };
}
