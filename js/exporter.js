import { renderFrame, outputSize } from './renderer.js';
import { Visualizer } from './visualizer.js';
import { decodeFile, makeOfflineViz, SAMPLE_RATE } from './offline-audio.js';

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


/* ======================================================================
   JALUR UTAMA: render offline deterministik (WebCodecs)
   Frame dirender satu per satu dengan cap waktu eksak (i / fps), audio dikodekan langsung dari PCM file.
   Tidak ada ketergantungan pada kecepatan CPU, throttling tab, atau pemutaran audio real-time, jadi
   tidak ada frame loncat/duplikat dan audio selalu mulai tepat di frame 0.
   ====================================================================== */

export function offlineSupported() {
  return !!(window.VideoEncoder && window.AudioEncoder && window.VideoFrame && window.AudioData);
}

/* beri kesempatan UI menggambar; MessageChannel tidak dibatasi seketat setTimeout di tab background */
const yieldTick = (() => {
  let ch = null;
  return () => new Promise((res) => {
    if (!ch) ch = new MessageChannel();
    ch.port1.onmessage = () => res();
    ch.port2.postMessage(0);
  });
})();

class OfflineUnavailable extends Error {}

/* level H.264 terkecil yang memuat ukuran frame + laju makroblok */
function avcLevelHex(w, h, fps) {
  const mbs = Math.ceil(w / 16) * Math.ceil(h / 16);
  const rate = mbs * fps;
  const table = [
    [8192, 245760, '28'], [8704, 522240, '2a'], [22080, 589824, '32'], [36864, 983040, '33'], [36864, 2073600, '34']
  ];
  for (const [fs, mr, hex] of table) if (mbs <= fs && rate <= mr) return hex;
  return '34';
}

function vp9Codec(w, h, fps) {
  return w * h <= 2228224 ? (w * h * fps <= 133693440 ? 'vp09.00.41.08' : 'vp09.00.50.08') : 'vp09.00.51.08';
}

async function chooseCodecs(w, h, fps) {
  const bitrate = Math.round((BITRATE[Math.min(w, h)] || 9e6) * (fps > 30 ? 1.4 : 1));
  const lvl = avcLevelHex(w, h, fps);
  const base = { width: w, height: h, bitrate, framerate: fps, latencyMode: 'quality' };
  const vids = [
    { container: 'mp4', mux: 'avc', cfg: { ...base, codec: `avc1.6400${lvl}`, avc: { format: 'avc' } } },
    { container: 'mp4', mux: 'avc', cfg: { ...base, codec: `avc1.4d00${lvl}`, avc: { format: 'avc' } } },
    { container: 'webm', mux: 'V_VP9', cfg: { ...base, codec: vp9Codec(w, h, fps) } },
    { container: 'webm', mux: 'V_VP8', cfg: { ...base, codec: 'vp8' } }
  ];
  const aBase = { sampleRate: SAMPLE_RATE, numberOfChannels: 2, bitrate: 192000 };
  const aacCfg = { ...aBase, codec: 'mp4a.40.2' };
  const opusCfg = { ...aBase, codec: 'opus' };
  const ok = async (E, cfg) => { try { return !!(await E.isConfigSupported(cfg)).supported; } catch { return false; } };

  for (const v of vids) {
    if (!(await ok(VideoEncoder, v.cfg))) continue;
    if (v.container === 'mp4') {
      /* MP4 hanya dipakai bersama AAC: Opus di dalam MP4 sering tidak bersuara di iPhone, Windows, dan editor/TikTok */
      if (await ok(AudioEncoder, aacCfg)) return { ...v, audio: { mux: 'aac', cfg: aacCfg } };
    } else if (await ok(AudioEncoder, opusCfg)) {
      return { ...v, audio: { mux: 'A_OPUS', cfg: opusCfg } };
    }
  }
  throw new OfflineUnavailable('Encoder video/audio yang cocok tidak tersedia di browser ini');
}

