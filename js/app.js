import { TEMPLATES, FIELD_LABELS } from './template/index.js';
import { renderFrame, outputSize, invalidateBackground, templateById } from './renderer.js';
import { Player } from './player.js';
import { iconSVG } from './icons.js';
import { fmt, fmtDot, anim } from './draw.js';
import { exportVideo, pickMime, maxSupportedLabel, offlineSupported } from './exporter.js';
import { openCropper, isSquare, canvasToImage } from './cropper.js';
import * as sb from './supabase.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const CFG = window.SITE_CONFIG;

/* ---------- maintenance ---------- */
if (CFG.maintenanceMode) {
  $('#mt-brand').textContent = CFG.brandName;
  $('#mt-title').textContent = CFG.maintenanceTitle;
  $('#mt-msg').textContent = CFG.maintenanceMessage;
  $('#maintenance').hidden = false;
  document.title = `${CFG.maintenanceTitle} | ${CFG.brandName}`;
} else {
  boot();
}

function boot() {
  $('#app').hidden = false;
  $('#brand-name').textContent = CFG.brandName;

  /* tautan sosial: lewati yang masih berisi placeholder */
  const names = { whatsapp: 'WhatsApp', whatsappChannel: 'Channel', tiktok: 'TikTok', instagram: 'Instagram' };
  const nav = $('#socials');
  Object.entries(CFG.socials || {}).forEach(([k, url]) => {
    if (!url || /x{4,}/i.test(url)) return;
    const a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = names[k] || k;
    nav.appendChild(a);
  });

  const player = new Player();

  const state = {
    tplId: 1,
    title: '', artist: '', album: '', device: '',
    deviceTouched: false,
    explicit: false, badge: false, fav: false,
    art: null, avatar: null, lyric: '', status: '', bgImage: null, bgMode: 'blur', bgColor: '#0b0b0c',
    blur: 18, pulseI: 0.4,
    tabLabel: '', header: '', queue: '', tag: 'New', tagOn: true,
    res: '1080p', fps: 30,
    audioName: ''
  };
  let dirty = true;
  const markDirty = () => { dirty = true; };

  const currentTpl = () => templateById(state.tplId);

  /* label jam otomatis (jam perangkat) bila kolom dikosongkan */
  const clockLabel = (short) => {
    const d = new Date();
    let h = d.getHours() % 12;
    if (h === 0) h = 12;
    const m = String(d.getMinutes()).padStart(2, '0');
    return short ? `${h}:${m}` : `${h}:${m} ${d.getHours() >= 12 ? 'pm' : 'am'}`;
  };

  /* state yang dikirim ke template */
  function viewState() {
    const tpl = currentTpl();
    return {
      tabLabel: state.tabLabel.trim() || clockLabel(state.tplId === 9),
      header: state.header, queue: state.queue, tag: state.tag, tagOn: state.tagOn,
      title: state.title || (player.hasAudio ? state.audioName : 'Judul Lagu'),
      artist: state.artist || 'Nama Artis',
      album: state.album,
      device: state.deviceTouched ? state.device : (state.device || tpl.defaults.device),
      explicit: state.explicit, badge: state.badge, fav: state.fav,
      art: state.art, avatar: state.avatar, lyric: state.lyric, status: state.status,
      bgImage: state.bgImage, bgMode: state.bgMode, bgColor: state.bgColor,
      volume: player.volume,
      hasAudio: player.hasAudio,
      time: player.time,
      p: player.progress,
      duration: player.duration,
      playing: player.playing,
      viz: player.viz,
      pulse: player.viz.pulse,
      pulseI: state.pulseI,
      blur: state.blur
    };
  }

  /* template 5 menampilkan "Not Playing" bila belum ada audio dan judul kosong */
  function frameState() {
    const s = viewState();
    /* jam animasi preview (marquee). Saat export, exporter menimpa dengan waktu audio. */
    s.clock = performance.now() / 1000;
    if (state.tplId === 5 && !player.hasAudio && !state.title) s.title = '';
    return s;
  }

  /* ---------- ikon DOM ---------- */
  $('#btn-back').innerHTML = iconSVG('rewind', { size: 18 });
  $('#btn-fwd').innerHTML = iconSVG('forward', { size: 18 });
  $('#ic-vol-low').innerHTML = iconSVG('speakerLow', { size: 14 });
  $('#ic-vol-high').innerHTML = iconSVG('speakerHigh', { size: 14 });
  const setPlayIcon = () => {
    const b = $('#btn-play');
    b.innerHTML = iconSVG(player.playing ? 'pause' : 'play', { size: 24 });
    b.setAttribute('aria-label', player.playing ? 'Jeda' : 'Putar');
  };
  setPlayIcon();

  /* ---------- preview canvas ---------- */
  const canvas = $('#preview');
  const vp = $('#viewport');
  const ctx = canvas.getContext('2d');

  function layoutCanvas() {
    const tpl = currentTpl();
    const ar = tpl.orient === 'portrait' ? 9 / 16 : 16 / 9;
    const cs = getComputedStyle(vp);
    const availW = vp.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const availH = vp.clientHeight;
    if (availW <= 0 || availH <= 0) return;
    let w = availW, h = w / ar;
    if (h > availH) { h = availH; w = h * ar; }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${Math.floor(w)}px`;
    canvas.style.height = `${Math.floor(h)}px`;
    canvas.width = Math.max(2, Math.round(w * dpr));
    canvas.height = Math.max(2, Math.round(h * dpr));
    markDirty();
  }
  new ResizeObserver(layoutCanvas).observe(vp);
  window.addEventListener('orientationchange', () => setTimeout(layoutCanvas, 200));

  let animating = false;
  let exporting = false;
  function loop(now) {
    if (exporting) { requestAnimationFrame(loop); return; }
    player.viz.update(now);
    if (dirty || player.playing || player.viz.settling || animating) {
      dirty = false;
      renderFrame(ctx, canvas.width, canvas.height, currentTpl(), frameState());
      /* judul panjang: tetap render agar marquee bergerak walau lagu dijeda */
      animating = anim.active;
      syncTransport();
    }
    requestAnimationFrame(loop);
  }

  /* ---------- transport ---------- */
  const seek = $('#seek');
  const vol = $('#volume');
  const setRangeFill = (el) => el.style.setProperty('--p', `${(el.value / el.max) * 100}%`);
  let seeking = false;

  function syncTransport() {
    if (!seeking) {
      seek.value = Math.round(player.progress * 1000);
      setRangeFill(seek);
    }
    $('#t-cur').textContent = fmt(seeking ? (seek.value / 1000) * player.duration : player.time);
    $('#t-dur').textContent = fmt(player.duration);
  }

  seek.addEventListener('input', () => {
    seeking = true;
    setRangeFill(seek);
    player.seekRatio(seek.value / 1000);
    markDirty();
  });
  seek.addEventListener('change', () => { seeking = false; });
  ['pointerup', 'pointercancel', 'blur'].forEach((e) => seek.addEventListener(e, () => { seeking = false; }));

  vol.addEventListener('input', () => {
    player.setVolume(vol.value / 100);
    setRangeFill(vol);
    markDirty();
  });
  setRangeFill(vol);

  $('#btn-play').addEventListener('click', async () => {
    if (!player.hasAudio) { openTab('audio'); return; }
    player.unlock();
    try { await player.toggle(); } catch (e) { showAudioErr(e.message); }
  });
  $('#btn-back').addEventListener('click', () => player.seek(player.time - 10));
  $('#btn-fwd').addEventListener('click', () => player.seek(player.time + 10));

  player.on(() => { setPlayIcon(); markDirty(); });

  /* ---------- tab (mobile) ---------- */
  function openTab(name) {
    $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
    $$('.sec').forEach((s) => s.classList.toggle('on', s.dataset.sec === name));
    if (matchMedia('(min-width:1024px)').matches) {
      const el = $(`.sec[data-sec="${name}"]`);
      el && el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (b) openTab(b.dataset.tab);
  });

  /* ---------- grid template ---------- */
  const grid = $('#tpl-grid');
  const thumbs = new Map();
  TEMPLATES.forEach((t) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tpl';
    btn.dataset.id = t.id;
    btn.innerHTML = `<div class="tpl-thumb"><canvas></canvas></div>` +
      `<div class="tpl-label"><b>${String(t.id).padStart(2, '0')}</b><span>${t.name}</span></div>`;
    btn.addEventListener('click', () => selectTemplate(t.id));
    grid.appendChild(btn);
    thumbs.set(t.id, btn.querySelector('canvas'));
  });

  function drawThumbs() {
    TEMPLATES.forEach((t) => {
      const c = thumbs.get(t.id);
      const portrait = t.orient === 'portrait';
      c.width = portrait ? 180 : 320;
      c.height = portrait ? 320 : 180;
      const x = c.getContext('2d');
      renderFrame(x, c.width, c.height, t, {
        title: state.title || 'Judul Lagu', artist: state.artist || 'Nama Artis', album: state.album,
        device: state.device || t.defaults.device, explicit: state.explicit, badge: state.badge, fav: state.fav,
        art: state.art, avatar: state.avatar, lyric: state.lyric, status: state.status,
        bgMode: state.bgMode, bgImage: state.bgImage, bgColor: state.bgColor,
        tabLabel: state.tabLabel.trim() || clockLabel(t.id === 9), header: state.header, queue: state.queue,
        tag: state.tag, tagOn: state.tagOn, clock: 0,
        volume: 0.6, hasAudio: true, time: 62, p: 0.28, duration: 225, playing: true, blur: state.blur, pulse: 0, pulseI: 0
      });
    });
  }

  function selectTemplate(id) {
    state.tplId = id;
    $$('.tpl').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.id === id)));
    const tpl = currentTpl();
    /* isi nama perangkat default template bila belum diubah pengguna */
    if (!state.deviceTouched) $('#f-device').placeholder = tpl.defaults.device || 'Nama perangkat';
    $$('[data-field]').forEach((el) => {
      el.classList.toggle('off', !tpl.fields.includes(el.dataset.field));
    });
    layoutCanvas();
    updateExportInfo();
  }

  /* ---------- field teks ---------- */
  const bind = (id, key, extra) => {
    $(id).addEventListener('input', (e) => {
      state[key] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (extra) extra();
      markDirty();
      scheduleThumbs();
    });
  };
  bind('#f-title', 'title');
  bind('#f-artist', 'artist');
  bind('#f-album', 'album');
  bind('#f-device', 'device', () => { state.deviceTouched = state.device.trim() !== ''; });
  bind('#f-explicit', 'explicit');
  bind('#f-badge', 'badge');
  bind('#f-fav', 'fav');
  bind('#f-tablabel', 'tabLabel');
  bind('#f-header', 'header');
  bind('#f-queue', 'queue');
  bind('#f-tag', 'tag');
  bind('#f-tagon', 'tagOn');
  bind('#f-lyric', 'lyric');
  bind('#f-status', 'status');

  let thumbTimer = 0;

  /* slider blur latar (0-40px) dan reaksi bass */
  const blurEl = $('#f-blur');
  const onBlur = () => {
    state.blur = +blurEl.value;
    $('#blur-val').textContent = `${state.blur}px`;
    setRangeFill(blurEl);
    markDirty();
    scheduleThumbs();
  };
  blurEl.addEventListener('input', onBlur);
  onBlur();

  const pulseEl = $('#f-pulse');
  const onPulse = () => {
    state.pulseI = +pulseEl.value / 100;
    $('#pulse-val').textContent = `${pulseEl.value}%`;
    setRangeFill(pulseEl);
    markDirty();
  };
  pulseEl.addEventListener('input', onPulse);
  pulseEl.value = Math.round(state.pulseI * 100);
  onPulse();

  function scheduleThumbs() {
    clearTimeout(thumbTimer);
    thumbTimer = setTimeout(drawThumbs, 120);
  }

  /* ---------- gambar ---------- */
  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Gambar tidak dapat dibaca')); };
      img.src = url;
    });
  }

  /* Foto bukan 1:1 dibuka di cropper; hasil crop (persegi) yang dipakai di preview, template, dan render */
  async function pickSquare(file, opts) {
    const img = await loadImage(file);
    if (isSquare(img)) return img;
    const canvas = await openCropper(img, opts);
    if (!canvas) return null;
    return canvasToImage(canvas);
  }

  $('#f-art').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const img = await pickSquare(f, { title: 'Potong foto album (1:1)' });
      if (!img) return;
      state.art = img;
      $('#art-name').textContent = f.name;
      $('#art-clear').hidden = false;
      invalidateBackground();
      markDirty();
      drawThumbs();
    } catch (err) { $('#art-name').textContent = err.message; }
  });
  $('#art-clear').addEventListener('click', () => {
    state.art = null;
    $('#art-name').textContent = 'Belum ada gambar';
    $('#art-clear').hidden = true;
    invalidateBackground(); markDirty(); drawThumbs();
  });

  $('#f-avatar').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const img = await pickSquare(f, { title: 'Potong foto profil (1:1)', circle: true, maxOut: 720 });
      if (!img) return;
      state.avatar = img;
      $('#avatar-name').textContent = f.name;
      $('#avatar-clear').hidden = false;
      markDirty(); drawThumbs();
    } catch (err) { $('#avatar-name').textContent = err.message; }
  });
  $('#avatar-clear').addEventListener('click', () => {
    state.avatar = null;
    $('#avatar-name').textContent = 'Belum ada foto';
    $('#avatar-clear').hidden = true;
    markDirty(); drawThumbs();
  });

  $('#f-bg').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      state.bgImage = await loadImage(f);
      $('#bg-name').textContent = f.name;
      invalidateBackground(); markDirty(); drawThumbs();
    } catch (err) { $('#bg-name').textContent = err.message; }
    e.target.value = '';
  });

  $('#bg-mode').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v]');
    if (!b) return;
    state.bgMode = b.dataset.v;
    $$('#bg-mode button').forEach((x) => x.classList.toggle('on', x === b));
    $('#bg-image-row').hidden = state.bgMode !== 'image';
    $('#bg-solid-row').hidden = state.bgMode !== 'solid';
    $('#blur-field').hidden = state.bgMode === 'solid';
    invalidateBackground(); markDirty(); drawThumbs();
  });
  $('#f-bgcolor').addEventListener('input', (e) => {
    state.bgColor = e.target.value;
    $('#bgcolor-val').textContent = e.target.value;
    markDirty();
  });

  /* ---------- audio ---------- */
  const errEl = $('#audio-err');
  const showAudioErr = (m) => { errEl.textContent = m; errEl.hidden = !m; };

  const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);
  const fmtLong = (s) => fmt(s);

  async function handleAudio(file) {
    showAudioErr('');
    if (!file) return;
    if (!/^audio\//.test(file.type) && !/\.(mp3|wav|m4a|flac|ogg|aac|opus|weba|webm)$/i.test(file.name)) {
      return showAudioErr('File bukan audio yang didukung');
    }
    $('#drop-title').textContent = 'Memuat audio';
    try {
      const dur = await player.load(file);
      if (!(dur > 0)) throw new Error('Durasi audio tidak terbaca');
      state.audioName = file.name.replace(/\.[^.]+$/, '');
      $('#drop-title').textContent = 'Ganti file musik';
      $('#audio-meta').hidden = false;
      $('#m-name').textContent = file.name;
      $('#m-dur').textContent = fmtLong(dur);
      $('#m-size').textContent = fmtSize(file.size);
      seek.disabled = false;
      $('#btn-export').disabled = false;
      updateExportInfo();
      markDirty();
    } catch (e) {
      $('#drop-title').textContent = 'Pilih file musik';
      showAudioErr(e.message || 'Gagal memuat audio');
    }
  }
  $('#f-audio').addEventListener('change', (e) => { handleAudio(e.target.files[0]); e.target.value = ''; });
  const drop = $('#drop');
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => handleAudio(e.dataTransfer.files[0]));

  /* ---------- export ---------- */
  const segBind = (id, key, cast) => {
    $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button[data-v]');
      if (!b || b.disabled) return;
      state[key] = cast ? cast(b.dataset.v) : b.dataset.v;
      $$(`${id} button`).forEach((x) => x.classList.toggle('on', x === b));
      updateExportInfo();
    });
  };
  segBind('#res-seg', 'res');
  segBind('#fps-seg', 'fps', Number);

  const mimeInfo = pickMime();
  const maxLabel = maxSupportedLabel();
  const order = ['720p', '1080p', '2k', '4k'];
  $$('#res-seg button').forEach((b) => {
    if (order.indexOf(b.dataset.v) > order.indexOf(maxLabel)) b.disabled = true;
  });
  $('#res-hint').textContent = order.indexOf(maxLabel) < 3
    ? 'Resolusi di atas kemampuan perangkat ini dinonaktifkan.' : '';

  function updateExportInfo() {
    const tpl = currentTpl();
    const { w, h } = outputSize(tpl, state.res);
    const rows = [
      ['Ukuran', `${w} x ${h} (${tpl.orient === 'portrait' ? '9:16' : '16:9'})`],
      ['Format', offlineSupported() ? 'MP4 (H.264) atau WebM, render offline' : (mimeInfo ? `${mimeInfo.ext.toUpperCase()} (mode real-time)` : 'Tidak didukung')],
      ['Durasi lagu', player.hasAudio ? fmt(player.duration) : '-']
    ];
    $('#exp-info').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  }

  let abort = null;
  let blobUrl = null;
  let countdown = 0;
  const exportErr = $('#export-err2');
  const showExportErr = (m) => { exportErr.textContent = m; exportErr.hidden = !m; };
  const exportNote = $('#export-note');
  const showExportNote = (m, append = false) => {
    exportNote.textContent = append && exportNote.textContent ? `${exportNote.textContent}\n${m}` : m;
    exportNote.hidden = !exportNote.textContent;
  };

  const safeName = (s) => (s || 'video').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'video';

  $('#btn-export').addEventListener('click', async () => {
    showExportErr('');
    showExportNote('');
    if (!offlineSupported() && !mimeInfo) return showExportErr('Browser ini tidak mendukung pembuatan video. Gunakan Chrome, Edge, atau Safari terbaru.');
    if (!player.hasAudio) return openTab('audio');

    clearInterval(countdown);
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    $('#result').hidden = true;
    $('#cloud').hidden = true;
    abort = new AbortController();
    setExporting(true);
    $('#progress-hint').textContent = offlineSupported()
      ? 'Render berjalan di balik layar, frame demi frame, jadi tidak perlu menonton preview. Tab boleh dipindah, tetapi jangan ditutup.'
      : 'Browser ini belum mendukung render offline. Video direkam real-time selama durasi lagu, biarkan tab ini tetap terbuka dan di layar depan.';

    try {
      const res = await exportVideo({
        player, tpl: currentTpl(), getState: frameState, res: state.res, fps: state.fps,
        signal: abort.signal,
        onNotice: (m) => { showExportNote(m); if (/mode cadangan/i.test(m)) $('#progress-hint').textContent = 'Mode cadangan: video direkam real-time selama durasi lagu. Biarkan tab ini tetap terbuka dan di layar depan.'; },
        onStatus: (m) => { $('#progress-label').textContent = m.replace(/\u2026$/, ''); },
        onFrame: drawProgressPreview,
        onProgress: (p, info) => {
          /* tampilkan 1%..100% */
          const pct = Math.max(1, Math.min(100, Math.round(p * 100)));
          $('#progress-fill').style.width = `${pct}%`;
          $('#progress-pct').textContent = `${pct}%`;
          $('#progress-track').setAttribute('aria-valuenow', String(pct));
          if (info && info.phase === 'render') {
            $('#progress-label').textContent = `Merender frame ${info.frame} / ${info.total}`;
            $('#progress-detail').textContent = `${info.rate.toFixed(0)} frame/detik, sisa sekitar ${fmt(info.eta)}`;
          } else if (info && info.phase === 'finalize') {
            $('#progress-label').textContent = 'Menyelesaikan file video';
            $('#progress-detail').textContent = 'Menutup audio dan menulis file';
          } else if (!info) {
            $('#progress-label').textContent = `Merekam ${fmt(player.time)} / ${fmt(player.duration)}`;
          }
        }
      });
      if (res.mode === 'offline') {
        showExportNote(`Selesai: ${res.w}x${res.h}, ${res.fps} FPS, ${res.frames} frame (${res.codec} + ${res.audioCodec}).`, true);
      }
      if (!res.audioOk) {
        showExportNote('Peringatan: audio tidak terdeteksi di hasil render. Coba render lagi dengan tab ini tetap terbuka di layar depan, atau gunakan Chrome versi terbaru.');
      }
      blobUrl = URL.createObjectURL(res.blob);
      $('#result-video').src = blobUrl;
      const dl = $('#btn-download');
      dl.href = blobUrl;
      dl.download = `${safeName(CFG.brandName)}-${safeName(frameState().title)}.${res.ext}`;
      $('#result').hidden = false;
      $('#progress').hidden = true;

      if (sb.isConfigured()) await uploadToCloud(res);
    } catch (e) {
      if (e.name !== 'AbortError') showExportErr(e.message || 'Export gagal');
      $('#progress').hidden = true;
    } finally {
      setExporting(false);
      player.setMonitor(1);
      markDirty();
    }
  });

  $('#btn-cancel').addEventListener('click', () => abort && abort.abort());

  function setExporting(on) {
    $('#btn-export').hidden = on;
    $('#btn-cancel').hidden = !on;
    $('#progress').hidden = !on;
    exporting = on;
    if (on) {
      player.pause();
      $('#progress-fill').style.width = '1%';
      $('#progress-pct').textContent = '1%';
      $('#progress-label').textContent = 'Menyiapkan';
      $('#progress-detail').textContent = '';
      const pv = $('#progress-preview');
      pv.getContext('2d').clearRect(0, 0, pv.width, pv.height);
    }
    $$('.tpl, #res-seg button, #fps-seg button').forEach((el) => { el.disabled = on || (el.closest('#res-seg') && order.indexOf(el.dataset.v) > order.indexOf(maxLabel)); });
    $('#btn-play').disabled = on;
    seek.disabled = on || !player.hasAudio;
  }

  /* thumbnail kecil hasil frame terbaru; digambar sesekali, murah */
  function drawProgressPreview(src) {
    const pv = $('#progress-preview');
    const ar = src.width / src.height;
    pv.width = ar < 1 ? 90 : 160;
    pv.height = ar < 1 ? 160 : 90;
    pv.getContext('2d').drawImage(src, 0, 0, pv.width, pv.height);
  }

  async function uploadToCloud(res) {
    const cloud = $('#cloud');
    const note = $('#cloud-note');
    cloud.hidden = false;
    $('#cloud-url').value = '';
    $('#cloud-timer').textContent = '';
    if (res.blob.size > sb.maxUploadBytes()) {
      note.textContent = `File ${fmtSize(res.blob.size)} melebihi batas upload ${CFG.supabase.maxUploadMB} MB, jadi tidak diunggah. Gunakan tombol Unduh.`;
      return;
    }
    try {
      note.textContent = 'Mengunggah ke penyimpanan sementara';
      const up = await sb.uploadVideo(res.blob, res.ext, (m) => { note.textContent = m; });
      $('#cloud-url').value = up.signedUrl || '';
      note.textContent = `Video di server akan terhapus otomatis ${CFG.supabase.autoDeleteMinutes} menit setelah diunggah. Unduh file sebelum waktu habis.`;
      const tick = () => {
        const left = Math.max(0, Math.round((up.expiresAt - Date.now()) / 1000));
        $('#cloud-timer').textContent = left > 0 ? `${fmt(left)} tersisa` : 'Sudah dihapus';
        if (left <= 0) { clearInterval(countdown); $('#cloud-url').value = ''; }
      };
      tick();
      countdown = setInterval(tick, 1000);
    } catch (e) {
      note.textContent = `Upload ke server gagal: ${e.message}. Video tetap bisa diunduh.`;
    }
  }

  $('#cloud-copy').addEventListener('click', async () => {
    const v = $('#cloud-url').value;
    if (!v) return;
    try { await navigator.clipboard.writeText(v); $('#cloud-copy').textContent = 'Tersalin'; }
    catch { $('#cloud-url').select(); }
    setTimeout(() => { $('#cloud-copy').textContent = 'Salin'; }, 1400);
  });

  /* ---------- start ---------- */
  selectTemplate(1);
  updateExportInfo();
  drawThumbs();
  layoutCanvas();
  requestAnimationFrame(loop);
  sb.cleanupExpired();

  /* spasi = play/pause, kecuali saat mengetik */
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || /INPUT|TEXTAREA|BUTTON/.test(document.activeElement.tagName)) return;
    e.preventDefault();
    $('#btn-play').click();
  });

  /* debug opsional */
  window.__xs = { state, player, TEMPLATES };
}
