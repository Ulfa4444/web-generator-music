import {
  bar, drawArt, drawIcon, drawWave, fmt, fmtRemain, glassCard, glassPill, marquee, pill, roundRectPath, solidCard, text
} from '../draw.js';

const playIcon = (st) => (st.playing ? 'pause' : 'play');

/* 5. Vertical Minimalist Glass (Not Playing) */
export const t5 = {
  id: 5,
  name: 'Vertical Minimal',
  orient: 'portrait',
  box: { x: 75, y: 55, w: 587, h: 1045 },
  defaults: { device: 'iPhone' },
  fields: ['title', 'device', 'art'],
  draw(c, st, k) {
    solidCard(c, this.box, 78, k, '#0f0f10', { shadow: 0.4, border: 'rgba(255,255,255,.05)' });

    drawArt(c, st.art, 119, 97, 498, 498, 22);

    const idle = !st.hasAudio;
    text(c, st.title || 'Not Playing', 119, 673, {
      size: 26, weight: 700, color: idle ? '#6e6e72' : '#f2f2f4', maxW: 440
    });
    for (let i = 0; i < 6; i++) {
      c.save();
      c.fillStyle = idle ? '#6e6e72' : '#9a9aa0';
      c.beginPath();
      c.arc(578 + i * 8, 673, 1.6, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    bar(c, 119, 617, 746, 14, idle ? 0 : st.p, { track: '#6c6c70', fill: '#b9b9be' });
    text(c, idle ? '\u2013:\u2013\u2013' : fmt(st.time), 119, 782, { size: 19, weight: 500, color: '#6e6e72' });
    text(c, idle ? '\u2013\u2013:\u2013\u2013' : fmtRemain(st.time, st.duration), 617, 782, {
      size: 19, weight: 500, color: '#6e6e72', align: 'right'
    });

    drawIcon(c, 'rewind', 220, 852, 40, '#fff');
    drawIcon(c, playIcon(st), 371, 852, 62, '#fff');
    drawIcon(c, 'forward', 515, 852, 40, '#fff');

    drawIcon(c, 'speakerLow', 131, 959, 24, '#76767a');
    bar(c, 169, 548, 959, 14, st.volume, { track: '#6c6c70', fill: '#c8c8cc' });
    drawIcon(c, 'speakerHigh', 593, 959, 24, '#8a8a8e');

    pill(c, 368, 1028, 58, st.device || '', {
      size: 23, weight: 500, fill: '#2c2c2e', iconH: 34, gap: 9, padX: 24, minW: 166, maxW: 200
    });
  }
};

/* 6. Landscape Liquid Glass (gaya iOS 26) */
export const t6 = {
  id: 6,
  name: 'Landscape Liquid Glass',
  orient: 'landscape',
  box: { x: 270, y: 253, w: 927, h: 323 },
  defaults: { device: 'iPhone' },
  fields: ['title', 'artist', 'device', 'art', 'fav'],
  draw(c, st, k) {
    const b = this.box;
    const r = 106;
    const pulse = (st.pulse || 0) * (st.pulseI || 0);

    /* bayangan jatuh */
    c.save();
    c.shadowColor = 'rgba(0,0,0,.30)';
    c.shadowBlur = 60 * k;
    c.shadowOffsetY = 22 * k;
    roundRectPath(c, b.x, b.y, b.w, b.h, r);
    c.fillStyle = 'rgba(40,40,40,.5)';
    c.fill();
    c.restore();

    /* isi kaca: latar yang sudah diburamkan, digambar di dalam bentuk kartu */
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

    /* tint kaca + cahaya tepi dalam */
    c.save();
    roundRectPath(c, b.x, b.y, b.w, b.h, r);
    const g = c.createLinearGradient(0, b.y, 0, b.y + b.h);
    g.addColorStop(0, 'rgba(255,255,255,.20)');
    g.addColorStop(0.5, 'rgba(255,255,255,.11)');
    g.addColorStop(1, 'rgba(255,255,255,.17)');
    c.fillStyle = g;
    c.fill();
    c.clip();
    roundRectPath(c, b.x + 3, b.y + 3, b.w - 6, b.h - 6, r - 3);
    c.lineWidth = 14;
    c.strokeStyle = 'rgba(255,255,255,.08)';
    c.stroke();
    c.restore();

    /* border spekular */
    const bright = Math.min(1, 0.6 + 0.35 * pulse);
    c.save();
    const lw = 2.6;
    roundRectPath(c, b.x + lw / 2, b.y + lw / 2, b.w - lw, b.h - lw, r - lw / 2);
    const sg = c.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
    sg.addColorStop(0, `rgba(255,255,255,${bright})`);
    sg.addColorStop(0.22, 'rgba(255,255,255,.26)');
    sg.addColorStop(0.5, 'rgba(255,255,255,.18)');
    sg.addColorStop(0.78, 'rgba(255,255,255,.32)');
    sg.addColorStop(1, `rgba(255,255,255,${bright * 0.92})`);
    c.lineWidth = lw;
    c.strokeStyle = sg;
    c.stroke();
    roundRectPath(c, b.x - 0.5, b.y - 0.5, b.w + 1, b.h + 1, r + 0.5);
    c.lineWidth = 1;
    c.strokeStyle = 'rgba(255,255,255,.12)';
    c.stroke();
    c.restore();

    /* album art */
    drawArt(c, st.art, 324, 297, 234, 234, 24, {
      ph0: '#6d6d70', ph1: '#3f3f42', border: { w: 1, c: 'rgba(255,255,255,.2)' }
    });

    /* judul + artis */
    marquee(c, String(st.title || '').toUpperCase(), 605, 313, 435, st.time, { size: 29, weight: 700, color: '#fff' });
    marquee(c, st.artist || '', 605, 349, 435, st.time, { size: 26, weight: 500, color: 'rgba(255,255,255,.72)' });

    /* progress + waktu */
    bar(c, 605, 973, 398, 5, st.p, {
      track: 'rgba(255,255,255,.34)', fill: 'rgba(255,255,255,.96)', thumb: { r: 9, color: '#fff', shadow: 6 }
    });
    text(c, fmt(st.time), 605, 426, { size: 21, weight: 500, color: 'rgba(255,255,255,.8)' });
    text(c, fmtRemain(st.time, st.duration), 973, 426, { size: 21, weight: 500, color: 'rgba(255,255,255,.8)', align: 'right' });

    /* kontrol */
    drawIcon(c, 'shuffle', 618, 488, 24, 'rgba(255,255,255,.92)');
    drawIcon(c, 'rewind', 695, 488, 26, '#fff');
    c.save();
    c.beginPath();
    c.arc(787, 488, 41, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,.12)';
    c.fill();
    c.lineWidth = 1.6;
    c.strokeStyle = 'rgba(255,255,255,.7)';
    c.stroke();
    c.restore();
    drawIcon(c, st.playing ? 'pause' : 'play', 787, 488, 34, '#fff');
    drawIcon(c, 'forward', 879, 488, 26, '#fff');
    drawIcon(c, st.fav ? 'heartFill' : 'heart', 957, 489, 26, 'rgba(255,255,255,.95)');

    c.save();
    c.beginPath();
    c.moveTo(999, 461);
    c.lineTo(999, 533);
    c.lineWidth = 1.5;
    c.strokeStyle = 'rgba(255,255,255,.3)';
    c.stroke();
    c.restore();

    /* pil kaca: visualizer + perangkat */
    glassPill(c, 1116, 398, 80, 40);
    drawWave(c, 1116, 398, 21, 'rgba(255,255,255,.95)', st, {
      n: 9, bw: 3.2, gap: 3.5, rest: [0.3, 0.42, 0.58, 0.74, 0.9, 0.74, 0.58, 0.42, 0.3].map((v) => v * 0.62)
    });
    pill(c, 1163, 496, 48, st.device || '', {
      glass: true, align: 'right', size: 21, weight: 500, color: '#fff',
      iconH: 24, gap: 8, padX: 17, minW: 118, maxW: 118
    });
  }
};

/* 7. Landscape Soft Grey Minimal */
export const t7 = {
  id: 7,
  name: 'Landscape Soft',
  orient: 'landscape',
  box: { x: 42, y: 437, w: 570, h: 321 },
  defaults: { device: '' },
  fields: ['title', 'art'],
  draw(c, st, k) {
    solidCard(c, this.box, 42, k, '#8b8b8b', { shadow: 0.25, border: 'rgba(255,255,255,.10)' });

    drawArt(c, st.art, 64, 466, 270, 261, 24, { ph0: '#000', ph1: '#000', flat: true });

    drawIcon(c, 'airplay', 565, 502, 19, '#f4f4f4');

    bar(c, 363, 579, 566, 2.2, st.p, {
      track: 'rgba(255,255,255,.45)', fill: '#fff', thumb: { r: 3.6, color: '#fff' }
    });
    text(c, fmt(st.time), 363, 577, { size: 9.5, weight: 500, color: '#f2f2f2' });
    text(c, fmt(st.duration), 579, 577, { size: 9.5, weight: 500, color: '#f2f2f2', align: 'right' });

    drawIcon(c, 'rewind', 397, 618, 17, '#fff');
    drawIcon(c, playIcon(st), 476, 618, 28, '#fff');
    drawIcon(c, 'forward', 555, 618, 17, '#fff');

    drawIcon(c, 'speakerLow', 363, 674, 8, '#fff');
    bar(c, 376, 557, 674, 2.2, st.volume, {
      track: 'rgba(255,255,255,.45)', fill: '#fff', thumb: { r: 3.6, color: '#fff' }
    });
    drawIcon(c, 'speakerHigh', 572, 674, 8.5, '#fff');

    c.save();
    roundRectPath(c, 429, 736, 95, 3.4, 1.7);
    c.fillStyle = 'rgba(255,255,255,.85)';
    c.fill();
    c.restore();
  }
};

/* 8. Vertical iOS Glass + Star & Waveform */
export const t8 = {
  id: 8,
  name: 'Glass Star Wave',
  orient: 'portrait',
  box: { x: 83, y: 145, w: 570, h: 1020 },
  defaults: { device: 'AirPlay' },
  fields: ['title', 'artist', 'device', 'art'],
  draw(c, st, k) {
    glassCard(c, this.box, 82, k);

    drawArt(c, st.art, 125, 187, 486, 486, 14, {
      ph0: '#2a2a2c', ph1: '#161617', border: { w: 1.5, c: 'rgba(255,255,255,.10)' }
    });

    text(c, st.title || '', 125, 730, { size: 26, weight: 700, color: '#f5f5f7', maxW: 400 });
    text(c, st.artist || '', 125, 764, { size: 26, weight: 400, color: 'rgba(235,235,245,.62)', maxW: 400 });
    drawWave(c, 575, 746, 26, 'rgba(235,235,245,.55)', st);

    bar(c, 125, 611, 821, 13, st.p, { track: 'rgba(235,235,245,.38)', fill: '#e8e8ea' });
    text(c, fmt(st.time), 125, 855, { size: 19, weight: 500, color: 'rgba(235,235,245,.6)' });
    text(c, fmtRemain(st.time, st.duration), 611, 855, {
      size: 19, weight: 500, color: 'rgba(235,235,245,.6)', align: 'right'
    });

    drawIcon(c, st.fav ? 'starFill' : 'star', 164, 922, 48, st.fav ? '#f5f5f7' : 'rgba(235,235,245,.5)');
    drawIcon(c, 'rewind', 265, 922, 40, '#fff');
    drawIcon(c, playIcon(st), 368, 922, 62, '#fff');
    drawIcon(c, 'forward', 471, 922, 40, '#fff');

    drawIcon(c, 'speakerLow', 135, 1026, 24, 'rgba(235,235,245,.6)');
    bar(c, 169, 551, 1026, 12, st.volume, { track: 'rgba(235,235,245,.38)', fill: '#e8e8ea' });
    drawIcon(c, 'speakerHigh', 592, 1026, 24, 'rgba(235,235,245,.6)');

    pill(c, 368, 1093, 57, st.device || '', {
      size: 21, weight: 500, fill: 'rgba(255,255,255,.10)', color: 'rgba(245,245,247,.88)',
      iconH: 28, gap: 9, padX: 22, minW: 140, maxW: 200
    });
  }
};
