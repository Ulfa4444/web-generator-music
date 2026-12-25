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
const HIST = 160;
const HIST_HZ = 30;
const BANDS = { sub: [20, 160], low: [160, 800], mid: [800, 4000], high: [4000, 16000] };
const DB_FLOOR = -140;
/* Kompensasi kemiringan spektrum musik (sekitar -3.5 dB/oktaf) supaya bar kanan tidak selalu rendah */
const TILT_DB_PER_OCT = 3.5;
/* Rentang dinamis (dB) di bawah "langit-langit" adaptif yang dipetakan ke 0..1 */
const BAR_RANGE = 30;
const BAND_RANGE = 22;
const TOTAL_RANGE = 13;
const CEIL_MIN = -52;
/* +/- dB di sekitar rata-rata lambat yang dipetakan ke 0..1 pada komponen lonjakan */
const REL_RANGE = 12;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const toDb = (p) => (p > 1e-14 ? 10 * Math.log10(p) : DB_FLOOR);

/*
  Langit-langit adaptif: naik cepat mengikuti puncak, turun pelan (dB/detik).
  Nilai bar = posisi dB di dalam rentang [ceil - range, ceil]. Karena memakai dB nyata (bukan byte yang
  terpotong di maxDecibels), lagu yang dimaster keras tetap punya selisih antar bar dan antar ketukan.
*/
class Ceil {
  constructor(init, attack, decayDbPerSec) {
    this.v = init;
    this.attack = attack;
    this.decay = decayDbPerSec;
  }
  push(db, dt) {
    if (db > this.v) this.v += (db - this.v) * (1 - Math.exp(-dt / this.attack));
    else this.v -= this.decay * dt;
    return Math.max(this.v, CEIL_MIN);
  }
}

export class Visualizer {
  constructor(player) {
    this.p = player;
    this.cur = new Float32Array(N);
    this.target = new Float32Array(N);
    this.bands = { sub: 0, low: 0, mid: 0, high: 0 };
    this.pulse = 0;
    this.settling = false;
    this.energy = 0;
    this._t = 0;
    this._lastSub = 0;
    this.hist = new Float32Array(HIST).fill(-1);
    this._acc = 0;
    this._f = null;
    this._edges = null;
    this._bandIdx = null;
    this._tilt = null;
    this._sr = 0;
    this._barCeil = new Ceil(-30, 0.12, 3.5);
    this._bandCeil = { sub: new Ceil(-30, 0.1, 3.5), low: new Ceil(-30, 0.1, 3.5), mid: new Ceil(-34, 0.1, 3.5), high: new Ceil(-40, 0.1, 3.5) };
    this._totCeil = new Ceil(-14, 0.25, 2.5);
    this._totAvg = null;
    this.energyRel = 0;
    this.onset = 0;
    this._prevTg = new Float32Array(N);
    this._fluxMax = 0.5;
    this._deadT = 0;
    this._warned = false;
    /* rata-rata lambat per bar/band: tinggi relatif terhadap "biasanya" menonjolkan ketukan dan lonjakan */
    this._barAvg = null;
    this._bandAvg = { sub: null, low: null, mid: null, high: null };
  }

  _prepare() {
    const a = this.p.analyser;
    const sr = this.p.ctx.sampleRate;
    if (this._edges && this._sr === sr) return;
    this._sr = sr;
    const bins = a.frequencyBinCount;
    const hz = sr / a.fftSize;
    this._f = new Float32Array(bins);
    this._edges = [];
    this._tilt = new Float32Array(N);
    const ratio = Math.pow(F_MAX / F_MIN, 1 / N);
    for (let i = 0; i < N; i++) {
      const f0 = F_MIN * Math.pow(ratio, i);
      const f1 = F_MIN * Math.pow(ratio, i + 1);
      let b0 = Math.floor(f0 / hz);
      let b1 = Math.ceil(f1 / hz);
      b0 = Math.max(1, Math.min(bins - 1, b0));
      b1 = Math.max(b0 + 1, Math.min(bins, b1));
      this._edges.push([b0, b1]);
      this._tilt[i] = TILT_DB_PER_OCT * Math.log2(Math.sqrt(f0 * f1) / 1000);
    }
    this._bandIdx = {};
    for (const k in BANDS) {
      const [lo, hi] = BANDS[k];
      const b0 = Math.max(1, Math.floor(lo / hz));
      const b1 = Math.max(b0 + 1, Math.min(bins, Math.ceil(hi / hz)));
      this._bandIdx[k] = [b0, b1];
    }
  }

