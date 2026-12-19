/**
 * Procedural WebAudio SFX synthesizer — zero external audio files required.
 * Adds crisp, kid-friendly "game feel" (juice) to buying, merging, combat, and victory.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  private lastHitTime = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = "triangle",
    gainPeak = 0.14,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public playBuy(): void {
    this.tone(520, 780, 0.09, "triangle", 0.14);
  }

  public playSell(): void {
    this.tone(660, 420, 0.12, "sine", 0.12);
  }

  public playReroll(): void {
    this.tone(320, 460, 0.06, "sine", 0.09, 0);
    this.tone(420, 580, 0.06, "sine", 0.09, 0.05);
  }

  public playMerge(star: number): void {
    const base = star >= 3 ? 660 : 523;
    this.tone(base, base * 1.02, 0.12, "triangle", 0.16, 0);
    this.tone(base * 1.25, base * 1.28, 0.14, "triangle", 0.16, 0.08);
    this.tone(base * 1.5, base * 1.55, 0.24, "sine", 0.18, 0.16);
  }

  public playBattleStart(): void {
    this.tone(262, 262, 0.14, "sawtooth", 0.1, 0);
    this.tone(330, 330, 0.14, "sawtooth", 0.1, 0.11);
    this.tone(392, 523, 0.28, "triangle", 0.15, 0.22);
  }

  public playHit(): void {
    const now = performance.now();
    if (now - this.lastHitTime < 55) return; // throttle rapid hits at 4x speed
    this.lastHitTime = now;
    this.tone(180, 75, 0.07, "square", 0.06);
  }

  public playShield(): void {
    this.tone(600, 920, 0.14, "sine", 0.1);
  }

  public playHeal(): void {
    this.tone(520, 740, 0.13, "sine", 0.09, 0);
    this.tone(740, 980, 0.14, "sine", 0.08, 0.07);
  }

  public playExplosion(): void {
    this.tone(140, 38, 0.24, "sawtooth", 0.16);
    this.tone(95, 32, 0.28, "square", 0.1, 0.02);
  }

  public playVictory(): void {
    this.tone(523, 523, 0.11, "triangle", 0.14, 0);
    this.tone(659, 659, 0.11, "triangle", 0.14, 0.1);
    this.tone(784, 784, 0.12, "triangle", 0.15, 0.2);
    this.tone(1046, 1046, 0.3, "triangle", 0.16, 0.3);
  }

  public playDefeat(): void {
    this.tone(392, 349, 0.16, "triangle", 0.13, 0);
    this.tone(330, 262, 0.28, "sine", 0.13, 0.16);
  }
}

export const sfx = new SoundEngine();
