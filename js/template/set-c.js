import {
  bar, clockOf, drawArt, drawIcon, glassPanel, glow, indicator, marquee, measure, pill, roundRectPath,
  scrollWave, text
} from '../draw.js';

const playIcon = (st) => (st.playing ? 'pause' : 'play');
const pulseOf = (st) => (st.pulse || 0) * (st.pulseI || 0);

/* 9. CarPlay Dark (landscape, panel ikon di kiri) */
export const t9 = {
  id: 9,
  name: 'CarPlay Dark',
  orient: 'landscape',
  box: { x: 0, y: 0, w: 735, h: 441 },
  defaults: { device: '' },
  fields: ['title', 'artist', 'album', 'art', 'explicit', 'tabLabel', 'fav'],
  draw(c, st, k) {
    const b = this.box;
    const r = 34;

    /* badan kartu abu gelap */
    c.save();
    c.shadowColor = 'rgba(0,0,0,.5)';
    c.shadowBlur = 50 * k;
    c.shadowOffsetY = 18 * k;
    const g = c.createLinearGradient(0, b.y, 0, b.y + b.h);
    g.addColorStop(0, '#5b5c5e');
    g.addColorStop(1, '#3b3c3e');
    roundRectPath(c, b.x, b.y, b.w, b.h, r);
    c.fillStyle = g;
    c.fill();
    c.restore();

    c.save();
    roundRectPath(c, b.x, b.y, b.w, b.h, r);
    c.clip();

    /* panel kiri */
    c.fillStyle = 'rgba(0,0,0,.22)';
    c.fillRect(0, 0, 85, b.h);
    c.fillStyle = 'rgba(255,255,255,.06)';
    c.fillRect(85, 0, 1, b.h);

    text(c, st.tabLabel || '3:00', 42, 28, { size: 20, weight: 700, align: 'center', maxW: 76 });
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(32 + i * 10, 62, 2.6, 0, Math.PI * 2);
      c.fillStyle = i === 0 ? '#fff' : 'rgba(255,255,255,.35)';
      c.fill();
    }

    const tiles = [
      { y: 110, fill: '#3f9460', icon: 'navArrow', ih: 28 },
      { y: 176, fill: '#e2475f', icon: 'note', ih: 28, active: true },
      { y: 242, fill: '#3cc065', icon: 'phone', ih: 28, dot: true }
    ];
    tiles.forEach((t) => {
      if (t.active) {
        roundRectPath(c, 7, t.y - 6, 71, 67, 17);
        c.fillStyle = 'rgba(255,255,255,.14)';
        c.fill();
      }
      roundRectPath(c, 15, t.y, 55, 55, 14);
      c.fillStyle = t.fill;
      c.fill();
      drawIcon(c, t.icon, 42.5, t.y + 27.5, t.ih, '#fff');
      if (t.dot) {
        c.beginPath();
        c.arc(66, t.y + 3, 7.5, 0, Math.PI * 2);
        c.fillStyle = '#ff453a';
        c.fill();
      }
    });
    drawIcon(c, 'gridList', 42, 395, 22, 'rgba(255,255,255,.9)');

    /* header */
    c.beginPath();
    c.arc(130, 40, 18, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,.18)';
    c.fill();
    drawIcon(c, 'chevronLeft', 128, 40, 14, '#fff');
    indicator(c, 355, 40, 24, 'rgba(255,255,255,.92)', st, { bw: 4, gap: 3.4 });
    drawIcon(c, 'personAirplay', 565, 40, 28, '#fff');
    drawIcon(c, 'listLines', 668, 40, 20, '#fff');

    /* judul + badge E */
    const tmax = st.explicit ? 258 : 296;
    const tw = Math.min(measure(c, st.title || '', 26, 700), tmax);
    marquee(c, st.title || '', 184, 104, tmax, clockOf(st), { size: 26, weight: 700 });
    if (st.explicit) {
      const bx = 184 + tw + 10;
      roundRectPath(c, bx, 94, 20, 20, 4.5);
      c.fillStyle = 'rgba(255,255,255,.88)';
      c.fill();
      text(c, 'E', bx + 10, 104.5, { size: 14, weight: 800, color: '#3c3d3f', align: 'center' });
    }
    marquee(c, st.artist || '', 184, 139, 296, clockOf(st), { size: 21, weight: 600, color: 'rgba(255,255,255,.94)' });
    marquee(c, st.album || '', 184, 169, 296, clockOf(st), { size: 21, weight: 500, color: 'rgba(255,255,255,.5)' });

    /* cover */
    drawArt(c, st.art, 504, 99, 209, 209, 12, {
      ph0: '#6d6d70', ph1: '#3f3f42', border: { w: 1, c: 'rgba(255,255,255,.14)' }
    });

    /* kontrol */
    drawIcon(c, 'rewind', 160, 270, 40, '#fff');
    drawIcon(c, playIcon(st), 293, 270, 52, '#fff');
    drawIcon(c, 'forward', 428, 270, 40, '#fff');

    /* progress + waktu */
    const f = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
    text(c, f(st.time || 0), 146, 337, { size: 17, weight: 600, color: 'rgba(255,255,255,.7)', align: 'right' });
    bar(c, 161, 647, 337, 12, st.p, { track: 'rgba(255,255,255,.26)', fill: '#d4d4d6' });
    text(c, '\u2212' + f(Math.max(0, (st.duration || 0) - (st.time || 0))), 712, 337, {
      size: 17, weight: 600, color: 'rgba(255,255,255,.7)', align: 'right'
    });

    /* baris bawah */
    drawIcon(c, 'shuffle', 224, 395, 22, 'rgba(255,255,255,.92)');
    drawIcon(c, 'repeat', 317, 395, 22, 'rgba(255,255,255,.92)');
    roundRectPath(c, 372, 372, 74, 46, 12);
    c.fillStyle = '#8b8c8e';
    c.fill();
    drawIcon(c, 'infinity', 409, 395, 15, '#fff');
    drawIcon(c, st.fav ? 'starFill' : 'star', 500, 395, 28, 'rgba(255,255,255,.92)');
    drawIcon(c, 'ellipsis', 593, 395, 16, 'rgba(255,255,255,.92)');

    c.restore();

    c.save();
    roundRectPath(c, b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, r - 0.5);
    c.lineWidth = 1;
    c.strokeStyle = 'rgba(255,255,255,.09)';
    c.stroke();
    c.restore();
  }
};

