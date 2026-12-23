import { renderFrame, outputSize } from './renderer.js';

const BITRATE = { 720: 5e6, 1080: 9e6, 1440: 16e6, 2160: 32e6 };

export function pickMime() {
  const list = [
    'video/mp4;codecs=avc1.640028,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm'
  ];
  for (const m of list) {
    if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) {
      return { mime: m, ext: m.startsWith('video/mp4') ? 'mp4' : 'webm' };
    }
  }
  return null;
}

/* Cek kemampuan perangkat untuk resolusi tinggi */
export function maxSupportedLabel() {
  const mem = navigator.deviceMemory || 4;
  const cores = navigator.hardwareConcurrency || 4;
  if (mem >= 8 && cores >= 8) return '4k';
  if (mem >= 4 && cores >= 6) return '2k';
  return '1080p';
}

/*
  Timer yang tidak diperlambat saat tab di background: Worker mengirim detak tiap ~16 ms.
  Bila Worker tidak tersedia, jatuh ke rAF + setInterval.
*/
function makeTicker(cb) {
  let worker = null;
  let url = '';
  let raf = 0;
  let iv = 0;
  try {
    const src = 'let t=0;onmessage=(e)=>{clearInterval(t);if(e.data>0)t=setInterval(()=>postMessage(0),e.data)}';
    url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    worker = new Worker(url);
    worker.onmessage = () => cb(performance.now());
    worker.postMessage(16);
  } catch {
    worker = null;
    const rafLoop = (t) => { cb(t); raf = requestAnimationFrame(rafLoop); };
    raf = requestAnimationFrame(rafLoop);
    iv = setInterval(() => { if (document.hidden) cb(performance.now()); }, 100);
  }
  return () => {
    if (worker) { worker.postMessage(0); worker.terminate(); }
    if (url) URL.revokeObjectURL(url);
    if (raf) cancelAnimationFrame(raf);
    if (iv) clearInterval(iv);
  };
}

/* Pengukur sinyal pada trek yang benar-benar direkam: membuktikan ada audio yang mengalir ke MediaRecorder */
function makeProbe(ctx, track) {
  if (!ctx || !track) return { peak: () => 0, stop() {} };
  try {
    const src = ctx.createMediaStreamSource(new MediaStream([track]));
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    const mute = ctx.createGain();
    mute.gain.value = 0;
    src.connect(an);
    an.connect(mute);
    mute.connect(ctx.destination);
    const buf = new Float32Array(an.fftSize);
    let peak = 0;
    return {
      sample() {
        an.getFloatTimeDomainData(buf);
        for (let i = 0; i < buf.length; i++) { const v = Math.abs(buf[i]); if (v > peak) peak = v; }
      },
      peak: () => peak,
      stop() { try { src.disconnect(); an.disconnect(); mute.disconnect(); } catch { /* sudah lepas */ } }
    };
  } catch {
    return { sample() {}, peak: () => 0, stop() {}, failed: true };
  }
}

/* Header container harus memuat deklarasi trek audio (Opus/Vorbis di WebM, mp4a/Opus di MP4) */
async function containerHasAudio(blob) {
  try {
    const head = new Uint8Array(await blob.slice(0, 262144).arrayBuffer());
    let txt = '';
    for (let i = 0; i < head.length; i += 8192) txt += String.fromCharCode.apply(null, head.subarray(i, i + 8192));
    return /A_OPUS|A_VORBIS|mp4a|Opus|soun/.test(txt);
  } catch {
    return true;
  }
}

async function acquireWakeLock() {
  try {
    if (navigator.wakeLock) return await navigator.wakeLock.request('screen');
  } catch { /* tidak wajib */ }
  return null;
}

