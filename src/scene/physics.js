// A small position-based solver: points, and the distances between them that must hold.
// The mobile is nothing but this, so pulling one piece moves everything it is balanced against.
export class World {
  constructor() { this.points = []; this.links = []; this.gravity = 13; }
  point(x, y, z, mass) { const p = { x, y, z, px: x, py: y, pz: z, vx: 0, vy: 0, vz: 0, w: mass ? 1 / mass : 0, fx: 0, fy: 0, fz: 0, drag: 0.5 }; this.points.push(p); return p; }
  link(a, b, len) { const l = { a, b, len, on: true }; this.links.push(l); return l; }
  step(dt, sub = 8) {
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      for (const p of this.points) {
        if (!p.w) { p.px = p.x; p.py = p.y; p.pz = p.z; continue; }
        const k = Math.exp(-p.drag * h);
        p.vx = p.vx * k + p.fx * p.w * h; p.vy = p.vy * k + (p.fy * p.w - this.gravity) * h; p.vz = p.vz * k + p.fz * p.w * h;
        p.px = p.x; p.py = p.y; p.pz = p.z;
        p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;
      }
      for (let i = 0; i < 3; i++) for (const l of this.links) {
        if (!l.on) continue;
        const { a, b } = l, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-6, w = a.w + b.w;
        if (!w) continue;
        const k = (d - l.len) / d / w;
        a.x += dx * k * a.w; a.y += dy * k * a.w; a.z += dz * k * a.w;
        b.x -= dx * k * b.w; b.y -= dy * k * b.w; b.z -= dz * k * b.w;
      }
      for (const p of this.points) if (p.w) { p.vx = (p.x - p.px) / h; p.vy = (p.y - p.py) / h; p.vz = (p.z - p.pz) / h; }
    }
    for (const p of this.points) p.fx = p.fy = p.fz = 0;
  }
}

export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };          // slow, quick, slow
export const outBack = (t, s = 1.4) => { t = clamp(t) - 1; return 1 + (s + 1) * t ** 3 + s * t * t; };
/** A spring you can kick. */
export class Spring {
  constructor(x = 0, k = 120, c = 12) { this.x = x; this.v = 0; this.to = x; this.k = k; this.c = c; }
  step(dt) { const n = Math.ceil(dt / 0.008); for (let i = 0; i < n; i++) { this.v += ((this.to - this.x) * this.k - this.v * this.c) * dt / n; this.x += this.v * dt / n; } return this.x; }
}
