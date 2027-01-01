#!/usr/bin/env node
// Generates the gyre for the-second-coming.html: one arm of a double
// logarithmic spiral, as an SVG path.
//
// The arm lies between r = a·k^(t/π) and the same curve one half-turn on
// (k times the radius), so along any ray from the eye the sheet alternates
// dark and light in bands that each widen by k. k = (14/8)²: every quarter
// turn the gyre widens by the ratio of the poem's two stanzas, 14 lines to 8.
//
//   node _gen-gyre.js <eyeX> <eyeY> [phaseDeg] [a] [dir]   → prints the path's d attribute
const [cx, cy, phaseDeg = 0, a = 45, dir = 1] = process.argv.slice(2).map(Number);
const K = (14 / 8) ** 2;
const STEP = Math.PI / 90;                       // 2° per vertex
const tMin = -6 * Math.PI;                       // radius a/K^6: far inside the eye
const tMax = Math.PI * Math.log(2400 / a) / Math.log(K);   // inner edge past the sheet's far corner
const phase = phaseDeg * Math.PI / 180;

const pt = (t, scale) => {
  const r = scale * a * K ** (t / Math.PI);
  const th = dir * t + phase;
  return `${(cx + r * Math.cos(th)).toFixed(1)} ${(cy + r * Math.sin(th)).toFixed(1)}`;
};
const inner = [], outer = [];
for (let t = tMin; t <= tMax + 1e-9; t += STEP) { inner.push(pt(t, 1)); outer.push(pt(t, K)); }
process.stdout.write(`M${inner.join('L')}L${outer.reverse().join('L')}Z`);