/* 10. Glass Waveform (cover besar kiri, waveform bergulir di kotak gelap) */
export const t10 = {
  id: 10,
  name: 'Glass Waveform',
  orient: 'landscape',
  box: { x: 347, y: 124, w: 1156, h: 578 },
  defaults: { device: '' },
  fields: ['title', 'artist', 'art', 'tag', 'tagOn'],
  draw(c, st, k) {
    const b = this.box;
    glassPanel(c, st, k, b, 88, { pulse: pulseOf(st), lw: 3.2 });

    drawArt(c, st.art, 396, 187, 454, 454, 38, {
      ph0: '#6d6d70', ph1: '#3f3f42', border: { w: 1.5, c: 'rgba(255,255,255,.22)' }
    });

    /* judul + tag */
    let tmax = 570;
    if (st.tagOn && st.tag) {
      const label = String(st.tag).toUpperCase();
      const tw = Math.min(measure(c, label, 22, 700), 170);
      const w = tw + 38;
      const x = 1482 - w;
      roundRectPath(c, x, 188, w, 44, 22);
      c.fillStyle = 'rgba(255,255,255,.2)';
      c.fill();
      c.lineWidth = 1.6;
      c.strokeStyle = 'rgba(255,255,255,.5)';
      c.stroke();
      text(c, label, x + w / 2, 210.5, { size: 22, weight: 700, align: 'center', maxW: 170 });
      tmax = x - 24 - 912;
    }
    glow(c, 'rgba(255,255,255,.35)', 14, () => {
      marquee(c, String(st.title || '').toUpperCase(), 912, 210, tmax, clockOf(st), { size: 38, weight: 800 });
    });
    marquee(c, st.artist || '', 912, 252, 570, clockOf(st), {
      size: 26, weight: 500, color: 'rgba(255,255,255,.72)'
    });

    /* kotak waveform */
    roundRectPath(c, 880, 280, 602, 176, 44);
    c.fillStyle = 'rgba(0,0,0,.34)';
    c.fill();
    c.lineWidth = 1.4;
    c.strokeStyle = 'rgba(255,255,255,.12)';
    c.stroke();
    scrollWave(c, 914, 298, 534, 140, st, { n: 48, bw: 7.5, color: 'rgba(255,255,255,.96)' });

    /* progress */
    bar(c, 896, 1476, 492, 12, st.p, { track: 'rgba(255,255,255,.28)', fill: 'rgba(255,255,255,.96)' });

    /* kontrol */
    glow(c, 'rgba(255,255,255,.4)', 16, () => {
      drawIcon(c, 'rewind', 978, 566, 46, '#fff');
      drawIcon(c, playIcon(st), 1172, 566, 64, '#fff');
      drawIcon(c, 'forward', 1366, 566, 46, '#fff');
    });

    /* volume */
    drawIcon(c, 'speakerLow', 910, 653, 28, 'rgba(255,255,255,.75)');
    bar(c, 945, 1393, 653, 11, st.volume, { track: 'rgba(255,255,255,.28)', fill: 'rgba(255,255,255,.95)' });
    drawIcon(c, 'speakerHigh', 1436, 653, 28, 'rgba(255,255,255,.75)');
  }
};

