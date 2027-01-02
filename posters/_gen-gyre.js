#!/usr/bin/env node
// Generates the figure of the-second-coming.html — a ribbon of 22 bands
// drawn into a whirlpool, with the poem set along them and the title in the
// water beneath — and writes it into the poster between the gyre:start and
// gyre:end markers.
//
//   node _gen-gyre.js
//
// The spiral grows by (14/8)^4 each full turn: every quarter turn it widens
// by the ratio of the poem's two stanzas, 14 lines to 8. The eye of the
// whirlpool is at the lower right, on the sheet.
//
// Every band of the ribbon carries one line of the poem:
//   - eight green bands, one for each line of the first stanza;
//   - fourteen orange bands, one for each line of the second stanza.
// The greens run from the flag's own green to a pale tint; the oranges from a
// pale tint through the flag's own orange to a burnt shade next to the water.
// The title is set in white on the water the ribbon turns about, so the
// flag's three colours are the two stanzas and the title.
//
// The ribbon is drawn once, from where it enters the sheet to where it leaves
// on the right; its later, smaller turns about the eye are not drawn.
//
// The poem is an ordinary flush-left column bent onto the spiral: every line
// starts on one straight spoke running up and to the left from the eye, and
// follows its band clockwise over the eye and inward. At the spoke every
// line is the same size, and every letter shrinks with the spiral as the
// line is drawn in.
//
// The title is the gyre. It follows the same spiral inside the ribbon, at a
// size fixed in proportion to its distance from the eye: two-thirds of that
// distance, which is what makes its seventeen characters wind one full turn.
// It starts 350px tall at the lower left, rises over the eye, falls down the
// right side and coils in underneath, ending a ninth of the size it began.
// The eye itself is a small disc in the ribbon's last, reddest tone.
//
// Letter widths are measured in Chromium with the poster's own web fonts, so
// this needs Playwright and network access to the fonts.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, 'the-second-coming.html');
const W = 1260, H = 1800;
const EYE = [990, 1440];
const SPOKE = 234 * Math.PI / 180;   // direction of the spoke the lines start on (270° is straight up)
const GROWTH = (14 / 8) ** 4;        // per full turn
const TURN = 2 * Math.PI;
const B = Math.log(GROWTH) / TURN;   // r = r0·e^(-B·v), v the angle swept
const SLOPE = Math.sqrt(1 + B * B);

const SIZE = 32.9;             // poem type size at the spoke, px
const OUTER_EDGE = 50 * SIZE;  // radius, at the spoke, of the ribbon's outer edge
const LEAD = 1.45;             // width of a line's band, in em of poem type
const TITLE_RATIO = 0.58;      // the title's baseline, as a fraction of the radius of the ribbon's inner edge
const TITLE_BETA = 0.68;       // the title's type size ÷ its distance from the eye
const TITLE_LEAD_IN = 76 * Math.PI / 180;   // the title starts this far before the spoke: below and to the left of the eye
const EYE_RADIUS = 22;
const RIBBON_FROM = -0.75 * TURN;           // well outside the sheet
const RIBBON_TO = 95 * Math.PI / 180;       // past the right edge, before the ribbon comes round again

const STANZAS = [[
  'Turning and turning in the widening gyre',
  'The falcon cannot hear the falconer;',
  'Things fall apart; the centre cannot hold;',
  'Mere anarchy is loosed upon the world,',
  'The blood-dimmed tide is loosed, and everywhere',
  'The ceremony of innocence is drowned;',
  'The best lack all conviction, while the worst',
  'Are full of passionate intensity.',
], [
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
]];
const TITLE = 'THE SECOND COMING';

// ── Tones ──
const GREENS = [[0, '#169B62'], [1, '#CDE8BE']];                                          // the flag's green → a pale, yellower tint
const ORANGES = [[0, '#FFE6C2'], [0.3, '#FFCF98'], [0.68, '#FF883E'], [1, '#DB4E1F']];    // pale tint → the flag's orange → a redder shade
const rgb = (c) => c.match(/\w\w/g).map((h) => parseInt(h, 16));
const scale = (stops, t) => {
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  const [p0, c0] = stops[i], [p1, c1] = stops[i + 1], u = (t - p0) / (p1 - p0);
  return '#' + rgb(c0).map((v, k) => Math.round(v + (rgb(c1)[k] - v) * u).toString(16).padStart(2, '0')).join('').toUpperCase();
};

// ── Bands, from the outside in ──
const bands = [];
{
  let r = OUTER_EDGE;
  const add = (width, rest) => { bands.push({ outer: r, inner: r - width * SIZE, ...rest }); r -= width * SIZE; };
  STANZAS[0].forEach((text, i, all) => add(LEAD, { text, size: SIZE, fill: scale(GREENS, i / (all.length - 1)) }));
  STANZAS[1].forEach((text, i, all) => add(LEAD, { text, size: SIZE, fill: scale(ORANGES, i / (all.length - 1)) }));
}
const RIBBON_INNER = bands[bands.length - 1].inner;

