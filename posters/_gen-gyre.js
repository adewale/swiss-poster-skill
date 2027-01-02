#!/usr/bin/env node
// Generates the figure of the-second-coming.html — a ribbon of 22 bands
// drawn into a whirlpool, with the poem set along them and the title in the
// water it turns about — and writes it into the poster between the
// gyre:start and gyre:end markers.
//
//   node _gen-gyre.js
//
// The spiral grows by (14/8)^4 each full turn: every quarter turn it widens
// by the ratio of the poem's two stanzas, 14 lines to 8. The eye of the
// whirlpool is on the bottom edge, right of centre.
//
// Every band of the ribbon carries one line of the poem:
//   - eight green bands, one for each line of the first stanza;
//   - fourteen orange bands, one for each line of the second stanza.
// The greens run from the flag's own green to a pale tint; the oranges from a
// pale tint through the flag's own orange to a burnt shade next to the water.
//
// The poem is a flush-left column bent onto the spiral. Every line starts on
// one straight, slanting left margin and follows its band clockwise over the
// eye and inward. Every letter's size depends only on its direction from the
// eye, so all lines are the same size at the same angle and each shrinks as
// it is drawn in. The inner lines start further round, where the ribbon is
// still wide, so they start larger.
//
// The water is the one band without a line, and the title fills it: two rows
// in white on the same spiral, each sized in proportion to its distance from
// the eye. The eye is a disc in the ribbon's last, reddest tone, half of it
// above the bottom edge. The ribbon is drawn once, from where it enters the
// sheet to where it leaves on the right; its later, smaller turns are not
// drawn.
//
// Letter widths are measured in Chromium with the poster's own web fonts, so
// this needs Playwright and network access to the fonts.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, 'the-second-coming.html');
const W = 1260, H = 1800;
const EYE = [940, 1800];
const EYE_RADIUS = 120;
const REF = 240 * Math.PI / 180;     // the direction at which sizes and radii below are stated (270° is straight up)
const GROWTH = (14 / 8) ** 4;        // per full turn
const TURN = 2 * Math.PI;
const B = Math.log(GROWTH) / TURN;   // r = r0·e^(-B·v), v the angle swept clockwise from REF
const SLOPE = Math.sqrt(1 + B * B);

const SIZE = 39.8;             // poem type size at REF, px
const OUTER_EDGE = 50 * SIZE;  // radius at REF of the ribbon's outer edge
const LEAD = 1.45;             // width of a line's band, in em
const MARGIN = { top: [80, 150], bottom: [450, 1300] };   // two points on the poem's left margin
const RIBBON_FROM = -0.75 * TURN;           // well outside the sheet
const RIBBON_TO = 100 * Math.PI / 180;      // past the right edge, before the ribbon comes round again

// Title rows: baseline radius as a fraction of the ribbon's inner edge, type
// size as a fraction of distance from the eye, and the direction each starts.
const TITLE = [
  { text: 'THE SECOND', ratio: 0.62, beta: 0.42, from: 194 * Math.PI / 180 },
  { text: 'COMING', ratio: 0.40, beta: 0.52, from: 206 * Math.PI / 180 },
];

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
  const add = (text, fill) => { bands.push({ outer: r, inner: r - LEAD * SIZE, text, fill }); r -= LEAD * SIZE; };
  STANZAS[0].forEach((text, i, all) => add(text, scale(GREENS, i / (all.length - 1))));
  STANZAS[1].forEach((text, i, all) => add(text, scale(ORANGES, i / (all.length - 1))));
}
const RIBBON_INNER = bands[bands.length - 1].inner;

// A curve that is at radius r0 in the direction REF is at r0·e^(-B·v) after
// sweeping v clockwise. Type on it reads left to right over the top of the
// eye, with its feet toward the eye.
const point = (v, r0) => {
  const th = REF + v, r = r0 * Math.exp(-B * v);
  return [EYE[0] + r * Math.cos(th), EYE[1] + r * Math.sin(th), th];
};
const tilt = (th) => Math.atan2(-B * Math.sin(th) + Math.cos(th), -B * Math.cos(th) - Math.sin(th)) * 180 / Math.PI;

// Where a curve crosses the left margin, going clockwise.
const marginX = (y) => MARGIN.top[0] + (MARGIN.bottom[0] - MARGIN.top[0]) * (y - MARGIN.top[1]) / (MARGIN.bottom[1] - MARGIN.top[1]);
const startOf = (r0) => {
  const side = (v) => { const [x, y] = point(v, r0); return x - marginX(y); };
  let prev = side(-2.6);
  for (let v = -2.59; v <= 0.9; v += 0.01) {
    const s = side(v);
    if (prev < 0 && s >= 0) return v - 0.01 * s / (s - prev);
    prev = s;
  }
  throw new Error('a line never reaches the left margin');
};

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
  // A row is a curve (its radius at REF), a type size at REF and the angle it
  // starts at. A letter of advance `adv` em sweeps the same angle wherever it
  // falls on its row, because its size and its radius shrink together.
  const rows = [
    // each line is centred in the height of its band, by the span from ascender to descender
    ...bands.map((band) => { const r0 = (band.outer + band.inner) / 2 - 0.25 * SIZE; return { letters: serif(band.text), r0, size: SIZE, from: startOf(r0) }; }),
    ...TITLE.map((t) => ({ letters: [{ text: t.text, font: '800 1000px "Hanken Grotesk"', cls: 't' }], r0: t.ratio * RIBBON_INNER, size: t.beta * t.ratio * RIBBON_INNER, from: t.from - REF, title: true })),
  ];
  const glyphs = [], poem = [], title = [];
  let margin = Infinity, steepest = 0;
  for (const row of rows) {
    let v = row.from;
    for (const { ch, adv, cls } of await measure(row.letters)) {
      const dv = adv * row.size / (row.r0 * SLOPE), mid = v + dv / 2;
      const [x, y, th] = point(mid, row.r0), px = row.size * Math.exp(-B * mid), rot = tilt(th);
      if (ch !== ' ') {
        glyphs.push(`<text class="${cls}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)})" font-size="${px.toFixed(1)}">${ch}</text>`);
        const reach = row.title ? 0.45 : 0.6;
        margin = Math.min(margin, x - px * reach, W - x - px * reach, y - px * 0.9, H - y - px * (row.title ? 0.3 : 0.6));
        if (row.title) title.push(px); else { poem.push(px); steepest = Math.max(steepest, Math.abs(rot)); }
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
  const mean = poem.reduce((a, b) => a + b, 0) / poem.length;
  console.log(`wrote ${bands.length} bands and ${glyphs.length} letters; smallest margin to the sheet edge ${margin.toFixed(0)}px`);
  console.log(`poem: mean ${mean.toFixed(1)}px, ${Math.max(...poem).toFixed(1)}px down to ${Math.min(...poem).toFixed(1)}px, steepest letter ${steepest.toFixed(0)}° from level; title: ${Math.max(...title).toFixed(0)}px down to ${Math.min(...title).toFixed(0)}px`);
})();
