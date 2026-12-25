// The same mobile, balanced three ways. Arm lengths are not listed because they follow from the
// weights: each rod hangs where its two loads cancel out.
//   rods: span, drop (string above it), tilt, turn (radians, seen from above)
//   pieces: weight, string, scale
const rod = (span, drop, tilt = 0, turn = 0) => ({ span, drop, tilt, turn });
const piece = (weight, string, scale = 1) => ({ weight, string, scale });

export const LAYOUTS = {
  // side by side with the text
  wide: { goose: 1.25, rods: { A: rod(5.5, 1.9, 0.02, 0.1), B: rod(3.3, 0.6, 0.06, -0.2), C: rod(2.9, 0.45, -0.05, 0.24), D: rod(1.9, 1.75, 0.05, -0.3) },
    pieces: { sun: piece(1.3, 0.3, 1), bucket: piece(2.8, 1.75, 1.24), tag: piece(1.8, 0.3, 1.3), volleyball: piece(0.62, 0.95, 0.5), koi: piece(0.62, 0.3, 0.74) } },
  // a narrow column beside the text
  tall: { goose: 1.2, rods: { A: rod(3.3, 1.7, 0.02, 0.12), B: rod(2.5, 2.9, 0.06, -0.24), C: rod(2.6, 0.45, -0.04, 0.24), D: rod(1.6, 1.9, 0.05, -0.3) },
    pieces: { sun: piece(1.5, 0.25, 0.84), bucket: piece(2.6, 1.7, 1.12), tag: piece(1.5, 0.35, 1.0), volleyball: piece(0.6, 0.9, 0.46), koi: piece(0.6, 0.25, 0.64) } },
  // a band above the text, for half a screen or a phone
  band: { goose: 1.12, rods: { A: rod(5.3, 1.5, 0.02, 0.1), B: rod(3.4, 0.35, 0.04, -0.2), C: rod(2.9, 0.35, -0.03, 0.24), D: rod(1.7, 0.45, 0.05, -0.3) },
    pieces: { sun: piece(1.35, 0.25, 0.84), bucket: piece(2.6, 0.45, 1.06), tag: piece(1.7, 0.3, 0.98), volleyball: piece(0.6, 0.7, 0.46), koi: piece(0.6, 0.2, 0.64) } },
};

// who hangs from whom: [rod, left load, right load]
export const TREE = [["A", "B", "C"], ["B", "sun", "bucket"], ["C", "tag", "D"], ["D", "volleyball", "koi"]];

const REACH = { sun: [0.95, 0.98, 1.0], bucket: [1.95, 1.3, 1.25], tag: [0.92, 1.0, 0.72], volleyball: [0.86, 0.82, 0.85], koi: [1.35, 0.72, 1.3] }; // centre below hook, half width, half height
export const weigh = (spec, n) => { const t = TREE.find((r) => r[0] === n); return t ? weigh(spec, t[1]) + weigh(spec, t[2]) + 0.36 : spec.pieces[n].weight; };
export const arms = (spec, n) => { const [, l, r] = TREE.find((t) => t[0] === n), a = weigh(spec, l), b = weigh(spec, r), { span } = spec.rods[n]; return [(span * b) / (a + b), (span * a) / (a + b), 0.15 + span * 0.055]; };
/** Where the mobile ends up once it is still, so the camera can frame it exactly. */
export function rest(spec) {
  const box = { x0: 0, x1: 0, y0: 0, y1: spec.goose * 1.72 }, at = {};
  const go = (n, x, y) => {
    if (spec.pieces[n]) { const p = spec.pieces[n], [c, w, h] = REACH[n], cy = y - p.string - c * p.scale; at[n] = [x, cy];
      box.x0 = Math.min(box.x0, x - w * p.scale); box.x1 = Math.max(box.x1, x + w * p.scale); box.y0 = Math.min(box.y0, cy - h * p.scale); return; }
    const q = spec.rods[n], [l, r, h] = arms(spec, n), t = TREE.find((k) => k[0] === n), cy = n === "A" ? 0 : y - q.drop, c = Math.cos(q.turn);
    go(t[1], x - l * c, cy - h + q.tilt * l); go(t[2], x + r * c, cy - h - q.tilt * r);
  };
  go("A", 0, 0); return { ...box, at };
}
