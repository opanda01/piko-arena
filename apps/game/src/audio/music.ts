import { readPref, writePref } from "../state/devicePrefs.js";

export type MusicMood = "lobby" | "battle";

interface Track {
  /** Seconds per sixteenth note. */
  step: number;
  /** One chord per bar as MIDI notes: root first. */
  chords: number[][];
  /** Sixteenth-note melody as MIDI notes, 0 = rest. Loops over the whole progression. */
  melody: number[];
  drums: boolean;
  gain: number;
}

const TRACKS: Record<MusicMood, Track> = {
  lobby: {
    step: 0.15,
    chords: [[48, 64, 67, 71], [45, 60, 64, 67], [53, 60, 65, 69], [55, 59, 62, 67]],
    melody: [
      76, 0, 0, 79, 0, 0, 74, 0, 72, 0, 0, 0, 74, 0, 76, 0,
      72, 0, 0, 69, 0, 0, 67, 0, 69, 0, 0, 0, 0, 0, 0, 0,
      77, 0, 0, 76, 0, 0, 72, 0, 74, 0, 0, 0, 72, 0, 69, 0,
      71, 0, 0, 74, 0, 0, 79, 0, 74, 0, 0, 0, 0, 0, 0, 0,
    ],
    drums: false,
    gain: 0.5,
  },
  battle: {
    step: 0.112,
    chords: [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]],
    melody: [
      69, 0, 72, 0, 76, 0, 72, 0, 74, 0, 72, 0, 69, 0, 0, 0,
      69, 0, 72, 0, 77, 0, 76, 0, 72, 0, 69, 0, 72, 0, 0, 0,
      72, 0, 76, 0, 79, 0, 76, 0, 77, 0, 76, 0, 72, 0, 0, 0,
      71, 0, 74, 0, 79, 0, 74, 0, 71, 0, 74, 0, 68, 0, 0, 0,
    ],
    drums: true,
    gain: 0.42,
  },
};

const LOOKAHEAD_S = 0.4;
const TICK_MS = 120;
const midiToHz = (n: number) => 440 * 2 ** ((n - 69) / 12);

/**
 * Generated background music, so the app ships no audio files. Notes are scheduled slightly ahead
 * on the audio clock, which keeps the rhythm steady when the main thread is busy.
 */
class MusicPlayer {
  public enabled = readPref("music");
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private mood: MusicMood = "lobby";
  private cursor = 0;
  private nextTime = 0;
  private timer: number | undefined;
  private unlocked = false;

  /** Browsers only allow audio after a gesture, and it must stop when the app is in background. */
  public install(): void {
    window.addEventListener(
      "pointerdown",
      () => {
        this.unlocked = true;
        this.sync();
      },
      { once: true }
    );
    document.addEventListener("visibilitychange", () => this.sync());
  }

  public setMood(mood: MusicMood): void {
    if (this.mood === mood) return;
    this.mood = mood;
    this.cursor = 0;
    if (this.ctx && this.bus && this.timer !== undefined) {
      // Let scheduled notes ring out under a short dip instead of cutting them
      const now = this.ctx.currentTime;
      this.bus.gain.setTargetAtTime(0.02, now, 0.08);
      this.bus.gain.setTargetAtTime(TRACKS[mood].gain, now + 0.4, 0.15);
      this.nextTime = Math.max(this.nextTime, now + 0.4);
    }
  }

  public toggle(): boolean {
    this.enabled = !this.enabled;
    writePref("music", this.enabled);
    this.sync();
    return this.enabled;
  }

  private sync(): void {
    const shouldPlay = this.enabled && this.unlocked && !document.hidden;
    if (!shouldPlay) {
      window.clearInterval(this.timer);
      this.timer = undefined;
      void this.ctx?.suspend();
      return;
    }
    if (this.timer !== undefined) return;
    if (!this.ctx) this.build();
    if (!this.ctx) return;
    void this.ctx.resume();
    this.nextTime = Math.max(this.nextTime, this.ctx.currentTime + 0.1);
    this.timer = window.setInterval(() => this.schedule(), TICK_MS);
  }

  private build(): void {
    if (typeof AudioContext === "undefined") return;
    const ctx = new AudioContext();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 2400;
    this.bus = ctx.createGain();
    this.bus.gain.value = TRACKS[this.mood].gain;
    this.bus.connect(filter);
    filter.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.1), ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.ctx = ctx;
  }

  private schedule(): void {
    if (!this.ctx) return;
    const track = TRACKS[this.mood];
    while (this.nextTime < this.ctx.currentTime + LOOKAHEAD_S) {
      this.playStep(track, this.cursor, this.nextTime);
      this.cursor = (this.cursor + 1) % track.melody.length;
      this.nextTime += track.step;
    }
  }

  private playStep(track: Track, step: number, at: number): void {
    const bar = Math.floor(step / 16) % track.chords.length;
    const chord = track.chords[bar]!;
    const beat = step % 16;

    const lead = track.melody[step];
    if (lead) this.note(lead, at, track.step * 3.2, "triangle", 0.12);
    if (beat % (track.drums ? 4 : 8) === 0) {
      this.note(chord[0]!, at, track.step * 3.6, "sine", 0.26);
    }
    if (beat % 4 === 2) {
      const voice = chord[1 + (Math.floor(beat / 4) % (chord.length - 1))]!;
      this.note(voice, at, track.step * 2.4, "sine", 0.08);
    }
    if (track.drums) {
      if (beat % 8 === 0) this.kick(at);
      if (beat % 8 === 4) this.hit(at, 1500, 0.09, 0.08);
      if (beat % 2 === 0) this.hit(at, 5200, 0.03, 0.025);
    }
  }

  private envelope(at: number, duration: number, peak: number): GainNode {
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(peak, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    gain.connect(this.bus!);
    return gain;
  }

  private note(midi: number, at: number, duration: number, type: OscillatorType, peak: number): void {
    const osc = this.ctx!.createOscillator();
    osc.type = type;
    osc.frequency.value = midiToHz(midi);
    osc.connect(this.envelope(at, duration, peak));
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  private kick(at: number): void {
    const osc = this.ctx!.createOscillator();
    osc.frequency.setValueAtTime(130, at);
    osc.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    osc.connect(this.envelope(at, 0.16, 0.34));
    osc.start(at);
    osc.stop(at + 0.18);
  }

  private hit(at: number, frequency: number, duration: number, peak: number): void {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    const band = this.ctx!.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = frequency;
    src.connect(band);
    band.connect(this.envelope(at, duration, peak));
    src.start(at);
    src.stop(at + duration + 0.02);
  }
}

export const music = new MusicPlayer();
