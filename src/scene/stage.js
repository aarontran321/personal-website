// The room: one wall, one light, one slow camera.
import * as THREE from "three";
import { light, WALL_Z, WALL_GLSL } from "./kit.js";
import { Mobile, WIRE_Y } from "./mobile.js";
import { Print } from "./print.js";
import { rest } from "./layouts.js";
import { damp, clamp, mix } from "./physics.js";
import { PROJECTS } from "../data.js";

const L = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
export const ROOMS = {
  day: { uLit: "#ffffff", uShade: "#b7bae8", uLine: "#23232f", uWall: "#f1f2f6", uPatch: "#fbfcfd", uCast: "#d3d8ea", glow: 0, l: L(0.42, -0.5, -0.76) },
  gold: { uLit: "#ffeec6", uShade: "#d98d8c", uLine: "#3a1f2b", uWall: "#f8bd84", uPatch: "#ffd798", uCast: "#d98f86", glow: 0.15, l: L(0.86, -0.24, -0.62) },
  night: { uLit: "#dfe1ff", uShade: "#7672bd", uLine: "#0b0c18", uWall: "#1d2040", uPatch: "#2c3160", uCast: "#8386a8", glow: 1, l: L(-0.34, -0.56, -0.76) },
};
const FOV = 24;
// On the work wire the whole wall takes the project's colour; the room's light still falls on it.
const HUES = PROJECTS.map((p) => new THREE.Color(p.hue)), FLOOD = { day: ["#ffffff", 0], gold: ["#ffb055", 0.3] };

