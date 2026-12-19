import { t1, t2, t3, t4 } from './set-a.js';
import { t5, t6, t7, t8 } from './set-b.js';

export const TEMPLATES = [t1, t2, t3, t4, t5, t6, t7, t8];

/* Rasio kanvas per template: kartu + margin tipis agar proporsional */
export function canvasSize(tpl) {
  const b = tpl.box;
  const pad = Math.round(Math.min(b.w, b.h) * 0.12);
  const long = tpl.orient === 'portrait';
  /* kanvas video tetap 9:16 (portrait) atau 16:9 (landscape) */
  const ratio = long ? 9 / 16 : 16 / 9;
  let w = b.w + pad * 2;
  let h = b.h + pad * 2;
  if (w / h > ratio) h = w / ratio; else w = h * ratio;
  /* kartu sebesar mungkin di dalam kanvas */
  return { designW: w, designH: h };
}

export const FIELD_LABELS = {
  title: 'Judul lagu',
  artist: 'Nama artis',
  album: 'Nama album',
  device: 'Nama perangkat'
};
