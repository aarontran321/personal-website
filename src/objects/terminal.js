// Retermina: a terminal you can rearrange. The panels are real tiles; they unclip, travel and dock.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// 5x7 letters, one string of rows (5 bits each) per glyph
const FONT = {
  a: "00000 00000 01110 00001 01111 10001 01111", b: "10000 10000 11110 10001 10001 10001 11110", c: "00000 00000 01111 10000 10000 10000 01111",
  d: "00001 00001 01111 10001 10001 10001 01111", e: "00000 00000 01110 10001 11111 10000 01111", f: "00110 01000 11110 01000 01000 01000 01000",
  g: "00000 01111 10001 10001 01111 00001 01110", h: "10000 10000 11110 10001 10001 10001 10001", i: "00100 00000 01100 00100 00100 00100 01110",
  k: "10000 10000 10010 10100 11000 10100 10010", l: "01100 00100 00100 00100 00100 00100 01110", m: "00000 00000 11010 10101 10101 10101 10101",
  n: "00000 00000 11110 10001 10001 10001 10001", o: "00000 00000 01110 10001 10001 10001 01110", p: "00000 11110 10001 10001 11110 10000 10000",
  r: "00000 00000 10111 11000 10000 10000 10000", s: "00000 00000 01111 10000 01110 00001 11110", t: "01000 01000 11110 01000 01000 01000 00110",
  u: "00000 00000 10001 10001 10001 10001 01111", w: "00000 00000 10001 10101 10101 10101 01010",
  "~": "00000 00000 01000 10101 00010 00000 00000", $: "00100 01111 10100 01110 00101 11110 00100",
  ",": "00000 00000 00000 00000 00110 00100 01000", "+": "00000 00100 00100 11111 00100 00100 00000", "/": "00001 00010 00010 00100 01000 01000 10000",
};
const SCRIPT = [["whoami", ["aaron,", "waterloo cs"]], ["ls", ["ideas/", "shipped/"]], ["git push", ["ok, it works"]]];

