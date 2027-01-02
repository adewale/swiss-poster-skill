#!/usr/bin/env node
// Generates the gyre for the-second-coming.html: the arms of a logarithmic
// spiral, as SVG path data.
//
// The spiral grows by (14/8)^4 each full turn: every quarter turn it widens
// by the ratio of the poem's two stanzas, 14 lines to 8. The turn is divided
// into N arms of equal angle, one per tone, so along any ray from the eye the
// tones repeat in order and each band is wider than the last.
//
//   node _gen-gyre.js <eyeX> <eyeY> [phaseDeg] [a] [dir] [arms]
//
// Prints JSON: { arms: [d0 … dN-1], first: d }.
//   arms   each arm, run slightly past its outer edge. Painted in order, the
//          next arm's inner edge covers the overrun, so no seam shows between
//          two anti-aliased fills and every boundary stays exact.
//   first  arm 0 with exact edges, for the clip of the field painted on top.
const [cx, cy, phaseDeg = 0, a = 45, dir = 1, N = 7] = process.argv.slice(2).map(Number);
const GROWTH = (14 / 8) ** 4;                    // per full turn
const OVERRUN = 1.012;
const STEP = Math.PI / 72;                       // 2.5° per vertex
const TURN = 2 * Math.PI;
const tMin = -3.2 * TURN;                        // far inside the eye
const tMax = TURN * Math.log(2600 / a) / Math.log(GROWTH);   // inner edge past the sheet's far corner
const phase = phaseDeg * Math.PI / 180;

const edge = (j, scale) => {
  const pts = [];
  for (let t = tMin; t <= tMax + 1e-9; t += STEP) {
    const r = scale * a * GROWTH ** (t / TURN + j / N);
    const th = dir * t + phase;
    pts.push(`${(cx + r * Math.cos(th)).toFixed(1)} ${(cy + r * Math.sin(th)).toFixed(1)}`);
  }
  return pts;
};
const band = (j, overrun) => `M${edge(j, 1).join('L')}L${edge(j + 1, overrun).reverse().join('L')}Z`;

process.stdout.write(JSON.stringify({
  arms: Array.from({ length: N }, (_, j) => band(j, OVERRUN)),
  first: band(0, 1),
}));
