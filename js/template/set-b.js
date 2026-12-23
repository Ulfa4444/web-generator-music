import {
  bar, clockOf, drawArt, drawIcon, drawWave, fmt, fmtRemain, glassCard, glassPanel, glassPill, indicator, marquee,
  measure, pill, roundRectPath, solidCard, text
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
    marquee(c, st.title || 'Not Playing', 119, 673, 400, clockOf(st), {
      size: 26, weight: 700, color: idle ? '#6e6e72' : '#f2f2f4'
    });
    indicator(c, 546, 673, 22, idle ? '#6e6e72' : '#9a9aa0', st);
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
    glassPanel(c, st, k, this.box, 106, { pulse: (st.pulse || 0) * (st.pulseI || 0) });

    drawArt(c, st.art, 324, 297, 234, 234, 24, {
      ph0: '#6d6d70', ph1: '#3f3f42', border: { w: 1, c: 'rgba(255,255,255,.2)' }
    });

    marquee(c, String(st.title || '').toUpperCase(), 605, 313, 435, clockOf(st), { size: 29, weight: 700, color: '#fff' });
    marquee(c, st.artist || '', 605, 349, 435, clockOf(st), { size: 26, weight: 500, color: 'rgba(255,255,255,.72)' });

    bar(c, 605, 973, 398, 5, st.p, {
      track: 'rgba(255,255,255,.34)', fill: 'rgba(255,255,255,.96)', thumb: { r: 9, color: '#fff', shadow: 6 }
    });
    text(c, fmt(st.time), 605, 426, { size: 21, weight: 500, color: 'rgba(255,255,255,.8)' });
    text(c, fmtRemain(st.time, st.duration), 973, 426, { size: 21, weight: 500, color: 'rgba(255,255,255,.8)', align: 'right' });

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

/* 7. Landscape Dark Tab (kartu gelap dengan tab hijau di pojok) */
const GREEN = '#2bd46f';
const clip2 = (n) => String(n ?? '').trim();

export const t7 = {
  id: 7,
  name: 'Landscape Dark Tab',
  orient: 'landscape',
  box: { x: 130, y: 346, w: 476, h: 512 },
  fit: { w: 0.5, h: 0.78 },
  defaults: { device: '' },
  fields: ['title', 'artist', 'album', 'art', 'tabLabel', 'header', 'queue', 'tag', 'tagOn'],
  draw(c, st, k) {
    const b = this.box;
    const R = 38;
    const t = clockOf(st);

    /* badan kartu dengan lekukan di kanan atas tempat tab hijau */
    const x0 = b.x, x1 = b.x + b.w, y0 = b.y, y1 = b.y + b.h, yt = b.y + 81;
    const body = () => {
      c.beginPath();
      c.moveTo(x0 + R, y0);
      c.lineTo(338, y0);
      c.bezierCurveTo(372, y0, 384, y0 + 30, 394, y0 + 58);
      c.bezierCurveTo(404, yt - 3, 418, yt, 436, yt);
      c.lineTo(x1 - R, yt);
      c.arcTo(x1, yt, x1, yt + R, R);
      c.lineTo(x1, y1 - R);
      c.arcTo(x1, y1, x1 - R, y1, R);
      c.lineTo(x0 + R, y1);
      c.arcTo(x0, y1, x0, y1 - R, R);
      c.lineTo(x0, y0 + R);
      c.arcTo(x0, y0, x0 + R, y0, R);
      c.closePath();
    };
    c.save();
    c.shadowColor = 'rgba(0,0,0,.5)';
    c.shadowBlur = 50 * k;
    c.shadowOffsetY = 18 * k;
    body();
    c.fillStyle = '#161616';
    c.fill();
    c.restore();
    c.save();
    body();
    c.lineWidth = 1;
    c.strokeStyle = 'rgba(255,255,255,.07)';
    c.stroke();
    c.restore();

    /* tab hijau + jam */
    c.save();
    c.beginPath();
    c.moveTo(390, yt);
    c.bezierCurveTo(398, 396, 416, 377, 448, 377);
    c.lineTo(522, 377);
    c.bezierCurveTo(548, 377, 567, 398, 567, yt);
    c.closePath();
    c.fillStyle = GREEN;
    c.fill();
    c.restore();
    const [hh, ap] = String(st.tabLabel || '6:46 pm').split(' ');
    const hw = measure(c, hh, 20, 800);
    const aw = ap ? measure(c, ap, 14, 500) + 4 : 0;
    const sx = 480 - (hw + aw) / 2;
    text(c, hh, sx, 407, { size: 20, weight: 800, color: '#06210f', maxW: 96 });
    if (ap) text(c, ap, sx + hw + 4, 408, { size: 14, weight: 500, color: '#06210f' });

    /* header: indikator reaktif + label */
    indicator(c, 197, 397, 24, GREEN, st, { bw: 4.2, gap: 3.2 });
    text(c, clip2(st.header) || 'xsaai5dx music', 222, 398, { size: 19, weight: 800, color: GREEN, maxW: 152 });

    /* panel antrean */
    roundRectPath(c, 154, 465, 429, 120, 18);
    c.fillStyle = 'rgba(255,255,255,.035)';
    c.fill();
    c.lineWidth = 1.2;
    c.strokeStyle = 'rgba(255,255,255,.14)';
    c.stroke();
    drawArt(c, st.art, 169, 477, 96, 96, 18, { ph0: '#3a3a3c', ph1: '#232325' });
    const q = String(st.queue || '').split('|').map((v) => v.trim());
    const lines = [
      q[0] || clip2(st.album) || 'Antrean',
      q[1] || clip2(st.title) || 'Judul Lagu',
      q[2] || clip2(st.artist) || 'Nama Artis'
    ];
    marquee(c, lines[0], 285, 497, 272, t, { size: 16, weight: 500, color: 'rgba(255,255,255,.34)', fade: 12 });
    marquee(c, lines[1], 285, 525, 272, t, { size: 19, weight: 800, color: GREEN, fade: 12 });
    marquee(c, lines[2], 285, 553, 272, t, { size: 16, weight: 500, color: 'rgba(255,255,255,.34)', fade: 12 });

    if (st.tagOn && clip2(st.tag)) {
      pill(c, 591, 469, 21, clip2(st.tag), {
        align: 'right', iconName: null, size: 12, weight: 700, color: '#fff', fill: '#1d7a49', padX: 10, maxW: 70
      });
    }

    /* judul + artis */
    marquee(c, st.title || '', 368, 628, 380, t, { size: 23, weight: 800, align: 'center' });
    marquee(c, st.artist || '', 368, 661, 380, t, {
      size: 18, weight: 'italic 500', color: 'rgba(255,255,255,.55)', align: 'center'
    });

    /* progress */
    bar(c, 170, 565, 711, 4, st.p, {
      track: 'rgba(255,255,255,.22)', fill: GREEN, thumb: { r: 5.5, color: '#fff' }
    });
    text(c, `${fmt(st.time)} / ${fmt(st.duration)}`, 565, 733, {
      size: 14, weight: 600, color: 'rgba(255,255,255,.6)', align: 'right'
    });

    /* kontrol */
    drawIcon(c, 'skipPrev', 255, 790, 30, '#fff');
    c.beginPath();
    c.arc(368, 790, 28, 0, Math.PI * 2);
    c.fillStyle = GREEN;
    c.fill();
    drawIcon(c, st.playing ? 'pause' : 'play', 368 + (st.playing ? 0 : 1.5), 790, 26, '#06150b');
    drawIcon(c, 'skipNext', 481, 790, 30, '#fff');
  }
};

/* 8. Vertical iOS Glass + Star & Waveform */
export const t8 = {
  id: 8,
  name: 'Glass Star Wave',
  orient: 'portrait',
  box: { x: 83, y: 145, w: 570, h: 1020 },
  defaults: { device: 'AirPlay' },
  fields: ['title', 'artist', 'device', 'art', 'fav'],
  draw(c, st, k) {
    glassCard(c, this.box, 82, k);

    drawArt(c, st.art, 125, 187, 486, 486, 14, {
      ph0: '#2a2a2c', ph1: '#161617', border: { w: 1.5, c: 'rgba(255,255,255,.10)' }
    });

    marquee(c, st.title || '', 125, 730, 410, clockOf(st), { size: 26, weight: 700, color: '#f5f5f7' });
    marquee(c, st.artist || '', 125, 764, 410, clockOf(st), { size: 26, weight: 400, color: 'rgba(235,235,245,.62)' });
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
