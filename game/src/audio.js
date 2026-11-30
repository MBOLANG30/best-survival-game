// Emberwild Hollow — all sound is synthesised with Web Audio, no files.
// One clear job: tiny named effects the game triggers (chop, pickup, craft,
// wolf growl, hurt, dawn) plus a mute toggle. Audio starts only after the
// player's first click or key, so browsers allow it.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._unlock = () => this.ensure();
    window.addEventListener('pointerdown', this._unlock, { once: true });
    window.addEventListener('keydown', this._unlock, { once: true });
  }

  ensure() {
    if (!this.ctx) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioContext();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, dur, type, vol, slideTo) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  _noise(dur, vol, lowFreq) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
  }

  chop() { this._noise(0.09, 0.25, 900); this._tone(140, 0.08, 'square', 0.08, 70); }
  pickup() { this._tone(660, 0.09, 'sine', 0.16, 990); }
  eat() { this._tone(420, 0.07, 'triangle', 0.14, 300); this._tone(520, 0.08, 'triangle', 0.12, 380); }
  craft() { this._tone(523, 0.12, 'triangle', 0.16); setTimeout(() => this._tone(784, 0.16, 'triangle', 0.16), 90); }
  build() { this._noise(0.18, 0.2, 500); this._tone(196, 0.2, 'triangle', 0.14, 262); }
  hit() { this._noise(0.12, 0.3, 1400); this._tone(220, 0.1, 'sawtooth', 0.1, 110); }
  hurt() { this._tone(180, 0.25, 'sawtooth', 0.18, 70); }
  wolfDie() { this._tone(320, 0.3, 'sawtooth', 0.12, 60); }
  growl() { this._tone(85, 0.5, 'sawtooth', 0.1, 55); }
  dawn() { this._tone(392, 0.15, 'sine', 0.14); setTimeout(() => this._tone(523, 0.2, 'sine', 0.14), 120); setTimeout(() => this._tone(659, 0.28, 'sine', 0.12), 260); }
  dusk() { this._tone(330, 0.2, 'sine', 0.12, 220); setTimeout(() => this._tone(247, 0.3, 'sine', 0.12), 160); }
  gameOver() { this._tone(392, 0.3, 'triangle', 0.14, 196); setTimeout(() => this._tone(262, 0.5, 'triangle', 0.14), 280); }
  click() { this._tone(800, 0.05, 'sine', 0.1); }
}
