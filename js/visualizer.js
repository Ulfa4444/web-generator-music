/*
  Visualizer reaktif berbasis AnalyserNode.
  - 32 bar spektrum berspasi logaritmik 30 Hz - 16 kHz (kiri = bass, kanan = high).
  - 4 band: sub, low-mid, mid, high, masing-masing dinormalisasi dengan peak tracker yang meluruh pelan,
    sehingga lagu ber-bass tebal tetap menampakkan dinamika dan tidak mentok di atas.
  - Attack cepat, release lambat, berbasis waktu (dt) agar sama di 24/30/60 FPS maupun saat export.
  - Saat jeda atau belum ada audio, semua nilai meluruh halus ke posisi tenang (bukan snap).
  Satu instance dipakai bersama oleh preview dan export, jadi video hasil export identik dengan preview.
*/
const N = 32;
const F_MIN = 30;
const F_MAX = 16000;
const BANDS = { sub: [20, 160], low: [160, 800], mid: [800, 4000], high: [4000, 16000] };

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class Visualizer {
  constructor(player) {
    this.p = player;
    this.cur = new Float32Array(N);
    this.target = new Float32Array(N);
    this.peak = new Float32Array(N).fill(0.35);
    this.bands = { sub: 0, low: 0, mid: 0, high: 0 };
    this.bandPeak = { sub: 0.4, low: 0.4, mid: 0.3, high: 0.2 };
    this.pulse = 0;
    this.settling = false;
    this._t = 0;
    this._lastSub = 0;
    this._data = null;
    this._edges = null;
    this._bandIdx = null;
    this._sr = 0;
  }

  _prepare() {
    const a = this.p.analyser;
    const sr = this.p.ctx.sampleRate;
    if (this._edges && this._sr === sr) return;
    this._sr = sr;
    const bins = a.frequencyBinCount;
    const hz = sr / a.fftSize;
    this._data = new Uint8Array(bins);
    this._edges = [];
    const ratio = Math.pow(F_MAX / F_MIN, 1 / N);
    for (let i = 0; i < N; i++) {
      const f0 = F_MIN * Math.pow(ratio, i);
      const f1 = F_MIN * Math.pow(ratio, i + 1);
      let b0 = Math.floor(f0 / hz);
      let b1 = Math.ceil(f1 / hz);
      b0 = Math.max(1, Math.min(bins - 1, b0));
      b1 = Math.max(b0 + 1, Math.min(bins, b1));
      this._edges.push([b0, b1]);
    }
    this._bandIdx = {};
    for (const k in BANDS) {
      const [lo, hi] = BANDS[k];
      const b0 = Math.max(1, Math.floor(lo / hz));
      const b1 = Math.max(b0 + 1, Math.min(bins, Math.ceil(hi / hz)));
      this._bandIdx[k] = [b0, b1];
    }
  }

  /* Dipanggil sekali per frame (timestamp rAF yang sama diabaikan) */
  update(now) {
    if (now === this._t) return;
    const dt = this._t ? Math.min(0.1, Math.max(0.001, (now - this._t) / 1000)) : 1 / 60;
    this._t = now;

    const a = this.p.analyser;
    const live = !!(a && this.p.ctx && this.p.playing);
    const tg = this.target;
    const bandT = { sub: 0, low: 0, mid: 0, high: 0 };
    let subRaw = 0;

    if (live) {
      this._prepare();
      a.getByteFrequencyData(this._data);
      const d = this._data;
      const raw = new Float32Array(N);
      let gPeak = 0;
      const peakDecay = Math.exp(-dt / 4);

      for (let i = 0; i < N; i++) {
        const [b0, b1] = this._edges[i];
        let sum = 0;
        for (let j = b0; j < b1; j++) sum += d[j];
        const e = sum / (b1 - b0) / 255;
        raw[i] = e;
        this.peak[i] = Math.max(e, this.peak[i] * peakDecay, 0.16);
        if (this.peak[i] > gPeak) gPeak = this.peak[i];
      }
      for (let i = 0; i < N; i++) {
        /* campuran peak per-bar dan peak global: dinamika terjaga, kemiringan spektrum alami tetap ada */
        const ref = 0.62 * this.peak[i] + 0.38 * gPeak;
        tg[i] = Math.pow(clamp01(raw[i] / ref), 1.7);
      }

      for (const k in BANDS) {
        const [b0, b1] = this._bandIdx[k];
        let sum = 0;
        for (let j = b0; j < b1; j++) sum += d[j];
        const e = sum / (b1 - b0) / 255;
        this.bandPeak[k] = Math.max(e, this.bandPeak[k] * peakDecay, 0.14);
        bandT[k] = Math.pow(clamp01(e / this.bandPeak[k]), 1.5);
        if (k === 'sub') subRaw = bandT[k];
      }
    } else {
      tg.fill(0);
    }

    /* attack cepat, release lambat */
    const aAtk = 1 - Math.exp(-dt / 0.035);
    const aRel = 1 - Math.exp(-dt / (live ? 0.2 : 0.32));
    let max = 0;
    for (let i = 0; i < N; i++) {
      const c = this.cur[i];
      this.cur[i] = c + (tg[i] - c) * (tg[i] > c ? aAtk : aRel);
      if (this.cur[i] > max) max = this.cur[i];
    }
    for (const k in this.bands) {
      const c = this.bands[k];
      const t = bandT[k];
      this.bands[k] = c + (t - c) * (t > c ? aAtk : aRel);
    }

    /* bass pulse: energi sub + lonjakan transient (flux), attack sangat cepat */
    const flux = Math.max(0, subRaw - this._lastSub);
    this._lastSub = live ? subRaw : this._lastSub * 0.9;
    const pt = live ? clamp01(0.62 * subRaw * subRaw + 2.6 * flux) : 0;
    const pa = 1 - Math.exp(-dt / 0.02);
    const pr = 1 - Math.exp(-dt / 0.17);
    this.pulse += (pt - this.pulse) * (pt > this.pulse ? pa : pr);

    this.settling = max > 0.004 || this.pulse > 0.004;
    if (!this.settling) { this.cur.fill(0); this.pulse = 0; }
  }

  /* Resample ke n bar, urutan rendah ke tinggi, nilai 0..1 */
  getBars(n) {
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const lo = (i * N) / n;
      const hi = ((i + 1) * N) / n;
      const a = Math.floor(lo);
      const b = Math.max(a + 1, Math.ceil(hi));
      let sum = 0;
      let mx = 0;
      let cnt = 0;
      for (let j = a; j < b && j < N; j++) {
        sum += this.cur[j];
        if (this.cur[j] > mx) mx = this.cur[j];
        cnt++;
      }
      out[i] = clamp01(0.5 * (sum / Math.max(1, cnt)) + 0.5 * mx);
    }
    return out;
  }
}
