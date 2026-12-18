import { Visualizer } from './visualizer.js';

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
    this.audio.volume = this.volume;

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
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.source = this.ctx.createMediaElementSource(this.audio);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.78;
    this.analyser.minDecibels = -90;
    this.analyser.maxDecibels = -25;
    this.dest = this.ctx.createMediaStreamDestination();
    this.monitor = this.ctx.createGain();
    this.source.connect(this.analyser);
    this.analyser.connect(this.monitor);
    this.monitor.connect(this.ctx.destination);
    /* jalur khusus rekaman: tidak terpengaruh volume elemen audio saat export */
    this.analyser.connect(this.dest);
  }

  async load(file) {
    this.pause();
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
      this._ensureGraph();
      const buf = await file.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(buf.slice(0));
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
    this._ensureGraph();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    if (this.audio.ended) this.audio.currentTime = 0;
    if (this.audio.paused) {
      try { await this.audio.play(); } catch (e) { if (e.name !== 'AbortError') throw e; }
    }
  }

  /* 0 = senyap di speaker (dipakai saat export), 1 = normal. Rekaman tidak terpengaruh. */
  setMonitor(v) {
    this._ensureGraph();
    this.monitor.gain.value = v;
  }

  pause() { if (!this.audio.paused) this.audio.pause(); }

  async toggle() { return this.playing ? this.pause() : this.play(); }

  seek(sec) {
    if (!this.hasAudio || !this.duration) return;
    this.audio.currentTime = Math.max(0, Math.min(this.duration - 0.01, sec));
    this._emit();
  }

  seekRatio(p) { this.seek(p * this.duration); }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    this.audio.volume = this.volume;
  }
}
