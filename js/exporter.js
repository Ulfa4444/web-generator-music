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
  Merekam kanvas + audio secara real-time selama durasi penuh musik.
  opts: { player, tpl, getState, res, fps, onProgress, signal }
*/
export async function exportVideo(opts) {
  const { player, tpl, getState, res, fps, onProgress, signal } = opts;
  const fmt = pickMime();
  if (!fmt) throw new Error('Browser ini tidak mendukung MediaRecorder');
  if (!player.hasAudio || !player.duration) throw new Error('Upload audio terlebih dahulu');

  const { w, h } = outputSize(tpl, res);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });

  player.pause();
  player.seek(0);
  player.audio.currentTime = 0;
  player._ensureGraph();
  if (player.ctx.state === 'suspended') await player.ctx.resume();
  player.setMonitor(0);

  const vStream = canvas.captureStream(fps);
  const stream = new MediaStream([
    ...vStream.getVideoTracks(),
    ...player.dest.stream.getAudioTracks()
  ]);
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
  let last = 0;
  let raf = 0;
  let stopped = false;

  const stopAll = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    player.pause();
    player.setMonitor(1);
    if (rec.state !== 'inactive') rec.stop();
  };

  const loop = (now) => {
    if (stopped) return;
    if (signal && signal.aborted) return stopAll();
    /* analyser yang sama dengan preview; diperbarui tiap rAF agar envelope halus di semua FPS */
    player.viz.update(now);
    if (now - last >= frameMs - 2) {
      last = now;
      const st = {
        ...getState(),
        time: player.time,
        p: player.progress,
        duration: player.duration,
        playing: true
      };
      renderFrame(ctx, w, h, tpl, st);
      onProgress && onProgress(Math.min(1, player.time / player.duration));
    }
    if (player.audio.ended || player.time >= player.duration - 0.03) {
      /* satu frame akhir agar progress tampil 100% */
      renderFrame(ctx, w, h, tpl, { ...getState(), time: player.duration, p: 1, duration: player.duration, playing: false });
      return setTimeout(stopAll, 250);
    }
    raf = requestAnimationFrame(loop);
  };

  /* frame pertama sebelum audio mulai */
  renderFrame(ctx, w, h, tpl, { ...getState(), time: 0, p: 0, duration: player.duration, playing: true });
  rec.start(1000);
  await player.play();
  raf = requestAnimationFrame(loop);

  const blob = await finished;
  if (signal && signal.aborted) throw new DOMException('Dibatalkan', 'AbortError');
  return { blob, ext: fmt.ext, mime: fmt.mime.split(';')[0], w, h, fps };
}
