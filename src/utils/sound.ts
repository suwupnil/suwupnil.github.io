type JaduNote = 'B' | 'C' | 'F' | 'E';

const JADU_FREQUENCIES: Record<JaduNote, number> = {
  B: 493.88, // B4
  C: 523.25, // C5
  F: 698.46, // F5
  E: 659.25, // E5
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private lastTickTime = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return null;
        this.ctx = new AudioCtor();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) {
      this.ensureContext();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  /** Soft filtered tactile click for hover / UI interactions. */
  public tick(): void {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastTickTime < 42) return;
    this.lastTickTime = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1120, t);
      osc.frequency.exponentialRampToValueAtTime(340, t + 0.028);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, t);
      filter.Q.setValueAtTime(1.8, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.038);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(t);
      osc.stop(t + 0.045);
    } catch {
      // Audio blocked or unavailable.
    }
  }

  /** Cinematic warm split-horizon chord sweep when intro splits or audio turns on. */
  public morphChime(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const filter = ctx.createBiquadFilter();
      const master = ctx.createGain();

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, t);
      filter.frequency.exponentialRampToValueAtTime(2400, t + 0.42);
      filter.frequency.exponentialRampToValueAtTime(620, t + 1.55);
      filter.Q.setValueAtTime(1.2, t);

      master.gain.setValueAtTime(0.0001, t);
      master.gain.linearRampToValueAtTime(0.095, t + 0.14);
      master.gain.exponentialRampToValueAtTime(0.0001, t + 1.65);

      filter.connect(master);
      master.connect(ctx.destination);

      const chord = [174.61, 261.63, 329.63, 392.0, 523.25]; // Warm Fmaj9
      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        osc.detune.setValueAtTime((idx - 2) * 4.5, t);
        g.gain.setValueAtTime(idx === 0 ? 0.28 : 0.18, t);
        osc.connect(g);
        g.connect(filter);
        osc.start(t + idx * 0.025);
        osc.stop(t + 1.72);
      });
    } catch {
      // Safe no-op.
    }
  }

  /** Cute sparkling ascending two-note pluck for suwupnil interactions. */
  public uwuPop(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const notes = [
        { freq: 880, delay: 0, dur: 0.14 },
        { freq: 1318.51, delay: 0.068, dur: 0.22 },
      ];
      notes.forEach(({ freq, delay, dur }) => {
        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 0.96, t + delay);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.02, t + delay + 0.03);
        osc.frequency.exponentialRampToValueAtTime(freq, t + delay + dur);

        over.type = 'triangle';
        over.frequency.setValueAtTime(freq * 2, t + delay);

        gain.gain.setValueAtTime(0.0001, t + delay);
        gain.gain.linearRampToValueAtTime(0.08, t + delay + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);

        const overGain = ctx.createGain();
        overGain.gain.setValueAtTime(0.18, t + delay);

        osc.connect(gain);
        over.connect(overGain);
        overGain.connect(gain);
        gain.connect(ctx.destination);

        osc.start(t + delay);
        over.start(t + delay);
        osc.stop(t + delay + dur + 0.02);
        over.stop(t + delay + dur + 0.02);
      });
    } catch {
      // Safe no-op.
    }
  }

  /** Crisp glassy bell ping for email/handle copy feedback. */
  public copyDing(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const freqs = [1046.5, 2093.0];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        const peak = idx === 0 ? 0.085 : 0.028;
        const dur = idx === 0 ? 0.34 : 0.22;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(peak, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.03);
      });
    } catch {
      // Safe no-op.
    }
  }

  /**
   * Warm retro synth tone for explicit Call-Jadu note button clicks.
   * Always plays gently on explicit click even when ambient SFX is muted.
   */
  public playJaduNote(note: JaduNote): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const freq = JADU_FREQUENCIES[note];
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      oscA.type = 'triangle';
      oscA.frequency.setValueAtTime(freq, t);
      oscB.type = 'sine';
      oscB.frequency.setValueAtTime(freq * 1.003, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(freq * 4.5, t);
      filter.frequency.exponentialRampToValueAtTime(freq * 1.6, t + 0.42);
      filter.Q.setValueAtTime(2.0, t);

      const level = this.enabled ? 0.11 : 0.068;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(level, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.56);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      oscA.start(t);
      oscB.start(t);
      oscA.stop(t + 0.6);
      oscB.stop(t + 0.6);
    } catch {
      // Safe no-op.
    }
  }

  /** Shimmering retro sci-fi arpeggio for the completed B-C-F-E Call-Jadu uplink. */
  public playJaduCombo(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const t = ctx.currentTime;
      const sequence: Array<{ note: JaduNote; offset: number; dur: number; octave?: number }> = [
        { note: 'B', offset: 0.0, dur: 0.34 },
        { note: 'C', offset: 0.12, dur: 0.34 },
        { note: 'F', offset: 0.24, dur: 0.42 },
        { note: 'E', offset: 0.38, dur: 0.72 },
        { note: 'B', offset: 0.58, dur: 0.46, octave: 2 },
        { note: 'E', offset: 0.72, dur: 0.85, octave: 2 },
      ];

      const level = this.enabled ? 0.088 : 0.056;
      sequence.forEach(({ note, offset, dur, octave = 1 }) => {
        const freq = JADU_FREQUENCIES[note] * octave;
        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = octave > 1 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, t + offset);
        over.type = 'sine';
        over.frequency.setValueAtTime(freq * 1.5, t + offset);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(Math.min(freq * 5, 5200), t + offset);
        filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.4, 520), t + offset + dur);

        const overGain = ctx.createGain();
        overGain.gain.setValueAtTime(0.14, t + offset);

        gain.gain.setValueAtTime(0.0001, t + offset);
        gain.gain.linearRampToValueAtTime(level * (octave > 1 ? 0.55 : 1), t + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + dur);

        osc.connect(filter);
        over.connect(overGain);
        overGain.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        osc.start(t + offset);
        over.start(t + offset);
        osc.stop(t + offset + dur + 0.04);
        over.stop(t + offset + dur + 0.04);
      });
    } catch {
      // Safe no-op.
    }
  }
}

export const soundEngine = new SoundEngine();
