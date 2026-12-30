// Негромкие синтезированные звуки на Web Audio API — без внешних файлов.
// Все звуки короткие и тихие; громкость регулируется общим master-гейном.
// Фоновая музыка тоже синтезируется на лету (пэды, бас и «музыкальная шкатулка»
// в пентатонике до мажора) — это полностью оригинальный процедурный эмбиент
// без аудиофайлов и лицензионных ограничений.

const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

// Ноты для фоновой музыки
const M_NOTE = {
  C2: 65.41, E2: 82.41, F2: 87.31, G2: 98.0, A2: 110.0,
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0, C6: 1046.5,
};

const MUSIC_BPM = 66;
const MUSIC_BEAT = 60 / MUSIC_BPM;
const MUSIC_EIGHTH = MUSIC_BEAT / 2;
const MUSIC_BAR = MUSIC_BEAT * 4;

type ArpStep = number | null;

interface MusicChord {
  bass: number;
  pad: number[];
  arpA: ArpStep[];
  arpB: ArpStep[];
}

// 8-тактовая петля: C — Am — F — G — C — Em — F — G6.
// Аккорды и арпеджио подобраны так, чтобы музыка была светлой, спокойной
// и не отвлекала от раздумий над полем.
const MUSIC_LOOP: MusicChord[] = [
  {
    bass: M_NOTE.C2,
    pad: [M_NOTE.C3, M_NOTE.G3, M_NOTE.D4, M_NOTE.E4],
    arpA: [M_NOTE.E5, null, M_NOTE.G5, M_NOTE.D5, null, M_NOTE.E5, M_NOTE.C5, null],
    arpB: [M_NOTE.C5, null, M_NOTE.E5, M_NOTE.G5, null, M_NOTE.A5, M_NOTE.G5, null],
  },
  {
    bass: M_NOTE.A2,
    pad: [M_NOTE.A3, M_NOTE.E4, M_NOTE.C4, M_NOTE.G4],
    arpA: [M_NOTE.A4, null, M_NOTE.C5, M_NOTE.E5, null, M_NOTE.D5, M_NOTE.C5, null],
    arpB: [M_NOTE.E5, null, M_NOTE.C5, M_NOTE.A4, null, M_NOTE.C5, M_NOTE.D5, null],
  },
  {
    bass: M_NOTE.F2,
    pad: [M_NOTE.F3, M_NOTE.C4, M_NOTE.A3, M_NOTE.E4],
    arpA: [M_NOTE.A4, null, M_NOTE.C5, M_NOTE.E5, null, M_NOTE.C5, M_NOTE.A4, null],
    arpB: [M_NOTE.C5, null, M_NOTE.E5, M_NOTE.G5, null, M_NOTE.E5, M_NOTE.D5, null],
  },
  {
    bass: M_NOTE.G2,
    pad: [M_NOTE.G3, M_NOTE.D4, M_NOTE.B3, M_NOTE.E4],
    arpA: [M_NOTE.D5, null, M_NOTE.G5, M_NOTE.E5, null, M_NOTE.D5, M_NOTE.A4, null],
    arpB: [M_NOTE.E5, null, M_NOTE.D5, M_NOTE.A4, null, M_NOTE.C5, M_NOTE.D5, null],
  },
  {
    bass: M_NOTE.C2,
    pad: [M_NOTE.C3, M_NOTE.G3, M_NOTE.E4, M_NOTE.D4],
    arpA: [M_NOTE.G4, null, M_NOTE.C5, M_NOTE.E5, null, M_NOTE.D5, M_NOTE.E5, null],
    arpB: [M_NOTE.C5, null, M_NOTE.E5, M_NOTE.G5, null, M_NOTE.C6, M_NOTE.A5, null],
  },
  {
    bass: M_NOTE.E2,
    pad: [M_NOTE.E3, M_NOTE.G3, M_NOTE.B3, M_NOTE.D4],
    arpA: [M_NOTE.E5, null, M_NOTE.G5, M_NOTE.D5, null, M_NOTE.E5, M_NOTE.B4, null],
    arpB: [M_NOTE.G4, null, M_NOTE.D5, M_NOTE.E5, null, M_NOTE.G5, M_NOTE.D5, null],
  },
  {
    bass: M_NOTE.F2,
    pad: [M_NOTE.F3, M_NOTE.C4, M_NOTE.A3, M_NOTE.E4],
    arpA: [M_NOTE.A4, null, M_NOTE.C5, M_NOTE.E5, null, M_NOTE.G5, M_NOTE.E5, null],
    arpB: [M_NOTE.C5, null, M_NOTE.E5, M_NOTE.A5, null, M_NOTE.G5, M_NOTE.E5, null],
  },
  {
    bass: M_NOTE.G2,
    pad: [M_NOTE.G3, M_NOTE.D4, M_NOTE.B3, M_NOTE.E4],
    arpA: [M_NOTE.D5, null, M_NOTE.G5, M_NOTE.E5, null, M_NOTE.D5, M_NOTE.C5, null],
    arpB: [M_NOTE.B4, null, M_NOTE.D5, M_NOTE.G5, null, M_NOTE.E5, M_NOTE.D5, null],
  },
];

