// 四境的声音，全部现场合成，不用录音：
// 江雪＝风与落雪的沙沙声、几声低低的琴；塞上＝大风与一支羌笛；枫桥＝水声、夜半钟、乌啼；春江＝潮声与拨弦。
const PENTA = {
  jiangxue: [110.0, 130.81, 146.83, 164.81, 196.0, 220.0, 261.63],         // A 羽，低
  saishang: [329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99],        // E 羽，笛子音区
  fengqiao: [146.83, 174.61, 196.0, 220.0, 261.63, 293.66],
  chunjiang: [146.83, 164.81, 185.0, 220.0, 246.94, 293.66, 329.63, 369.99, 440.0],
};

export class HomeAudio {
  constructor() { this.ctx = null; this.on = true; this.cur = null; this.next = {}; }

  start(id) {
    if (!this.on) return;
    if (this.ctx) { this.ctx.resume(); this.switchTo(id); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = 0;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
    this.master.connect(comp).connect(c.destination);
    this.master.gain.setTargetAtTime(0.85, c.currentTime, 1.2);
    this.verb = c.createConvolver(); this.verb.buffer = this.impulse(4.5);
    const vg = c.createGain(); vg.gain.value = 0.6; this.verb.connect(vg).connect(this.master);
    this.noise = this.noiseBuf(6);
    this.buses = {};
    for (const k of Object.keys(PENTA)) {
      const g = c.createGain(); g.gain.value = 0; g.connect(this.master); g.connect(this.verb);
      this.buses[k] = { g, beds: [] };
    }
    this.bedJiangxue(); this.bedSaishang(); this.bedFengqiao(); this.bedChunjiang();
    this.plucks = {};
    for (const k of Object.keys(PENTA)) this.plucks[k] = PENTA[k].map((f) => this.ks(f, k === 'jiangxue' ? 7 : 5));
    this.switchTo(id);
  }

  setOn(on) {
    this.on = on;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(on ? 0.85 : 0, this.ctx.currentTime, 0.4);
  }

  switchTo(id) {
    this.cur = id;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const [k, b] of Object.entries(this.buses)) b.g.gain.setTargetAtTime(k === id ? 1 : 0, t, k === id ? 1.2 : 0.8);
    this.next[id] = t + 1.5;
  }