/*
  Satu percobaan perekaman penuh. mode: 'graph' (Web Audio) atau 'element' (captureStream elemen audio).
  Mengembalikan { blob, audioTrack, peak }.
*/
async function recordOnce(o, mode, fmt) {
  const { player, tpl, getState, fps, onProgress, signal, onNotice } = o;
  const { w, h } = outputSize(tpl, o.res);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });

  player.pause();
  player.seek(0);
  player.audio.currentTime = 0;
  /* senyap di speaker selama export; trek rekam tidak terpengaruh */
  player.setMonitor(0);

  const audioTracks = player.recordTracks(mode);
  const vStream = canvas.captureStream(fps);
  const vTrack = vStream.getVideoTracks()[0];
  const stream = new MediaStream([...vStream.getVideoTracks(), ...audioTracks]);
  const probe = makeProbe(player.ctx, audioTracks[0]);

  const rec = new MediaRecorder(stream, {
    mimeType: fmt.mime,
    videoBitsPerSecond: BITRATE[Math.min(h, w)] || 9e6,
    audioBitsPerSecond: 192000
  });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const finished = new Promise((resolve, reject) => {
    rec.onstop = () => resolve(new Blob(chunks, { type: fmt.mime.split(';')[0] }));
    rec.onerror = (e) => reject(e.error || new Error('Perekaman gagal'));
  });

  const frameMs = 1000 / fps;
  let last = -1e9;
  let stopped = false;
  let stopTicker = () => {};
  let hiddenNoticed = false;

  const wake = await acquireWakeLock();
  const onVis = () => {
    if (document.hidden && !hiddenNoticed && onNotice) {
      hiddenNoticed = true;
      onNotice('Tab berpindah ke background. Perekaman tetap berjalan, tetapi sebaiknya biarkan tab ini terbuka di layar depan sampai selesai.');
    }
    if (!document.hidden && player.ctx && player.ctx.state !== 'running') player.ctx.resume().catch(() => {});
  };
  document.addEventListener('visibilitychange', onVis);
  if (document.hidden) onVis();

  const cleanup = () => {
    stopTicker();
    probe.stop();
    document.removeEventListener('visibilitychange', onVis);
    if (wake && wake.release) wake.release().catch(() => {});
    player.setMonitor(1);
  };

  const stopAll = () => {
    if (stopped) return;
    stopped = true;
    stopTicker();
    player.pause();
    if (rec.state !== 'inactive') rec.stop();
  };

  const clock0 = () => ({ ...getState(), clock: player.time });
  const frame = (extra) => {
    renderFrame(ctx, w, h, tpl, { ...clock0(), ...extra });
    if (vTrack && vTrack.requestFrame) vTrack.requestFrame();
  };

  const tick = (now) => {
    if (stopped) return;
    if (signal && signal.aborted) return stopAll();
    /* AudioContext bisa disuspend OS (layar kunci, tab di background): bangunkan lagi */
    if (player.ctx && player.ctx.state !== 'running') player.ctx.resume().catch(() => {});
    if (player.audio.paused && !player.audio.ended && player.time < player.duration - 0.2) {
      player.audio.play().catch(() => {});
    }
    /* analyser yang sama dengan preview */
    player.viz.update(now);
    probe.sample && probe.sample();
    if (now - last >= frameMs - 2) {
      last = now;
      frame({ time: player.time, p: player.progress, duration: player.duration, playing: true });
      onProgress && onProgress(Math.min(1, player.time / player.duration));
    }
    if (player.audio.ended || player.time >= player.duration - 0.03) {
      frame({ time: player.duration, p: 1, duration: player.duration, playing: false });
      stopped = true;
      stopTicker();
      setTimeout(() => { stopped = false; stopAll(); }, 250);
    }
  };

  try {
    frame({ time: 0, p: 0, duration: player.duration, playing: true });
    rec.start(1000);
    await player.play();
    stopTicker = makeTicker(tick);
    const blob = await finished;
    if (signal && signal.aborted) throw new DOMException('Dibatalkan', 'AbortError');
    return { blob, trackCount: audioTracks.length, peak: probe.peak(), probeFailed: !!probe.failed, w, h };
  } finally {
    cleanup();
  }
}

/*
  Merekam kanvas + audio secara real-time selama durasi penuh musik.
  opts: { player, tpl, getState, res, fps, onProgress, onNotice, signal }
  Harus dipanggil langsung dari handler klik agar AudioContext dan audio.play() lolos kebijakan autoplay.
  Hasil diperiksa: bila trek audio tidak ada atau sinyalnya nol, direkam ulang sekali lewat jalur elemen audio.
*/
export async function exportVideo(opts) {
  const { player, signal } = opts;
  /* sinkron di dalam gesture klik, sebelum await apa pun */
  const unlocking = player.unlock();

  const fmt = pickMime();
  if (!fmt) throw new Error('Browser ini tidak mendukung MediaRecorder');
  if (!player.hasAudio || !player.duration) throw new Error('Upload audio terlebih dahulu');
  await unlocking;
  if (player.ctx && player.ctx.state !== 'running') {
    throw new Error('AudioContext belum aktif. Klik tombol export lagi, atau ketuk halaman sekali lalu ulangi.');
  }

  const modes = player.recordable ? ['graph', 'element'] : ['element'];
  let result = null;
  let usedMode = modes[0];
  let audioOk = false;

  for (let i = 0; i < modes.length; i++) {
    usedMode = modes[i];
    if (i > 0) opts.onNotice && opts.onNotice('Audio belum terdeteksi di hasil render, merekam ulang dengan jalur cadangan.');
    result = await recordOnce(opts, usedMode, fmt);
    if (signal && signal.aborted) throw new DOMException('Dibatalkan', 'AbortError');
    const hasTrack = result.trackCount > 0 && (await containerHasAudio(result.blob));
    const hasSignal = result.probeFailed || result.peak > 0.0008;
    audioOk = hasTrack && hasSignal;
    if (audioOk) break;
  }

  return {
    blob: result.blob, ext: fmt.ext, mime: fmt.mime.split(';')[0],
    w: result.w, h: result.h, fps: opts.fps, audioOk, audioMode: usedMode
  };
}