export class Stage {
  constructor(canvas, { calm = false } = {}) {
    this.calm = calm; this.canvas = canvas;
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" })); r.setClearColor("#f1f2f6");
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(FOV, 1, 1, 80);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.ShaderMaterial({
      uniforms: { uWall: light.uWall, uPatch: light.uPatch, uWindow: light.uWindow, uL: light.uL },
      vertexShader: "varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.); vP = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `${WALL_GLSL} varying vec2 vP; void main(){ gl_FragColor = vec4(wallColor(vP),1.);\n#include <colorspace_fragment>\n }`,
    }));
    wall.position.z = WALL_Z; wall.renderOrder = -10; this.wall = wall; this.scene.add(wall);
    this.room = "day"; this.now = { ...ROOMS.day }; for (const k of ["uLit", "uShade", "uLine", "uWall", "uPatch", "uCast"]) light[k].value.set(ROOMS.day[k]); light.uL.value.copy(ROOMS.day.l);
    this.mobile = new Mobile(this.scene, this.pickLayout()); this.mobile.quick = calm;
    this.mobile.prints = this.prints = PROJECTS.map((p, i) => new Print(this.scene, p, i));
    this.c = null; this.scroll = 0; this.pointer = { x: 0, y: 0, on: false }; this.orbit = { x: 0, y: 0 }; this.slow = 0;
    this.resize();
  }
  /** `area` is where the page leaves room for the mobile, in css pixels. */
  pickLayout() { const { w, h } = (this.area ||= this.measure()); const a = w / h; return a < 0.82 ? "tall" : a > 1.18 ? "band" : "wide"; }
  measure() { const W = innerWidth, H = innerHeight; return W >= 900 ? { x: W * 0.4, y: 0, w: W * 0.6, h: H } : { x: 0, y: 0, w: W, h: H * 0.42 }; }
  resize(area) {
    this.W = this.canvas.clientWidth; this.H = this.canvas.clientHeight; this.area = area || this.measure();
    const dpr = Math.min(devicePixelRatio || 1, 2); this.r.setPixelRatio(dpr); this.r.setSize(this.W, this.H, false);
    light.uRes.value.set(this.W * dpr, this.H * dpr); light.uPx.value = dpr * clamp(this.H / 900, 0.72, 1.15); this.cam.aspect = this.W / this.H;
    this.mobile.setLayout(this.pickLayout()); this.workLayout();
  }
  workLayout() {
    const m = this.mobile, wide = this.W >= 900, a = this.W / this.H, c = m.cell; this.wide = wide;
    if (wide) {
      const vh = clamp(14 / a, 8, 11.5), vw = vh * a, pw = Math.min(7.1, vw * 0.52);
      Object.assign(c, { period: Math.max(10.6, vw * 0.8), print: vw / 2 - pw / 2 - Math.max(0.9, vw * 0.12), string: this.H < 780 ? 0.3 : 0.42, scale: this.H < 780 ? 1 : 1.2, z: 0 }); c.piece = c.print - pw / 2 - 1.95; c.perch = this.W < 1180 ? c.print - pw * 0.12 : c.piece + 1.35;
      this.work = { vh, y: 2.62 - vh / 2, text: [c.piece - 1.5, this.H < 780 ? -2.36 : -2.82] }; for (const p of this.prints || []) { p.size(pw, p.project.ratio < 1 ? Math.min(4.9, vh - 3.6) : Math.min(4.3, vh - 3.9)); p.shift = -(pw - p.w) * 0.2; }
    } else {
      const vw = this.W < 600 ? 5.6 : 7.4, vh = vw / a, top = (96 / this.H) * vh + 1.75, room = vh - top;
      const ph = Math.min(room * 0.42, vw * 0.6); Object.assign(c, { period: vw * 1.12, print: 0, piece: vw / 2 - (this.W < 600 ? 1.02 : 1.3), string: ph + 0.42, scale: this.W < 600 ? 0.68 : 0.8, z: -0.4, perch: -vw * 0.2 });
      this.work = { vh, y: top - vh / 2, text: [-vw / 2 + (22 / this.W) * vw, -ph - 0.85] }; for (const p of this.prints || []) { p.size(vw * 0.88, ph); p.shift = 0; }
    }
    for (const p of this.prints || []) p.w ??= 5;
    m.goose.gap = 0;
  }
  setRoom(name) { this.room = name; }
  target() {
    const m = this.mobile, o = m.wantOpen;
    if (o) return { x: this.scroll, y: this.work.y, vh: this.work.vh, ox: 0, oy: 0 };
    const A = this.area, b = rest(m.goal), bw = b.x1 - b.x0 + 0.5, bh = b.y1 - b.y0 + (this.wide ? 1.1 : 0.5), vh = Math.max(bh * this.H / A.h, bw * this.H / A.w);
    const t = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 - 0.05, vh, ox: A.x + A.w / 2 - this.W / 2, oy: A.y + A.h / 2 - this.H / 2 };
    const h = m.hover && [m.goose, ...Object.values(m.pieces)].find((p) => p.name === m.hover);
    if (h && !this.calm) { t.vh *= 0.945; t.x = mix(t.x, h.centre.x, 0.16); t.y = mix(t.y, h.centre.y, 0.16); }
    return t;
  }
  update(dt) {
    const m = this.mobile, t = this.target(); this.c ||= { ...t, vh: t.vh * (this.calm ? 1 : 1.12) };
    const c = this.c, moving = m.openT < 1.9; this.slow = damp(this.slow, moving ? 0 : 1, 3, dt);
    const k = this.calm ? 30 : m.wantOpen ? mix(2.3, 7.5, this.slow) : mix(2.6, 3.2, this.slow), was = c.x;
    c.x = damp(c.x, t.x, k, dt); for (const n of ["y", "vh"]) c[n] = damp(c[n], t[n], k, dt); for (const n of ["ox", "oy"]) c[n] = damp(c[n], t[n], this.calm ? 30 : 3.4, dt);
    if (dt > 0) m.camV = damp(m.camV, m.wantOpen && this.slow > 0.5 ? (c.x - was) / dt : 0, 12, dt); m.camX = c.x;
    const on = m.hover && !m.wantOpen && !this.calm; this.orbit.x = damp(this.orbit.x, on ? this.pointer.x * 0.045 : 0, 3.6, dt); this.orbit.y = damp(this.orbit.y, on ? -this.pointer.y * 0.035 : 0, 3.6, dt);
    const d = c.vh / 2 / Math.tan((FOV * Math.PI) / 360), cam = this.cam;
    cam.position.set(c.x + Math.sin(this.orbit.x) * d, c.y + Math.sin(this.orbit.y) * d, Math.cos(this.orbit.x) * Math.cos(this.orbit.y) * d); cam.lookAt(c.x, c.y, 0);
    cam.near = Math.max(1, d - 9); cam.far = d + 12; cam.setViewOffset(this.W, this.H, -c.ox, -c.oy, this.W, this.H); cam.updateMatrixWorld();
    this.wall.position.x = c.x;
    // light
    const R = ROOMS[this.room], s = this.calm ? 1 : 1 - Math.exp(-3.1 * dt), flood = m.wantOpen ? clamp(m.straight * 1.4) : clamp(m.straight * 2 - 1), q = this.calm ? 1 : 1 - Math.exp(-(flood ? 9 : 3.1) * dt);
    for (const n of ["uLit", "uShade", "uLine", "uCast"]) light[n].value.lerp(_c.set(R[n]), s);
    const at = clamp(c.x / m.cell.period, 0, HUES.length - 1), i = Math.floor(at), night = this.room === "night", [tint, much] = FLOOD[this.room] || FLOOD.day; _hue.lerpColors(HUES[i], HUES[Math.min(i + 1, HUES.length - 1)], clamp((at - i) * 2 - 0.5)).lerp(_c.set(tint), much);
    if (night) { _hue.getHSL(_hsl); _hue.setHSL(_hsl.h, 0.72, 0.045); }
    light.uWall.value.lerp(_c.set(R.uWall).lerp(_hue, flood), q); light.uPatch.value.lerp(_c.set(R.uPatch).lerp(night ? _hue.setHSL(_hsl.h, 0.72, 0.1) : _hue.lerp(_w, 0.28), flood), q);
    light.uGlow.value = damp(light.uGlow.value, R.glow, 3, dt); light.uL.value.lerp(R.l, this.calm ? 1 : 1 - Math.exp(-2.2 * dt)).normalize();
    m.update(dt, { target: Math.round(clamp(this.scroll / m.cell.period, 0, PROJECTS.length - 1)) * m.cell.period });
    const wind = clamp(m.camV * 0.05, -1.1, 1.1);
    if (m.wantOpen && !this.posters) { this.posters = true; for (const p of this.prints) p.poster(); }
    for (const p of this.prints) { const x = p.i * m.cell.period + m.cell.print + (p.shift || 0), off = Math.abs(p.i * m.cell.period - c.x); p.update(dt, x, WIRE_Y + m.dip(x), m.items[p.i].go > 0.92 && off < m.cell.period * 1.5 && m.wantOpen, off < m.cell.period * 0.5, wind, this.calm); }
    this.r.render(this.scene, cam);
  }
  screen(v) { _p.copy(v).project(this.cam); return { x: (_p.x + 1) / 2 * this.W, y: (1 - _p.y) / 2 * this.H }; }
  /** world point under a screen position, on the plane at depth z */
  at(px, py, z = 0) { _p.set(px / this.W * 2 - 1, 1 - py / this.H * 2, 0.5).unproject(this.cam).sub(this.cam.position); return _p.clone().multiplyScalar((z - this.cam.position.z) / _p.z).add(this.cam.position); }
  ray(px, py) { this.caster ??= new THREE.Raycaster(); this.caster.setFromCamera(new THREE.Vector2(px / this.W * 2 - 1, 1 - py / this.H * 2), this.cam); return this.caster; }
  pick(px, py) {
    let best = null, score = 1; const unit = this.H / this.c.vh;
    for (const p of this.mobile.targets()) { const s = this.screen(p.centre), d = Math.hypot(s.x - px, s.y - py) / (p.radius * unit * 0.96 + 6); if (d < score) { score = d; best = p; } }
    if (!best && this.mobile.wantOpen) for (const p of this.prints) if (p.g.visible) { const s = this.screen(p.centre); if (Math.abs(s.x - px) < p.w * unit / 2 && Math.abs(s.y - py) < p.h * unit / 2) return p; }
    return best;
  }
}
const _c = new THREE.Color(), _hue = new THREE.Color(), _w = new THREE.Color("#fff"), _hsl = {}, _p = new THREE.Vector3();
