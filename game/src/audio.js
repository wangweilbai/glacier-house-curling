// Synthesised sound: no audio files, everything is generated with WebAudio.
// Silent until the first user gesture (browsers require it); screenshot mode
// never gestures, so it stays silent there too.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.slideGain = null;
    this.slideSrc = null;
    this.sweepGain = null;
    this.sweepSrc = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
    } catch {
      return false;
    }
    return true;
  }

  _noiseBuffer(seconds = 1) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  // Continuous rumble while a stone slides; call with speed 0 to fade out.
  slide(speed01) {
    if (!this.ensure() || this.muted) return;
    if (!this.slideSrc) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer(2);
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      this.slideGain = this.ctx.createGain();
      this.slideGain.gain.value = 0;
      src.connect(filter).connect(this.slideGain).connect(this.ctx.destination);
      src.start();
      this.slideSrc = src;
    }
    const target = clamp01(speed01) * 0.10;
    this.slideGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  // Brushing swish while sweeping; call with 0 to fade out.
  sweep(on) {
    if (!this.ensure() || this.muted) return;
    if (!this.sweepSrc) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer(1);
      src.loop = true;
      src.playbackRate.value = 1.7;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      filter.Q.value = 0.8;
      this.sweepGain = this.ctx.createGain();
      this.sweepGain.gain.value = 0;
      src.connect(filter).connect(this.sweepGain).connect(this.ctx.destination);
      src.start();
      this.sweepSrc = src;
    }
    this.sweepGain.gain.setTargetAtTime(on ? 0.07 : 0, this.ctx.currentTime, 0.05);
  }

  // Short stone-on-stone click, louder for harder hits.
  click(strength01) {
    if (!this.ensure() || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.07);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12 + 0.22 * clamp01(strength01), t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  // Soft thud when a stone is delivered from the hack.
  deliver() {
    if (!this.ensure() || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  // Little two-note chime when an end is scored.
  chime() {
    if (!this.ensure() || this.muted) return;
    const t0 = this.ctx.currentTime;
    [523.25, 783.99].forEach((freq, i) => {
      const t = t0 + i * 0.14;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      if (this.slideGain) this.slideGain.gain.value = 0;
      if (this.sweepGain) this.sweepGain.gain.value = 0;
    }
    return this.muted;
  }
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
