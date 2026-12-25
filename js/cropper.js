/*
  Cropper 1:1 interaktif. Kotak crop tetap, gambar yang digeser (drag) dan di-zoom (slider, scroll, pinch).
  openCropper(img, opts) -> Promise<HTMLCanvasElement | null>   (null = dibatalkan)
*/
export function isSquare(img, tol = 0.01) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  return Math.abs(w / h - 1) <= tol;
}

export function openCropper(img, { title = 'Potong foto 1:1', circle = false, maxOut = 1440 } = {}) {
  return new Promise((resolve) => {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const prevFocus = document.activeElement;

    const root = document.createElement('div');
    root.className = 'crop-modal';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', title);
    root.innerHTML = `
      <div class="crop-box">
        <h3 class="crop-title"></h3>
        <div class="crop-stage${circle ? ' circle' : ''}"><canvas></canvas><i class="crop-grid"></i></div>
        <label class="crop-zoom"><span>Zoom</span><input type="range" min="0" max="100" value="0" step="0.1" aria-label="Zoom"></label>
        <p class="crop-hint">Geser untuk memosisikan, cubit atau scroll untuk zoom.</p>
        <div class="crop-actions">
          <button type="button" class="btn ghost" data-act="cancel">Batal</button>
          <button type="button" class="btn primary" data-act="ok">Pakai</button>
        </div>
      </div>`;
    root.querySelector('.crop-title').textContent = title;
    document.body.appendChild(root);

    const stage = root.querySelector('.crop-stage');
    const cv = root.querySelector('canvas');
    const zoomEl = root.querySelector('input[type=range]');
    const cx = cv.getContext('2d');

    let size = 0;      /* sisi kotak dalam px CSS */
    let dpr = 1;
    let min = 1;       /* skala minimum: gambar menutup penuh kotak */
    let max = 1;
    let sc = 1;
    let tx = 0;        /* posisi pusat gambar relatif ke pusat kotak, px CSS */
    let ty = 0;

    function clamp() {
      const hw = (iw * sc) / 2;
      const hh = (ih * sc) / 2;
      const lx = Math.max(0, hw - size / 2);
      const ly = Math.max(0, hh - size / 2);
      tx = Math.min(lx, Math.max(-lx, tx));
      ty = Math.min(ly, Math.max(-ly, ty));
    }

    function draw() {
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, size, size);
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(img, size / 2 + tx - (iw * sc) / 2, size / 2 + ty - (ih * sc) / 2, iw * sc, ih * sc);
    }

    function layout() {
      const prevSize = size;
      size = Math.round(stage.clientWidth);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(size * dpr);
      cv.height = Math.round(size * dpr);
      min = Math.max(size / iw, size / ih);
      max = min * 6;
      if (!prevSize) sc = min;
      else { const f = size / prevSize; sc *= f; tx *= f; ty *= f; }
      sc = Math.min(max, Math.max(min, sc));
      clamp();
      syncSlider();
      draw();
    }

    const toSlider = () => (Math.log(sc / min) / Math.log(max / min)) * 100;
    const fromSlider = (v) => min * Math.pow(max / min, v / 100);
    function syncSlider() { zoomEl.value = String(toSlider()); }

    function zoomTo(next, ax = 0, ay = 0) {
      const ns = Math.min(max, Math.max(min, next));
      /* jaga titik (ax, ay) tetap di bawah jari / kursor */
      const f = ns / sc;
      tx = ax - (ax - tx) * f;
      ty = ay - (ay - ty) * f;
      sc = ns;
      clamp();
      syncSlider();
      draw();
    }

    zoomEl.addEventListener('input', () => zoomTo(fromSlider(+zoomEl.value)));

    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      zoomTo(sc * Math.exp(-e.deltaY * 0.0015), e.clientX - r.left - size / 2, e.clientY - r.top - size / 2);
    }, { passive: false });

    /* pointer: satu jari geser, dua jari cubit */
    const pts = new Map();
    let pinch = null;
    stage.addEventListener('pointerdown', (e) => {
      stage.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), sc };
      }
      stage.classList.add('drag');
    });
    stage.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pts.size >= 2 && pinch) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const r = stage.getBoundingClientRect();
        zoomTo(pinch.sc * (d / pinch.d), (a.x + b.x) / 2 - r.left - size / 2, (a.y + b.y) / 2 - r.top - size / 2);
      } else if (pts.size === 1) {
        tx += dx;
        ty += dy;
        clamp();
        draw();
      }
    });
    const up = (e) => {
      pts.delete(e.pointerId);
      pinch = null;
      if (!pts.size) stage.classList.remove('drag');
    };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);

    function result() {
      /* area sumber yang terlihat, dalam px gambar asli */
      const sw = size / sc;
      const sx = iw / 2 - tx / sc - sw / 2;
      const sy = ih / 2 - ty / sc - sw / 2;
      const out = Math.max(64, Math.min(maxOut, Math.round(sw)));
      const o = document.createElement('canvas');
      o.width = out;
      o.height = out;
      const ox = o.getContext('2d');
      ox.imageSmoothingQuality = 'high';
      ox.drawImage(img, sx, sy, sw, sw, 0, 0, out, out);
      return o;
    }

    function close(val) {
      window.removeEventListener('resize', layout);
      document.removeEventListener('keydown', onKey, true);
      root.remove();
      if (prevFocus && prevFocus.focus) prevFocus.focus();
      resolve(val);
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(null); }
      else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); close(result()); }
    }
    root.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'cancel' || e.target === root) close(null);
      else if (act === 'ok') close(result());
    });
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', layout);
    requestAnimationFrame(() => { layout(); root.querySelector('[data-act=ok]').focus(); });
  });
}

/* canvas hasil crop dijadikan Image supaya kompatibel dengan seluruh pipeline gambar */
export function canvasToImage(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) { reject(new Error('Gagal menyimpan hasil crop')); return; }
      const url = URL.createObjectURL(blob);
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('Gagal memuat hasil crop'));
      im.src = url;
    }, 'image/png');
  });
}