async function offlineExport(o) {
  const { player, tpl, getState, fps, onProgress, onNotice, onStatus, onFrame, signal } = o;
  const aborted = () => { if (signal && signal.aborted) throw new DOMException('Dibatalkan', 'AbortError'); };
  const status = (m) => onStatus && onStatus(m);

  if (!offlineSupported()) throw new OfflineUnavailable('WebCodecs tidak tersedia');
  if (!player.file) throw new OfflineUnavailable('File audio asli tidak tersedia');

  const { w, h } = outputSize(tpl, o.res);

  status('Menyiapkan encoder\u2026');
  const pick = await chooseCodecs(w, h, fps);
  aborted();

  let muxMod;
  try {
    muxMod = pick.container === 'mp4' ? await import('./vendor/mp4-muxer.mjs') : await import('./vendor/webm-muxer.mjs');
  } catch (e) {
    throw new OfflineUnavailable(`Modul muxer gagal dimuat: ${e.message}`);
  }

  status('Mendekode audio\u2026');
  let pcm;
  try { pcm = await decodeFile(player.file); } catch (e) {
    throw new OfflineUnavailable(`Audio tidak bisa didekode untuk render offline: ${e.message}`);
  }
  aborted();
  const dur = pcm.duration;
  const total = Math.max(1, Math.ceil(dur * fps - 1e-6));
  if (pcm.sampleRate !== SAMPLE_RATE) throw new OfflineUnavailable('Sample rate audio tidak sesuai');

  const target = new muxMod.ArrayBufferTarget();
  const muxer = pick.container === 'mp4'
    ? new muxMod.Muxer({
      target, fastStart: 'in-memory', firstTimestampBehavior: 'offset',
      video: { codec: pick.mux, width: w, height: h, frameRate: fps },
      audio: { codec: pick.audio.mux, numberOfChannels: 2, sampleRate: SAMPLE_RATE }
    })
    : new muxMod.Muxer({
      target, firstTimestampBehavior: 'offset',
      video: { codec: pick.mux, width: w, height: h, frameRate: fps },
      audio: { codec: pick.audio.mux, numberOfChannels: 2, sampleRate: SAMPLE_RATE }
    });

  let encErr = null;
  let audioChunks = 0;
  let audioBytes = 0;
  const venc = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { encErr = e; }
  });
  const aenc = new AudioEncoder({
    output: (chunk, meta) => { audioChunks++; audioBytes += chunk.byteLength; muxer.addAudioChunk(chunk, meta); },
    error: (e) => { encErr = e; }
  });
  venc.configure(pick.cfg);
  aenc.configure(pick.audio.cfg);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });
  const off = makeOfflineViz(Visualizer, pcm);

  /* audio: potongan 4096 sampel, fade 4 ms di awal (cegah klik DC) dan 8 ms di akhir file */
  const CH = 4096;
  const FADE_IN = Math.round(SAMPLE_RATE * 0.004);
  const FADE_OUT = Math.round(SAMPLE_RATE * 0.008);
  let apos = 0;
  const feedAudio = async (untilSec) => {
    const lim = Math.min(pcm.length, Math.floor(untilSec * SAMPLE_RATE));
    while (apos < lim) {
      if (encErr) throw encErr;
      while (aenc.encodeQueueSize > 24) await yieldTick();
      const n = Math.min(CH, pcm.length - apos);
      const data = new Float32Array(n * 2);
      data.set(pcm.L.subarray(apos, apos + n), 0);
      data.set(pcm.R.subarray(apos, apos + n), n);
      if (apos < FADE_IN) {
        for (let i = 0; i < n && apos + i < FADE_IN; i++) {
          const g = 0.5 - 0.5 * Math.cos((Math.PI * (apos + i)) / FADE_IN);
          data[i] *= g; data[n + i] *= g;
        }
      }
      const tailStart = pcm.length - FADE_OUT;
      if (apos + n > tailStart) {
        for (let i = Math.max(0, tailStart - apos); i < n; i++) {
          const g = 0.5 + 0.5 * Math.cos((Math.PI * (apos + i - tailStart)) / FADE_OUT);
          data[i] *= g; data[n + i] *= g;
        }
      }
      const ad = new AudioData({
        format: 'f32-planar', sampleRate: SAMPLE_RATE, numberOfFrames: n, numberOfChannels: 2,
        timestamp: Math.round((apos / SAMPLE_RATE) * 1e6), data
      });
      aenc.encode(ad);
      ad.close();
      apos += n;
    }
  };

  const wake = await acquireWakeLock();
  let hiddenNoticed = false;
  const onVis = () => {
    if (document.hidden && !hiddenNoticed && onNotice) {
      hiddenNoticed = true;
      onNotice('Tab berpindah ke background. Render offline tetap berjalan dan hasilnya tidak terpengaruh, tetapi bisa lebih lambat.');
    }
  };
  document.addEventListener('visibilitychange', onVis);

  const closeAll = () => {
    for (const e of [venc, aenc]) { try { if (e.state !== 'closed') e.close(); } catch { /* sudah tertutup */ } }
    document.removeEventListener('visibilitychange', onVis);
    if (wake && wake.release) wake.release().catch(() => {});
  };

  try {
    status('Merender frame\u2026');
    const t0 = performance.now();
    let lastReport = 0;
    const keyEvery = Math.max(1, Math.round(fps * 2));
    for (let i = 0; i < total; i++) {
      aborted();
      if (encErr) throw encErr;
      const t = Math.min(dur, i / fps);
      off.step(t, i < total - 1);
      renderFrame(ctx, w, h, tpl, {
        ...getState(),
        clock: t, time: t, p: dur > 0 ? t / dur : 0, duration: dur, playing: i < total - 1,
        viz: off.viz, pulse: off.viz.pulse
      });
      await feedAudio(t + 0.6);

      /* backpressure: jangan menumpuk frame mentah di memori */
      while (venc.encodeQueueSize > 6) { aborted(); await yieldTick(); }
      const vf = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      venc.encode(vf, { keyFrame: i % keyEvery === 0 });
      vf.close();

      const now = performance.now();
      if (now - lastReport > 120 || i === total - 1) {
        lastReport = now;
        const rate = (i + 1) / Math.max(0.001, (now - t0) / 1000);
        const eta = (total - i - 1) / Math.max(0.1, rate);
        onProgress && onProgress(Math.min(0.95, ((i + 1) / total) * 0.95), { phase: 'render', frame: i + 1, total, rate, eta });
        if (onFrame) onFrame(canvas, i, total);
      }
      await yieldTick();
    }

    aborted();
    status('Menyelesaikan audio dan menutup file\u2026');
    onProgress && onProgress(0.96, { phase: 'finalize', frame: total, total });
    await feedAudio(Infinity);
    await venc.flush();
    aborted();
    await aenc.flush();
    if (encErr) throw encErr;
    onProgress && onProgress(0.99, { phase: 'finalize', frame: total, total });
    muxer.finalize();
    if (!audioChunks || audioBytes < 512) throw new Error('Encoder audio tidak menghasilkan data');
    if (pick.container === 'webm' && onNotice) {
      onNotice('Browser ini tidak punya encoder AAC, jadi hasilnya WebM (VP9 + Opus) agar audio pasti ada. Untuk MP4 yang bisa diputar di iPhone/TikTok, render di Chrome atau Edge desktop (Windows/Mac), atau ubah file ini dengan ffmpeg: ffmpeg -i video.webm -c:v libx264 -c:a aac video.mp4');
    }
    const mime = pick.container === 'mp4' ? 'video/mp4' : 'video/webm';
    const blob = new Blob([target.buffer], { type: mime });
    onProgress && onProgress(1, { phase: 'done', frame: total, total });
    return {
      blob, ext: pick.container, mime, w, h, fps, audioOk: true, audioMode: 'offline', mode: 'offline',
      codec: pick.cfg.codec, audioCodec: pick.audio.cfg.codec, frames: total, duration: dur
    };
  } finally {
    closeAll();
  }
}

