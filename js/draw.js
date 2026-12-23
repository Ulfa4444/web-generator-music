import { ICONS } from './icons.js';

export const FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", Inter, "Helvetica Neue", Arial, sans-serif';

/* ---------- format waktu ---------- */
export function fmt(sec) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const t = Math.floor(sec);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
export const fmtRemain = (time, dur) => '\u2212' + fmt(Math.max(0, dur - time));
export function fmtDot(sec) {
  return fmt(sec).replace(':', '.').replace(/^(\d)\./, '0$1.');
}

/* ---------- path ---------- */
export function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ---------- ikon ---------- */
const pathCache = new WeakMap();
function pathsOf(icon) {
  let p = pathCache.get(icon);
  if (!p) {
    p = {
      fill: icon.fill ? new Path2D(icon.fill) : null,
      stroke: icon.stroke ? new Path2D(icon.stroke) : null
    };
    pathCache.set(icon, p);
  }
  return p;
}

export function iconWidth(name, h) {
  const ic = ICONS[name];
  return (ic.w * h) / ic.h;
}

export function drawIcon(ctx, name, cx, cy, h, color, alpha = 1) {
  const ic = ICONS[name];
  const s = h / ic.h;
  const p = pathsOf(ic);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.translate(-ic.w / 2, -ic.h / 2);
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  if (p.fill) {
    ctx.fill(p.fill, ic.rule || 'nonzero');
    if (ic.round) {
      ctx.lineWidth = ic.round;
      ctx.lineJoin = 'round';
      ctx.stroke(p.fill);
    }
  }
  if (p.stroke) {
    ctx.lineWidth = ic.sw || 1.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(p.stroke);
  }
  ctx.restore();
}

/* ---------- teks ---------- */
export function setFont(ctx, size, weight = 400) {
  ctx.font = `${weight} ${size}px ${FONT}`;
}

function fitText(ctx, str, maxW) {
  if (!maxW || ctx.measureText(str).width <= maxW) return str;
  let s = str;
  while (s.length > 1 && ctx.measureText(s + '\u2026').width > maxW) s = s.slice(0, -1);
  return s.trimEnd() + '\u2026';
}

export function text(ctx, str, x, y, o = {}) {
  const { size = 16, weight = 400, color = '#fff', align = 'left', maxW, alpha = 1 } = o;
  ctx.save();
  setFont(ctx, size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.globalAlpha *= alpha;
  const out = fitText(ctx, String(str ?? ''), maxW);
  ctx.fillText(out, x, y);
  const w = ctx.measureText(out).width;
  ctx.restore();
  return w;
}

export function measure(ctx, str, size, weight = 400) {
  ctx.save();
  setFont(ctx, size, weight);
  const w = ctx.measureText(String(str ?? '')).width;
  ctx.restore();
  return w;
}

/* Penanda animasi: renderer mereset, marquee menyalakan. App memakainya untuk tetap merender saat jeda. */
export const anim = { active: false };

function rgbaOf(color) {
  let m = /^#([0-9a-f]{3})$/i.exec(color);
  if (m) { const h = m[1]; return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16), 1]; }
  m = /^#([0-9a-f]{6})$/i.exec(color);
  if (m) { const h = m[1]; return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1]; }
  m = /^rgba?\(([^)]+)\)/i.exec(color);
  if (m) { const p = m[1].split(',').map((v) => parseFloat(v)); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
  return [255, 255, 255, 1];
}
const ease = (x) => x * x * (3 - 2 * x);

/* jam animasi: waktu audio saat export, jam dinding saat preview */
export const clockOf = (st) => (st.clock != null ? st.clock : st.time || 0);

