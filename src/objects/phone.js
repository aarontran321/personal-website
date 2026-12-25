// Laser Tag Now!: a phone clipped into a toy blaster. The phone is the barrel, and its HUD is live.
// Side-on: the screen faces +z and the muzzle points along +x. `muzzle` has its local +z pointing out of the barrel.
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export default function phone(kit) {
  const { THREE, paint, part, canvas, box, rod, donut, lathe, cut, plate, ball } = kit;
  const fuse = (...list) => mergeGeometries(list.map((g) => {
    g = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    return g;
  }));
  // a closed outline through [x, y, corner radius] points
  const soft = (pts, s = new THREE.Shape()) => {
    const n = pts.length, toward = (a, b, d) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(d / l, 0.5); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
    pts.forEach((p, i) => {
      const a = toward(p, pts[(i + n - 1) % n], p[2]), b = toward(p, pts[(i + 1) % n], p[2]);
      i ? s.lineTo(...a) : s.moveTo(...a); s.quadraticCurveTo(p[0], p[1], ...b);
    });
    s.closePath(); return s;
  };

  const hole = (pts) => soft(pts.reverse(), new THREE.Path());     // wound the other way, so its walls face inwards
  // a flat label with a true rounded outline and 0..1 uvs
  const label = (w, h, r) => { const g = new THREE.ShapeGeometry(plate(w, h, r), 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); return g; };

  const group = new THREE.Group();
  const RAIL = -0.17, MID = -0.44, SLING = 0.1;                      // the sling rail, and the phone's centre below it
  part(donut(0.075, 0.022, 28), "steel", { parent: group, at: [0, -0.097, 0], rot: [0, Math.PI / 2 - 0.5, 0] });
  const gun = new THREE.Group(); gun.position.y = RAIL; gun.scale.setScalar(0.88); group.add(gun);
  const body = new THREE.Group(); body.position.set(-SLING, MID, 0); gun.add(body);

  // ---- the toy: one moulded cradle with grip and trigger guard
  const cradle = soft([
    [-0.8, 0.12, 0.09], [-0.655, 0.12, 0.04], [-0.655, -0.345, 0.05], [0.655, -0.345, 0.05], [0.655, 0.27, 0.05], [0.83, 0.2, 0.09],
    [0.83, -0.42, 0.14], [0.57, -0.52, 0.12], [0.44, -0.88, 0.16], [-0.15, -0.9, 0.1], [-0.27, -1.16, 0.1], [-0.68, -1.1, 0.12], [-0.5, -0.56, 0.12], [-0.84, -0.4, 0.14],
  ]);
  cradle.holes.push(hole([[-0.16, -0.42, 0.08], [0.46, -0.42, 0.08], [0.36, -0.8, 0.13], [-0.16, -0.81, 0.11]]));
  const clamp = soft([[-0.2, 0.31, 0.03], [0.2, 0.31, 0.03], [0.2, 0.4, 0.05], [-0.2, 0.4, 0.05]]);
  // RoundedBoxGeometry turns inside out when a side is thinner than its segment size, so small blocks are made large and shrunk
  const nub = (w, h, d, r) => box(w * 10, h * 10, d * 10, r * 10, 2).scale(0.1, 0.1, 0.1);
  const jaw = (z) => nub(0.4, 0.14, 0.05, 0.024).translate(SLING, 0.33, z);
  const post = (x) => nub(0.08, 0.13, 0.12, 0.03).translate(SLING + x, 0.43, 0);
  part(fuse(cut(cradle, 0.26, 0.035, 12), cut(clamp, 0.3, 0.015, 6).translate(SLING, 0, 0), jaw(0.15), jaw(-0.15), post(-0.16), post(0.16)), paint("yolk", { gloss: 0.3 }), { parent: body });

  // rubber on the grip, slotted so the yellow shows through
  const rubber = soft([[-0.43, -0.6, 0.06], [-0.2, -0.6, 0.06], [-0.315, -1.08, 0.06], [-0.59, -1.04, 0.07]]);
  for (let i = 0; i < 3; i++) {
    const y = -0.72 - i * 0.11, x = -0.35 - i * 0.034;
    rubber.holes.push(hole([[x - 0.09, y + 0.032, 0.03], [x + 0.09, y + 0.032, 0.03], [x + 0.075, y - 0.032, 0.03], [x - 0.105, y - 0.032, 0.03]]));
  }
  part(cut(rubber, 0.35, 0.012, 8), "ink", { parent: body, line: 0, cast: false });

  const trigger = new THREE.Group(); trigger.position.set(0.09, -0.45, 0); body.add(trigger);
  const blade = new THREE.Shape();
  blade.moveTo(-0.1, 0.03); blade.lineTo(0.09, 0.03); blade.quadraticCurveTo(0.0, -0.13, 0.11, -0.26); blade.quadraticCurveTo(-0.04, -0.29, -0.08, -0.14); blade.closePath();
  part(cut(blade, 0.11, 0.022, 14), paint("tomato", { gloss: 0.3 }), { parent: trigger });

  // ---- barrel, with the tip every toy gun has to have
  const alongX = (g, x) => g.rotateZ(-Math.PI / 2).translate(x, 0, 0);
  part(fuse(
    alongX(lathe([[0, 0], [0.2, 0], [0.215, 0.015], [0.215, 0.06], [0.2, 0.075], [0.15, 0.08], [0.15, 0.14], [0, 0.14]]), 0.845),
  ), "ink", { parent: body, at: [0, -0.06, 0] });
  part(alongX(lathe([[0.06, 0.1], [0.12, 0], [0.185, 0], [0.21, 0.025], [0.225, 0.12], [0.205, 0.15], [0.165, 0.15], [0.145, 0.13], [0.06, 0.1]]), 0.955),
    paint("tomato", { gloss: 0.3 }), { parent: body, at: [0, -0.06, 0] });

  // ---- phone
  const W = 1.24, H = 0.61;
  part(cut(plate(W, H, 0.12), 0.13, 0.03, 12), paint("milk", { gloss: 0.4 }), { parent: body });
  part(cut(plate(W - 0.05, H - 0.05, 0.1), 0.02, 0.004, 12), "ink", { parent: body, at: [0, 0, 0.093], line: 0, cast: false });
  part(cut(plate(0.33, 0.33, 0.09), 0.05, 0.015, 10), paint("steel", { gloss: 0.4 }), { parent: body, at: [0.4, 0.09, -0.115] });
  const lens = (x, y, r = 0.062) => lathe([[0, 0], [r, 0], [r, 0.03], [r - 0.012, 0.042], [r - 0.024, 0.03], [0, 0.03]], 32).rotateX(-Math.PI / 2).translate(x, y, -0.145);
  part(fuse(lens(0.325, 0.165), lens(0.325, 0.015), lens(0.47, 0.09)), "ink", { parent: body, line: 0 });
  const screw = (x, y, z) => rod(0.036, 0.02, 0.036, 20).rotateX(Math.PI / 2).translate(x, y, z);
  const screws = []; for (const z of [0.17, -0.17]) screws.push(screw(0.745, -0.33, z), screw(-0.735, -0.33, z));
  part(fuse(
    rod(0.02, 0.42, 0.02, 14).rotateZ(Math.PI / 2).translate(SLING, -MID, 0),
    ball(0.034, 16).translate(SLING - 0.21, -MID, 0), ball(0.034, 16).translate(SLING + 0.21, -MID, 0),
    ...screws,
  ), "steel", { parent: body, line: 1 });
  const slots = []; for (const z of [0.1805, -0.1805]) for (const x of [0.745, -0.735]) slots.push(new THREE.BoxGeometry(0.05, 0.013, 0.002).rotateZ(x * 1.1).translate(x, -0.33, z));
  const buttons = [[0.45, 0.16], [-0.25, 0.11], [-0.41, 0.11]].map(([x, w]) => nub(w, 0.08, 0.08, 0.025).translate(x, 0.33, 0));
  part(fuse(...slots, ...buttons), "ink", { parent: body, line: 0, cast: false });

  // ---- a sticker on the back of the case
  const sticker = canvas(512, 256, (c, w, h) => {
    c.fillStyle = "#f4442b"; c.fillRect(0, 0, w, h); c.translate(w / 2, h / 2);
    c.font = "150px 'Gasoek One', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillStyle = "#fffdf7"; c.fillText("TAG!", 0, 12);
  });
  part(label(0.6, 0.3, 0.07), paint("#fff", { map: sticker, flat: 1 }), { parent: body, at: [-0.2, -0.07, -0.0985], rot: [0, Math.PI, 0.07], line: 0, cast: false });

  // ---- HUD
  const hud = { ammo: 6, flash: 0, hit: 0, beat: 0 };
  const FULL = 6, Y = "#ffc21c", T = "#ff4a30", M = "#fffdf7";
  const screen = canvas(1024, 480, (c, w, h) => {
    
    c.fillStyle = hud.flash ? Y : "#1b1c2b"; c.fillRect(0, 0, w, h);
    const cx = w * 0.47, cy = h * 0.5, line = hud.flash ? "#20202b" : Y;
    // sweep rings of the ranging radio, very faint
    c.lineWidth = 5; c.strokeStyle = hud.flash ? "#f0ae00" : "#2c2e45";
    for (const r of [236, 320, 404]) { c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke(); }
    // reticle
    c.strokeStyle = line; c.lineWidth = 20; c.beginPath(); c.arc(cx, cy, 142, 0, 7); c.stroke();
    c.lineCap = "round"; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; c.beginPath(); c.moveTo(cx + Math.cos(a) * 112, cy + Math.sin(a) * 112); c.lineTo(cx + Math.cos(a) * 182, cy + Math.sin(a) * 182); c.stroke(); }
    // the target: drifts, and is dead centre when hit
    const a = hud.beat * 0.7, tx = hud.hit ? cx : cx + Math.cos(a) * 46, ty = hud.hit ? cy : cy + Math.sin(a * 1.3) * 34;
    c.fillStyle = hud.flash ? "#20202b" : T;
    if (hud.hit) { c.save(); c.translate(tx, ty); c.rotate(Math.PI / 4); for (const q of [0, 1]) { c.rotate(q * Math.PI / 2); c.beginPath(); c.roundRect(-74, -16, 148, 32, 16); c.fill(); } c.restore(); }
    else { c.beginPath(); c.arc(tx, ty, 34, 0, 7); c.fill(); }
    // ammo
    for (let i = 0; i < FULL; i++) { c.fillStyle = i < hud.ammo ? line : hud.flash ? "#f0ae00" : "#3a3c55"; c.beginPath(); c.roundRect(w - 158, h - 98 - i * 58, 90, 34, 17); c.fill(); }
    // health, with its heart
    c.fillStyle = hud.flash ? "#20202b" : T; c.save(); c.translate(104, 104); c.beginPath(); c.moveTo(0, 36); c.bezierCurveTo(-70, -10, -36, -58, 0, -24); c.bezierCurveTo(36, -58, 70, -10, 0, 36); c.fill(); c.restore();
    c.fillStyle = hud.flash ? "#f0ae00" : "#3a3c55"; c.beginPath(); c.roundRect(87, 168, 34, 236, 17); c.fill();
    c.fillStyle = hud.flash ? "#20202b" : M; c.beginPath(); c.roundRect(87, 224, 34, 180, 17); c.fill();
  });
  part(label(1.12, 0.525, 0.075), paint("#fff", { map: screen, flat: 1, emit: 1 }), { parent: body, at: [0, 0, 0.1105], line: 0, cast: false });

  // ---- what comes out
  const muzzle = new THREE.Object3D(); muzzle.position.set(1.11, -0.06, 0); muzzle.rotation.y = Math.PI / 2; body.add(muzzle);
  const ring = part(donut(0.2, 0.045, 40), paint("yolk", { emit: 1 }), { parent: muzzle, cast: false }); ring.visible = false;

  let t = 9, seen = "", kick = 0, kv = 0, tip = 0, tv = 0, pull = 0;
  return {
    group, muzzle, mass: 1.2, reach: 0.72, radius: 1.0, yaw: -0.45,
    play() { t = 0; if (hud.ammo < 1) hud.ammo = FULL; hud.ammo--; kv += 3.4; tv += 5.2; },
    update(dt, time) {
      t += dt;
      const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
      for (let i = 0; i < n; i++) {
        kv += (-kick * 260 - kv * 17) * h; kick += kv * h;      // slides back on its rail
        tv += (-tip * 150 - tv * 9) * h; tip += tv * h;         // muzzle climbs, then rocks back
        pull += ((t < 0.16 ? 1 : 0) - pull) * (1 - Math.exp(-h * 45));
      }
      gun.position.x = -Math.min(kick, 0.18); gun.rotation.z = tip;
      trigger.rotation.z = -pull * 0.42;
      const u = t / 0.5; ring.visible = u < 1;
      if (ring.visible) { const out = 1 - (1 - u) ** 3; ring.position.z = 0.02 + out * 0.34; ring.scale.set(0.7 + out * 0.85, 0.7 + out * 0.85, 1).multiplyScalar(u < 0.55 ? 1 : 1 - ((u - 0.55) / 0.45) ** 2 * 0.98); }
      if (t > 2.4 && hud.ammo < 1) hud.ammo = FULL;
      hud.flash = t < 0.09 ? 1 : 0; hud.hit = t < 0.75 ? 1 : 0; hud.beat = Math.floor(time * 4);
      const now = `${hud.ammo}${hud.flash}${hud.hit}${hud.hit ? 0 : hud.beat}`;
      if (now !== seen) { seen = now; screen.redraw(); }
    },
  };
}
