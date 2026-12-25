import {
  clockOf, drawArt, drawAvatar, drawIcon, indicator, marquee, marqueeRuns, measure, roundRectPath, text, wrapLines
} from '../draw.js';

const PILL = '#26272a';
const playIcon = (st) => (st.playing ? 'pause' : 'play');

/* glyph jeda/putar putih di pojok kiri atas cover (tanpa latar), mengikuti status putar */
function pauseGlyph(c, st, cx, cy, h) {
  c.save();
  c.shadowColor = 'rgba(0,0,0,.35)';
  c.shadowBlur = 8;
  drawIcon(c, playIcon(st), cx + (st.playing ? 0 : h * 0.06), cy, h, '#fff');
  c.restore();
}

/* teks status: bagian sebelum "\u00b7" tebal dan terang, sisanya redup; mengecil otomatis bila terlalu panjang */
function statusLine(c, st, cx, y, size) {
  const s = String(st.status || '').trim();
  if (!s) return;
  const i = s.indexOf('\u00b7');
  const a = i < 0 ? s : s.slice(0, i).trimEnd();
  const b = i < 0 ? '' : s.slice(i);
  const wa = measure(c, a, size, 700);
  const gap = b ? size * 0.4 : 0;
  const wb = b ? measure(c, b, size, 500) : 0;
  const k = Math.min(1, 400 / Math.max(1, wa + gap + wb));
  const sz = size * k;
  const x0 = cx - ((wa + gap + wb) * k) / 2;
  text(c, a, x0, y, { size: sz, weight: 700, color: 'rgba(255,255,255,.92)' });
  if (b) text(c, b, x0 + (wa + gap) * k, y, { size: sz, weight: 500, color: 'rgba(255,255,255,.5)' });
}

/* Paragraf mengalir: kata sebelum "|" terang, sisanya redup, membungkus per kata dan dipotong rapi dengan elipsis. */
function flowLyric(c, str, x0, y0, maxW, size, lh, maxLines) {
  const words = [];
  String(str).split('|').forEach((part, pi) => {
    part.trim().split(/\s+/).filter(Boolean).forEach((w) => words.push({ w, bright: pi === 0 }));
  });
  const sp = measure(c, ' ', size, 800);
  const placed = [];
  let x = 0;
  let line = 0;
  for (const o of words) {
    const ww = measure(c, o.w, size, 800);
    if (x > 0 && x + ww > maxW) { line++; x = 0; }
    placed.push({ ...o, x, line });
    x += ww + sp;
  }
  const overflow = placed.some((o) => o.line >= maxLines);
  placed.forEach((o, idx) => {
    if (o.line >= maxLines) return;
    const next = placed[idx + 1];
    const isLast = overflow && (!next || next.line >= maxLines);
    text(c, isLast ? `${o.w}\u2026` : o.w, x0 + o.x, y0 + o.line * lh, {
      size, weight: 800, color: o.bright ? '#fff' : 'rgba(255,255,255,.4)'
    });
  });
}

/* 12. Note Lyric (kartu persegi: cover, blok lirik, avatar + pil gelap) */
export const t12 = {
  id: 12,
  name: 'Note Lyric',
  orient: 'portrait',
  box: { x: 0, y: 0, w: 440, h: 565 },
  fit: { w: 0.7, h: 0.6 },
  defaults: { device: '' },
  fields: ['title', 'artist', 'album', 'art', 'avatar', 'lyric', 'status'],
  draw(c, st, k) {
    const W = 440;
    const CH = 440;
    const R = 34;
    const coverH = 250;

    c.save();
    c.shadowColor = 'rgba(0,0,0,.45)';
    c.shadowBlur = 44 * k;
    c.shadowOffsetY = 16 * k;
    roundRectPath(c, 0, 0, W, CH, R);
    c.fillStyle = '#0c0c0d';
    c.fill();
    c.restore();

    c.save();
    roundRectPath(c, 0, 0, W, CH, R);
    c.clip();
    drawArt(c, st.art, 0, 0, W, coverH, 0, { ph0: '#6d6d70', ph1: '#3f3f42' });
    c.fillStyle = '#0c0c0d';
    c.fillRect(0, coverH, W, CH - coverH);

    const lyric = String(st.lyric || '').trim() || "Tulis lirik atau kutipan|di bagian ini";
    flowLyric(c, lyric, 28, coverH + 67, W - 56, 27, 36, 3);
    text(c, String(st.title || '').toUpperCase(), 172, CH - 27, {
      size: 10.5, weight: 700, color: 'rgba(255,255,255,.38)', maxW: W - 172 - 28
    });
    c.restore();

    pauseGlyph(c, st, 52, 56, 38);

    /* pil gelap + avatar */
    const px = 116;
    const py = 413;
    const pw = 310;
    const ph = 62;
    c.save();
    c.shadowColor = 'rgba(0,0,0,.3)';
    c.shadowBlur = 14 * k;
    c.shadowOffsetY = 4 * k;
    roundRectPath(c, px, py, pw, ph, ph / 2);
    c.fillStyle = PILL;
    c.fill();
    c.restore();

    indicator(c, px + 30, py + ph / 2, 26, 'rgba(255,255,255,.95)', st, { bw: 3.6, gap: 2.8 });
    const tx = px + 56;
    const tw = pw - 56 - 24;
    marqueeRuns(c, [
      { t: st.title || '', size: 17, weight: 700, color: '#fff' },
      { t: st.artist ? `  \u00b7  ${st.artist}` : '', size: 17, weight: 500, color: 'rgba(255,255,255,.52)' }
    ], tx, py + 21, tw, clockOf(st), { size: 17, fadeColor: PILL });
    marquee(c, st.album || '', tx, py + 43, tw, clockOf(st), { size: 14, weight: 500, color: 'rgba(255,255,255,.5)' });

    drawAvatar(c, st.avatar, 63, 463, 52, { ring: 3, ringColor: 'rgba(12,12,13,.9)' });

    statusLine(c, st, W / 2, 548, 22);
  }
};

