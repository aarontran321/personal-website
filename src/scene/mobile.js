// The mobile, the bucket's contents, and the long wire they end up on.
import * as THREE from "three";
import { makeKit, light, WALL_Z } from "./kit.js";
import { World, Spring, damp, clamp, mix, ease, outBack } from "./physics.js";
import { LAYOUTS, TREE, arms } from "./layouts.js";
import { PROJECTS } from "../data.js";
import * as sound from "../sound.js";
import bucket from "../objects/bucket.js";
import goose from "../objects/goose.js";
import sun from "../objects/sun.js";
import tag from "../objects/tag.js";
import volleyball from "../objects/volleyball.js";
import koi from "../objects/koi.js";
import key from "../objects/key.js";
import plane from "../objects/plane.js";
import ring from "../objects/ring.js";
import phone from "../objects/phone.js";
import chip from "../objects/chip.js";
import terminal from "../objects/terminal.js";
import football from "../objects/football.js";
import carton from "../objects/carton.js";

const V = THREE.Vector3, Q = THREE.Quaternion, Y = new V(0, 1, 0), X = new V(1, 0, 0);
const HANG = { sun, bucket, tag, volleyball, koi }, ITEMS = { key, plane, ring, phone, chip, terminal, football, carton };
const TOP = 9;                       // where the ceiling is: always out of sight
export const WIRE_Y = 0;             // the top wire is the zero line of the whole scene

export class Mobile {
  constructor(scene, layout = "wide") {
    this.scene = scene; this.world = new World(); this.t = 0; this.open = 0; this.wantOpen = 0; this.openT = 9; this.first = 0; this.straight = 0;
    this.kit = makeKit(); this.ink = this.kit.paint("ink", { flat: 1 });
    this.spec = structuredClone(LAYOUTS[layout]); this.goal = this.spec; this.layout = layout;
    this.hover = null; this.camX = 0; this.camV = 0; this.cell = { period: 9.6, piece: -3.3, print: 1.25, string: 0.5, scale: 1.2, width: 5.4, drop: 0.34 };
    this.buildTree(); this.buildItems(); this.buildGoose(); this.buildWire(); this.prints = [];
  }

