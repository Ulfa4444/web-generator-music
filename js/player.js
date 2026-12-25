import { Visualizer } from './visualizer.js';

/* createMediaElementSource hanya boleh dipanggil sekali per elemen <audio>; simpan hasilnya agar tidak error saat dipanggil ulang */
const SOURCES = new WeakMap();
const TAG = '[xsaai5dx]';

/*
  Pemutar audio berbasis satu elemen <audio> + satu AudioContext.
  - Tidak ada "double play": setiap aksi melewati satu jalur play()/pause().
  - Durasi hanya dipakai bila finite (anti NaN). File tanpa metadata durasi didekode untuk mendapat durasi asli.
  - Node analyser dan MediaStreamDestination dipakai bersama oleh preview dan export.
*/
export class Player {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.audio.crossOrigin = 'anonymous';
    this.duration = 0;
    this.url = null;
    this.ctx = null;
    this.analyser = null;
    this.dest = null;
    this.viz = new Visualizer(this);
    this._seeking = false;
    this._listeners = new Set();
    this.volume = 0.7;
    /* volume pengguna diatur lewat GainNode (setelah titik rekam), elemen audio selalu 1
       supaya level rekaman tidak ikut mengecil atau hilang saat slider volume rendah. */
    this.audio.volume = 1;
    this.graphFailed = false;

