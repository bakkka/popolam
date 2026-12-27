// Негромкие синтезированные звуки на Web Audio API — без внешних файлов.
// Все звуки короткие и тихие; громкость регулируется общим master-гейном.

const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

class SoundEngine {
  enabled = true;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;

  private ensure(): AudioContext | null {
    if (!this.enabled) return null;
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 4600;
        filter.Q.value = 0.35;
        this.master.connect(filter);
        filter.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  }

  setEnabled(value: boolean): void {
    this.enabled = value;
    if (!value && this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend();
    }
  }

  unlock(): void {
    this.ensure();
  }

  private tone(
    freq: number,
    delay: number,
    dur: number,
    vol: number,
    type: OscillatorType = 'sine',
    slideTo?: number,
  ): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + Math.max(0, delay);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    }
    const attack = Math.min(0.014, dur * 0.25);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.04);
  }

  /** Мягкий «плек»: синус + немного треугольника и октава сверху */
  private pluck(freq: number, delay: number, dur: number, vol: number): void {
    this.tone(freq, delay, dur, vol, 'sine');
    this.tone(freq, delay, dur * 0.55, vol * 0.28, 'triangle');
    this.tone(freq * 2, delay, dur * 0.42, vol * 0.14, 'sine');
  }

  click(): void {
    this.tone(680, 0, 0.05, 0.028, 'sine', 780);
  }

  start(): void {
    this.pluck(392, 0, 0.12, 0.035);
    this.pluck(523.25, 0.05, 0.14, 0.03);
  }

  /** Шаг по линии: пентатоника, каждая следующая точка чуть выше */
  step(index: number, delay = 0): void {
    const f = PENTA[Math.min(PENTA.length - 1, Math.max(0, index))];
    this.pluck(f, delay, 0.14, 0.05);
  }

  back(): void {
    this.tone(330, 0, 0.08, 0.025, 'sine', 294);
  }

  reset(): void {
    this.tone(440, 0, 0.07, 0.026, 'sine', 349);
    this.tone(349, 0.05, 0.08, 0.02, 'sine', 294);
  }

  hint(): void {
    this.pluck(659.25, 0, 0.22, 0.045);
    this.pluck(880, 0.085, 0.28, 0.045);
    this.tone(1318.5, 0.11, 0.22, 0.012, 'sine');
  }

  invalid(): void {
    this.tone(196, 0, 0.14, 0.05, 'sine', 147);
    this.tone(155, 0.085, 0.18, 0.04, 'sine', 128);
    this.tone(98, 0.06, 0.16, 0.02, 'triangle', 82);
  }

  success(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.pluck(f, i * 0.085, i === 3 ? 0.5 : 0.24, 0.05));
    this.pluck(261.63, 0.02, 0.42, 0.025);
    this.tone(1568, 0.32, 0.3, 0.012, 'sine');
  }
}

export const sound = new SoundEngine();
