import {
  bar, clockOf, drawArt, drawIcon, fmt, fmtDot, fmtRemain, indicator, marquee, measure, pill, roundRectPath, solidCard, text
} from '../draw.js';

/*
  Koordinat di setiap template memakai satuan piksel gambar referensi
  (box = posisi dan ukuran kartu pada gambar). Renderer menskalakan box ke kanvas.
*/

const playIcon = (st) => (st.playing ? 'pause' : 'play');

/* 1. Compact Horizontal (gaya Android) */
export const t1 = {
  id: 1,
  name: 'Compact Horizontal',
  orient: 'landscape',
  box: { x: 433, y: 148, w: 600, h: 532 },
  defaults: { device: 'Perangkat ini' },
  fields: ['title', 'artist', 'device', 'art'],
  draw(c, st, k) {
    solidCard(c, this.box, 54, k, '#363636', { shadow: 0.42, border: 'rgba(255,255,255,.06)' });

    drawArt(c, st.art, 463, 178, 177, 177, 40);

    marquee(c, String(st.title || '').toUpperCase(), 692, 212, 276, clockOf(st), { size: 28, weight: 700 });
    marquee(c, st.artist || '', 692, 253, 312, clockOf(st), { size: 19.5, weight: 500, color: '#b8b8b8' });
    indicator(c, 992, 212, 24, '#fff', st);

    drawIcon(c, 'skipPrev', 717, 312, 30, '#fff');
    drawIcon(c, playIcon(st), 826, 312, 46, '#fff');
    drawIcon(c, 'skipNext', 933, 312, 30, '#fff');

    bar(c, 463, 1005, 398, 3, st.p, {
      track: 'rgba(255,255,255,.28)', fill: '#fff', thumb: { r: 6.5, color: '#fff' }
    });
    text(c, fmtDot(st.time), 463, 433, { size: 19, color: '#d0d0d0' });
    text(c, fmtDot(st.duration), 1005, 433, { size: 19, color: '#d0d0d0', align: 'right' });

    /* volume berbentuk pil tebal */
    const vx = 463, vw = 542, vh = 51, vy = 472;
    c.save();
    roundRectPath(c, vx, vy, vw, vh, vh / 2);
    c.fillStyle = '#4c4c4c';
    c.fill();
    c.clip();
    c.fillStyle = '#fff';
    c.fillRect(vx, vy, Math.max(vh, vw * st.volume), vh);
    c.restore();
    drawIcon(c, 'speakerHigh', 492, vy + vh / 2, 22, vw * st.volume > 70 ? '#454545' : '#fff');

    /* tombol perangkat */
    c.save();
    roundRectPath(c, 463, 554, 542, 99, 49.5);
    c.fillStyle = '#4f80ea';
    c.fill();
    c.restore();
    drawIcon(c, 'smartphone', 514, 603, 40, '#fff');
    text(c, st.device || '', 590, 604, { size: 29, weight: 500, maxW: 390 });
  }
};

/* 2. Vertical Dark Player (gaya iPhone klasik) */
export const t2 = {
  id: 2,
  name: 'Vertical Classic',
  orient: 'portrait',
  box: { x: 57, y: 140, w: 560, h: 913 },
  defaults: { device: 'iPhone' },
  fields: ['title', 'artist', 'album', 'device', 'art', 'explicit', 'badge'],
  draw(c, st, k) {
    solidCard(c, this.box, 64, k, '#101212', { shadow: 0.4, border: 'rgba(255,255,255,.05)' });

    drawArt(c, st.art, 95, 179, 485, 485, 20);
    if (st.badge) {
      c.save();
      roundRectPath(c, 524, 614, 46, 40, 9);
      c.fillStyle = 'rgba(0,0,0,.55)';
      c.fill();
      c.restore();
      drawIcon(c, 'airplay', 547, 634, 24, 'rgba(255,255,255,.92)');
    }

    text(c, st.device || '', 95, 691, { size: 17, weight: 500, color: '#8c8c8e', maxW: 380 });
    const tmax = st.explicit ? 300 : 360;
    const tw = Math.min(measure(c, st.title || '', 24, 700), tmax);
    marquee(c, st.title || '', 95, 721, tmax, clockOf(st), { size: 24, weight: 700 });
    indicator(c, 548, 691, 20, 'rgba(255,255,255,.9)', st);
    if (st.explicit) {
      const bx = 95 + tw + 11;
      c.save();
      roundRectPath(c, bx, 711, 20, 20, 4);
      c.fillStyle = 'rgba(235,235,235,.92)';
      c.fill();
      c.restore();
      text(c, 'E', bx + 10, 721.5, { size: 14, weight: 800, color: '#111314', align: 'center' });
    }
    const sub = st.album ? `${st.artist || ''} \u2014 ${st.album}` : st.artist || '';
    marquee(c, sub, 95, 754, 400, clockOf(st), { size: 25, weight: 400, color: 'rgba(255,255,255,.9)' });
    drawIcon(c, 'airplay', 552, 727, 36, '#fff');

    bar(c, 95, 579, 804, 5, st.p, { track: '#4a4b4b', fill: '#fff' });
    text(c, fmt(st.time), 95, 830, { size: 17, weight: 500, color: '#8a8b8b' });
    text(c, fmtRemain(st.time, st.duration), 579, 830, { size: 17, weight: 500, color: '#8a8b8b', align: 'right' });

    drawIcon(c, 'rewind', 196, 892, 34, '#fff', 0.3);
    drawIcon(c, playIcon(st), 337, 892, 52, '#fff');
    drawIcon(c, 'forward', 478, 892, 34, '#fff', 0.3);

    drawIcon(c, 'speakerLow', 130, 981, 21, '#8b8c8c');
    bar(c, 167, 507, 981, 5, st.volume, {
      track: '#4a4b4b', fill: '#fff', thumb: { r: 20, color: '#fff', shadow: 12 }
    });
    drawIcon(c, 'speakerHigh', 545, 981, 21, '#8b8c8c');
  }
};