// v is the angle swept clockwise from the spoke; a curve that is at radius
// r0 on the spoke is at r0·e^(-B·v) after sweeping v. Type on it reads left
// to right over the top of the eye, with its feet toward the eye.
const point = (v, r0) => {
  const th = SPOKE + v, r = r0 * Math.exp(-B * v);
  return [EYE[0] + r * Math.cos(th), EYE[1] + r * Math.sin(th), th];
};
const tilt = (th) => Math.atan2(-B * Math.sin(th) + Math.cos(th), -B * Math.cos(th) - Math.sin(th)) * 180 / Math.PI;

// An edge of a band: the spiral through radius r0 on the spoke.
const edge = (r0) => {
  const pts = [];
  for (let v = RIBBON_FROM; v <= RIBBON_TO + 1e-9; v += Math.PI / 72) {
    const [x, y] = point(v, r0);
    pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts;
};
// Painted from the inside out, each band runs slightly past its outer edge
// and the next band's exact inner edge covers the overrun, so no seam shows
// between two anti-aliased fills.
const OVERRUN = 1.006;
const strip = (band, last) => `<path fill="${band.fill}" d="M${edge(band.inner).join('L')}L${edge(band.outer * (last ? 1 : OVERRUN)).reverse().join('L')}Z"/>`;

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
  // Each line is centred in the height of its band, by the span from
  // ascender to descender. A letter of advance `adv` em sweeps the same angle wherever it
  // falls on its line, because its size and its radius shrink together.
  const glyphs = [];
  let margin = Infinity, steepest = 0, smallest = Infinity, titleFrom = 0, titleTo = 0;
  const rows = [
    ...bands.map((band) => ({ ...band, r0: (band.outer + band.inner) / 2 - 0.25 * band.size, from: 0 })),
    { text: TITLE, size: TITLE_BETA * TITLE_RATIO * RIBBON_INNER, title: true, r0: TITLE_RATIO * RIBBON_INNER, from: -TITLE_LEAD_IN },
  ];
  for (const band of rows) {
    const r0 = band.r0;
    const letters = await measure(band.title ? [{ text: band.text, font: '800 1000px "Hanken Grotesk"', cls: 't' }] : serif(band.text));
    let v = band.from;
    for (const { ch, adv, cls } of letters) {
      const dv = adv * band.size / (r0 * SLOPE), mid = v + dv / 2;
      const [x, y, th] = point(mid, r0), px = band.size * Math.exp(-B * mid), rot = tilt(th);
      if (ch !== ' ') {
        glyphs.push(`<text class="${cls}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)})" font-size="${px.toFixed(1)}">${ch}</text>`);
        margin = Math.min(margin, x - px * 0.6, W - x - px * 0.6, y - px * 0.9, H - y - px * 0.6);
        if (band.title) { titleFrom = titleFrom || px; titleTo = px; } else { steepest = Math.max(steepest, Math.abs(rot)); smallest = Math.min(smallest, px); }
      }
      v += dv;
    }
  }
  await browser.close();

  // the ribbon must end off the sheet, or its cut end would show
  for (const r0 of [RIBBON_INNER, OUTER_EDGE]) {
    const [x, y] = point(RIBBON_TO, r0);
    if (x > 0 && x < W && y > 0 && y < H) throw new Error('the ribbon ends on the sheet');
  }
  const inside = [...bands].reverse();
  const out = [
    '<g class="ribbon">',
    ...inside.map((band, i) => strip(band, i === inside.length - 1)),
    '</g>',
    `<circle class="eye" cx="${EYE[0]}" cy="${EYE[1]}" r="${EYE_RADIUS}" fill="${bands[bands.length - 1].fill}"/>`,
    '<g class="type">',
    ...glyphs,
    '</g>',
  ].map((l) => '    ' + l).join('\n');
  if (!/<!-- gyre:start -->\n[\s\S]*?    <!-- gyre:end -->/.test(html)) throw new Error('gyre markers not found');
  fs.writeFileSync(FILE, html.replace(/(<!-- gyre:start -->\n)[\s\S]*?(    <!-- gyre:end -->)/, (_, a, b) => a + out + '\n' + b));
  console.log(`wrote ${bands.length} bands and ${glyphs.length} letters; smallest margin to the sheet edge ${margin.toFixed(0)}px; poem: steepest letter ${steepest.toFixed(0)}° from level, smallest ${smallest.toFixed(1)}px; title: ${titleFrom.toFixed(0)}px down to ${titleTo.toFixed(0)}px`);
})();