export default function terminal(kit) {
  const { THREE, paint, part, canvas, box, ball, rod, donut, lathe, cut, plate } = kit;
  const group = new THREE.Group(), CY = -0.75, W = 1.2, H = 1.0;
  const join = (list) => mergeGeometries(list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (!["position", "normal", "uv"].includes(k)) n.deleteAttribute(k);
    return n;
  }));
  const move = (g, x, y, z) => { g.translate(x, y, z); return g; };

  // A rounded box with true flats. RoundedBoxGeometry leans its face normals unless every side is 1,
  // so take the unit one and push its corners out to size.
  const block = (w, h, d, r, s = 5) => {
    const g = box(1, 1, 1, 0.1, s), p = g.attributes.position, n = g.attributes.normal;
    const at = (v, m, size) => Math.sign(v) * (size / 2 - r) + m * r;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, at(p.getX(i), n.getX(i), w), at(p.getY(i), n.getY(i), h), at(p.getZ(i), n.getZ(i), d));
    return g;
  };

  // ---- slab: a back shell and a front frame with a true opening, so the screen sits inside it
  const SW = 1.02, SH = 0.66, SY = -0.09;
  const frame = plate(W - 0.03, H - 0.03, 0.1), hole = plate(SW, SH, 0.045);
  frame.holes.push(new THREE.Path(hole.getPoints(8).map((p) => new THREE.Vector2(p.x, p.y + SY)).reverse()));
  part(join([move(block(W, H, 0.17, 0.08), 0, CY, -0.05), move(cut(frame, 0.08, 0.015, 8), 0, CY, 0.06)]), paint("#323247", { gloss: 0.35 }), { parent: group });
  part(block(W - 0.14, 0.145, 0.05, 0.024), paint("#5b5d7c"), { parent: group, at: [0, CY + 0.37, 0.12], line: 0.8, cast: false });

  // three buttons, real domes; one mesh, coloured by swatch
  const swatch = canvas(48, 16, (c) => ["#f4442b", "#ffc21c", "#12a470"].forEach((t, i) => { c.fillStyle = t; c.fillRect(i * 16, 0, 16, 16); }));
  swatch.magFilter = swatch.minFilter = THREE.NearestFilter; swatch.generateMipmaps = false;
  part(join([0, 1, 2].map((i) => {
    const g = ball(0.044, 24); g.scale(1, 1, 0.8); const u = g.attributes.uv;
    for (let n = 0; n < u.count; n++) u.setXY(n, (i + 0.5) / 3, 0.5);
    return move(g, -0.44 + i * 0.125, CY + 0.37, 0.15);
  })), paint("#fff", { map: swatch, gloss: 0.7 }), { parent: group, line: 1, cast: false });

  // ---- the screen
  const PX = 10, LINE = 100, PW = 1088, PH = 690;
  let log = ["~ $ retermina", "hello"], typed = "", blink = true, busy = false;
  const write = (c, s, x, y, colour) => {
    c.fillStyle = colour;
    [...s].forEach((ch, n) => FONT[ch]?.split(" ").forEach((row, j) => [...row].forEach((bit, i) => { if (bit === "1") c.fillRect(x + (n * 6 + i) * PX, y + j * PX, PX + 0.5, PX + 0.5); })));
  };
  const draw = (c, w, h) => {
    c.fillStyle = "#12121b"; c.fillRect(0, 0, w, h);
    // panes on the right: a graph and a file tree
    const x = 852, gap = 16, pw = w - x - gap, ph = (h - gap * 3) / 2;
    c.fillStyle = "#2a4bf0"; c.beginPath(); c.roundRect(x, gap, pw, ph, 20); c.fill();
    c.fillStyle = "#fffdf7"; [0.35, 0.6, 0.45, 0.85].forEach((v, i) => c.fillRect(x + 30 + i * 42, gap + ph - 36 - v * 220, 28, v * 220));
    c.fillStyle = "#ff9dc4"; c.beginPath(); c.roundRect(x, gap * 2 + ph, pw, ph, 20); c.fill();
    c.fillStyle = "#20202b"; [[0, 140], [40, 120], [40, 80], [0, 110]].forEach(([dx, l], i) => c.fillRect(x + 30 + dx, gap * 2 + ph + 52 + i * 62, l, 22));
    const all = [...log, `~ $ ${typed}`].slice(-6), y0 = 58;
    all.forEach((s, i) => {
      const y = y0 + i * LINE;
      if (s.startsWith("~ $")) { write(c, "~", 54, y, "#8bd0ff"); write(c, "$", 54 + 12 * PX, y, "#ffc21c"); write(c, s.slice(3), 54 + 18 * PX, y, "#fffdf7"); }
      else write(c, s, 54, y, "#5fe0ab");
    });
    if (blink) { c.fillStyle = "#ffc21c"; c.fillRect(54 + (4 + typed.length) * 6 * PX, y0 + (all.length - 1) * LINE - 8, 5 * PX, 7 * PX + 16); }
  };
  const tex = canvas(PW, PH, draw);
  part(new THREE.PlaneGeometry(SW + 0.01, SH + 0.01), paint("#fff", { map: tex, flat: 1, emit: 1 }), { parent: group, at: [0, CY + SY, 0.06], line: 0, cast: false });

  // ---- a crab sticker for the Rust inside
  const crab = canvas(512, 512, (c) => {
    c.clearRect(0, 0, 512, 512); c.lineJoin = c.lineCap = "round";
    const art = () => {
      for (const s of [-1, 1]) {
        c.save(); c.translate(256, 0); c.scale(s, 1);
        c.beginPath(); c.moveTo(90, 270); c.quadraticCurveTo(150, 250, 150, 200); c.stroke();
        for (const [a, b, d, e] of [[90, 320, 165, 330], [70, 265, 135, 385]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); }
        c.beginPath(); c.arc(150, 160, 46, -1.1, 4.0); c.lineTo(150, 165); c.closePath(); c.fill(); c.stroke();
        c.restore();
      }
      c.beginPath(); c.ellipse(256, 300, 124, 84, 0, 0, 7); c.fill(); c.stroke();
    };
    c.strokeStyle = c.fillStyle = "#fffdf7"; c.lineWidth = 78; art();
    c.strokeStyle = c.fillStyle = "#f4442b"; c.lineWidth = 24; art();
    c.fillStyle = "#20202b"; for (const s of [-1, 1]) { c.beginPath(); c.arc(256 + s * 42, 282, 17, 0, 7); c.fill(); }
    c.strokeStyle = "#20202b"; c.lineWidth = 12; c.beginPath(); c.arc(256, 306, 24, 0.3, 2.84); c.stroke();
  });
  part(new THREE.PlaneGeometry(0.25, 0.25), paint("#fff", { map: crab, flat: 1 }), { parent: group, at: [0.42, CY + 0.385, 0.151], rot: [0, 0, -0.16], line: 0, cast: false });

 // stencilled on the back
  const stamp = canvas(512, 128, (c) => { c.clearRect(0, 0, 512, 128); c.save(); c.scale(0.68, 0.68); write(c, "tauri +", 14, 60, "#9da0c8"); write(c, "rust", 14 + 8 * 60, 60, "#ff6a4f"); c.restore(); });
  part(new THREE.PlaneGeometry(0.88, 0.22), paint("#fff", { map: stamp, flat: 1 }), { parent: group, at: [0, CY, -0.139], rot: [0, Math.PI, 0], line: 0, cast: false });

  // ---- docks along the sides and the bottom. Each has a steel peg that the tile pushes on to.
  const T = 0.33, sx = W / 2 + T / 2 + 0.03, by = CY - H / 2 - T / 2 - 0.03;
  const DOCK = [[-sx, CY + 0.2, -1, 0], [-sx, CY - 0.24, -1, 0], [-0.28, by, 0, -1], [0.28, by, 0, -1], [sx, CY - 0.24, 1, 0], [sx, CY + 0.2, 1, 0]];
  const steel = DOCK.map(([x, y, nx, ny]) => {
    const pin = lathe([[0, -0.06], [0.058, -0.06], [0.058, 0.055], [0.047, 0.075], [0, 0.082]], 24);
    pin.rotateZ(nx ? -nx * Math.PI / 2 : Math.PI);
    return move(pin, x - nx * (T / 2 + 0.02), y - ny * (T / 2 + 0.02), 0);
  });
  // hanger and the four screws on the back
  steel.push(move(donut(0.058, 0.021, 28), 0, -0.079, -0.04), move(rod(0.05, 0.12), 0, -0.205, -0.04));
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const s = rod(0.045, 0.03, 0.045, 20); s.rotateX(Math.PI / 2); steel.push(move(s, a * 0.48, CY + b * 0.36, -0.14)); }
  part(join(steel), paint("steel", { gloss: 0.3 }), { parent: group });

  // ---- tiles
  const ICON = [
    (c) => { c.beginPath(); c.moveTo(62, 78); c.lineTo(118, 128); c.lineTo(62, 178); c.moveTo(138, 182); c.lineTo(198, 182); c.stroke(); },
    (c) => { c.beginPath(); c.roundRect(50, 58, 156, 140, 20); c.moveTo(128, 58); c.lineTo(128, 198); c.moveTo(128, 128); c.lineTo(206, 128); c.stroke(); },
    (c) => { c.beginPath(); c.moveTo(84, 92); c.lineTo(84, 166); c.moveTo(174, 108); c.bezierCurveTo(174, 150, 84, 124, 84, 166); c.stroke();
      for (const [x, y] of [[84, 70], [84, 188], [174, 84]]) { c.beginPath(); c.arc(x, y, 22, 0, 7); c.fill(); } },
  ];
  const tiles = ["yolk", "bubble", "sky"].map((colour, i) => {
    const g = new THREE.Group(); group.add(g);
    part(block(T, T, 0.2, 0.065), paint(colour, { gloss: 0.35 }), { parent: g });
    const icon = canvas(256, 256, (c) => { c.clearRect(0, 0, 256, 256); c.strokeStyle = c.fillStyle = "#20202b"; c.lineWidth = 24; c.lineCap = c.lineJoin = "round"; ICON[i](c); });
    part(new THREE.PlaneGeometry(0.27, 0.27), paint("#fff", { map: icon, flat: 1 }), { parent: g, at: [0, 0, 0.1035], line: 0, cast: false });
    const dock = [0, 3, 4][i];
    g.position.set(DOCK[dock][0], DOCK[dock][1], 0);
    return { g, dock };
  });

  const ease = (x) => (x = Math.min(Math.max(x, 0), 1), x * x * (3 - 2 * x));
  const place = (g, a, b, p) => {
    // unclip outwards, go round the slab by way of the docks in between, press home
    const out = ease(p / 0.2) * (1 - ease((p - 0.78) / 0.14)), u = a + (b - a) * ease((p - 0.14) / 0.64);
    const i = Math.min(Math.floor(u), 4), f = u - i, A = DOCK[i], B = DOCK[i + 1], m = (k) => A[k] + (B[k] - A[k]) * f;
    const click = p > 0.92 ? Math.sin(((p - 0.92) / 0.08) * Math.PI) * 0.022 : 0, n = Math.hypot(m(2), m(3)) || 1;
    const push = out * 0.13 - click;
    g.position.set(m(0) + (m(2) / n) * push, m(1) + (m(3) / n) * push, Math.sin(ease((p - 0.08) / 0.84) * Math.PI) * 0.3);
    g.rotation.z = Math.sin(ease((p - 0.1) / 0.74) * Math.PI) * -0.28 * Math.sign(b - a);
  };
  let turn = 0, who = 0, run = null;
  const settle = () => {
    if (!run) return;
    place(run.tile.g, run.from, run.to, 1); run.tile.g.rotation.z = 0; run.tile.dock = run.to;
    log = [...log, `~ $ ${run.cmd}`, ...run.reply].slice(-8); typed = ""; busy = false; run = null;
  };
  return {
    group, mass: 1.3, reach: 0.85, radius: 1.0, yaw: -0.3,
    play() {
      settle();
      const [cmd, reply] = SCRIPT[turn++ % SCRIPT.length], tile = tiles[who++ % 3], taken = tiles.map((x) => x.dock);
      // always another side, the emptiest one first, so the three never bunch up and unbalance it
      const side = (d) => d >> 1, crowd = (d) => taken.filter((x) => side(x) === side(d)).length;
      const free = [0, 1, 2, 3, 4, 5].filter((d) => !taken.includes(d) && side(d) !== side(tile.dock));
      const to = free.sort((a, d) => crowd(a) - crowd(d) || Math.abs(d - tile.dock) - Math.abs(a - tile.dock))[0];
      run = { cmd, reply, tile, from: tile.dock, to, t: 0 }; busy = true; blink = true; tex.redraw();
    },
    update(dt, t) {
      dt = Math.min(dt, 1 / 30);
      if (run) {
        run.t += dt; place(run.tile.g, run.from, run.to, Math.min(run.t / 1.5, 1));
        const n = Math.min(Math.floor((run.t - 0.1) / 0.09), run.cmd.length);
        if (n > typed.length) { typed = run.cmd.slice(0, n); tex.redraw(); }
        if (run.t > 1.55) { settle(); tex.redraw(); }
      }
      const on = busy || t % 1.1 < 0.62;
      if (on !== blink) { blink = on; tex.redraw(); }
    },
  };
}