  // ---------- 底子 ----------
  noiseBuf(sec) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18; }
      const f = Math.floor(c.sampleRate * 0.25);
      for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); }
    }
    return b;
  }
  impulse(sec) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2) * (i < 400 ? i / 400 : 1); }
    return b;
  }
  loop(off = 0) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(0, off % 5); return s; }
  filt(type, f, q = 0.7) { const x = this.ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; }
  lfoOn(param, rate, depth) { const o = this.ctx.createOscillator(); o.frequency.value = rate; const g = this.ctx.createGain(); g.gain.value = depth; o.connect(g).connect(param); o.start(); return o; }
  bed(bus, src, ...nodes) { let n = src; for (const x of nodes) { n.connect(x); n = x; } n.connect(bus.g); return n; }

  bedJiangxue() {
    const b = this.buses.jiangxue, c = this.ctx;
    const wg = c.createGain(); wg.gain.value = 0.22;
    const bp = this.filt('bandpass', 420, 0.8); this.lfoOn(bp.frequency, 0.05, 160); this.lfoOn(wg.gain, 0.08, 0.1);
    this.bed(b, this.loop(0), bp, wg);
    const hg = c.createGain(); hg.gain.value = 0.035; b.hiss = hg;
    this.bed(b, this.loop(1.3), this.filt('highpass', 4200, 0.5), hg);
  }
  bedSaishang() {
    const b = this.buses.saishang, c = this.ctx;
    const wg = c.createGain(); wg.gain.value = 0.32; b.wind = wg;
    const lp = this.filt('lowpass', 340, 0.6); this.lfoOn(lp.frequency, 0.07, 140); this.lfoOn(wg.gain, 0.11, 0.14);
    this.bed(b, this.loop(2.1), lp, wg);
    const dr = c.createGain(); dr.gain.value = 0.035;
    for (const f of [82.41, 123.47]) { const o = c.createOscillator(); o.frequency.value = f; o.connect(dr); o.start(); }
    this.bed(b, dr, this.filt('lowpass', 260));
  }
  bedFengqiao() {
    const b = this.buses.fengqiao, c = this.ctx;
    const g = c.createGain(); g.gain.value = 0.12;
    const bp = this.filt('bandpass', 850, 0.9); this.lfoOn(g.gain, 0.31, 0.07); this.lfoOn(bp.frequency, 0.17, 250);
    this.bed(b, this.loop(3.3), bp, g);
    const lg = c.createGain(); lg.gain.value = 0.1;
    this.bed(b, this.loop(0.7), this.filt('lowpass', 260), lg);
  }
  bedChunjiang() {
    const b = this.buses.chunjiang, c = this.ctx;
    const g = c.createGain(); g.gain.value = 0.5; b.tide = g;
    const sw = c.createGain(); sw.gain.value = 0.55; this.lfoOn(sw.gain, 0.105, 0.42);
    this.bed(b, this.loop(4.1), this.filt('lowpass', 520, 0.3), sw, g);
  }

  // ---------- 乐音 ----------
  ks(freq, sec = 5) {
    const c = this.ctx, sr = c.sampleRate, len = Math.floor(sr * sec), b = c.createBuffer(1, len, sr), d = b.getChannelData(0);
    const N = Math.round(sr / freq), ring = new Float32Array(N);
    let last = 0;
    for (let i = 0; i < N; i++) { last = last * 0.5 + (Math.random() * 2 - 1) * 0.5; ring[i] = last; }
    let idx = 0; const decay = 0.9975 - (freq / 700) * 0.0012;
    for (let i = 0; i < len; i++) { const nx = (idx + 1) % N; d[i] = ring[idx]; ring[idx] = (ring[idx] + ring[nx]) * 0.5 * decay; idx = nx; }
    for (let i = 0; i < Math.min(len, 260); i++) d[i] += (Math.random() * 2 - 1) * 0.2 * (1 - i / 260);
    return b;
  }
  pluck(id, i, when, vel, bend = 0) {
    const c = this.ctx, s = c.createBufferSource();
    s.buffer = this.plucks[id][i];
    if (bend) { s.playbackRate.setValueAtTime(1, when + 0.3); s.playbackRate.linearRampToValueAtTime(Math.pow(2, bend / 12), when + 0.65); }
    const g = c.createGain(); g.gain.setValueAtTime(vel * 0.3, when); g.gain.setTargetAtTime(0, when + 2.6, 0.9);
    s.connect(g).connect(this.buses[id].g);
    s.start(when); s.stop(when + 7);
  }
  flute(f, when, dur, vel = 0.12) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2; const g2 = c.createGain(); g2.gain.value = 0.18;
    const vib = c.createOscillator(); vib.frequency.value = 5.2; const vd = c.createGain(); vd.gain.setValueAtTime(0, when); vd.gain.linearRampToValueAtTime(f * 0.012, when + dur * 0.6);
    vib.connect(vd); vd.connect(o.frequency); vd.connect(o2.frequency);
    const g = c.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vel, when + 0.25); g.gain.setValueAtTime(vel, when + dur - 0.4); g.gain.linearRampToValueAtTime(0, when + dur);
    const br = c.createBufferSource(); br.buffer = this.noise; const bf = this.filt('bandpass', f * 1.5, 3); const bg = c.createGain(); bg.gain.value = 0.25;
    br.connect(bf).connect(bg).connect(g);
    o.connect(g); o2.connect(g2).connect(g);
    // 起音从下方滑上来，像吹孔里的气
    o.frequency.setValueAtTime(f * 0.94, when); o.frequency.linearRampToValueAtTime(f, when + 0.18);
    g.connect(this.buses.saishang.g);
    for (const n of [o, o2, vib]) { n.start(when); n.stop(when + dur + 0.1); }
    br.start(when, Math.random() * 3); br.stop(when + dur + 0.1);
  }
  bell(when, vel = 0.5) {
    // 寺钟：一组不成谐和的泛音，各自衰减，带一点拍频
    const c = this.ctx, f0 = 98;
    const parts = [[0.5, 1.0, 9], [1.0, 0.8, 7], [1.183, 0.5, 6], [1.506, 0.45, 5], [2.0, 0.35, 4.5], [2.74, 0.25, 3.5], [3.76, 0.16, 2.5], [5.1, 0.1, 1.6]];
    for (const [r, a, dec] of parts) {
      for (const det of [-0.6, 0.6]) {
        const o = c.createOscillator(); o.frequency.value = f0 * r + det;
        const g = c.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vel * a * 0.12, when + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, when + dec);
        o.connect(g).connect(this.buses.fengqiao.g); o.start(when); o.stop(when + dec + 0.1);
      }
    }
    const s = c.createBufferSource(); s.buffer = this.noise; const f = this.filt('bandpass', 600, 2); const g = c.createGain();
    g.gain.setValueAtTime(vel * 0.4, when); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.25);
    s.connect(f).connect(g).connect(this.buses.fengqiao.g); s.start(when); s.stop(when + 0.3);
  }
  caw(when, bus = 'fengqiao', pitch = 1) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(620 * pitch, when); o.frequency.exponentialRampToValueAtTime(380 * pitch, when + 0.28);
    const f1 = this.filt('bandpass', 1300, 4), f2 = this.filt('bandpass', 2300, 5);
    const g = c.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.09, when + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.32);
    o.connect(f1).connect(g); o.connect(f2).connect(g); g.connect(this.buses[bus].g);
    o.start(when); o.stop(when + 0.35);
  }
  splash(bus, s = 1) {
    const c = this.ctx, t = c.currentTime, n = Math.floor(c.sampleRate * 0.5), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6);
    const src = c.createBufferSource(); src.buffer = b; const f = this.filt('bandpass', 1000 + Math.random() * 800, 1.2); const g = c.createGain(); g.gain.value = 0.25 * s;
    src.connect(f).connect(g).connect(this.buses[bus].g); src.start(t);
  }

  // ---------- 点字时的声音 ----------
  cue(id, act) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    if (id === 'fengqiao' && act === 'bell') this.bell(t + 0.05, 0.9);
    if (id === 'fengqiao' && act === 'crows') [0, 0.42, 0.8, 1.6, 2.0].forEach((d, i) => this.caw(t + d, 'fengqiao', 1 - i * 0.03));
    if (id === 'jiangxue' && (act === 'fish' || act === 'old')) { this.splash('jiangxue', 0.6); setTimeout(() => this.splash('jiangxue', 0.8), 900); }
    if (id === 'jiangxue' && act === 'snow') this.buses.jiangxue.hiss.gain.setTargetAtTime(0.09, t, 0.6), this.buses.jiangxue.hiss.gain.setTargetAtTime(0.035, t + 5, 3);
    if (id === 'saishang' && act === 'wind') this.buses.saishang.wind.gain.setTargetAtTime(0.7, t, 0.5), this.buses.saishang.wind.gain.setTargetAtTime(0.32, t + 4, 2);
    if (id === 'saishang' && act === 'geese') [0, 0.5, 1.3, 1.7].forEach((d) => this.caw(t + d, 'saishang', 0.62));
    if (id === 'saishang' && act === 'smoke') this.flute(PENTA.saishang[2], t + 0.1, 3.2, 0.11);
    if (id === 'chunjiang' && act === 'tide') this.buses.chunjiang.tide.gain.setTargetAtTime(0.95, t, 0.8), this.buses.chunjiang.tide.gain.setTargetAtTime(0.5, t + 6, 3);
    if (id === 'chunjiang' && (act === 'moon' || act === 'glitter')) [0, 0.14, 0.28].forEach((d, i) => this.pluck('chunjiang', 5 + i, t + d, 0.3));
  }

  // ---------- 每帧：随机写一点音乐 ----------
  update(id, dt) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.on) return;
    const t = this.ctx.currentTime;
    if (!(t > (this.next[id] ?? 0))) return;
    const sc = PENTA[id];
    this.step = Math.max(0, Math.min(sc.length - 1, (this.step ?? 3) + Math.round((Math.random() - 0.5) * 3)));
    if (id === 'jiangxue') { this.pluck(id, this.step, t + 0.05, 0.35, Math.random() < 0.3 ? 2 : 0); this.next[id] = t + 4 + Math.random() * 5; }
    if (id === 'chunjiang') { this.pluck(id, this.step, t + 0.05, 0.4, Math.random() < 0.2 ? 2 : 0); this.next[id] = t + 1.8 + Math.random() * 3; }
    if (id === 'saishang') {
      let w = t + 0.1;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) { const d = 1.0 + Math.random() * 1.6; this.flute(sc[Math.max(0, Math.min(sc.length - 1, this.step + k - 1))], w, d); w += d * 0.92; }
      this.next[id] = w + 5 + Math.random() * 6;
    }
    if (id === 'fengqiao') {
      if (Math.random() < 0.35) this.bell(t + 0.1, 0.45); else this.pluck(id, this.step, t + 0.05, 0.25);
      this.next[id] = t + 7 + Math.random() * 8;
    }
  }
}
