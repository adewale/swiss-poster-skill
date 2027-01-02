#!/usr/bin/env node
// Generates the gyre of the-second-coming.html — the seven bands of the
// spiral and the title and poem set along them — and writes it into the
// poster between the gyre:start and gyre:end markers.
//
//   node _gen-gyre.js
//
// The spiral grows by (14/8)^4 each full turn: every quarter turn it widens
// by the ratio of the poem's two stanzas, 14 lines to 8. The turn is divided
// into seven bands of equal angle, one per tone.
//
// Type: each letter's size is BETA times its distance from the eye, so on a
// logarithmic spiral every letter takes the same angle per em and a line
// widens exactly as its band does. Letter widths are measured in Chromium
// with the poster's own web fonts, so this needs Playwright and network
// access to the fonts.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, 'the-second-coming.html');
const W = 1260, H = 1800;
const EYE = [580, 750];
const PHASE = 156 * Math.PI / 180;   // rotation of the whole figure
const A = 45;                        // radius of band 0's inner edge at the reference angle
const BANDS = 7;
const GROWTH = (14 / 8) ** 4;        // per full turn
const TURN = 2 * Math.PI;
const B = Math.log(GROWTH) / TURN;   // r = A·e^(B·u)
const SLOPE = Math.sqrt(1 + B * B);  // arc length per unit radius·angle

const BETA = 0.092;        // poem: type size ÷ radius (two rows to a band)
const BETA_TITLE = 0.2;    // title: one row, the height of its band
const START = 160;         // radius at which every row of the poem begins
const TITLE_START = 500;   // radius at which the title begins
const LINE_GAP = 1.2;      // em between the two lines of a row

// Two lines to a row, two rows to a band, bands 1–6 in order. null is the
// empty row of the stanza break; _…_ marks italics.
const ROWS = [
  ['Turning and turning in the widening gyre', 'The falcon cannot hear the falconer;'],
  ['Things fall apart; the centre cannot hold;', 'Mere anarchy is loosed upon the world,'],
  ['The blood-dimmed tide is loosed, and everywhere', 'The ceremony of innocence is drowned;'],
  ['The best lack all conviction, while the worst', 'Are full of passionate intensity.'],
  null,
  ['Surely some revelation is at hand;', 'Surely the Second Coming is at hand.'],
  ['The Second Coming! Hardly are those words out', 'When a vast image out of _Spiritus Mundi_'],
  ['Troubles my sight: somewhere in sands of the desert', 'A shape with lion body and the head of a man,'],
  ['A gaze blank and pitiless as the sun,', 'Is moving its slow thighs, while all about it'],
  ['Reel shadows of the indignant desert birds.', 'The darkness drops again; but now I know'],
  ['That twenty centuries of stony sleep', 'Were vexed to nightmare by a rocking cradle,'],
  ['And what rough beast, its hour come round at last,', 'Slouches towards Bethlehem to be born?'],
];
const TITLE = 'THE SECOND COMING';

// The spiral turns anticlockwise as it widens, so type along the lower half
// of a turn reads left to right with its head toward the eye.
const point = (u, radius) => {
  const th = PHASE - u;
  return [EYE[0] + radius * Math.cos(th), EYE[1] + radius * Math.sin(th), th];
};
const tangent = (th) => Math.atan2(B * Math.sin(th) - Math.cos(th), B * Math.cos(th) + Math.sin(th)) * 180 / Math.PI;