/* 11. Glass Wide (cover besar kiri, info + indikator di kanan atas, pil AirPlay) */
export const t11 = {
  id: 11,
  name: 'Glass Wide',
  orient: 'landscape',
  box: { x: 197, y: 36, w: 1398, h: 754 },
  defaults: { device: 'iPhone' },
  fields: ['title', 'artist', 'device', 'art'],
  draw(c, st, k) {
    const b = this.box;
    glassPanel(c, st, k, b, 92, {
      pulse: pulseOf(st),
      tint: ['rgba(70,70,74,.55)', 'rgba(38,38,41,.52)', 'rgba(58,58,62,.56)'],
      border: 0.75, rim: 0.05, lw: 2.8
    });

    drawArt(c, st.art, 243, 83, 662, 662, 52, {
      ph0: '#6d6d70', ph1: '#3f3f42', border: { w: 1.5, c: 'rgba(255,255,255,.16)' }
    });

    marquee(c, st.title || '', 962, 143, 520, clockOf(st), { size: 51, weight: 700 });
    marquee(c, st.artist || '', 962, 223, 520, clockOf(st), {
      size: 43, weight: 600, color: 'rgba(255,255,255,.6)'
    });
    indicator(c, 1522, 232, 46, 'rgba(255,255,255,.92)', st, { bw: 7, gap: 5.5 });

    /* progress + waktu */
    const f = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
    bar(c, 960, 1548, 352, 14, st.p, { track: 'rgba(255,255,255,.26)', fill: 'rgba(255,255,255,.95)' });
    text(c, f(st.time || 0), 960, 398, { size: 31, weight: 500, color: 'rgba(255,255,255,.58)' });
    text(c, '\u2212' + f(Math.max(0, (st.duration || 0) - (st.time || 0))), 1548, 398, {
      size: 31, weight: 500, color: 'rgba(255,255,255,.58)', align: 'right'
    });

    /* kontrol */
    drawIcon(c, 'rewind', 1100, 497, 58, '#fff');
    drawIcon(c, playIcon(st), 1253, 497, 82, '#fff');
    drawIcon(c, 'forward', 1410, 497, 58, '#fff');

    /* volume */
    drawIcon(c, 'speakerLow', 971, 603, 34, 'rgba(255,255,255,.62)');
    bar(c, 1025, 1493, 603, 15, st.volume, { track: 'rgba(255,255,255,.26)', fill: 'rgba(255,255,255,.95)' });
    drawIcon(c, 'speakerHigh', 1535, 603, 34, 'rgba(255,255,255,.62)');

    pill(c, 1254, 709, 80, st.device || '', {
      glass: true, size: 34, weight: 500, color: '#fff', iconH: 44, gap: 12, padX: 28, minW: 258, maxW: 220
    });
  }
};