  /* Peringatan jelas di Console (sekali saja) bila analyser tidak menerima sinyal padahal audio diputar */
  _warnDead() {
    if (this._warned) return;
    this._warned = true;
    const ctx = this.p.ctx;
    console.warn(
      '[xsaai5dx] Analyser tidak menerima sinyal audio saat lagu diputar. ' +
      `AudioContext.state="${ctx ? ctx.state : 'tidak ada'}", audio.paused=${this.p.audio.paused}, ` +
      `audio.muted=${this.p.audio.muted}. Mencoba resume AudioContext.`
    );
    if (ctx && ctx.state !== 'running') ctx.resume().catch((e) => console.error('[xsaai5dx] resume gagal:', e));
  }

  /* Dipanggil sekali per frame (timestamp yang sama diabaikan) */
  update(now) {
    if (now === this._t) return;
    const dt = this._t ? Math.min(0.1, Math.max(0.001, (now - this._t) / 1000)) : 1 / 60;
    this._t = now;

    const a = this.p.analyser;
    const live = !!(a && this.p.ctx && this.p.playing);
    const tg = this.target;
    const bandT = { sub: 0, low: 0, mid: 0, high: 0 };
    let totalT = 0;
    let relT = 0;

    if (live) {
      this._prepare();
      const f = this._f;
      a.getFloatFrequencyData(f);
      for (let j = 0; j < f.length; j++) if (!(f[j] > DB_FLOOR)) f[j] = DB_FLOOR;

      /* 32 bar log: campuran rata-rata daya dan puncak di tiap kelompok bin, plus kompensasi kemiringan */
      const raw = new Float32Array(N);
      let frameMax = DB_FLOOR;
      let totPow = 0;
      for (let i = 0; i < N; i++) {
        const [b0, b1] = this._edges[i];
        let pw = 0;
        let mx = DB_FLOOR;
        for (let j = b0; j < b1; j++) {
          const v = f[j];
          pw += Math.pow(10, v / 10);
          if (v > mx) mx = v;
        }
        const db = 0.5 * toDb(pw / (b1 - b0)) + 0.5 * mx + this._tilt[i];
        raw[i] = db;
        totPow += pw;
        if (db > frameMax) frameMax = db;
      }
      if (frameMax <= DB_FLOOR + 1) {
        this._deadT += dt;
        if (this._deadT > 2) this._warnDead();
      } else {
        this._deadT = 0;
      }

      const ceil = this._barCeil.push(frameMax, dt);
      if (!this._barAvg) this._barAvg = Float32Array.from(raw);
      const kAvg = 1 - Math.exp(-dt / 0.9);
      for (let i = 0; i < N; i++) {
        const abs = Math.pow(clamp01((raw[i] - (ceil - BAR_RANGE)) / BAR_RANGE), 1.35);
        const rel = clamp01(0.5 + (raw[i] - this._barAvg[i]) / REL_RANGE);
        this._barAvg[i] += (raw[i] - this._barAvg[i]) * kAvg;
        /* campuran posisi absolut (bentuk spektrum) dan lonjakan relatif (ketukan); bar yang diam tidak mentok */
        tg[i] = clamp01(0.58 * abs + 0.42 * rel * (0.35 + 0.65 * abs));
      }

      /* 4 band, masing-masing punya langit-langit sendiri (bass tebal tidak membuat high ikut datar) */
      for (const k in BANDS) {
        const [b0, b1] = this._bandIdx[k];
        let pw = 0;
        for (let j = b0; j < b1; j++) pw += Math.pow(10, f[j] / 10);
        const db = toDb(pw / (b1 - b0));
        const c = this._bandCeil[k].push(db, dt);
        const abs = Math.pow(clamp01((db - (c - BAND_RANGE)) / BAND_RANGE), 1.3);
        if (this._bandAvg[k] == null) this._bandAvg[k] = db;
        const rel = clamp01(0.5 + (db - this._bandAvg[k]) / REL_RANGE);
        this._bandAvg[k] += (db - this._bandAvg[k]) * kAvg;
        bandT[k] = clamp01(0.5 * abs + 0.5 * rel * (0.35 + 0.65 * abs));
      }

      /* loudness keseluruhan untuk waveform bergulir */
      const totDb = toDb(totPow);
      const tc = this._totCeil.push(totDb, dt);
      totalT = clamp01((totDb - (tc - TOTAL_RANGE)) / TOTAL_RANGE);
      if (this._totAvg == null) this._totAvg = totDb;
      relT = clamp01(0.5 + (totDb - this._totAvg) / 7);
      this._totAvg += (totDb - this._totAvg) * (1 - Math.exp(-dt / 0.7));
    } else {
      tg.fill(0);
      this._deadT = 0;
    }

    /* onset: jumlah kenaikan spektrum antar frame, dinormalisasi puncak adaptif. Tetap hidup pada lagu yang dikompresi keras. */
    let fl = 0;
    for (let i = 0; i < N; i++) { const d = tg[i] - this._prevTg[i]; if (d > 0) fl += d; this._prevTg[i] = tg[i]; }
    this._fluxMax = Math.max(fl, this._fluxMax * Math.exp(-dt / 3), 0.5);
    const onT = live ? clamp01(fl / this._fluxMax) : 0;
    this.onset += (onT - this.onset) * (1 - Math.exp(-dt / (onT > this.onset ? 0.012 : 0.1)));

    /* attack cepat, release lambat; tanpa audio meluruh halus ke 0 (baseline kecil digambar oleh template) */
    const aAtk = 1 - Math.exp(-dt / 0.03);
    const aRel = 1 - Math.exp(-dt / (live ? 0.16 : 0.3));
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
    this.energyRel += (relT - this.energyRel) * (1 - Math.exp(-dt / (relT > this.energyRel ? 0.02 : 0.09)));
    this.energy += (totalT - this.energy) * (1 - Math.exp(-dt / (totalT > this.energy ? 0.025 : 0.12)));

    /* bass pulse: energi sub + lonjakan transient (flux), attack sangat cepat */
    const subRaw = this.bands.sub;
    const flux = Math.max(0, bandT.sub - this._lastSub);
    this._lastSub = live ? bandT.sub : this._lastSub * 0.9;
    const pt = live ? clamp01(0.5 * subRaw * subRaw + 2.4 * flux) : 0;
    const pa = 1 - Math.exp(-dt / 0.02);
    const pr = 1 - Math.exp(-dt / 0.17);
    this.pulse += (pt - this.pulse) * (pt > this.pulse ? pa : pr);

    /* riwayat 30 Hz: campuran loudness, bass, dan mid agar dinamika ketukan dan vokal terlihat */
    if (live) {
      /* komponen relatif (ketukan) dominan, komponen absolut menjaga bentuk keseluruhan */
      const mix = 0.5 * this.bands.sub + 0.2 * this.bands.low + 0.2 * this.bands.mid + 0.1 * this.bands.high;
      const e0 = 0.5 * this.onset + 0.14 * this.pulse + 0.14 * this.energyRel + 0.12 * mix + 0.1 * this.energy;
      /* regangkan rentang tengah agar selisih ketukan terlihat jelas dan puncak tidak menempel di atas */
      const e = Math.pow(clamp01((e0 - 0.2) / 0.62), 1.05);
      this._acc += dt;
      while (this._acc >= 1 / HIST_HZ) {
        this._acc -= 1 / HIST_HZ;
        this.hist.copyWithin(0, 1);
        this.hist[HIST - 1] = e;
      }
    } else {
      /* jeda: seluruh riwayat turun halus ke baseline, bukan beku atau patah */
      const k = Math.exp(-dt / 0.22);
      for (let i = 0; i < HIST; i++) if (this.hist[i] > 0) this.hist[i] = this.hist[i] * k < 0.004 ? 0 : this.hist[i] * k;
      this._acc = 0;
    }

    this.settling = max > 0.004 || this.pulse > 0.004 || this.energy > 0.004 || this.energyRel > 0.004 || this.onset > 0.004 || this.hist.some((v) => v > 0.004);
    if (!this.settling) { this.cur.fill(0); this.pulse = 0; this.energy = 0; this.energyRel = 0; this.onset = 0; }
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

  /* n nilai terakhir, terlama ke terbaru; -1 = belum ada data */
  getHistory(n) {
    const out = new Array(n);
    const start = HIST - n;
    for (let i = 0; i < n; i++) out[i] = start + i >= 0 ? this.hist[start + i] : -1;
    return out;
  }

  /* kosongkan riwayat saat lagu baru dimuat */
  resetHistory() {
    this.hist.fill(-1);
  }
}
