/*
  Audio offline untuk render deterministik.
  - decodeFile : dekode file audio ke PCM 48 kHz stereo (tanpa memutar apa pun).
  - OfflineAnalyser : meniru AnalyserNode (FFT 2048, jendela Blackman, smoothing, dB) pada PCM tersebut,
    sehingga Visualizer yang sama menghasilkan bar yang sama untuk waktu audio tertentu, berapa pun FPS render
    dan secepat apa pun CPU bekerja.
*/
export const SAMPLE_RATE = 48000;

export async function decodeFile(file) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OAC) throw new Error('OfflineAudioContext tidak tersedia');
  const buf = await file.arrayBuffer();
  const ctx = new OAC(2, 1, SAMPLE_RATE);
  const decoded = await ctx.decodeAudioData(buf);
  const n = decoded.length;
  const L = decoded.getChannelData(0);
  const R = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : L;
  return { L, R, length: n, sampleRate: decoded.sampleRate, duration: n / decoded.sampleRate };
}

/* FFT radix-2 in-place */
class FFT {
  constructor(n) {
    this.n = n;
    this.cos = new Float32Array(n / 2);
    this.sin = new Float32Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / n);
      this.sin[i] = -Math.sin((2 * Math.PI * i) / n);
    }
    this.rev = new Uint32Array(n);
    const bits = Math.log2(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      this.rev[i] = r;
    }
  }
  transform(re, im) {
    const { n, rev, cos, sin } = this;
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1;
      const step = n / size;
      for (let s = 0; s < n; s += size) {
        for (let k = 0, t = 0; k < half; k++, t += step) {
          const a = s + k;
          const b = a + half;
          const tr = re[b] * cos[t] - im[b] * sin[t];
          const ti = re[b] * sin[t] + im[b] * cos[t];
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
        }
      }
    }
  }
}

export class OfflineAnalyser {
  constructor(pcm, { fftSize = 2048, smoothing = 0.78, minDb = -100, maxDb = 0 } = {}) {
    this.pcm = pcm;
    this.fftSize = fftSize;
    this.frequencyBinCount = fftSize / 2;
    this.smoothing = smoothing;
    this.minDecibels = minDb;
    this.maxDecibels = maxDb;
    this.fft = new FFT(fftSize);
    this.re = new Float32Array(fftSize);
    this.im = new Float32Array(fftSize);
    this.mag = new Float32Array(fftSize / 2);
    this.win = new Float32Array(fftSize);
    const a = 0.16;
    for (let i = 0; i < fftSize; i++) {
      const x = i / fftSize;
      this.win[i] = (1 - a) / 2 - 0.5 * Math.cos(2 * Math.PI * x) + (a / 2) * Math.cos(4 * Math.PI * x);
    }
    this.time = 0;
    this._lastTime = null;
  }

  /* waktu audio (detik) tempat jendela analisis berakhir */
  setTime(t) { this.time = Math.max(0, t); }

  getFloatFrequencyData(out) {
    const { pcm, fftSize, re, im, win, mag } = this;
    const end = Math.min(pcm.length, Math.round(this.time * pcm.sampleRate));
    const start = end - fftSize;
    for (let i = 0; i < fftSize; i++) {
      const idx = start + i;
      const v = idx >= 0 && idx < pcm.length ? (pcm.L[idx] + pcm.R[idx]) * 0.5 : 0;
      re[i] = v * win[i];
      im[i] = 0;
    }
    this.fft.transform(re, im);
    /* AnalyserNode menghaluskan sekali per pemanggilan (nominal 60 per detik); skala per dt agar sama di semua FPS */
    const dt = this._lastTime == null ? 1 / 60 : Math.max(1e-4, this.time - this._lastTime);
    this._lastTime = this.time;
    const tau = Math.pow(this.smoothing, Math.min(8, dt * 60));
    const inv = 1 / fftSize;
    for (let k = 0; k < out.length && k < mag.length; k++) {
      const m = Math.hypot(re[k], im[k]) * inv;
      mag[k] = tau * mag[k] + (1 - tau) * m;
      out[k] = mag[k] > 1e-10 ? 20 * Math.log10(mag[k]) : -200;
    }
  }
}

/* Pemutar palsu yang dibaca Visualizer: semuanya "sedang memutar" pada waktu audio yang diberikan */
export function makeOfflineViz(Visualizer, pcm) {
  const analyser = new OfflineAnalyser(pcm);
  const fake = {
    analyser,
    ctx: { sampleRate: pcm.sampleRate, state: 'running' },
    playing: true,
    audio: { paused: false, muted: false }
  };
  const viz = new Visualizer(fake);
  return {
    viz,
    /* maju ke waktu t (detik audio) dan hitung bar/band untuk frame itu */
    step(t, playing = true) {
      analyser.setTime(t);
      fake.playing = playing;
      viz.update(1 + t * 1000);
    }
  };
}