/* 3. Vertical Clean AirPods */
export const t3 = {
  id: 3,
  name: 'Vertical AirPods',
  orient: 'portrait',
  box: { x: 63, y: 169, w: 609, h: 979 },
  defaults: { device: 'airpods pro' },
  fields: ['title', 'artist', 'device', 'art'],
  draw(c, st, k) {
    solidCard(c, this.box, 74, k, '#0c0c0d', { shadow: 0.4, border: 'rgba(255,255,255,.05)' });

    drawArt(c, st.art, 103, 209, 529, 529, 17);

    text(c, st.device || '', 103, 775, { size: 20, weight: 500, color: '#8e8e93', maxW: 420 });
    marquee(c, st.title || '', 103, 806, 470, clockOf(st), { size: 29, weight: 600 });
    marquee(c, st.artist || '', 103, 841, 470, clockOf(st), { size: 30, weight: 400, color: '#8e8e93' });
    indicator(c, 608, 806, 26, '#8e8e93', st);

    text(c, fmt(st.time), 103, 895, { size: 20, weight: 500, color: '#8e8e93' });
    bar(c, 165, 558, 895, 12, st.p, { track: '#38383a', fill: '#b6b6bb' });
    text(c, fmtRemain(st.time, st.duration), 632, 895, { size: 20, weight: 500, color: '#8e8e93', align: 'right' });

    drawIcon(c, 'rewind', 253, 982, 34, '#fff');
    drawIcon(c, playIcon(st), 367, 982, 52, '#fff');
    drawIcon(c, 'forward', 482, 982, 34, '#fff');
    drawIcon(c, 'airpods', 594, 982, 38, '#8e8e93');

    drawIcon(c, 'speakerLow', 113, 1071, 21, '#8e8e93');
    bar(c, 146, 575, 1071, 13, st.volume, { track: '#38383a', fill: '#b0b0b6' });
    drawIcon(c, 'speakerHigh', 612, 1071, 21, '#8e8e93');
  }
};

/* 4. Landscape Split Card (gaya Blond) */
export const t4 = {
  id: 4,
  name: 'Landscape Split',
  orient: 'landscape',
  box: { x: 37, y: 44, w: 667, h: 326 },
  defaults: { device: 'iPhone' },
  fields: ['title', 'artist', 'device', 'art'],
  draw(c, st, k) {
    const b = this.box;
    c.save();
    c.shadowColor = 'rgba(0,0,0,.45)';
    c.shadowBlur = 50 * k;
    c.shadowOffsetY = 18 * k;
    const g = c.createLinearGradient(b.x, 0, b.x + b.w, 0);
    g.addColorStop(0, '#111111');
    g.addColorStop(0.45, '#1a1a1a');
    g.addColorStop(1, '#383838');
    roundRectPath(c, b.x, b.y, b.w, b.h, 64);
    c.fillStyle = g;
    c.fill();
    c.restore();
    c.save();
    roundRectPath(c, b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, 63.5);
    c.strokeStyle = 'rgba(255,255,255,.07)';
    c.lineWidth = 1;
    c.stroke();
    c.restore();

    /* bingkai putih + art */
    c.save();
    roundRectPath(c, 60, 69, 275, 275, 17);
    c.fillStyle = '#f3f3f3';
    c.fill();
    c.restore();
    drawArt(c, st.art, 65, 74, 265, 265, 12);

    marquee(c, st.title || '', 357, 77, 286, clockOf(st), { size: 16, weight: 600, fade: 12 });
    marquee(c, st.artist || '', 357, 95, 286, clockOf(st), { size: 16, weight: 500, color: '#79797c', fade: 12 });
    indicator(c, 663, 86, 18, '#c9c9cc', st);

    bar(c, 357, 675, 125, 6, st.p, { track: '#58585a', fill: '#ececec' });
    text(c, fmt(st.time), 357, 143, { size: 12.5, weight: 500, color: '#a2a2a5' });
    text(c, fmtRemain(st.time, st.duration), 675, 143, { size: 12.5, weight: 500, color: '#a2a2a5', align: 'right' });

    drawIcon(c, 'rewind', 452, 207, 25, '#fff');
    drawIcon(c, playIcon(st), 516, 207, 37, '#fff');
    drawIcon(c, 'forward', 579, 207, 25, '#fff');

    drawIcon(c, 'speakerLow', 362, 288, 13, '#8a8a8d');
    bar(c, 381, 643, 288, 6, st.volume, { track: '#58585a', fill: '#ececec' });
    drawIcon(c, 'speakerHigh', 664, 288, 13, '#8a8a8d');

    pill(c, 516.5, 328, 34, st.device || '', {
      size: 14, weight: 500, fill: 'rgba(255,255,255,.11)', iconH: 19, gap: 7, padX: 14, minW: 87, maxW: 150
    });
  }
};
