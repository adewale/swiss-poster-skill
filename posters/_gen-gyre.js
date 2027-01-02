#!/usr/bin/env node
// Generates the gyre of the-second-coming.html — the seven bands of the
// spiral and the poem and title set along them — and writes it into the
// poster between the gyre:start and gyre:end markers.
//
//   node _gen-gyre.js
//
// The spiral grows by (14/8)^4 each full turn: every quarter turn it widens
// by the ratio of the poem's two stanzas, 14 lines to 8. The turn is divided
// into seven bands of equal angle, one per tone, so each band is 1.377 times
// as wide as the one inside it.
//
// The poem is set as an ordinary flush-left column, bent onto the spiral:
//   - every line starts on one straight spoke from the eye and follows its
//     band anticlockwise, passing under the eye, so it reads left to right
//     with its head toward the eye and never turns more than 44° from level;
//   - at the spoke every line is the same size, and every letter grows with
//     the spiral as the line sweeps round, so all lines are the same size at
//     the same angle;
//   - four consecutive bands hold 3, 5, 7 and 7 lines, which is how many fit
//     as the bands widen, so the stanza break (after line 8) falls on a band
//     edge; the title takes the fifth band.
//
// Letter widths are measured in Chromium with the poster's own web fonts, so
// this needs Playwright and network access to the fonts.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, 'the-second-coming.html');
const W = 1260, H = 1800;
const EYE = [440, 140];
const SPOKE = 98 * Math.PI / 180;    // direction of the spoke the lines start on (90° is straight down)
const BANDS = 7;
const GROWTH = (14 / 8) ** 4;        // per full turn
const STEP = GROWTH ** (1 / BANDS);  // band to band
const TURN = 2 * Math.PI;
const B = Math.log(GROWTH) / TURN;   // r = r0·e^(B·v), v the angle swept
const SLOPE = Math.sqrt(1 + B * B);

const SIZE = 27;              // poem type size at the spoke, px
const FIRST_EDGE = 13.3 * SIZE;   // radius, at the spoke, of the inner edge of the first band of text
const PAD = 0.35;             // em between a band's edge and its first and last lines
const ASCENT = 0.74, DESCENT = 0.24;
const COUNTS = [3, 5, 7, 7];  // lines in each of the four bands
const FIRST_TONE = 1;         // the first band of text is the flag's green; then pale green, white, pale orange
const TITLE_SIZE = 3.0 * SIZE;
const TITLE_PAD = 0.8;        // em of poem type between the band's inner edge and the title's capitals

const LINES = [
  'Turning and turning in the widening gyre',
  'The falcon cannot hear the falconer;',
  'Things fall apart; the centre cannot hold;',
  'Mere anarchy is loosed upon the world,',
  'The blood-dimmed tide is loosed, and everywhere',
  'The ceremony of innocence is drowned;',
  'The best lack all conviction, while the worst',
  'Are full of passionate intensity.',
  'Surely some revelation is at hand;',
  'Surely the Second Coming is at hand.',
  'The Second Coming! Hardly are those words out',
  'When a vast image out of _Spiritus Mundi_',      // _…_ marks italics
  'Troubles my sight: somewhere in sands of the desert',
  'A shape with lion body and the head of a man,',
  'A gaze blank and pitiless as the sun,',
  'Is moving its slow thighs, while all about it',
  'Reel shadows of the indignant desert birds.',
  'The darkness drops again; but now I know',
  'That twenty centuries of stony sleep',
  'Were vexed to nightmare by a rocking cradle,',
  'And what rough beast, its hour come round at last,',
  'Slouches towards Bethlehem to be born?',
];
const TITLE = 'THE SECOND COMING';

// v is the angle swept anticlockwise from the spoke; a curve that is at
// radius r0 on the spoke is at r0·e^(B·v) after sweeping v.
const point = (v, r0) => {
  const th = SPOKE - v, r = r0 * Math.exp(B * v);
  return [EYE[0] + r * Math.cos(th), EYE[1] + r * Math.sin(th), th];
};
const tilt = (th) => Math.atan2(B * Math.sin(th) - Math.cos(th), B * Math.cos(th) + Math.sin(th)) * 180 / Math.PI;