  /* ---------- building ---------- */
  buildTree() {
    const w = this.world;
    this.root = w.point(0, TOP, 0, 0);
    this.rods = {}; this.pieces = {};
    for (const [name] of TREE) {
      // folded up under the ceiling, every rod already facing the way it wants to rest
      const turn = this.spec.rods[name].turn, x = Math.cos(turn) * 0.1, z = -Math.sin(turn) * 0.1, y = TOP - 1;
      const c = w.point(0, y, 0, 0.12), a = w.point(-x, y - 0.05, -z, 0.12), b = w.point(x, y - 0.05, z, 0.12);
      for (const p of [a, b, c]) p.drag = 1.1;
      this.rods[name] = { name, c, a, b, ab: w.link(a, b, 0.2), ac: w.link(a, c, 0.1), bc: w.link(b, c, 0.1), mesh: this.tube(26, 0.03) };
      for (const k of ["ra", "rb", "rc"]) this.rods[name][k] = this.kit.part(this.kit.donut(0.065, 0.024, 20), this.ink, { line: 0, parent: this.scene });
    }
    this.depth = { A: 0, B: 1, C: 1, D: 2, sun: 2, bucket: 2, tag: 2, volleyball: 3, koi: 3 };
    // two invisible hands that lift everything below the top wire out of the way
    this.handL = w.point(0, 0, 0, 0); this.handR = w.point(0, 0, 0, 0);
    this.rootLink = w.link(this.root, this.rods.A.c, 1); this.rootString = this.string();
    for (const [name, l, r] of TREE) for (const [end, child] of [["a", l], ["b", r]]) {
      const from = this.rods[name][end];
      if (this.rods[child]) this.rods[child].up = { from, link: w.link(from, this.rods[child].c, 0.1), line: this.string() };
      else this.pieces[child] = this.hang(child, HANG[child], from);
    }
  }
  hang(name, make, from) {
    const kit = makeKit(), api = make(kit), bob = this.world.point(from.x, from.y - 0.1, from.z, 1);
    bob.drag = 0.42; this.scene.add(api.group);
    const p = { name, kit, api, bob, from, link: this.world.link(from, bob, 0.1), line: this.string(), yaw: Object.assign(new Spring(api.yaw + 2.6, 9, 1.7), { to: api.yaw }), scale: 0.001, focus: 1, hook: new V(), centre: new V(), radius: 1 };
    this.world.points.at(-1).piece = p; return p;
  }
  string() { return this.kit.part(this.kit.rod(0.0115, 1, 0.0115, 6), this.ink, { line: 0, parent: this.scene }); }
  tube(n, r) {
    const g = new THREE.BufferGeometry(), S = 7, pos = new Float32Array((n + 1) * S * 3), idx = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + (j + 1) % S; idx.push(a, a + S, b, b, a + S, b + S); }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(pos.length).fill(0.577), 3)); g.setIndex(idx);
    const m = this.kit.part(g, this.ink, { line: 0, parent: this.scene }); m.frustumCulled = false; m.userData.r = r; m.userData.n = n; return m;
  }
  bend(mesh, at) {
    const { n, r } = mesh.userData, S = 7, p = mesh.geometry.attributes.position, a = new V(), b = new V(), t = new V(), u = new V(), v = new V();
    at(0, a);
    for (let i = 0; i <= n; i++) {
      at(Math.min(1, (i + 1) / n), b); if (i < n) t.subVectors(b, a).normalize();
      u.crossVectors(t, Y).normalize(); v.crossVectors(u, t);
      for (let j = 0; j < S; j++) { const th = j / S * Math.PI * 2, c = Math.cos(th) * r, s = Math.sin(th) * r; p.setXYZ(i * S + j, a.x + u.x * c + v.x * s, a.y + u.y * c + v.y * s, a.z + u.z * c + v.z * s); }
      a.copy(b);
    }
    p.needsUpdate = true;
  }
  buildItems() {
    const slots = this.pieces.bucket.api.slots;
    this.items = PROJECTS.map((project, i) => {
      const kit = makeKit(), api = ITEMS[project.piece](kit), s = slots[project.piece]; this.scene.add(api.group);
      const slot = new THREE.Object3D(); this.pieces.bucket.api.pail.add(slot);
      slot.position.set(s[0], s[1], s[2]); slot.rotation.set(-0.1, s[5] + api.yaw * 0.5, s[4]); slot.scale.setScalar(s[3]);
      return { i, project, name: project.id, kit, api, slot, base: slot.position.clone(), peek: new Spring(0, 170, 15), e: 0, go: 0, swing: { x: new Spring(0, 16, 1.5), z: new Spring(0, 16, 1.5) },
        yaw: new Spring(api.yaw, 12, 2), line: this.string(), focus: 1, centre: new V(), radius: 1, hook: new V() };
    });
  }
  buildGoose() {
    const kit = makeKit(), api = goose(kit), g = new THREE.Group(); g.add(api.group); this.scene.add(g);
    this.goose = { name: "goose", kit, api, holder: g, x: 0.35, vx: 0, face: new Spring(0, 60, 12), phase: 0, fly: 0, flying: 0, about: false, anger: 0, focus: 1, centre: new V(), radius: 1, at: new V(), scale: 0.001 };
  }
  buildWire() { this.wire = this.tube(150, 0.03); this.rods.A.mesh.visible = false; this.ripples = []; }

  /* ---------- the balance ---------- */
  measure() {
    const s = this.spec, u = (this.unfold = (d, len = 1.15) => (this.quick ? 1 : outBack((this.t - 0.35 - d * 0.24) / len, 0.9)));
    this.rootLink.len = TOP - WIRE_Y;
    for (const [name] of TREE) {
      const R = this.rods[name], q = s.rods[name], [l, r, h] = arms(s, name), k = Math.max(0.03, u(this.depth[name])), L = l * k, M = r * k;
      const ay = h - q.tilt * L, by = h + q.tilt * M; Object.assign(R, { L, M, ay, by, turn: q.turn });
      R.ac.len = Math.hypot(L, ay); R.bc.len = Math.hypot(M, by); R.ab.len = Math.hypot(L + M, ay - by);
      if (R.up) R.up.link.len = Math.max(0.05, q.drop * u(this.depth[name]));
    }
    for (const n in this.pieces) {
      const p = this.pieces[n], q = s.pieces[n], grown = this.quick ? 1 : outBack((this.t - 0.3 - this.depth[n] * 0.2) / 0.85, 1.1);
      p.scale = Math.max(0.001, q.scale * grown); p.string = q.string * Math.max(0.05, u(this.depth[n]));
      p.link.len = p.string + p.api.reach * p.scale; p.bob.w = 1 / q.weight;
    }
  }
  /** The entrance is drawn, not simulated: it comes down folded, opens rod by rod like an umbrella
      while it turns, and is handed over to the physics still moving. */
  pose(dt) {
    const put = (p, x, y, z) => { p.vx = (x - p.x) / dt; p.vy = (y - p.y) / dt; p.vz = (z - p.z) / dt; p.x = p.px = x; p.y = p.py = y; p.z = p.pz = z; };
    const go = (n, x, y, z) => {
      const P = this.pieces[n]; if (P) return put(P.bob, x, y - P.link.len, z);
      const R = this.rods[n], cy = n === "A" ? y : y - R.up.link.len, a = R.turn + (this.quick ? 0 : 2.1 * (1 - ease((this.t - 0.1 - this.depth[n] * 0.18) / 1.9))), c = Math.cos(a), s = -Math.sin(a), [, l, r] = TREE.find((t) => t[0] === n);
      put(R.c, x, cy, z); put(R.a, x - c * R.L, cy - R.ay, z - s * R.L); put(R.b, x + c * R.M, cy - R.by, z + s * R.M);
      go(l, R.a.x, R.a.y, R.a.z); go(r, R.b.x, R.b.y, R.b.z);
    };
    if (this.held) { go("B", this.handL.x, this.handL.y, this.handL.z); go("C", this.handR.x, this.handR.y, this.handR.z); return; }
    go("A", 0, this.quick ? 0 : 7.5 * (1 - outBack(this.t / 1.25, 0.55)), 0);
  }
  /** Lay the same mobile out differently; lengths and weights slide over and it finds its own balance. */
  setLayout(name) { this.layout = name; this.goal = LAYOUTS[name]; }
  slide(dt) {
    const go = (a, b) => { for (const k in b) typeof b[k] === "object" ? go(a[k], b[k]) : (a[k] = damp(a[k], b[k], 4, dt)); };
    if (this.goal !== this.spec) go(this.spec, this.goal);
  }

  /* ---------- the wire ---------- */
  dip(x) {
    const o = this.open, g = this.goose; let y = -0.16 * o * Math.exp(-(((x - g.x) / 3.2) ** 2));
    for (const r of this.ripples) { const d = Math.abs(x - r.x), a = this.t - r.t; y += r.a * Math.exp(-a * 3.2 - d * 0.12) * Math.sin(a * 26 - d * 2.2) * (d < a * 14 ? 1 : 0); }
    return y;
  }
  wireHome(s, out) {
    const { a, b, c } = this.rods.A, e = s < 0 ? a : b, k = Math.abs(s);
    return out.set(mix(c.x, e.x, k), c.y - (c.y - e.y) * k ** 1.6, mix(c.z, e.z, k));
  }
  wireAt(s, out) {   // s: -1..1 along the wire
    const o = this.straight; this.wireHome(s, out); if (!o) return out;
    const x = mix(out.x, this.camX + s * 16, o); return out.set(x, mix(out.y, WIRE_Y + this.dip(x), o), out.z * (1 - o));
  }
  ripple(x, a = 0.05) { this.ripples.push({ x, a, t: this.t }); if (this.ripples.length > 6) this.ripples.shift(); }

  /* ---------- opening the bucket ---------- */
  setOpen(on, first = 0, instant = false) {
    if (this.wantOpen === +on) return;
    this.wantOpen = +on; this.openT = instant ? 9 : 0; this.first = first;
    const b = this.pieces.bucket.api;
    if (on) { b.tip(1.95); sound.creak(); } else sound.whoosh(0.5);
  }
  moveItems(dt) {
    const T = (this.openT += dt), on = this.wantOpen, B = this.pieces.bucket, n = this.items.length;
    for (const it of this.items) {
      // nearest to the one you came for leaves first, and comes home last
      const rank = Math.min(n, Math.abs(it.i - this.first)), was = it.go;
      const start = on ? 0.3 + rank * 0.085 : 0.12 + (n - 1 - Math.min(rank, n - 1)) * 0.045, len = on ? 1.05 : 0.72;
      const k = clamp((T - start) / len); it.go = on ? Math.max(it.go * (T > start ? 0 : 1), k) : Math.min(T > start ? 1 : it.go, 1 - k);
      if (on && was < 1 && it.go >= 1) { it.swing.z.v += it.i % 2 ? 1.5 : -1.7; it.swing.x.v += 1.1; if (rank < 2) { sound.clip(rank); this.ripple(it.hook.x, 0.045); } }
      if (!on && was > 0 && it.go <= 0) { B.api.catch(); B.bob.vy -= 0.7; sound.clip(it.i); it.peek.v = 5; }
    }
    if (!on && T > 0.05 && T < 0.1) B.api.tip(0.5);
    if (!on && T > 0.95) B.api.tip(0);
    // the top wire pulls straight and everything under it is lifted away
    const s = on ? ease((T - 0.35) / 1.15) : 1 - ease((T - 0.2) / 0.95); this.straight = s; this.open = s;
    // under the wire: steadied, then drawn straight up out of the room (and let back down the same way)
    const lift = on ? ((x) => x * x * (3 - 2 * x))(clamp((T - 0.8) / 1.15)) : 1 - ease(T / 0.85);
    const A = this.rods.A, held = on || lift > 0.0005;
    if (held !== !!this.held) {
      this.held = held; const at = (h, e) => { h.x = e.x; h.y = e.y; h.z = e.z; };
      if (held) { at(this.handL, A.a); at(this.handR, A.b); this.rest = [A.a.y, A.b.y]; }
      for (const p of [A.a, A.b, A.c]) { p.w = held ? 0 : 1 / 0.12; p.vx = p.vy = p.vz = 0; }
      for (const [R, h, e] of [[this.rods.B.up, this.handL, A.a], [this.rods.C.up, this.handR, A.b]]) { R.from = held ? h : e; R.link.a = R.from; }
    }
    if (held) { this.handL.y = this.rest[0] + lift * 14; this.handR.y = this.rest[1] + lift * 14; }
    this.steady = damp(this.steady || 0, held ? 1 : 0, 5, dt);
    for (const p of this.world.points) if (p.w) p.drag = (p.piece ? 0.42 : 1.1) + this.steady * 2.6;
    this.lift = lift;
  }

  /* ---------- every frame ---------- */
  update(dt, view) {
    dt = Math.min(dt, 1 / 30); this.t += dt; light.uTime.value = this.t;
    this.slide(dt); this.measure(); this.moveItems(dt);
    const w = this.world;
    // rods drift slowly round their resting turn, like air is moving in the room
    let k = 0;
    for (const n in this.rods) {
      const R = this.rods[n], dx = R.b.x - R.a.x, dz = R.b.z - R.a.z, len = Math.hypot(dx, dz) || 1, want = R.turn + 0.13 * Math.sin(this.t * (0.21 + k * 0.05) + k * 1.9), now = Math.atan2(-dz, dx);
      let d = want - now; d = Math.atan2(Math.sin(d), Math.cos(d)); const f = d * 2.1 * Math.min(1, this.t / 2); k++;
      R.b.fx += f * dz / len; R.b.fz -= f * dx / len; R.a.fx -= f * dz / len; R.a.fz += f * dx / len;
    }
    if (this.grab) this.pull();
    const opening = this.t < (this.quick ? 0.1 : 1.95);
    if (opening) { this.pose(dt); this.released = false; } else if (this.held && !this.wantOpen) this.pose(dt); else { if (!this.released) { this.released = true; if (!this.quick) for (const p of w.points) { p.vx *= 1.4; p.vz *= 1.4; } } this.bump(); w.step(dt, 8); }
    this.draw(dt, view);
  }
  /** Pieces are solid: when they swing into each other they knock. */
  bump() {
    const P = Object.values(this.pieces);
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const a = P[i], b = P[j], dx = b.bob.x - a.bob.x, dy = b.bob.y - a.bob.y, dz = b.bob.z - a.bob.z, d = Math.hypot(dx, dy, dz), r = (a.api.radius * a.scale + b.api.radius * b.scale) * 0.86;
      if (d >= r || d < 1e-4 || this.t < 3) continue;
      const push = (r - d) * 60 / d; a.bob.fx -= dx * push; a.bob.fy -= dy * push; a.bob.fz -= dz * push; b.bob.fx += dx * push; b.bob.fy += dy * push; b.bob.fz += dz * push;
      const v = Math.hypot(a.bob.vx - b.bob.vx, a.bob.vy - b.bob.vy); if (v > 1.2 && this.t - (this.knocked || 0) > 0.18) { this.knocked = this.t; sound.knock(v); a.yaw.v += 1; b.yaw.v -= 1; }
    }
  }
  stretch(line, a, b) {
    const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z, len = Math.hypot(dx, dy, dz) || 1e-4;
    line.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); line.scale.set(1, len, 1); line.quaternion.setFromUnitVectors(Y, _v.set(dx / len, dy / len, dz / len));
  }
  draw(dt, view) {
    const R = this.rods;
    for (const n in R) if (n !== "A") {
      const { a, b, c } = R[n];
      this.bend(R[n].mesh, (t, out) => { const s = t * 2 - 1, e = s < 0 ? a : b, k = Math.abs(s); out.set(mix(c.x, e.x, k), c.y - (c.y - e.y) * k ** 1.6, mix(c.z, e.z, k)); });
    }
    this.bend(this.wire, (t, out) => this.wireAt(t * 2 - 1, out));
    for (const n in R) for (const [k, e] of [["ra", "a"], ["rb", "b"], ["rc", "c"]]) { const m = R[n][k], p = R[n][e]; m.position.set(p.x, p.y + (k === "rc" ? 0.055 : -0.055), p.z); m.visible = n !== "A" || this.straight < 0.02; }
    for (const n of ["B", "C", "D"]) this.stretch(R[n].up.line, R[n].up.from, R[n].c);
    this.stretch(this.rootString, this.root, _p.set(R.A.c.x, mix(R.A.c.y, TOP, ease(this.straight * 1.3)), R.A.c.z));

    for (const n in this.pieces) {
      const p = this.pieces[n], g = p.api.group; p.api.update?.(dt, this.t); p.yaw.step(dt);
      _u.set(p.from.x - p.bob.x, p.from.y - p.bob.y, p.from.z - p.bob.z).normalize();
      p.hook.set(p.bob.x, p.bob.y, p.bob.z).addScaledVector(_u, p.api.reach * p.scale);
      g.position.copy(p.hook); g.scale.setScalar(p.scale); g.quaternion.setFromUnitVectors(Y, _u).multiply(_q.setFromAxisAngle(Y, p.yaw.x));
      this.stretch(p.line, p.from, p.hook); p.centre.set(p.bob.x, p.bob.y, p.bob.z); p.radius = p.api.radius * p.scale;
      p.kit.focus.value = damp(p.kit.focus.value, p.focus, 9, dt);
      g.visible = p.line.visible = p.hook.y < 8.4;
    }
    this.drawItems(dt); this.drawGoose(dt, view);
  }
  drawItems(dt) {
    const C = this.cell, still = this.wantOpen ? 1 : 0;
    this.pieces.bucket.api.group.updateMatrixWorld(true);
    const wind = clamp(this.camV * 0.05, -1.1, 1.1);
    for (const it of this.items) {
      const near = Math.abs(it.i * C.period - this.camX) < C.period * 1.7;
      if (it.go < 1 || near) it.api.update?.(dt, this.t);
      it.peek.step(dt); it.yaw.step(dt); it.slot.position.copy(it.base); it.slot.position.y += it.peek.x;
      const e = it.go, g = it.api.group; it.kit.focus.value = damp(it.kit.focus.value, it.focus, 9, dt);
      const home = { p: _a, q: _q1, s: _s }; it.slot.matrixWorld.decompose(home.p, home.q, home.s); it.slot.updateWorldMatrix(false, false); it.slot.matrixWorld.decompose(home.p, home.q, home.s);
      if (e <= 0) { g.position.copy(home.p); g.quaternion.copy(home.q); g.scale.copy(home.s); it.line.visible = false; g.visible = this.pieces.bucket.api.group.visible; }
      else {
        // hanging place on the wire
        it.swing.z.to = -wind; it.swing.x.to = 0; it.swing.z.step(dt); it.swing.x.step(dt);
        const x = it.i * C.period + C.piece, y = WIRE_Y + this.dip(x); it.top ??= new V(); it.top.set(x, y, C.z || 0);
        const q = _q2.setFromEuler(_e.set(it.swing.x.x, 0, it.swing.z.x)); const down = _b.set(0, -C.string, 0).applyQuaternion(q);
        const hx = x + down.x, hy = y + down.y, hz = down.z + (C.z || 0); q.multiply(_q.setFromAxisAngle(Y, it.yaw.x));
        // out of the pail, up over the rim, onto the wire
        const m = ease(e), up = Math.sin(Math.PI * m), pop = still ? 2.6 : 2.0;
        g.position.set(mix(home.p.x, hx, m), mix(home.p.y, hy, ease(e * 1.08)) + up * pop * (1 - 0.35 * m), mix(home.p.z, hz, m) + up * 2.2);
        g.quaternion.copy(home.q).slerp(q, ease(m)); if (e < 1) g.quaternion.multiply(_q.setFromAxisAngle(it.i % 2 ? X : Y, (1 - m) * m * 4 * (it.i % 3 - 1 || 1)));
        g.scale.setScalar(mix(home.s.x, C.scale, m)); g.visible = near || e < 1;
        it.line.visible = near && e > 0.86; if (it.line.visible) this.stretch(it.line, _c.set(x, y, C.z || 0), e >= 1 ? g.position : _d.set(x, mix(y, g.position.y, clamp((e - 0.86) / 0.14)), C.z || 0));
      }
      it.hook.copy(g.position); it.radius = it.api.radius * g.scale.x;
      it.centre.set(0, -it.api.reach, 0).multiplyScalar(g.scale.x).applyQuaternion(g.quaternion).add(g.position);
    }
  }
  drawGoose(dt, view) {
    const g = this.goose, o = this.straight, home = 0.3;
    const target = this.wantOpen ? view.target + (this.cell.perch ?? 0.2) : 0;
    // walking is a chain of hops; it leans, bobs, and the wire feels each landing
    if (this.wantOpen && Math.abs(target - g.x) > 15) g.x = target - Math.sign(target - g.x) * 9.5;   // long way: skip the part nobody sees
    const gap = target - g.x, want = this.wantOpen && Math.abs(gap) > 0.08 ? clamp(gap * 3, -7.5, 7.5) : 0;
    if (this.wantOpen) { g.vx = damp(g.vx, want, 7, dt); g.x += g.vx * dt; }
    else { g.vx = 0; }
    const moving = Math.min(1, Math.abs(g.vx) / 1.2), before = Math.floor(g.phase); g.phase += dt * (moving > 0.05 ? 3.4 + Math.abs(g.vx) * 0.35 : 0);
    if (Math.floor(g.phase) !== before && moving > 0.3) { this.ripple(g.x, 0.02); sound.step(g.phase); }
    if (moving > 0.2) g.face.to = g.vx < 0 ? Math.PI : 0; else if (!this.wantOpen) g.face.to = g.about ? Math.PI : 0;
    g.face.step(dt);
    this.wireHome(home, _a); this.wireHome(home + 0.03, _b);
    if (!this.wantOpen && o > 0) { /* ride the wire back to the middle */ g.x = damp(g.x, _a.x, 6, dt); }
    if (!this.wantOpen && o <= 0) g.x = _a.x;
    // annoyed enough, it takes off: the whole mobile springs up without its weight, and drops when it lands the other way round
    let up = 0;
    if (g.flying) {
      g.fly += dt / 1.35; const k = clamp(g.fly); up = Math.sin(Math.PI * Math.min(1, k * 1.04)) ** 0.8 * 1.15; g.api.flap(k < 0.9 ? 1 : 0);
      if (g.fly >= 1) { g.fly = g.flying = 0; this.ripple(g.x, 0.09); sound.knock(2.4); this.jolt(-1); }
    }
    const y = mix(_a.y, WIRE_Y + this.dip(g.x), o), slope = Math.atan2(_b.y - _a.y, _b.x - _a.x) * (1 - o);
    g.holder.position.set(o > 0 ? g.x : _a.x, y + 0.03 + up + Math.abs(Math.sin(g.phase * Math.PI)) * 0.17 * moving, _a.z * (1 - o));
    const yaw0 = -Math.atan2(_b.z - _a.z, _b.x - _a.x) * (1 - o);
    const goal = this.spec.goose * (this.quick ? 1 : outBack((this.t - 0.55) / 0.7, 1.6)); g.scale = Math.max(0.001, goal);
    g.holder.scale.setScalar(g.scale); g.holder.rotation.set(0, yaw0, slope + Math.sin(g.phase * Math.PI) * 0.09 * moving - clamp(g.vx * 0.02, -0.12, 0.12), "YXZ");
    g.api.group.rotation.y = g.api.yaw + g.face.x;
    const facing = Math.cos(g.face.x) >= 0 ? 1 : -1;
    // it looks at whatever you touch, and otherwise glances about in its own time
    const eye = this.looking && this.looking !== g ? clamp((this.looking.centre.x - g.holder.position.x) / 4, -1, 1) * facing : [0.1, 0.7, 0.35, -0.9, 0.5, 0][Math.floor(this.t / 3.3) % 6];
    g.api.look(moving > 0.3 ? 1 : eye);
    g.api.update(dt, this.t); g.anger = Math.max(0, g.anger - dt * 0.35);
    g.kit.focus.value = damp(g.kit.focus.value, g.focus, 9, dt);
    g.centre.copy(g.holder.position); g.centre.y += 0.92 * g.scale; g.radius = 0.95 * g.scale;
  }

  /* ---------- touch ---------- */
  targets() { return this.wantOpen ? [this.goose, ...this.items.filter((i) => i.go >= 1)] : [this.goose, ...Object.values(this.pieces)]; }
  focusOn(name) {
    this.hover = name;
    for (const p of Object.values(this.pieces)) p.focus = !name || p.name === name ? 1 : 0;
    this.goose.focus = !name || name === "goose" ? 1 : 0;
    for (const it of this.items) {
      it.focus = !name || it.name === name || (name === "bucket" && !this.wantOpen) ? 1 : 0;
      it.peek.to = this.wantOpen ? 0 : it.name === name ? 1.0 : name === "bucket" ? 0.2 + 0.05 * (it.i % 3) : 0;
    }
  }
  /** Arrival of the pointer pushes a piece, harder the faster it comes. */
  brush(p, vx, vy) {
    if (p.bob) { const k = clamp(Math.hypot(vx, vy) / 1400) * 2.6, a = Math.atan2(-vy, vx); p.bob.vx += Math.cos(a) * k; p.bob.vy += Math.sin(a) * k * 0.4; p.yaw.v += clamp(vx / 500, -2.4, 2.4); }
    else if (p.swing) { p.swing.z.v += clamp(vx / 900, -1.6, 1.6); p.yaw.v += clamp(vx / 500, -2.2, 2.2); }
  }
  play(p) {
    if (p === this.goose) { p.anger += 1; p.api.play(); sound.honk(p.anger); this.ripple(p.x, 0.02); for (const q of Object.values(this.pieces)) { q.yaw.v += Math.sin(q.bob.x * 9) * 1.3; q.bob.vx += Math.sin(q.bob.y * 7) * 0.25; }
      if (p.anger > 2.7 && !p.flying) { p.flying = 1; p.fly = 0; p.anger = 0; p.about = !p.about; sound.whoosh(0.8); this.jolt(0.8); } return; }
    p.api.play?.(); sound.piece(p.name);
    if (p.name === "volleyball") { p.bob.vy += 3.4; p.bob.vx += (Math.random() - 0.5) * 3; }
    if (p.name === "koi") for (const q of Object.values(this.pieces)) { q.bob.vx += 1.1 / q.api.mass; q.yaw.v += 0.9; }
    if (p.name === "sun" || p.name === "tag") p.bob.vz -= 0.8;
    if (p.swing) { p.swing.x.v -= 1.2; }
    if (p.name === "lasertag") { const pr = this.prints[p.i]; if (pr) setTimeout(() => pr.hit(), 90); }
  }
  jolt(k) { for (const q of Object.values(this.pieces)) { q.bob.vy += k * 1.5; q.bob.vx += Math.sin(q.bob.x * 5) * 0.5; q.yaw.v += Math.sin(q.bob.x * 9) * 1.2; } }
  hold(p, at) { if (p.bob) this.grab = { p, at: at.clone() }; }
  pull() { const { p, at } = this.grab, b = p.bob, m = 1 / b.w, k = 46 * m, c = 7 * m; b.fx += (at.x - b.x) * k - b.vx * c; b.fy += (at.y - b.y) * k - b.vy * c + m * 9; b.fz += -b.z * k * 0.2 - b.vz * c; }
  letGo() { this.grab = null; }
}
const _v = new V(), _u = new V(), _p = new V(), _a = new V(), _b = new V(), _c = new V(), _d = new V(), _s = new V(), _q = new Q(), _q1 = new Q(), _q2 = new Q(), _e = new THREE.Euler();
