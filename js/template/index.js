import { t1, t2, t3, t4 } from './set-a.js';
import { t5, t6, t7, t8 } from './set-b.js';
import { t9, t10, t11 } from './set-c.js';
import { t12, t13 } from './set-d.js';

export const TEMPLATES = [t1, t2, t3, t4, t5, t6, t7, t8, t9, t10, t11, t12, t13];

/*
  Porsi maksimum kartu terhadap kanvas (lebar, tinggi). Kartu dipusatkan dan diberi ruang napas
  di 9:16 maupun 16:9. Template boleh menimpa lewat tpl.fit = { w, h }.
*/
const FIT = {
  portrait: { w: 0.76, h: 0.66 },
  landscape: { w: 0.78, h: 0.68 }
};
export function fitFor(tpl) {
  return tpl.fit || FIT[tpl.orient] || FIT.landscape;
}

export const FIELD_LABELS = {
  title: 'Judul lagu',
  artist: 'Nama artis',
  album: 'Nama album',
  device: 'Nama perangkat',
  clock: 'Jam / label tab',
  queue: 'Baris antrean (pisahkan dengan |)',
  tag: 'Teks badge',
  header: 'Label header',
  lyric: 'Lirik atau kutipan (pisahkan baris dengan |)',
  status: 'Teks status di bawah kartu'
};
