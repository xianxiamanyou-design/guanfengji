// 声音全部现场合成，不用任何录音：潮声、江风、筝一样的拨弦（会按滑）、一层很低的持续音。
// 好处：没有版权问题，也不需要下载音频文件。

const SCALE = [146.83, 164.81, 185.0, 220.0, 246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33]; // D 宫五声：D E F# A B …

export class NightAudio {
  constructor() {
    this.ctx = null;
    this.on = true;
    this.started = false;
    this.nextNote = 0;
    this.step = 5;
    this.density = 0.5;
  }

  start() {
    if (this.started) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.started = true;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);
    this.master.gain.linearRampToValueAtTime(this.on ? 0.9 : 0, ctx.currentTime + 4);

    // 混响
    this.verb = ctx.createConvolver();
    this.verb.buffer = this.impulse(4.2);
    this.verbGain = ctx.createGain();
    this.verbGain.gain.value = 0.55;
    this.verb.connect(this.verbGain).connect(this.master);

    const noise = this.noiseBuffer(6);

    // 潮声：低通噪声 + 缓慢起伏
    this.waveGain = ctx.createGain();
    this.waveGain.gain.value = 0.0;
    const w1 = this.loop(noise), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.3;
    const swell = ctx.createGain(); swell.gain.value = 0.55;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.105;
    const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.42;
    lfo.connect(lfoAmt).connect(swell.gain);
    w1.connect(lp).connect(swell).connect(this.waveGain);
    // 近岸的拍打：更亮一点
    const w2 = this.loop(noise, 2.3), bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.6;
    const lap = ctx.createGain(); lap.gain.value = 0.08;
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.23;
    const lfo2Amt = ctx.createGain(); lfo2Amt.gain.value = 0.07;
    lfo2.connect(lfo2Amt).connect(lap.gain);
    w2.connect(bp).connect(lap).connect(this.waveGain);
    this.waveGain.connect(this.master);
    this.waveGain.connect(this.verb);
    lfo.start(); lfo2.start();

    // 江风
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0;
    const w3 = this.loop(noise, 4.1), wb = ctx.createBiquadFilter();
    wb.type = 'bandpass'; wb.frequency.value = 380; wb.Q.value = 0.9;
    this.windFilter = wb;
    w3.connect(wb).connect(this.windGain).connect(this.master);

    // 持续音：D2 + A2，几乎听不见，只是让夜有一个底
    this.drone = ctx.createGain();
    this.drone.gain.value = 0;
    for (const [f, g] of [[73.42, 0.5], [110, 0.32], [146.83, 0.12]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      o.detune.value = (Math.random() - 0.5) * 6;
      const og = ctx.createGain(); og.gain.value = g;
      o.connect(og).connect(this.drone); o.start();
    }
    const dl = ctx.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 300;
    this.drone.connect(dl).connect(this.master);
    dl.connect(this.verb);
    this.drone.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 8);