// ── Bands ──
// Band k lies between FIRST_EDGE·STEP^(k-1) and FIRST_EDGE·STEP^k at the
// spoke. Each is drawn as one arm of the spiral and run slightly past its
// outer edge; painted in order, the next arm's inner edge covers the overrun,
// so no seam shows between two anti-aliased fills. The first arm is painted
// again last, exact, to cover the overrun of the seventh.
const OVERRUN = 1.012;
const edge = (k, scale) => {
  const pts = [];
  for (let v = -4.4 * TURN; v <= 1.1 * TURN + 1e-9; v += Math.PI / 72) {
    const [x, y] = point(v, scale * FIRST_EDGE * STEP ** (k - 1));
    pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts;
};
const tone = (k) => (((k - 1 + FIRST_TONE) % BANDS) + BANDS) % BANDS;
const arm = (k, overrun) => `<path class="a${tone(k)}" d="M${edge(k, 1).join('L')}L${edge(k + 1, overrun).reverse().join('L')}Z"/>`;

// ── Rows: baseline radius at the spoke, and type size there ──
const rows = [];
{
  let inner = FIRST_EDGE, pitch = 0;
  COUNTS.forEach((n, k) => {
    const width = inner * (STEP - 1);
    // the first three bands are filled edge to edge; the fourth keeps the third's leading and leaves room below
    if (k < 3) pitch = (width - (2 * PAD + ASCENT + DESCENT) * SIZE) / (n - 1);
    for (let i = 0; i < n; i++) rows.push({ r0: inner + (PAD + ASCENT) * SIZE + i * pitch, size: SIZE, cls: 's' });
    inner *= STEP;
  });
  rows.push({ r0: inner + TITLE_PAD * SIZE + 0.72 * TITLE_SIZE, size: TITLE_SIZE, cls: 't' });
}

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
  const serif = (s) => s.split('_')
    .map((text, k) => ({ text, font: `${k % 2 ? 'italic ' : ''}400 1000px "IBM Plex Serif"`, cls: k % 2 ? 's i' : 's' }))
    .filter((r) => r.text);

  // ── Type ──
  // A letter of advance `adv` em sweeps the same angle wherever it falls on
  // its row, because its size and its radius grow together.
  const glyphs = [];
  let margin = Infinity, steepest = 0;
  for (let i = 0; i < rows.length; i++) {
    const { r0, size } = rows[i];
    const letters = i < LINES.length ? await measure(serif(LINES[i])) : await measure([{ text: TITLE, font: '800 1000px "Hanken Grotesk"', cls: 't' }]);
    let v = 0;
    for (const { ch, adv, cls } of letters) {
      const dv = adv * size / (r0 * SLOPE), mid = v + dv / 2;
      const [x, y, th] = point(mid, r0), px = size * Math.exp(B * mid), rot = tilt(th);
      if (ch !== ' ') {
        glyphs.push(`<text class="${cls}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)})" font-size="${px.toFixed(1)}">${ch}</text>`);
        margin = Math.min(margin, x - px * 0.55, W - x - px * 0.55, y - px * 0.85, H - y - px * 0.6);
        steepest = Math.max(steepest, Math.abs(rot));
      }
      v += dv;
    }
  }
  await browser.close();

  const out = [
    '<g class="bands">',
    ...Array.from({ length: BANDS }, (_, j) => arm(j + 1, j === BANDS - 1 ? 1 : OVERRUN)),
    arm(1, 1),
    '</g>',
    '<g class="type">',
    ...glyphs,
    '</g>',
  ].map((l) => '    ' + l).join('\n');
  if (!/<!-- gyre:start -->\n[\s\S]*?    <!-- gyre:end -->/.test(html)) throw new Error('gyre markers not found');
  fs.writeFileSync(FILE, html.replace(/(<!-- gyre:start -->\n)[\s\S]*?(    <!-- gyre:end -->)/, (_, a, b) => a + out + '\n' + b));
  console.log(`wrote ${glyphs.length} letters; smallest margin to the sheet edge ${margin.toFixed(0)}px; steepest letter ${steepest.toFixed(0)}° from level`);
})();
