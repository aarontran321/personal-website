// Dowey: the Globe key. Press it and it travels, the way the real one does.
export default function key(kit) {
  const { THREE, paint, part, canvas, box, donut, rod } = kit;
  const group = new THREE.Group();
  const face = canvas(512, 512, (c, w) => {
    c.fillStyle = "#fffdf7"; c.fillRect(0, 0, w, w);
    c.strokeStyle = "#20202b"; c.lineWidth = 15; c.lineCap = "round";
    const x = 170, y = 335, r = 92;
    c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
    c.beginPath(); c.ellipse(x, y, r * 0.42, r, 0, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y); c.stroke();
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x - r * 0.84, y + s * r * 0.48); c.lineTo(x + r * 0.84, y + s * r * 0.48); c.stroke(); }
    c.fillStyle = "#20202b"; c.font = "600 104px 'Rethink Sans', sans-serif"; c.textAlign = "right"; c.fillText("fn", w - 74, 152);
  });
  const base = part(box(1.5, 1.5, 0.3, 0.2), paint("cobalt"), { parent: group, at: [0, -0.95, -0.2] });
  const cap = new THREE.Group(); cap.position.set(0, -0.95, 0.2); group.add(cap);
  part(box(1.3, 1.3, 0.5, 0.17), paint("milk", { gloss: 0.4 }), { parent: cap });
  part(new THREE.PlaneGeometry(1.0, 1.0), paint("#ffffff", { map: face, flat: 1 }), { parent: cap, at: [0, 0, 0.252], line: 0, cast: false });
  part(donut(0.1, 0.028, 24), "steel", { parent: group, at: [0, -0.1, -0.2] });
  part(rod(0.05, 0.1), "steel", { parent: group, at: [0, -0.2, -0.2] });

  let t = 1, down = 0, v = 0;
  return {
    group, mass: 1.1, reach: 0.95, radius: 0.85, yaw: -0.35,
    play() { t = 0; },
    update(dt) {
      t += dt; const want = t < 0.13 ? 1 : 0;
      v += ((want - down) * 900 - v * 34) * dt; down += v * dt;
      cap.position.z = 0.2 - down * 0.16;
    },
  };
}