/*
  Teks panjang bergeser ping-pong (kiri ke kanan, jeda, kembali) dengan fade halus di tepi,
  jadi tidak pernah terpotong patah. Teks pendek digambar diam.
  o.align = 'center': x adalah titik tengah area selebar maxW.
*/
export function marquee(ctx, str, x, y, maxW, t, o = {}) {
  const { size = 16, weight = 400, color = '#fff', speed = 46, hold = 1.4, align = 'left', fade = 22 } = o;
  str = String(str ?? '');
  const w = measure(ctx, str, size, weight);
  const left = align === 'center' ? x - maxW / 2 : x;
  if (w <= maxW) {
    return text(ctx, str, align === 'center' ? x : left, y, { size, weight, color, align: align === 'center' ? 'center' : 'left' });
  }
  anim.active = true;
  const over = w - maxW;
  const travel = over / speed;
  const cycle = 2 * (hold + travel);
  const p = (((t || 0) % cycle) + cycle) % cycle;
  let off;
  if (p < hold) off = 0;
  else if (p < hold + travel) off = ease((p - hold) / travel) * over;
  else if (p < 2 * hold + travel) off = over;
  else off = (1 - ease((p - 2 * hold - travel) / travel)) * over;

  const [r, g, b, a] = rgbaOf(color);
  const lf = Math.min(1, off / fade);
  const rf = Math.min(1, (over - off) / fade);
  const fw = Math.min(0.22, fade / maxW);
  const gr = ctx.createLinearGradient(left, 0, left + maxW, 0);
  gr.addColorStop(0, `rgba(${r},${g},${b},${a * (1 - lf)})`);
  gr.addColorStop(fw, `rgba(${r},${g},${b},${a})`);
  gr.addColorStop(1 - fw, `rgba(${r},${g},${b},${a})`);
  gr.addColorStop(1, `rgba(${r},${g},${b},${a * (1 - rf)})`);

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, y - size, maxW, size * 2);
  ctx.clip();
  setFont(ctx, size, weight);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = gr;
  ctx.fillText(str, left - off, y);
  ctx.restore();
  return maxW;
}

/* ---------- slider / progress ---------- */
export function bar(ctx, x1, x2, cy, th, p, o) {
  const w = x2 - x1;
  p = Math.max(0, Math.min(1, Number.isFinite(p) ? p : 0));
  ctx.save();
  roundRectPath(ctx, x1, cy - th / 2, w, th, th / 2);
  ctx.fillStyle = o.track;
  ctx.fill();
  if (o.thumb) {
    roundRectPath(ctx, x1, cy - th / 2, Math.max(w * p, th), th, th / 2);
    ctx.fillStyle = o.fill;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x1 + w * p, cy, o.thumb.r, 0, Math.PI * 2);
    ctx.fillStyle = o.thumb.color;
    if (o.thumb.shadow) {
      ctx.shadowColor = 'rgba(0,0,0,.35)';
      ctx.shadowBlur = o.thumb.shadow;
    }
    ctx.fill();
  } else {
    roundRectPath(ctx, x1, cy - th / 2, w, th, th / 2);
    ctx.clip();
    ctx.fillStyle = o.fill;
    ctx.fillRect(x1, cy - th / 2, w * p, th);
  }
  ctx.restore();
}

/* ---------- album art ---------- */
export function drawArt(ctx, art, x, y, w, h, r, o = {}) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.clip();
  if (art) {
    const iw = art.width || art.naturalWidth;
    const ih = art.height || art.naturalHeight;
    const s = Math.max(w / iw, h / ih);
    const dw = iw * s;
    const dh = ih * s;
    ctx.drawImage(art, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  } else {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, o.ph0 || '#474749');
    g.addColorStop(1, o.ph1 || '#262628');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    if (!o.flat) {
      const cx = x + w / 2;
      const cy = y + h * 0.2;
      const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.75);
      rg.addColorStop(0, 'rgba(255,255,255,.16)');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x, y, w, h);
    }
  }
  ctx.restore();
  if (o.border) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, r);
    ctx.lineWidth = o.border.w;
    ctx.strokeStyle = o.border.c;
    ctx.stroke();
    ctx.restore();
  }
}