/* ======================================================================
   JALUR CADANGAN: perekaman real-time (MediaRecorder)
   ====================================================================== */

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
  /* satu kali seek ke awal, ditunggu sampai benar-benar selesai (cegah seek ulang saat rekaman berjalan) */
  await player.rewind();
  /* senyap di speaker selama export; trek rekam tidak terpengaruh */
  player.setMonitor(0);
  /* gain rekam dimulai dari 0 dan dinaikkan halus setelah audio benar-benar berjalan: mencegah klik/pop di detik 0 */
  player.setRecordGain(0, 0);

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
    player.setRecordGain(1, 0);
  };

  const stopAll = async () => {
    if (stopped) return;
    stopped = true;
    stopTicker();
    /* tutup bersih: turunkan gain rekam, beri waktu buffer audio mengalir, minta data terakhir, baru stop */
    player.setRecordGain(0, 0.02);
    await new Promise((r) => setTimeout(r, 140));
    player.pause();
    try { if (rec.state === 'recording') rec.requestData(); } catch { /* abaikan */ }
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
      setTimeout(() => { stopped = false; stopAll(); }, 150);
    }
  };

  try {
    frame({ time: 0, p: 0, duration: player.duration, playing: true });
    rec.start(1000);
    await player.play();
    /* audio sudah berjalan: naikkan gain rekam dengan ramp 30 ms */
    player.setRecordGain(1, 0.03);
    stopTicker = makeTicker(tick);
    const blob = await finished;
    if (signal && signal.aborted) throw new DOMException('Dibatalkan', 'AbortError');
    return { blob, trackCount: audioTracks.length, peak: probe.peak(), probeFailed: !!probe.failed, w, h };
  } finally {
    cleanup();
  }
}