// ── Bands ──
// Each band runs slightly past its outer edge; painted in order, the next
// band's inner edge covers the overrun, so no seam shows between two
// anti-aliased fills. Band 0 is painted again last, exact, to cover the
// overrun of band 6.
const OVERRUN = 1.012;
const U_MIN = -3.2 * TURN, U_MAX = TURN * Math.log(2600 / A) / Math.log(GROWTH);
const edge = (j, scale) => {
  const pts = [];
  for (let u = U_MIN; u <= U_MAX + 1e-9; u += Math.PI / 72) {
    const [x, y] = point(u, scale * A * GROWTH ** (u / TURN + j / BANDS));
    pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts;
};
const band = (j, overrun) => `<path class="a${j}" d="M${edge(j, 1).join('L')}L${edge(j + 1, overrun).reverse().join('L')}Z"/>`;

(async () => {
  const html = fs.readFileSync(FILE, 'utf8');
  const fonts = html.match(/<link href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"/)[1];

  // ── Letter widths, in em, kerning included ──
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(`<link href="${fonts}" rel="stylesheet">
    <p style="font-family:'IBM Plex Serif'">a<i>a</i></p><p style="font-family:'Hanken Grotesk';font-weight:800">a</p>`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const measure = (runs) => page.evaluate((runs) => {
    const c = document.createElement('canvas').getContext('2d'), out = [];
    for (const { text, font, cls } of runs) {
      c.font = font;
      let prev = 0;
      for (let k = 1; k <= text.length; k++) {
        const w = c.measureText(text.slice(0, k)).width;
        out.push({ ch: text[k - 1], adv: (w - prev) / 1000, cls });
        prev = w;
      }
    }
    return out;
  }, runs);
  const serif = (s) => s.split('_').filter(Boolean).length && s.split('_')
    .map((text, k) => ({ text, font: `${k % 2 ? 'italic ' : ''}400 1000px "IBM Plex Serif"`, cls: k % 2 ? 's i' : 's' }))
    .filter((r) => r.text);

  // ── Type ──
  const glyphs = [];
  let margin = Infinity;
  // Set letters along r = curve·e^(B·u), starting at radius `from`; returns the radius reached.
  const set = (letters, curve, from, beta) => {
    let u = Math.log(from / curve) / B;
    for (const { ch, adv, cls } of letters) {
      const du = adv * beta / SLOPE, mid = u + du / 2, radius = curve * Math.exp(B * mid);
      const [x, y, th] = point(mid, radius), size = beta * radius;
      if (ch !== ' ') {
        glyphs.push(`<text class="${cls}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tangent(th).toFixed(1)})" font-size="${size.toFixed(1)}">${ch}</text>`);
        margin = Math.min(margin, x - size * 0.55, W - x - size * 0.55, y - size * 0.8, H - y - size * 0.8);
      }
      u += du;
    }
    return curve * Math.exp(B * u);
  };

  // Title: band 0. Its baseline sits a little outside the band's centre line, so the capitals are centred in the band.
  set(await measure([{ text: TITLE, font: '800 1000px "Hanken Grotesk"', cls: 't' }]),
      A * GROWTH ** (0.5 / BANDS) * (1 + 0.33 * BETA_TITLE), TITLE_START, BETA_TITLE);

  // Poem: bands 1–6, two rows each.
  for (let row = 0; row < ROWS.length; row++) {
    if (!ROWS[row]) continue;
    const bandIndex = 1 + Math.floor(row / 2), half = row % 2;
    const curve = A * GROWTH ** ((bandIndex + 0.25 + 0.5 * half) / BANDS) * (1 + 0.28 * BETA);
    let radius = START;
    for (const line of ROWS[row]) {
      radius = set(await measure(serif(line)), curve, radius, BETA) * Math.exp(B * LINE_GAP * BETA / SLOPE);
    }
  }
  await browser.close();

  const out = [
    '<g class="bands">',
    ...Array.from({ length: BANDS }, (_, j) => band(j, OVERRUN)),
    band(0, 1),
    '</g>',
    '<g class="type">',
    ...glyphs,
    '</g>',
  ].map((l) => '    ' + l).join('\n');
  const next = html.replace(/(<!-- gyre:start -->\n)[\s\S]*?(    <!-- gyre:end -->)/, (_, a, b) => a + out + '\n' + b);
  if (next === html && !html.includes('<g class="bands">')) throw new Error('gyre markers not found');
  fs.writeFileSync(FILE, next);
  console.log(`wrote ${glyphs.length} letters; smallest margin to the sheet edge ${margin.toFixed(0)}px`);
})();
