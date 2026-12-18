/*
  Ikon vektor bergaya SF Symbols.
  Satu sumber data dipakai dua kali: digambar ke canvas (Path2D) dan dirender sebagai SVG inline di UI.
  fill   : path yang diisi (round = lebar stroke sewarna untuk membulatkan sudut)
  stroke : path garis terbuka (sw = lebar garis)
*/
const rr = (x, y, w, h, r) =>
  `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}` +
  `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;

const circle = (cx, cy, r) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

const SPEAKER =
  'M1 5.6h2.9L8 1.9c.5-.4 1.2-.1 1.2.6v11c0 .7-.7 1-1.2.6L3.9 10.4H1c-.5 0-.8-.3-.8-.8V6.4c0-.5.3-.8.8-.8z';

const STAR =
  'M12 3.4l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 17l-5.3 2.9 1.1-6L3.4 9.7l6-.8z';

const HEART =
  'M12 20.2C6 15.8 2.6 12.4 2.6 8.3C2.6 5.5 4.7 3.5 7.3 3.5C9.2 3.5 10.8 4.5 12 6.4C13.2 4.5 14.8 3.5 16.7 3.5C19.3 3.5 21.4 5.5 21.4 8.3C21.4 12.4 18 15.8 12 20.2Z';

export const ICONS = {
  rewind:  { w: 34, h: 22, fill: 'M16.5 3.2V18.8L2.4 11Z M31.5 3.2V18.8L17.4 11Z', round: 2 },
  forward: { w: 34, h: 22, fill: 'M17.5 3.2V18.8L31.6 11Z M2.5 3.2V18.8L16.6 11Z', round: 2 },
  play:    { w: 26, h: 32, fill: 'M5 4.6L22 16L5 27.4Z', round: 3.4 },
  pause:   { w: 24, h: 32, fill: rr(2, 1, 7.6, 30, 2) + rr(14.4, 1, 7.6, 30, 2) },
  skipPrev: { w: 22, h: 22, fill: rr(1.2, 3.4, 2.6, 15.2, 1) + 'M20 3.8V18.2L7.8 11Z', round: 1.6 },
  skipNext: { w: 22, h: 22, fill: rr(18.2, 3.4, 2.6, 15.2, 1) + 'M2 3.8V18.2L14.2 11Z', round: 1.6 },
  speakerLow: { w: 10, h: 16, fill: SPEAKER },
  speakerHigh: {
    w: 22, h: 16, fill: SPEAKER, sw: 1.3,
    stroke:
      'M11.6 5.4c.9.7 1.4 1.5 1.4 2.6s-.5 1.9-1.4 2.6' +
      'M14.4 3.4c1.6 1.2 2.5 2.7 2.5 4.6s-.9 3.4-2.5 4.6' +
      'M17.2 1.5c2.3 1.7 3.7 3.8 3.7 6.5s-1.4 4.8-3.7 6.5'
  },
  airplay: {
    w: 24, h: 24, sw: 1.7,
    stroke: 'M4.95 16.9A9.2 9.2 0 1 1 19.05 16.9M8.02 14.34A5.2 5.2 0 1 1 15.98 14.34',
    fill: 'M12 14.8L16.6 20.8H7.4Z', round: 1.6
  },
  airpods: {
    w: 32, h: 22.5,
    fill: circle(9.2, 8, 5.4) + rr(5.2, 9, 3.4, 12.5, 1.7) + circle(22.8, 8, 5.4) + rr(23.4, 9, 3.4, 12.5, 1.7)
  },
  smartphone: {
    w: 18, h: 26, rule: 'evenodd',
    fill:
      'M5 1h8a3.5 3.5 0 0 1 3.5 3.5v17A3.5 3.5 0 0 1 13 25H5a3.5 3.5 0 0 1-3.5-3.5v-17A3.5 3.5 0 0 1 5 1Z' +
      rr(5.2, 3.4, 3.6, 1.6, 0.8)
  },
  shuffle: {
    w: 24, h: 22, sw: 1.9,
    stroke:
      'M2 5.5H5.2C7.6 5.5 9 6.6 10.4 8.6L13.6 13.4C15 15.4 16.4 16.5 18.8 16.5H21.5' +
      'M19.2 13.2L22.2 16.5L19.2 19.8' +
      'M2 16.5H5.2C6.9 16.5 8.1 15.9 9.1 14.7M14.9 7.3C15.9 6.2 17.1 5.5 18.8 5.5H21.5' +
      'M19.2 2.2L22.2 5.5L19.2 8.8'
  },
  heart: { w: 24, h: 22, stroke: HEART, sw: 1.8 },
  heartFill: { w: 24, h: 22, fill: HEART, round: 1.6 },
  star: { w: 24, h: 24, stroke: STAR, sw: 1.6 },
  starFill: { w: 24, h: 24, fill: STAR, round: 1.6 }
};

/* SVG inline untuk elemen DOM */
export function iconSVG(name, { size = 20, className = '' } = {}) {
  const ic = ICONS[name];
  const s = size / ic.h;
  const parts = [];
  if (ic.fill) {
    parts.push(
      `<path d="${ic.fill}" fill="currentColor" fill-rule="${ic.rule || 'nonzero'}"` +
      (ic.round ? ` stroke="currentColor" stroke-width="${ic.round}" stroke-linejoin="round"` : '') + '/>'
    );
  }
  if (ic.stroke) {
    parts.push(
      `<path d="${ic.stroke}" fill="none" stroke="currentColor" stroke-width="${ic.sw || 1.5}" ` +
      'stroke-linecap="round" stroke-linejoin="round"/>'
    );
  }
  return `<svg class="${className}" width="${(ic.w * s).toFixed(2)}" height="${size}" viewBox="0 0 ${ic.w} ${ic.h}" aria-hidden="true">${parts.join('')}</svg>`;
}