    const a = this.audio;
    a.addEventListener('loadedmetadata', () => this._syncDuration());
    a.addEventListener('durationchange', () => this._syncDuration());
    a.addEventListener('play', () => this._emit());
    a.addEventListener('pause', () => this._emit());
    a.addEventListener('ended', () => this._emit());
    a.addEventListener('error', () => this._emit());
  }

  on(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); }
  _emit() { this._listeners.forEach((fn) => fn()); }

  _syncDuration() {
    const d = this.audio.duration;
    if (Number.isFinite(d) && d > 0) {
      this.duration = d;
      this._emit();
    }
  }

  get hasAudio() { return !!this.url; }
  get playing() { return !this.audio.paused && !this.audio.ended; }
  get time() {
    const t = this.audio.currentTime;
    return Number.isFinite(t) ? Math.min(t, this.duration || t) : 0;
  }
  get progress() { return this.duration > 0 ? Math.min(1, this.time / this.duration) : 0; }

  _ensureGraph() {
    if (this.ctx || this.graphFailed) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      const hit = SOURCES.get(this.audio);
      if (hit && hit.ctx === this.ctx) this.source = hit.node;
      else {
        this.source = this.ctx.createMediaElementSource(this.audio);
        SOURCES.set(this.audio, { ctx: this.ctx, node: this.source });
      }
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.78;
      /* rentang lebar: lagu yang dimaster keras tidak terpotong di batas atas */
      this.analyser.minDecibels = -100;
      this.analyser.maxDecibels = 0;
      this.dest = this.ctx.createMediaStreamDestination();
      this.userGain = this.ctx.createGain();
      this.userGain.gain.value = this.volume;
      this.monitor = this.ctx.createGain();
      this.source.connect(this.analyser);
      /* jalur dengar: analyser -> volume pengguna -> monitor -> speaker */
      this.analyser.connect(this.userGain);
      this.userGain.connect(this.monitor);
      this.monitor.connect(this.ctx.destination);
      /* jalur rekam: level penuh, tidak terpengaruh volume pengguna maupun monitor.
         recGain memungkinkan fade mikro di awal/akhir rekaman (cegah pop di detik 0). */
      this.recGain = this.ctx.createGain();
      this.recGain.gain.value = 1;
      this.analyser.connect(this.recGain);
      this.recGain.connect(this.dest);
      this.ctx.addEventListener('statechange', () => {
        if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') this._wantRunning && this.ctx.resume().catch(() => {});
      });
    } catch (e) {
      console.error(`${TAG} Web Audio gagal dibuat, visualizer dan audio export dinonaktifkan:`, e);
      /* tanpa Web Audio: audio tetap bisa diputar lewat elemen, hanya visualizer dan export audio yang hilang */
      this.ctx = null;
      this.graphFailed = true;
      this.audio.volume = this.volume;
    }
  }

  /* Dipanggil langsung di dalam handler klik: membuat graph dan membangunkan AudioContext selagi gesture masih aktif */
  unlock() {
    this._wantRunning = true;
    this._ensureGraph();
    if (this.ctx && this.ctx.state !== 'running') return this.ctx.resume().catch(() => {});
    return Promise.resolve();
  }

  get recordable() { return !!this.dest; }

  /* trek audio untuk MediaRecorder: 'graph' = dari Web Audio, 'element' = langsung dari elemen audio */
  recordTracks(mode = 'graph') {
    if (mode === 'element') {
      const a = this.audio;
      const cs = a.captureStream ? a.captureStream() : a.mozCaptureStream ? a.mozCaptureStream() : null;
      return cs ? cs.getAudioTracks() : [];
    }
    return this.dest ? this.dest.stream.getAudioTracks() : [];
  }

  /* ramp gain jalur rekam ke nilai v dalam sec detik (0 = langsung) */
  setRecordGain(v, sec = 0) {
    if (!this.recGain || !this.ctx) return;
    const g = this.recGain.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    if (sec > 0) g.linearRampToValueAtTime(v, t + sec);
    else g.setValueAtTime(v, t);
  }

  /* Kembali ke awal sekali saja dan tunggu sampai seek benar-benar selesai */
  async rewind() {
    const a = this.audio;
    if (a.currentTime > 0.001) {
      await new Promise((resolve) => {
        const done = () => { a.removeEventListener('seeked', done); clearTimeout(to); resolve(); };
        const to = setTimeout(done, 1500);
        a.addEventListener('seeked', done);
        a.currentTime = 0;
      });
    }
    if (a.readyState < 3) {
      await new Promise((resolve) => {
        const done = () => { a.removeEventListener('canplay', done); clearTimeout(to); resolve(); };
        const to = setTimeout(done, 2000);
        a.addEventListener('canplay', done);
      });
    }
    this._emit();
  }

  async load(file) {
    this.file = file;
    this.pause();
    this.viz.resetHistory && this.viz.resetHistory();
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = URL.createObjectURL(file);
    this.duration = 0;
    this.audio.src = this.url;
    this.audio.load();

    await new Promise((resolve, reject) => {
      const ok = () => { cleanup(); resolve(); };
      const bad = () => { cleanup(); reject(new Error('Format audio tidak didukung browser ini')); };
      const cleanup = () => {
        this.audio.removeEventListener('loadedmetadata', ok);
        this.audio.removeEventListener('error', bad);
      };
      this.audio.addEventListener('loadedmetadata', ok);
      this.audio.addEventListener('error', bad);
    });

    /* Beberapa file (VBR mp3, webm) melaporkan Infinity/NaN: cari durasi sebenarnya */
    if (!Number.isFinite(this.audio.duration) || this.audio.duration <= 0) {
      await this._probeDuration(file);
    } else {
      this.duration = this.audio.duration;
    }
    this._emit();
    return this.duration;
  }

  async _probeDuration(file) {
    try {
      /* OfflineAudioContext tidak butuh gesture pengguna, jadi tidak memicu peringatan autoplay di Console */
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const buf = await file.arrayBuffer();
      const decoded = await new OAC(1, 1, 44100).decodeAudioData(buf.slice(0));
      this.duration = decoded.duration;
    } catch {
      /* trik seek ke akhir untuk memaksa browser menghitung durasi */
      await new Promise((r) => {
        const done = () => { this.audio.removeEventListener('timeupdate', done); r(); };
        this.audio.addEventListener('timeupdate', done);
        this.audio.currentTime = 1e7;
        setTimeout(r, 1500);
      });
      if (Number.isFinite(this.audio.duration)) this.duration = this.audio.duration;
      this.audio.currentTime = 0;
    }
  }

  async play() {
    if (!this.hasAudio) return;
    this._wantRunning = true;
    this._ensureGraph();
    if (this.ctx && this.ctx.state !== 'running') {
      try { await this.ctx.resume(); } catch (e) { console.warn(`${TAG} AudioContext.resume() gagal (state=${this.ctx.state}):`, e); }
    }
    if (this.audio.ended) this.audio.currentTime = 0;
    if (this.audio.paused) {
      try { await this.audio.play(); } catch (e) {
        if (e.name !== 'AbortError') { console.error(`${TAG} audio.play() ditolak:`, e); throw e; }
      }
    }
  }

  /* 0 = senyap di speaker (dipakai saat export), 1 = normal. Rekaman tidak terpengaruh. */
  setMonitor(v) {
    this._ensureGraph();
    if (this.monitor) this.monitor.gain.value = v;
  }

  pause() {
    this._wantRunning = false;
    if (!this.audio.paused) this.audio.pause();
  }

  async toggle() { return this.playing ? this.pause() : this.play(); }

  seek(sec) {
    if (!this.hasAudio || !this.duration) return;
    this.audio.currentTime = Math.max(0, Math.min(this.duration - 0.01, sec));
    this._emit();
  }

  seekRatio(p) { this.seek(p * this.duration); }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.userGain) this.userGain.gain.value = this.volume;
    else this.audio.volume = this.graphFailed ? this.volume : 1;
  }
}
