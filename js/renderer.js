import { TEMPLATES, fitFor } from './template/index.js';
import { anim } from './draw.js';

/* Ukuran kanvas: 9:16 untuk template portrait, 16:9 untuk landscape */
export function outputSize(tpl, label) {
  const base = { '720p': 720, '1080p': 1080, '2k': 1440, '4k': 2160 }[label] || 1080;
  const long = Math.round((base * 16) / 9 / 2) * 2;
  return tpl.orient === 'portrait' ? { w: base, h: long } : { w: long, h: base };
}

/* ctx.filter belum ada di Safari lama: pakai fallback downscale-upscale */
const FILTER_OK = (() => {
  try { return 'filter' in document.createElement('canvas').getContext('2d'); } catch { return false; }
})();

function blurDraw(dst, img, dx, dy, dw, dh, px) {
  if (px < 0.5) { dst.drawImage(img, dx, dy, dw, dh); return; }
  if (FILTER_OK) {
    dst.filter = `blur(${px}px)`;
    dst.drawImage(img, dx, dy, dw, dh);
    dst.filter = 'none';
    return;
  }
  let src = img;
  let w = img.width || img.naturalWidth;
  let h = img.height || img.naturalHeight;
  const r = Math.max(1, px / 1.6);
  const steps = Math.max(1, Math.round(Math.log2(r)));
  for (let i = 0; i < steps; i++) {
    w = Math.max(2, Math.round(w / 2));
    h = Math.max(2, Math.round(h / 2));
    const t = document.createElement('canvas');
    t.width = w; t.height = h;
    const tx = t.getContext('2d');
    tx.imageSmoothingQuality = 'high';
    tx.drawImage(src, 0, 0, w, h);
    src = t;
  }
  dst.imageSmoothingQuality = 'high';
  dst.drawImage(src, dx, dy, dw, dh);
}

/*
  Latar belakang di-cache per (mode, ukuran, blur, sumber).
  Blur dinyatakan dalam px pada sisi pendek 1080 dan diskalakan ke ukuran kanvas,
  jadi tampilan di preview kecil identik dengan hasil export 720p/1080p/4K.
*/
const cache = new Map();

export function invalidateBackground() {
  cache.clear();
}

function entryFor(W, H, st) {
  const sc = Math.min(W, H) / 1080;
  const blurPx = Math.max(0, st.blur ?? 18) * sc;
  const mode = st.bgMode;
  const src = mode === 'solid' ? null : (mode === 'image' && st.bgImage ? st.bgImage : st.art);
  const key = [mode, W, H, Math.round(blurPx * 10), mode === 'solid' ? st.bgColor : (src ? src.src || 'x' : 'none')].join('|');
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }

  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  if (mode === 'solid') {
    x.fillStyle = st.bgColor || '#0b0b0c';
    x.fillRect(0, 0, W, H);
  } else if (!src) {
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1b1b1d');
    g.addColorStop(1, '#0a0a0b');
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
  } else {
    const iw = src.width || src.naturalWidth;
    const ih = src.height || src.naturalHeight;
    const m = Math.ceil(blurPx * 2.5);
    const s = Math.max((W + 2 * m) / iw, (H + 2 * m) / ih);
    const dw = iw * s;
    const dh = ih * s;
    x.fillStyle = '#0b0b0c';
    x.fillRect(0, 0, W, H);
    blurDraw(x, src, (W - dw) / 2, (H - dh) / 2, dw, dh, blurPx);
    x.fillStyle = `rgba(0,0,0,${mode === 'image' ? 0.1 : 0.24})`;
    x.fillRect(0, 0, W, H);
  }
  const e = { bg: c, frost: null, W, H, sc };
  cache.set(key, e);
  if (cache.size > 8) cache.delete(cache.keys().next().value);
  return e;
}

/* Salinan latar yang lebih buram: isi "kaca" untuk template transparan. Dibuat sekali, hanya bila diminta. */
function frostOf(e) {
  if (!e.frost) {
    const f = document.createElement('canvas');
    f.width = e.W; f.height = e.H;
    const x = f.getContext('2d');
    const px = 14 * e.sc;
    const m = Math.ceil(px * 2.5);
    blurDraw(x, e.bg, -m, -m, e.W + 2 * m, e.H + 2 * m, px);
    x.fillStyle = 'rgba(255,255,255,.05)';
    x.fillRect(0, 0, e.W, e.H);
    e.frost = f;
  }
  return e.frost;
}

/* Gambar satu frame penuh. st = state pemutar + isian teks + visualizer */
export function renderFrame(ctx, W, H, tpl, st) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  anim.active = false;
  const e = entryFor(W, H, st);
  ctx.drawImage(e.bg, 0, 0);

  const b = tpl.box;
  const fit = fitFor(tpl);
  const s0 = Math.min((W * fit.w) / b.w, (H * fit.h) / b.h);
  /* denyut bass: skala kartu 1.00 sampai 1.025 x intensitas */
  const pulse = Math.max(0, st.pulse || 0) * Math.max(0, st.pulseI || 0);
  const s = s0 * (1 + 0.025 * pulse);
  ctx.translate(W / 2, H / 2);
  ctx.scale(s, s);
  ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2));
  tpl.draw(ctx, { ...st, getFrost: () => frostOf(e) }, s);
  ctx.restore();
}

export const templateById = (id) => TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];