/*
  Export video. opts: { player, tpl, getState, res, fps, onProgress(frac, info), onStatus(text), onNotice(text),
  onFrame(canvas, i, total), signal, forceRealtime }
  1) Jalur offline WebCodecs (deterministik, tidak real-time) bila browser mendukung.
  2) Bila tidak didukung atau gagal, jatuh ke perekaman real-time MediaRecorder (dengan pesan yang jelas).
  Harus dipanggil langsung dari handler klik agar AudioContext dan audio.play() lolos kebijakan autoplay.
*/
export async function exportVideo(opts) {
  const { player, signal } = opts;
  /* sinkron di dalam gesture klik, sebelum await apa pun (dipakai jalur cadangan) */
  const unlocking = player.unlock();
  if (!player.hasAudio || !player.duration) throw new Error('Upload audio terlebih dahulu');

  if (!opts.forceRealtime) {
    try {
      return await offlineExport(opts);
    } catch (e) {
      if (e.name === 'AbortError' || (signal && signal.aborted)) throw e;
      const why = e instanceof OfflineUnavailable ? e.message : `${e.message || e}`;
      console.warn('[xsaai5dx] Render offline tidak dipakai, beralih ke perekaman real-time:', e);
      opts.onNotice && opts.onNotice(
        `Render offline tidak tersedia (${why}). Beralih ke mode cadangan: video direkam real-time selama durasi lagu, ` +
        'jadi biarkan tab ini terbuka di layar depan sampai selesai.'
      );
    }
  }
  return realtimeExport(opts, unlocking);
}

async function realtimeExport(opts, unlocking) {
  const { player, signal } = opts;
  const fmt = pickMime();
  if (!fmt) throw new Error('Browser ini tidak mendukung WebCodecs maupun MediaRecorder. Gunakan Chrome, Edge, atau Safari terbaru.');
  opts.onStatus && opts.onStatus('Merekam real-time\u2026');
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
    w: result.w, h: result.h, fps: opts.fps, audioOk, audioMode: usedMode, mode: 'realtime'
  };
}