    // 拨弦音色：Karplus–Strong 预渲染
    this.plucks = SCALE.map((f) => this.ks(f));
    this.nextNote = ctx.currentTime + 2.5;
  }

  setOn(on) {
    this.on = on;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(on ? 0.9 : 0, t, 0.4);
  }

  noiseBuffer(sec) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let b0 = 0, b1 = 0, b2 = 0; // 粉噪声
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
      }
      // 首尾交叉淡化，循环无缝
      const f = Math.floor(ctx.sampleRate * 0.25);
      for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); }
    }
    return b;
  }

  loop(buf, offset = 0) {
    const s = this.ctx.createBufferSource();
    s.buffer = buf; s.loop = true;
    s.start(0, offset % buf.duration);
    return s;
  }

  impulse(sec) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2) * (i < 400 ? i / 400 : 1);
    }
    return b;
  }

  ks(freq) {
    const ctx = this.ctx, sr = ctx.sampleRate, len = Math.floor(sr * 5);
    const b = ctx.createBuffer(1, len, sr);
    const d = b.getChannelData(0);
    const N = Math.round(sr / freq);
    const ring = new Float32Array(N);
    let last = 0;
    for (let i = 0; i < N; i++) { const w = Math.random() * 2 - 1; last = last * 0.5 + w * 0.5; ring[i] = last; } // 偏软的起音
    let idx = 0;
    const decay = 0.9968 - (freq / 600) * 0.0012;
    for (let i = 0; i < len; i++) {
      const nx = (idx + 1) % N;
      const v = (ring[idx] + ring[nx]) * 0.5 * decay;
      d[i] = ring[idx];
      ring[idx] = v;
      idx = nx;
    }
    // 起音加一点“指甲”感
    for (let i = 0; i < Math.min(len, 300); i++) d[i] += (Math.random() * 2 - 1) * 0.25 * (1 - i / 300);
    return b;
  }

  pluck(i, when, vel = 0.5, bend = 0) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource();
    s.buffer = this.plucks[i];
    if (bend) {
      // 按滑：先在原音，再往上推一点（或从上滑下来）
      s.playbackRate.setValueAtTime(1, when);
      s.playbackRate.setValueAtTime(1, when + 0.25);
      s.playbackRate.linearRampToValueAtTime(Math.pow(2, bend / 12), when + 0.55);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(vel * 0.32, when);
    g.gain.setTargetAtTime(0, when + 2.2, 0.8);
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p) { p.pan.value = (i / SCALE.length - 0.5) * 0.7; s.connect(g).connect(p); p.connect(this.master); p.connect(this.verb); }
    else { s.connect(g); g.connect(this.master); g.connect(this.verb); }
    s.start(when);
    s.stop(when + 5);
  }

  splash(strength = 1) {
    if (!this.ctx || !this.on) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = Math.floor(ctx.sampleRate * 0.5);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6);
    const s = ctx.createBufferSource(); s.buffer = b;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 900; f.Q.value = 1.2;
    const g = ctx.createGain(); g.gain.value = 0.22 * strength;
    s.connect(f).connect(g); g.connect(this.master); g.connect(this.verb);
    s.start(t);
  }

  // 每帧调用：随章节调整音乐的疏密与音区，随镜头高度调整潮与风
  update(p, camY) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx, t = ctx.currentTime;
    const high = Math.min(1, Math.max(0, (camY - 20) / 180));
    this.waveGain.gain.setTargetAtTime((0.55 + 0.45 * p.wave) * (1 - 0.75 * high), t, 0.8);
    this.windGain.gain.setTargetAtTime(0.05 + 0.18 * high + 0.06 * (p.sway - 1), t, 1.2);
    this.windFilter.frequency.setTargetAtTime(320 + 260 * high, t, 2);

    // 音乐：每章一个疏密与音区
    const ch = p.ch;
    const dens = [0.45, 0.6, 0.75, 0.7, 0.6, 0.65, 0.7, 0.55, 0.35][ch] ?? 0.5;
    const center = [5, 6, 7, 5, 4, 5, 6, 4, 3][ch] ?? 5;
    if (t > this.nextNote - 0.1) {
      const when = Math.max(t + 0.05, this.nextNote);
      // 随机游走，偏向本章的音区
      this.step += Math.round((Math.random() - 0.5) * 3 + (center - this.step) * 0.25);
      this.step = Math.max(0, Math.min(SCALE.length - 1, this.step));
      const bend = Math.random() < 0.22 ? (Math.random() < 0.5 ? 2 : 1) : 0;
      this.pluck(this.step, when, 0.35 + Math.random() * 0.35, bend);
      if (Math.random() < 0.3 && this.step > 1) this.pluck(this.step - 2, when + 0.09, 0.22); // 偶尔带一个低音
      if (Math.random() < 0.18) {
        // 一串轮指似的快音
        for (let k = 1; k <= 3; k++) this.pluck(Math.min(SCALE.length - 1, this.step + (k % 2)), when + k * 0.13, 0.14);
      }
      const gap = (1.4 + Math.random() * 2.8) / dens;
      this.nextNote = when + gap;
    }
  }
}