/* ---------- pil dengan ikon + label ---------- */
export function pill(ctx, cx, cy, h, label, o = {}) {
  const {
    size = 16, weight = 500, fill = 'rgba(255,255,255,.12)', color = '#fff',
    iconName = 'airplay', iconH = h * 0.58, iconColor = color, gap: gap0 = 8, padX = h * 0.42, minW = 0, maxW = 9999,
    glass = false, align = 'center'
  } = o;
  let gap = gap0;
  const iw = iconName ? iconWidth(iconName, iconH) : 0;
  if (!iconName) gap = 0;
  const tw = Math.min(measure(ctx, label, size, weight), maxW);
  const w = Math.max(minW, iw + gap + tw + padX * 2);
  if (align === 'right') cx -= w / 2;
  const x = cx - w / 2;
  ctx.save();
  roundRectPath(ctx, x, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = glass ? 'rgba(255,255,255,.17)' : fill;
  ctx.fill();
  if (glass) {
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(255,255,255,.42)';
    ctx.stroke();
  }
  ctx.restore();
  const startX = cx - (iw + gap + tw) / 2;
  if (iconName) drawIcon(ctx, iconName, startX + iw / 2, cy, iconH, iconColor);
  text(ctx, label, startX + iw + gap, cy, { size, weight, color, maxW });
}

/* ---------- kartu kaca ---------- */
export function glassCard(ctx, b, r, k, o = {}) {
  const { top = 'rgba(98,98,100,.74)', bottom = 'rgba(82,82,84,.74)', shadow = true } = o;
  ctx.save();
  if (shadow) {
    ctx.shadowColor = 'rgba(0,0,0,.40)';
    ctx.shadowBlur = 54 * k;
    ctx.shadowOffsetY = 20 * k;
  }
  const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  roundRectPath(ctx, b.x, b.y, b.w, b.h, r);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  /* border spekular */
  ctx.save();
  const lw = 1.8;
  roundRectPath(ctx, b.x + lw / 2, b.y + lw / 2, b.w - lw, b.h - lw, r - lw / 2);
  const sg = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
  sg.addColorStop(0, 'rgba(255,255,255,.55)');
  sg.addColorStop(0.35, 'rgba(255,255,255,.14)');
  sg.addColorStop(0.7, 'rgba(255,255,255,.10)');
  sg.addColorStop(1, 'rgba(255,255,255,.42)');
  ctx.lineWidth = lw;
  ctx.strokeStyle = sg;
  ctx.stroke();
  ctx.restore();
}

/* kartu solid */
export function solidCard(ctx, b, r, k, fill, o = {}) {
  const { shadow = 0.38, border = 'rgba(255,255,255,.05)' } = o;
  ctx.save();
  if (shadow) {
    ctx.shadowColor = `rgba(0,0,0,${shadow})`;
    ctx.shadowBlur = 50 * k;
    ctx.shadowOffsetY = 18 * k;
  }
  roundRectPath(ctx, b.x, b.y, b.w, b.h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  if (border) {
    ctx.save();
    roundRectPath(ctx, b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, r - 0.5);
    ctx.lineWidth = 1;
    ctx.strokeStyle = border;
    ctx.stroke();
    ctx.restore();
  }
}

/*
  Visualizer bar. Tinggi tiap bar = rest + (1 - rest) * level, level dari analyser nyata (st.viz).
  Kepekaan mengikuti slider Reaksi bass (st.pulseI): 0 = diam di bentuk rest, makin besar makin peka.
  Tanpa st.viz (thumbnail) atau saat hening, bar kembali ke bentuk rest yang rapi.
*/
const WAVE_SHAPE = [0.26, 0.55, 0.92, 0.62, 1, 0.5, 0.24];
/* Batas atas lembut: nilai tinggi melandai menuju 1 alih-alih terpotong rata di tinggi maksimum */
const softClip = (x) => (x < 0.85 ? Math.max(0, x) : 0.85 + 0.15 * Math.tanh((x - 0.85) / 0.15));

export function barLevels(st, n) {
  const sens = st.pulseI == null ? 1 : st.pulseI;
  if (!st.viz || sens <= 0) return null;
  const gain = 0.7 + sens * 0.8;
  return st.viz.getBars(n).map((v) => softClip(v * gain));
}

export function drawWave(ctx, cx, cy, h, color, st, o = {}) {
  const n = o.n || 7;
  const rest = o.rest || WAVE_SHAPE.map((v) => v * 0.45);
  const bw = o.bw || h * 0.12;
  const gap = o.gap || h * 0.125;
  const lv = barLevels(st, n);
  const total = n * bw + (n - 1) * gap;
  const x0 = cx - total / 2 + bw / 2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = bw;
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const r = rest[i];
    const bh = Math.max(bw, h * (r + (1 - r) * (lv ? lv[i] : 0)));
    const x = x0 + i * (bw + gap);
    ctx.beginPath();
    ctx.moveTo(x, cy - bh / 2 + bw / 2);
    ctx.lineTo(x, cy + bh / 2 - bw / 2);
    ctx.stroke();
  }
  ctx.restore();
}

/* Indikator 5 bar kecil yang dipasang di setiap template */
export function indicator(ctx, cx, cy, h, color, st, o = {}) {
  drawWave(ctx, cx, cy, h, color, st, {
    n: o.n || 5, bw: o.bw || h * 0.17, gap: o.gap || h * 0.13,
    rest: o.rest || [0.34, 0.5, 0.62, 0.5, 0.34].map((v) => v * 0.8)
  });
}

/* Waveform bergulir: bar baru muncul di kanan dan bergeser ke kiri, mengikuti energi audio nyata */
export function scrollWave(ctx, x, y, w, h, st, o = {}) {
  const n = o.n || 70;
  const color = o.color || '#fff';
  const bw = o.bw || (w / n) * 0.42;
  const step = w / n;
  const hist = st.viz && (st.pulseI == null || st.pulseI > 0) ? st.viz.getHistory(n) : null;
  const gain = 0.75 + (st.pulseI == null ? 1 : st.pulseI) * 0.5;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = bw;
  ctx.lineCap = 'round';
  const cy = y + h / 2;
  for (let i = 0; i < n; i++) {
    const v = hist ? hist[i] : -1;
    if (hist && v < 0) continue;
    const lvl = hist ? softClip(v * gain) : 0.1;
    const bh = Math.max(bw, h * (0.04 + 0.96 * Math.pow(lvl, 0.85)));
    const bx = x + step * (i + 0.5);
    ctx.globalAlpha = 0.55 + 0.45 * (i / n);
    ctx.beginPath();
    ctx.moveTo(bx, cy - bh / 2 + bw / 2);
    ctx.lineTo(bx, cy + bh / 2 - bw / 2);
    ctx.stroke();
  }
  ctx.restore();
}

/*
  Panel kaca (liquid glass): latar yang sudah diburamkan digambar di dalam bentuk kartu,
  lalu tint, cahaya tepi, dan border spekular. Bentuk bayangan memakai fill di bawah kaca.
  o: { tint: [atas, tengah, bawah], rim, border: 0..1, pulse: 0..1 }
*/
export function glassPanel(c, st, k, b, r, o = {}) {
  const tint = o.tint || ['rgba(255,255,255,.20)', 'rgba(255,255,255,.11)', 'rgba(255,255,255,.17)'];
  const pulse = o.pulse || 0;
  c.save();
  c.shadowColor = 'rgba(0,0,0,.30)';
  c.shadowBlur = 60 * k;
  c.shadowOffsetY = 22 * k;
  roundRectPath(c, b.x, b.y, b.w, b.h, r);
  c.fillStyle = 'rgba(40,40,40,.5)';
  c.fill();
  c.restore();

  const frost = st.getFrost && st.getFrost();
  c.save();
  roundRectPath(c, b.x, b.y, b.w, b.h, r);
  c.clip();
  if (frost) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(frost, 0, 0);
  } else {
    c.fillStyle = '#3a3a3c';
    c.fillRect(b.x, b.y, b.w, b.h);
  }
  c.restore();

  c.save();
  roundRectPath(c, b.x, b.y, b.w, b.h, r);
  const g = c.createLinearGradient(0, b.y, 0, b.y + b.h);
  g.addColorStop(0, tint[0]);
  g.addColorStop(0.5, tint[1]);
  g.addColorStop(1, tint[2]);
  c.fillStyle = g;
  c.fill();
  c.clip();
  roundRectPath(c, b.x + 3, b.y + 3, b.w - 6, b.h - 6, r - 3);
  c.lineWidth = 14;
  c.strokeStyle = `rgba(255,255,255,${o.rim == null ? 0.08 : o.rim})`;
  c.stroke();
  c.restore();

  const ba = o.border == null ? 1 : o.border;
  const bright = Math.min(1, (0.6 + 0.35 * pulse) * ba);
  c.save();
  const lw = o.lw || 2.6;
  roundRectPath(c, b.x + lw / 2, b.y + lw / 2, b.w - lw, b.h - lw, r - lw / 2);
  const sg = c.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
  sg.addColorStop(0, `rgba(255,255,255,${bright})`);
  sg.addColorStop(0.22, `rgba(255,255,255,${0.26 * ba})`);
  sg.addColorStop(0.5, `rgba(255,255,255,${0.18 * ba})`);
  sg.addColorStop(0.78, `rgba(255,255,255,${0.32 * ba})`);
  sg.addColorStop(1, `rgba(255,255,255,${bright * 0.92})`);
  c.lineWidth = lw;
  c.strokeStyle = sg;
  c.stroke();
  roundRectPath(c, b.x - 0.5, b.y - 0.5, b.w + 1, b.h + 1, r + 0.5);
  c.lineWidth = 1;
  c.strokeStyle = `rgba(255,255,255,${0.12 * ba})`;
  c.stroke();
  c.restore();
}

/* efek cahaya lembut di sekitar elemen putih */
export function glow(c, color, blur, fn) {
  c.save();
  c.shadowColor = color;
  c.shadowBlur = blur;
  fn();
  c.restore();
}

export function glassPill(ctx, cx, cy, w, h) {
  ctx.save();
  roundRectPath(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = 'rgba(255,255,255,.17)';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(255,255,255,.42)';
  ctx.stroke();
  ctx.restore();
}