const MUSIC_BUS_VOLUME = 0.82;

class SoundEngine {
  enabled = true;
  private musicEnabled = true;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicChain: AudioNode[] = [];
  private musicNextBar = 0;
  private musicBar = 0;
  private musicStarted = false;
  private gestureHooked = false;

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
        if (this.musicEnabled) this.initMusicBus();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
      this.startMusicScheduler();
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Включает/выключает только фоновую музыку; звуковые эффекты продолжают работать. */
  setMusicEnabled(value: boolean): void {
    if (this.musicEnabled === value) return;
    this.musicEnabled = value;
    const ctx = this.ctx;
    if (!value) {
      const chain = this.musicChain;
      const bus = this.musicBus as GainNode | null;
      this.musicChain = [];
      this.musicBus = null;
      if (bus && ctx) {
        try {
          bus.gain.cancelScheduledValues(ctx.currentTime);
          bus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.045);
        } catch {
          // ignore
        }
      }
      if (chain.length) {
        // После короткого затухания отключаем старую шину целиком, чтобы
        // запланированные ноты и эхо не «ожили» при быстром повторном включении.
        window.setTimeout(() => {
          for (const node of chain) {
            try {
              node.disconnect();
            } catch {
              // ignore
            }
          }
        }, 280);
      }
      return;
    }
    if (ctx) {
      if (!this.musicBus) this.initMusicBus(true);
      if (this.enabled && ctx.state === 'suspended') void ctx.resume().catch(() => {});
      this.musicNextBar = ctx.currentTime + 0.12;
    }
  }

  /**
   * Запускает музыку сразу при входе на страницу, не дожидаясь нажатия кнопки:
   * пробуем создать/возобновить AudioContext немедленно (в приложении и там, где
   * браузер разрешает автозапуск), а если браузер требует жест — ловим первый
   * pointerdown/touchstart/keydown в любом месте страницы и стартуем музыку тогда.
   */
  autoStart(): void {
    if (!this.gestureHooked && typeof window !== 'undefined') {
      this.gestureHooked = true;
      const kick = (): void => {
        if (this.enabled) this.unlock();
      };
      for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'keydown'] as const) {
        window.addEventListener(ev, kick, { capture: true, passive: true });
      }
    }
    if (this.enabled) this.unlock();
  }

  /** Отдельная шина фоновой музыки: тихо, с мягким эхом, чтобы не мешать звукам игры. */
  private initMusicBus(fadeIn = false): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    try {
      const bus = ctx.createGain();
      bus.gain.value = fadeIn ? 0.0001 : MUSIC_BUS_VOLUME;
      if (fadeIn) {
        try {
          bus.gain.setTargetAtTime(MUSIC_BUS_VOLUME, ctx.currentTime + 0.02, 0.12);
        } catch {
          bus.gain.value = MUSIC_BUS_VOLUME;
        }
      }
      bus.connect(master);
      // Короткое «воздушное» эхо для объёма (без тяжёлой свёртки).
      const delay = ctx.createDelay(0.6);
      delay.delayTime.value = 0.29;
      const fb = ctx.createGain();
      fb.gain.value = 0.24;
      const wet = ctx.createGain();
      wet.gain.value = 0.2;
      const damp = ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 2200;
      bus.connect(delay);
      delay.connect(damp);
      damp.connect(fb);
      fb.connect(delay);
      damp.connect(wet);
      wet.connect(master);
      this.musicBus = bus;
      this.musicChain = [bus, delay, damp, fb, wet];
    } catch {
      this.musicBus = null;
      this.musicChain = [];
    }
  }

  private startMusicScheduler(): void {
    if (this.musicStarted || !this.ctx) return;
    this.musicStarted = true;
    this.musicNextBar = this.ctx.currentTime + 0.15;
    const tick = (): void => {
      const ctx = this.ctx;
      if (!ctx || !this.enabled || !this.musicEnabled || !this.musicBus || ctx.state !== 'running') return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = ctx.currentTime;
      if (this.musicNextBar < now - 0.25) this.musicNextBar = now + 0.1;
      while (this.musicNextBar < now + 1.2) {
        this.scheduleMusicBar(this.musicNextBar, this.musicBar);
        this.musicNextBar += MUSIC_BAR;
        this.musicBar += 1;
      }
    };
    window.setInterval(tick, 180);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible' || !this.enabled || !this.ctx) return;
        if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
        this.musicNextBar = this.ctx.currentTime + 0.12;
        tick();
      });
    }
    tick();
  }

  private scheduleMusicBar(t0: number, barIndex: number): void {
    const chord = MUSIC_LOOP[barIndex % MUSIC_LOOP.length];
    this.musicBass(chord.bass, t0, MUSIC_BAR);
    for (const f of chord.pad) this.musicPad(f, t0, MUSIC_BAR);
    const arp = barIndex % 2 === 0 ? chord.arpA : chord.arpB;
    for (let i = 0; i < arp.length; i++) {
      const f = arp[i];
      if (f) this.musicPluck(f, t0 + i * MUSIC_EIGHTH, i % 4 === 0 ? 1 : 0.78, i);
    }
  }

  private musicBass(freq: number, t0: number, dur: number): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.028, t0 + 0.55);
    g.gain.exponentialRampToValueAtTime(0.016, t0 + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.65);
    osc.connect(g);
    g.connect(bus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.75);
  }

  private musicPad(freq: number, t0: number, dur: number): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus) return;
    const end = t0 + dur + 1.35;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.012, t0 + 1.15);
    g.gain.setValueAtTime(0.012, t0 + dur - 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    g.connect(bus);
    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(freq, t0);
    oscA.connect(g);
    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(freq * 1.003, t0);
    const gB = ctx.createGain();
    gB.gain.value = 0.3;
    oscB.connect(gB);
    gB.connect(g);
    oscA.start(t0);
    oscA.stop(end + 0.05);
    oscB.start(t0);
    oscB.stop(end + 0.05);
  }

  /** Колокольчик «музыкальной шкатулки»: мягкая атака и долгий стеклянный хвост. */
  private musicPluck(freq: number, t0: number, accent: number, slot: number): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus) return;
    const vol = 0.026 * accent;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(vol * 0.34, t0 + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.15);
    let out: AudioNode = g;
    if (typeof ctx.createStereoPanner === 'function') {
      const pan = ctx.createStereoPanner();
      pan.pan.setValueAtTime(slot % 2 === 0 ? -0.22 : 0.22, t0);
      g.connect(pan);
      out = pan;
    }
    out.connect(bus);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    osc.connect(g);
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.002, t0);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.16, t0);
    g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
    osc2.connect(g2);
    g2.connect(g);
    osc.start(t0);
    osc.stop(t0 + 1.25);
    osc2.start(t0);
    osc2.stop(t0 + 0.5);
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

  /** Праздничный колокольчик: чистый тон + два быстро гаснущих обертона (как у глокеншпиля). */
  private chime(freq: number, delay: number, dur: number, vol: number): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + Math.max(0, delay);
    const partials: Array<[number, number, number]> = [
      [1, 1, dur],
      [2.004, 0.36, dur * 0.6],
      [3.01, 0.16, dur * 0.38],
    ];
    for (const [mult, amp, len] of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * mult, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0003, vol * amp), t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + len + 0.04);
    }
  }

  /** Короткий звук перед открытием: щелчок замка, подъём и искорка предвкушения. */
  chestOpening(): void {
    this.tone(560, 0, 0.055, 0.035, 'triangle', 300);
    this.tone(190, 0.02, 0.26, 0.02, 'sine', 340);
    this.chime(783.99, 0.04, 0.16, 0.02);
    this.chime(1046.5, 0.09, 0.18, 0.018);
  }

  /**
   * Праздничное открытие сундука: скрип крышки, деревянный «тук», восходящее
   * колокольчиковое арпеджио, аккорд «та-да!» и искры конфетти. Чем выше
   * редкость — тем длиннее фанфары; дубликат звучит скромнее.
   */
  chestOpen(rarityOrder = 1, isNew = true): void {
    this.tone(360, 0.06, 0.24, 0.012, 'triangle', 560);
    this.tone(250, 0.28, 0.1, 0.02, 'triangle', 160);
    this.tone(165, 0.3, 0.2, 0.045, 'sine', 84);
    if (!isNew) {
      this.chime(659.25, 0.42, 0.3, 0.028);
      this.chime(783.99, 0.52, 0.34, 0.022);
      this.tone(520, 0.7, 0.22, 0.014, 'sine', 320);
      return;
    }
    const tier = Math.max(1, Math.min(4, Math.round(rarityOrder)));
    const gliss = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0];
    const glissCount = tier >= 4 ? 7 : tier === 3 ? 6 : tier === 2 ? 5 : 4;
    const start = 0.42;
    for (let i = 0; i < glissCount; i++) {
      const t = start + i * 0.045;
      this.chime(gliss[i], t, i === glissCount - 1 ? 0.6 : 0.34, 0.034 + i * 0.002);
      this.pluck(gliss[i] / 2, t, 0.16, 0.016);
    }
    const chordAt = start + glissCount * 0.045 + 0.04;
    const chord = tier >= 3 ? [1046.5, 1318.51, 1567.98, 2093.0] : [1046.5, 1318.51, 1567.98];
    chord.forEach((f, i) => this.chime(f, chordAt + i * 0.012, 0.85, 0.034));
    this.tone(130.81, chordAt, 0.5, 0.03, 'sine', 84);
    const twinkles = tier >= 4 ? 9 : tier === 3 ? 7 : tier === 2 ? 5 : 3;
    const tw = [2093.0, 2637.02, 2349.32, 3135.96, 2637.02, 3520.0, 2093.0, 3135.96, 2349.32];
    for (let i = 0; i < twinkles; i++) {
      this.chime(tw[i % tw.length], chordAt + 0.12 + i * 0.07, 0.22, 0.012);
    }
    if (tier >= 3) this.tone(1567.98, chordAt + 0.1, 0.6, 0.008, 'sine');
  }
}

export const sound = new SoundEngine();