/* 13. Note Cover (cover persegi besar, avatar + pil gelap di bawahnya) */
export const t13 = {
  id: 13,
  name: 'Note Cover',
  orient: 'portrait',
  box: { x: 0, y: 0, w: 598, h: 752 },
  fit: { w: 0.76, h: 0.66 },
  defaults: { device: '' },
  fields: ['title', 'artist', 'album', 'art', 'explicit', 'avatar', 'lyric', 'status'],
  draw(c, st, k) {
    const S = 598;
    const R = 28;

    c.save();
    c.shadowColor = 'rgba(0,0,0,.45)';
    c.shadowBlur = 44 * k;
    c.shadowOffsetY = 16 * k;
    roundRectPath(c, 0, 0, S, S, R);
    c.fillStyle = '#18181a';
    c.fill();
    c.restore();

    c.save();
    roundRectPath(c, 0, 0, S, S, R);
    c.clip();
    drawArt(c, st.art, 0, 0, S, S, 0, { ph0: '#707073', ph1: '#38383b' });

    /* lirik di atas cover (opsional), bergaya teks yang menyatu dengan artwork */
    const lyric = String(st.lyric || '').trim();
    if (lyric) {
      const lines = wrapLines(c, lyric, S - 84, 34, 800, 3);
      c.save();
      c.shadowColor = 'rgba(0,0,0,.55)';
      c.shadowBlur = 8;
      c.shadowOffsetY = 1.5;
      lines.forEach((ln, i) => text(c, ln, 38, 455 + i * 42, { size: 34, weight: 800, maxW: S - 76 }));
      c.restore();
    }
    c.restore();

    pauseGlyph(c, st, 52, 55, 40);

    /* pil gelap + avatar */
    const px = 192;
    const py = 575;
    const pw = 338;
    const ph = 58;
    c.save();
    c.shadowColor = 'rgba(0,0,0,.3)';
    c.shadowBlur = 14 * k;
    c.shadowOffsetY = 4 * k;
    roundRectPath(c, px, py, pw, ph, ph / 2);
    c.fillStyle = PILL;
    c.fill();
    c.restore();

    indicator(c, px + 32, py + ph / 2, 26, 'rgba(255,255,255,.95)', st, { bw: 3.6, gap: 2.8 });
    const tx = px + 58;
    const tw = pw - 58 - 24;
    marqueeRuns(c, [
      st.explicit ? { badge: 'E', size: 15, color: 'rgba(255,255,255,.72)', ink: PILL } : null,
      { t: `  \u00b7  ${st.artist || ''}`, size: 18, weight: 500, color: 'rgba(255,255,255,.55)' },
      { t: `   ${st.title || ''}`, size: 18, weight: 700, color: '#fff' }
    ], tx, py + ph / 2 + 0.5, tw, clockOf(st), { size: 18, fadeColor: PILL });

    drawAvatar(c, st.avatar, 144, 623, 56, { ring: 3, ringColor: 'rgba(24,24,26,.9)' });

    statusLine(c, st, S / 2, 730, 21);
  }
};
