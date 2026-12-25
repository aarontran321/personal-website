// The work bucket: an enamel pail that holds every project. Tip it and they come out.
export default function bucket(kit) {
  const { THREE, paint, part, canvas, lathe, worm, rod, ball, donut } = kit;
  const group = new THREE.Group(), pail = new THREE.Group();
  const TOP = 1.12, BOT = 0.84, H = 1.62, EAR = -1.32;      // rim radius, base radius, height, y of the ears
  pail.position.y = EAR; group.add(pail);
  const y0 = 0.12 - H, r = (y) => BOT + (TOP - BOT) * ((y - y0) / H);

  part(lathe([[0, y0 - 0.02], [BOT - 0.12, y0 - 0.02], [BOT - 0.05, y0 - 0.07], [BOT + 0.015, y0 - 0.05], [BOT + 0.02, y0 + 0.04],
    ...[0.2, 0.4, 0.6, 0.8, 1].map((k) => [r(y0 + H * k), y0 + H * k])], 72), paint("tomato", { gloss: 0.5 }), { parent: pail, line: 1.6 });
  part(lathe([[TOP - 0.045, 0.12], [BOT - 0.04, y0 + 0.05], [0, y0 + 0.05]], 72), paint("#a92a1c", { side: THREE.DoubleSide }), { parent: pail, line: 0, cast: false });
  const lip = donut(TOP, 0.055, 80); lip.rotateX(Math.PI / 2); lip.translate(0, 0.12, 0);
  part(lip, paint("ink", { gloss: 0.6 }), { parent: pail, line: 0 });

  // lettering wraps the pail, cut in the same sheet metal as the rest of the site's names
  const word = canvas(2048, 720, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.fillStyle = "#fffdf7"; c.textAlign = "center"; c.textBaseline = "alphabetic";
    c.font = "520px 'Gasoek One'"; const m = c.measureText("WORK").width; c.translate(w / 2, 545); c.scale(1560 / m, 1.02); c.fillText("WORK", 0, 0);
  });
  const band = new THREE.CylinderGeometry(r(-0.28) + 0.008, r(-1.3) + 0.008, 1.02, 72, 1, true, -1.32, 2.64); band.translate(0, -0.79, 0);
  part(band, paint("#fff", { map: word, flat: 1 }), { parent: pail, line: 0, cast: false });
  const count = canvas(256, 256, (c) => {
    c.clearRect(0, 0, 256, 256); c.fillStyle = "#fffdf7"; c.beginPath(); c.arc(128, 128, 124, 0, 7); c.fill();
    c.fillStyle = "#ffc21c"; c.beginPath(); c.arc(128, 128, 106, 0, 7); c.fill();
    c.fillStyle = "#20202b"; c.font = "150px 'Gasoek One'"; c.textAlign = "center"; c.fillText("8", 126, 182);
  });
  const dot = new THREE.CylinderGeometry(r(-0.02) + 0.02, r(-0.4) + 0.02, 0.4, 16, 1, true, 0.72, 0.42); dot.translate(0, -0.17, 0);
  part(dot, paint("#fff", { map: count, flat: 1 }), { parent: pail, line: 0, cast: false });

  // ears, and the wire handle that stays upright while the pail turns inside it
  for (const s of [-1, 1]) {
    const e = rod(0.13, 0.1, 0.13, 28); e.rotateZ(Math.PI / 2);
    part(e, paint("steel", { gloss: 0.6 }), { parent: group, at: [s * (TOP + 0.05), EAR, 0] });
  }
  const W = TOP + 0.13;
  part(worm([[-W, EAR - 0.02, 0], [-W, EAR + 0.32, 0], [-W * 0.86, EAR + 0.82, 0], [-W * 0.48, -0.17, 0], [0, -0.085, 0], [W * 0.48, -0.17, 0], [W * 0.86, EAR + 0.82, 0], [W, EAR + 0.32, 0], [W, EAR - 0.02, 0]], 0.036, { seg: 90, sides: 12 }), paint("steel", { gloss: 0.5 }), { parent: group });
  const grip = rod(0.1, 0.6, 0.1); grip.rotateZ(Math.PI / 2);
  part(grip, paint("ink", { gloss: 0.5 }), { parent: group, at: [0, -0.095, 0], scale: [1, 0.86, 0.86] });

  // where each piece sits, in the pail's own space: x, y, z, scale, tilt z, tilt y
  const slots = {
    plane: [-0.62, 1.0, -0.42, 0.62, 0.35, 0.1], key: [0.34, 1.02, -0.5, 0.52, -0.2, 0.1], football: [0.86, 0.72, -0.12, 0.5, 0.75, 0.1],
    terminal: [-0.1, 0.72, 0.02, 0.5, 0.12, -0.2], ring: [0.5, 0.66, 0.28, 0.42, -0.3, 0.3], chip: [-0.72, 0.52, 0.34, 0.4, 0.28, 0.2],
    phone: [0.12, 0.5, 0.52, 0.42, 0.2, 0], carton: [-0.3, 0.45, 0.6, 0.4, 0.18, -0.3],
  };
  let tip = 0, v = 0, want = 0, knock = 0;
  return {
    group, pail, slots, mass: 2.7, reach: 1.95, radius: 1.5, yaw: 0.06, hang: EAR,
    tip(x) { want = x; }, get tipped() { return tip; },
    play() { v += 3.2; }, catch() { v -= 1.6; knock = 1; },
    update(dt) {
      v += ((want - tip) * 70 - v * 9) * dt; tip += v * dt; knock *= Math.exp(-9 * dt);
      pail.rotation.x = tip; pail.scale.set(1 + knock * 0.03, 1 - knock * 0.05, 1 + knock * 0.03);
    },
  };
}
