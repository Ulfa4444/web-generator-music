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

/* teks berjalan bila lebih lebar dari area; t = waktu (detik) */
export function marquee(ctx, str, x, y, maxW, t, o = {}) {
  const { size = 16, weight = 400, color = '#fff', speed = 38, gap = 64 } = o;
  const w = measure(ctx, str, size, weight);
  if (w <= maxW) return text(ctx, str, x, y, { size, weight, color });
  const cycle = w + gap;
  const off = (Math.max(0, t - 1.2) * speed) % cycle;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y - size, maxW, size * 2);
  ctx.clip();
  text(ctx, str, x - off, y, { size, weight, color });
  text(ctx, str, x - off + cycle, y, { size, weight, color });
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
    iconName = 'airplay', iconH = h * 0.58, iconColor = color, gap = 8, padX = h * 0.42, minW = 0, maxW = 9999,
    glass = false, align = 'center'
  } = o;
  const iw = iconWidth(iconName, iconH);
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
  drawIcon(ctx, iconName, startX + iw / 2, cy, iconH, iconColor);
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
  Visualizer bar. Tinggi tiap bar = rest + (1 - rest) * level, level dari st.viz (analyser nyata).
  Tanpa st.viz (thumbnail) atau saat hening, bar kembali ke bentuk rest yang rapi.
*/
const WAVE_SHAPE = [0.26, 0.55, 0.92, 0.62, 1, 0.5, 0.24];
export function drawWave(ctx, cx, cy, h, color, st, o = {}) {
  const n = o.n || 7;
  const rest = o.rest || WAVE_SHAPE.map((v) => v * 0.7);
  const bw = o.bw || h * 0.12;
  const gap = o.gap || h * 0.125;
  const lv = st.viz ? st.viz.getBars(n) : null;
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
