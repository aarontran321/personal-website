// A demo, printed and pegged to the wire. It unrolls when it arrives, and drags behind when you rush past.
import * as THREE from "three";
import { makeKit } from "./kit.js";
import { Spring, damp, clamp } from "./physics.js";

const files = import.meta.env.BASE_URL;
export class Print {
  constructor(scene, project, i) {
    this.i = i; this.project = project; this.name = "print"; this.kit = makeKit();
    const { THREE: T, box, paint, part } = this.kit;
    this.wave = new T.Vector4(0.02, 1.6, 1.1, -1); this.bend = new T.Vector2(); this.bendCard = new T.Vector2(); this.bendFace = new T.Vector2();
    this.g = new T.Group(); this.sheet = new T.Group(); this.g.add(this.sheet); this.g.visible = false; scene.add(this.g);
    const cloth = { wave: this.wave, bend: this.bendCard };
    // unit sheet hanging down from y = 0; sized per layout
    const card = new T.BoxGeometry(1, 1, 0.02, 1, 18, 1); card.translate(0, -0.5, 0);
    this.card = part(card, paint("milk", cloth), { parent: this.sheet, line: 1.3 });
    const face = new T.PlaneGeometry(1, 1, 1, 18); face.translate(0, -0.5, 0);
    this.blank = this.kit.canvas(8, 8, (c) => { c.fillStyle = "#e3e6ef"; c.fillRect(0, 0, 8, 8); });
    this.paint = paint("#fff", { map: this.blank, flat: 1, emit: 1, wave: this.wave, bend: this.bendFace });
    this.face = part(face, this.paint, { parent: this.sheet, line: 0, cast: false });
    this.pegs = [-1, 1].map((s) => { const p = part(box(0.13, 0.42, 0.13, 0.03), paint("yolk", { gloss: 0.3 }), { parent: this.g }); part(box(0.15, 0.05, 0.15, 0.02), "ink", { parent: p, at: [0, 0.03, 0], line: 0, cast: false }); p.userData.s = s; return p; });
    this.drop = new Spring(0, 60, 9); this.tilt = new Spring(0, 40, 4.2); this.centre = new T.Vector3(); this.focus = 1;
  }
  size(max, maxH) { const r = this.project.ratio; this.w = Math.min(max, maxH * r); this.h = this.w / r; }
  poster() {
    if (this.posted) return; this.posted = true; const p = this.project;
    new THREE.TextureLoader().load(`${files}posters/${p.id}.webp`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (!this.live) this.show(t); });
  }
  load() {
    this.poster(); const p = this.project; if (this.loaded || !p.video) return; this.loaded = true;
    const v = (this.video = document.createElement("video")); Object.assign(v, { muted: true, loop: true, playsInline: true, preload: "auto", src: `${files}videos/${p.video}` });
    v.addEventListener("playing", () => { if (this.live) return; this.live = true; const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace; this.show(t); });
  }
  show(t) { this.paint.uniforms.uMap.value = t; this.paint.uniforms.uVideo.value = t.isVideoTexture ? 1 : 0; }
  hit() { this.tilt.v += 5; }
  update(dt, x, y, near, here, wind, calm) {
    if (near) this.load();
    this.drop.to = near ? 1 : 0; this.drop.step(dt); const k = this.drop.x;
    this.g.visible = k > 0.02; if (!this.g.visible) { this.video?.pause(); return; }
    if (this.video) { if (here && !calm) { if (this.video.paused) this.video.play().catch(() => {}); } else if (!this.video.paused) this.video.pause(); }
    const b = 0.09, h = (this.h + b * 2) * Math.max(0.02, k), w = this.w + b * 2;
    this.card.scale.set(w, h, 1); this.face.scale.set(this.w, this.h * Math.max(0.02, k), 1); this.face.position.set(0, -b * k, 0.016);
    this.tilt.to = clamp(-Math.abs(wind) * 0.2, -0.3, 0); this.tilt.step(dt); this.sheet.rotation.x = this.tilt.x;
    this.bend.set(damp(this.bend.x, -wind * 1.05, 8, dt), damp(this.bend.y, Math.abs(wind) * 0.4 + (1 - Math.min(1, k)) * 0.9, 8, dt));
    this.bendCard.set(this.bend.x / w, this.bend.y); this.bendFace.set(this.bend.x / this.w, this.bend.y); this.face.position.z = 0.016 + this.bend.y * 0.09;
    this.wave.x = 0.016; this.wave.y = 2.4; this.g.position.set(x, y - 0.17, 0);
    for (const p of this.pegs) p.position.set(p.userData.s * (w / 2 - 0.34), 0.13, 0.04);
    this.centre.set(x, y - h / 2, 0);
  }
}
