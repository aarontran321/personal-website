// A koinobori: the carp flag flown in May, and a nod to the pond on the old site. One gust and it swims.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export default function koi(kit) {
  const { THREE, paint, part, canvas, donut, worm } = kit;
  const group = new THREE.Group(), fish = new THREE.Group(); group.add(fish);
  const TOP = -0.4, SPLIT = -1.82, END = -2.55, HOOK = -0.06;
  const wave = new THREE.Vector4(0.07, 4.6, -3.1, END); // every piece of cloth shares this one breeze
  const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const curve = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map(([a, b]) => new THREE.Vector3(a, b, 0))); return (s) => c.getPoint(s, new THREE.Vector3()).y; };

  // --- cloth --------------------------------------------------------------------------------------------------------
  function sheet(nu, nv, at, closed = true) { // at(u around, v down, out)
    const P = [], U = [], I = [], v = new THREE.Vector3(), row = nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { at(closed ? (i % nu) / nu : i / nu, j / nv, v); P.push(v.x, v.y, v.z); U.push(i / nu, 1 - j / nv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * row + i; I.push(k, k + row, k + 1, k + 1, k + row, k + row + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    if (closed) { const n = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3(); for (let j = 0; j <= nv; j++) { const p = j * row, q = p + nu; a.fromBufferAttribute(n, p).add(b.fromBufferAttribute(n, q)).normalize(); n.setXYZ(p, a.x, a.y, a.z); n.setXYZ(q, a.x, a.y, a.z); } }
    return g;
  }
  const W = curve([[0, 0.3], [0.12, 0.345], [0.3, 0.375], [0.55, 0.335], [0.8, 0.245], [1, 0.19]]), DEEP = (s) => 0.74 - 0.16 * s;
  /** the body: az 0 faces you, s runs mouth to tail */
  const skin = (az, s, o, puff = 0) => {
    const w = W(s) + puff, d = W(s) * DEEP(s) + puff;
    return o.set(Math.sin(az) * w, TOP + (SPLIT - TOP) * s - 0.13 * Math.cos(az) * (1 - smooth(s / 0.5)), Math.cos(az) * d);
  };
  const body = sheet(64, 56, (u, v, o) => skin((u - 0.5) * Math.PI * 2, v, o));

  const ROWS = 9, AROUND = 14;
  const print = canvas(1024, 1024, (c, w, h) => {
    c.fillStyle = "#fffdf7"; c.fillRect(0, 0, w, h);
    const y0 = h * 0.34, rh = (h * 1.04 - y0) / ROWS, sw = w / AROUND;
    // scales, laid from the tail up so each row tucks under the one above
    for (let r = ROWS; r >= -1; r--) for (let i = -1; i <= AROUND; i++) {
      const x = (i + (r & 1 ? 0.5 : 0)) * sw + sw / 2, y = y0 + r * rh, lucky = r === 4 && i === 8;
      const drop = (k, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x - (sw / 2) * k, y - rh); c.lineTo(x - (sw / 2) * k, y + rh * 0.35); c.bezierCurveTo(x - (sw / 2) * k, y + rh * (0.35 + 0.75 * k), x + (sw / 2) * k, y + rh * (0.35 + 0.75 * k), x + (sw / 2) * k, y + rh * 0.35); c.lineTo(x + (sw / 2) * k, y - rh); c.fill(); };
      drop(1, "#fffdf7"); drop(0.84, lucky ? "#ffc21c" : "#f4442b");
      c.strokeStyle = lucky ? "#fffdf7" : "#c92f1b"; c.lineWidth = 5; c.lineCap = "round"; c.beginPath(); c.moveTo(x, y + rh * 0.12); c.lineTo(x, y + rh * 0.5); c.stroke();
    }
    // the head: plain cloth, a gill line, and the red cap every good koi has
    const gill = (dy) => { c.beginPath(); c.moveTo(0, -10); c.lineTo(0, y0 - 40 + dy); for (let i = 0; i < 2; i++) { const a = (i * w) / 2, b = a + w / 2; c.bezierCurveTo(a + w * 0.12, y0 + 44 + dy, b - w * 0.12, y0 + 44 + dy, b, y0 - 40 + dy); } c.lineTo(w, -10); };
    c.fillStyle = "#20202b"; gill(34); c.fill(); c.fillStyle = "#ffc21c"; gill(22); c.fill(); c.fillStyle = "#20202b"; gill(-14); c.fill(); c.fillStyle = "#fffdf7"; gill(-26); c.fill();
    for (const x of [w / 2, 0, w]) { c.fillStyle = "#f4442b"; c.beginPath(); c.ellipse(x, h * 0.165, w * 0.034, h * 0.066, 0, 0, 7); c.fill(); }
    c.fillStyle = "#f4442b"; c.fillRect(0, 0, w, h * 0.035);
  });
  part(body, paint("#ffffff", { map: print, wave }), { parent: fish });
  part(body, paint("#5b1a24", { wave, side: THREE.BackSide }), { parent: fish, line: 0, cast: false }); // looking down its throat

  // the tail: the tube divides into two streamers
  const cx = curve([[0, 0.095], [0.3, 0.12], [0.65, 0.2], [1, 0.3]]), lw = curve([[0, 0.1], [0.25, 0.105], [0.55, 0.135], [0.82, 0.12], [0.95, 0.06], [1, 0.0]]);
  const lobes = [1, -1].map((side) => sheet(28, 30, (u, v, o) => {
    const a = u * Math.PI * 2, w = W(1), d = w * DEEP(1), m = smooth(v / 0.45), out = a < Math.PI;
    const x0 = out ? Math.sin(a) * w : 0, z0 = Math.cos(a) * d, x1 = cx(v) + Math.sin(a) * Math.max(0, lw(v)), z1 = Math.cos(a) * 0.035 * Math.min(1, (1 - v) * 6);
    o.set(side * (x0 + (x1 - x0) * m), SPLIT + 0.004 + (END - SPLIT) * v, z0 + (z1 - z0) * m);
  }));
  { const i = lobes[1].index.array; for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]]; const n = lobes[1].attributes.normal.array; for (let k = 0; k < n.length; k++) n[k] = -n[k]; }
  const rays = canvas(512, 512, (c, w, h) => {
    c.fillStyle = "#f4442b"; c.fillRect(0, 0, w, h); c.fillStyle = "#fffdf7"; c.fillRect(0, 0, w, h * 0.05);
    for (const x of [0.14, 0.25, 0.36, 0.64, 0.75, 0.86]) { c.beginPath(); c.moveTo(w * x - 3, h * 0.3); c.lineTo(w * x - 13, h * 0.86); c.arc(w * x, h * 0.86, 13, Math.PI, 0, true); c.lineTo(w * x + 3, h * 0.3); c.fill(); }
  });
  part(mergeGeometries(lobes), paint("#ffffff", { map: rays, wave }), { parent: fish });

  // side fins
  const finW = curve([[0, 0.05], [0.4, 0.1], [0.75, 0.105], [0.93, 0.06], [1, 0]]);
  const fins = [1, -1].map((side) => { const s0 = 0.44, x0 = W(s0) - 0.05, y0 = TOP + (SPLIT - TOP) * s0; return sheet(24, 18, (u, v, o) => {
    const a = side * u * Math.PI * 2, l = v * 0.4, k = finW(v), t = 0.018 * Math.min(1, (1 - v) * 5), dir = 0.72 + v * 0.35;
    const X = l * Math.cos(dir) + Math.sin(a) * side * k * Math.sin(dir), Y = -l * Math.sin(dir) + Math.sin(a) * side * k * Math.cos(dir);
    o.set(side * (x0 + X), y0 + Y, side * Math.cos(a) * t);
  }); });
  const finMap = canvas(256, 256, (c, w, h) => { c.fillStyle = "#fffdf7"; c.fillRect(0, 0, w, h); c.fillStyle = "#f4442b"; for (const x of [0.13, 0.25, 0.37, 0.63, 0.75, 0.87]) { c.beginPath(); c.moveTo(w * x - 2, h * 0.3); c.lineTo(w * x - 7, h * 0.88); c.lineTo(w * x + 7, h * 0.88); c.lineTo(w * x + 2, h * 0.3); c.fill(); } });
  part(mergeGeometries(fins), paint("#ffffff", { map: finMap, wave, side: THREE.DoubleSide }), { parent: fish });

  // eyes: padded patches sewn onto the cloth, so they ripple with it
  const eyeMap = canvas(512, 512, (c, w) => {
    const dot = (r, col, x = 0, y = 0) => { c.fillStyle = col; c.beginPath(); c.arc(w / 2 + x * w, w / 2 + y * w, r * w, 0, 7); c.fill(); };
    c.fillStyle = "#20202b"; c.fillRect(0, 0, w, w); dot(0.44, "#ffc21c"); dot(0.35, "#20202b"); dot(0.31, "#fffdf7"); dot(0.215, "#20202b", 0, 0.03); dot(0.06, "#fffdf7", 0.07, -0.05);
  });
  const EYE = 0.135, eyes = [1, -1].map((side) => {
    const s0 = 0.17, az0 = 0.74 * side, g = sheet(40, 10, (u, v, o) => {
      const a = u * Math.PI * 2, r = v, s = s0 + (Math.sin(a) * r * EYE) / (SPLIT - TOP), arc = 0.315;
      skin(az0 + (Math.cos(a) * r * EYE) / arc, s, o, 0.006 + 0.028 * Math.sqrt(Math.max(0, 1 - r * r * 0.98)));
    });
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const a = uv.getX(i) * Math.PI * 2, r = 1 - uv.getY(i); uv.setXY(i, 0.5 + Math.cos(a) * r * 0.5 , 0.5 + Math.sin(a) * r * 0.5); }
    return g;
  });
  part(mergeGeometries(eyes), paint("#ffffff", { map: eyeMap, wave, flat: 1, side: THREE.DoubleSide }), { parent: fish, cast: false });

  // --- rigging: hoop in the mouth, three cords, one ring ---------------------------------------------------------------
  const o = new THREE.Vector3(), rim = (az, puff = 0) => skin(az, 0, o, puff).toArray();
  part(worm(Array.from({ length: 24 }, (_, i) => rim((i / 24) * Math.PI * 2)), 0.026, { seg: 72, sides: 12, closed: true }), paint("yolk", { gloss: 0.5, wave }), { parent: fish });
  const cords = [Math.PI, 1.15, -1.15].map((az) => { const e = rim(az); return worm([e, e.map((k, i) => k * 0.5 + (i === 1 ? HOOK - 0.05 : 0) * 0.5), [0, HOOK - 0.05, 0]], 0.0085, { seg: 8, sides: 8 }); });
  const knots = [Math.PI, 1.15, -1.15].map((az) => kit.ball(0.036, 14).translate(...rim(az)));
  part(mergeGeometries([...cords, ...knots].map((g) => { const n = g.toNonIndexed(); n.deleteAttribute("uv"); return n; })), "ink", { parent: fish, line: 0 });
  part(donut(0.045, 0.014, 28), paint("steel"), { parent: fish, at: [0, HOOK, 0] });

  let a = 0, v = 0, roll = 0, rv = 0, amp = 0.07, since = 9;
  return {
    group, mass: 0.6, reach: 1.4, radius: 1.25, yaw: 0.3,
    play() { since = 0; },
    update(dt, t) {
      dt = Math.min(dt, 1 / 30); since += dt;
      const wind = since < 0.75 ? smooth(since / 0.12) * smooth((0.75 - since) / 0.3) : 0;
      v += (wind * 25 - Math.sin(a) * 26 - v * 3.4) * dt; a += v * dt;           // a flag on a pendulum: lifted by wind, dropped by weight
      rv += (wind * 6 - roll * 30 - rv * 4) * dt; roll += rv * dt;
      const want = 0.07 + 0.12 * Math.max(wind, Math.min(1, Math.abs(v) * 0.3)); amp += (want - amp) * Math.min(1, dt * 7);
      wave.x = amp; fish.rotation.z = a + Math.sin(t * 0.9) * 0.015; fish.rotation.x = -roll;
    },
  };
}
