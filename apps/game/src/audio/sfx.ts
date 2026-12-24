import { readPref, writePref } from "../state/devicePrefs.js";

/**
 * Procedural WebAudio SFX synthesizer — zero external audio files required.
 * Uses a master low-pass warmth filter + dynamics compressor + filtered noise
 * percussion so SFX sound punchy, playful, and never harsh or fatiguing.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterBus: AudioNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = !readPref("sound");
  private lastHitTime = 0;
  private lastSpinTime = 0;

  private ensureContext(): { ctx: AudioContext; bus: AudioNode } | null {
    if (this.muted) return null;
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      // Master warmth filter (tames shrill upper harmonics) -> compressor -> gain -> output
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 2800;
      lp.Q.value = 0.65;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.12;

      const masterGain = this.ctx.createGain();
      masterGain.gain.value = 0.85;

      lp.connect(comp);
      comp.connect(masterGain);
      masterGain.connect(this.ctx.destination);
      this.masterBus = lp;

      // Pre-build a 0.35s white-noise buffer for warm thumps & explosions
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * 0.35);
      const buf = this.ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.masterBus ? { ctx: this.ctx, bus: this.masterBus } : null;
  }

  /** Warm melodic voice with soft attack and optional harmonic shimmer. */
  private voice(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = "triangle",
    gainPeak = 0.18,
    delay = 0,
    attack = 0.008
  ): void {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(attack, duration * 0.4));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  /** Filtered noise burst for crisp, organic impacts & explosions. */
  private noise(
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    gainPeak = 0.14,
    delay = 0
  ): void {
    const audio = this.ensureContext();
    if (!audio || !this.noiseBuffer) return;
    const { ctx, bus } = audio;
    const now = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), now + duration);
    }
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  /** Warm marimba-like note (fundamental sine + soft triangle overtone). */
  private pluck(freq: number, duration: number, gainPeak = 0.16, delay = 0): void {
    this.voice(freq, freq * 1.003, duration, "sine", gainPeak, delay, 0.006);
    this.voice(freq * 2, freq * 2, duration * 0.5, "triangle", gainPeak * 0.28, delay, 0.004);
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    writePref("sound", !this.muted);
    return this.muted;
  }

  public playSpin(): void {
    const now = performance.now();
    if (now - this.lastSpinTime < 90) return;
    this.lastSpinTime = now;
    this.noise(0.05, "bandpass", 900, 1400, 0.05);
  }

  public playBuy(): void {
    // Crisp woody pop + warm chime
    this.pluck(523.25, 0.1, 0.16, 0);
    this.pluck(659.25, 0.13, 0.14, 0.045);
  }

  public playSell(): void {
    // Soft coin clink down
    this.pluck(587.33, 0.1, 0.14, 0);
    this.pluck(440, 0.14, 0.12, 0.055);
  }

  public playReroll(): void {
    // Playful dice tumble
    this.noise(0.045, "bandpass", 1200, 700, 0.07, 0);
    this.pluck(392, 0.07, 0.11, 0.01);
    this.pluck(493.88, 0.07, 0.11, 0.055);
    this.pluck(587.33, 0.09, 0.12, 0.1);
  }

  public playMerge(star: number): void {
    // Sparkling upward major chord arpeggio
    const root = star >= 3 ? 587.33 : 493.88;
    const ratios = star >= 3 ? [1, 1.25, 1.5, 2] : [1, 1.25, 1.5];
    ratios.forEach((r, idx) => {
      this.pluck(root * r, 0.22 + idx * 0.04, 0.17, idx * 0.065);
    });
  }

  public playBattleStart(): void {
    // Warm heroic brass-like fanfare (triangle + sub sine, zero harsh sawtooth)
    const notes = [293.66, 369.99, 440, 587.33];
    notes.forEach((f, i) => {
      const d = i * 0.085;
      const dur = i === notes.length - 1 ? 0.34 : 0.14;
      this.voice(f, f, dur, "triangle", 0.17, d, 0.012);
      this.voice(f * 0.5, f * 0.5, dur, "sine", 0.12, d, 0.014);
    });
    this.noise(0.08, "lowpass", 500, 140, 0.12, 0.25);
  }

  public playHit(): void {
    const now = performance.now();
    if (now - this.lastHitTime < 85) return; // gentle throttle at 4x speed
    this.lastHitTime = now;
    // Soft punchy drum thump + subtle filtered tap (never ear-piercing)
    const jitter = 0.92 + Math.random() * 0.16;
    this.voice(155 * jitter, 58 * jitter, 0.075, "sine", 0.14);
    this.noise(0.04, "bandpass", 950 * jitter, 380, 0.075);
  }

  /** Signature warm attack SFX for each of the 12 Piko Arena heroes. */
  public playUnitAttack(unitId: string): void {
    const now = performance.now();
    if (now - this.lastHitTime < 85) return; // keep 4x speed clean and non-fatiguing
    this.lastHitTime = now;
    const j = 0.94 + Math.random() * 0.12;

    switch (unitId) {
      case "sovalye":
        // Metallic sword slash + firm shield-steel impact
        this.noise(0.065, "bandpass", 1850 * j, 780, 0.11);
        this.voice(420 * j, 190 * j, 0.08, "triangle", 0.12);
        break;
      case "tas_golem":
        // Heavy seismic stone slam
        this.voice(115 * j, 42 * j, 0.14, "sine", 0.22);
        this.noise(0.11, "lowpass", 460 * j, 120, 0.14);
        break;
      case "bomba_robot":
        // Mechanical clank + fuse pop
        this.voice(220 * j, 95 * j, 0.09, "triangle", 0.14);
        this.noise(0.06, "bandpass", 1100 * j, 340, 0.1, 0.02);
        break;
      case "okcu":
        // Crisp bowstring twang + arrow zip
        this.voice(340 * j, 620 * j, 0.065, "triangle", 0.11);
        this.noise(0.045, "bandpass", 1700 * j, 950, 0.07, 0.015);
        break;
      case "keskin_nisanci":
        // Sharp high-velocity bolt snap
        this.noise(0.055, "bandpass", 2100 * j, 680, 0.11);
        this.voice(780 * j, 210 * j, 0.085, "sine", 0.14);
        break;
      case "alev_topu":
        // Warm fiery whoosh
        this.noise(0.13, "bandpass", 620 * j, 220, 0.15);
        this.voice(260 * j, 110 * j, 0.12, "triangle", 0.12);
        break;
      case "buz_buyucusu":
        // Crystalline frost chime
        this.voice(1180 * j, 1520 * j, 0.09, "sine", 0.1);
        this.voice(880 * j, 660 * j, 0.1, "triangle", 0.08, 0.02);
        break;
      case "zehirli_kurbaga":
        // Playful bubbly poison splat
        this.voice(240 * j, 520 * j, 0.075, "sine", 0.13);
        this.voice(480 * j, 180 * j, 0.07, "sine", 0.1, 0.045);
        break;
      case "sifaci":
        // Gentle luminous chime
        this.pluck(660 * j, 0.11, 0.1);
        break;
      case "davulcu":
        // Warm rhythmic war-drum beat
        this.voice(150 * j, 68 * j, 0.12, "sine", 0.2);
        this.voice(230 * j, 110 * j, 0.07, "triangle", 0.1, 0.01);
        break;
      case "kalkanli_baykus":
        // Airy feather dart swoosh
        this.noise(0.075, "bandpass", 1300 * j, 650, 0.085);
        this.voice(560 * j, 420 * j, 0.08, "sine", 0.1);
        break;
      case "golge_kedi":
        // Quick double claw swipe
        this.noise(0.045, "bandpass", 2000 * j, 900, 0.1);
        this.noise(0.045, "bandpass", 2200 * j, 950, 0.09, 0.045);
        break;
      default:
        this.playHit();
        break;
    }
  }

  public playShield(): void {
    // Soft crystalline shimmer
    this.voice(523.25, 783.99, 0.16, "sine", 0.12, 0, 0.01);
    this.voice(783.99, 1046.5, 0.16, "triangle", 0.07, 0.04, 0.01);
  }

  public playHeal(): void {
    // Gentle harp glow
    this.pluck(523.25, 0.15, 0.11, 0);
    this.pluck(659.25, 0.16, 0.11, 0.065);
    this.pluck(783.99, 0.18, 0.1, 0.13);
  }

  public playExplosion(): void {
    // Deep warm boom + low-passed rumble (no buzzing square/saw)
    this.voice(130, 34, 0.28, "sine", 0.24, 0, 0.006);
    this.voice(88, 28, 0.3, "triangle", 0.14, 0.015, 0.008);
    this.noise(0.24, "lowpass", 720, 110, 0.2, 0);
  }

  public playChestShake(): void {
    // Rising wooden rattle & anticipation charge-up
    this.noise(0.08, "bandpass", 520, 850, 0.14, 0);
    this.voice(190, 310, 0.14, "triangle", 0.14, 0);
    this.noise(0.09, "bandpass", 680, 1100, 0.15, 0.13);
    this.voice(260, 440, 0.16, "triangle", 0.15, 0.13);
    this.voice(360, 620, 0.18, "sine", 0.15, 0.26);
  }

  public playChestOpen(): void {
    // Satisfying lid-pop + sparkling treasure burst + coin shower
    this.voice(150, 52, 0.18, "sine", 0.24, 0, 0.005);
    this.noise(0.11, "bandpass", 1200, 480, 0.16, 0);
    const notes: Array<[number, number, number]> = [
      [523.25, 0.16, 0.03],
      [659.25, 0.16, 0.09],
      [783.99, 0.18, 0.15],
      [1046.5, 0.34, 0.21],
      [1318.5, 0.26, 0.28],
    ];
    for (const [f, d, delay] of notes) {
      this.pluck(f, d, 0.17, delay);
    }
    // Coin clink shimmer
    this.voice(1567.98, 1760, 0.1, "sine", 0.09, 0.32, 0.004);
    this.voice(1975.53, 2093, 0.12, "sine", 0.08, 0.39, 0.004);
  }

  public playVictory(): void {
    // Joyful celebratory fanfare
    const melody: Array<[number, number, number]> = [
      [523.25, 0.14, 0],
      [659.25, 0.14, 0.09],
      [783.99, 0.16, 0.18],
      [1046.5, 0.38, 0.27],
    ];
    for (const [freq, dur, delay] of melody) {
      this.pluck(freq, dur, 0.17, delay);
    }
    this.voice(261.63, 261.63, 0.42, "sine", 0.11, 0.27, 0.015);
  }

  public playDefeat(): void {
    // Gentle descending cadence
    this.pluck(392, 0.18, 0.14, 0);
    this.pluck(349.23, 0.18, 0.13, 0.13);
    this.pluck(293.66, 0.32, 0.13, 0.26);
  }
}

export const sfx = new SoundEngine();
