/**
 * Web Audio API synthesizer for 3D Honey World soundscape.
 * Generates organic sounds procedurally with 0 external audio files needed.
 */
export class SoundEffects {
  private ctx: AudioContext | null = null;
  private beeGain: GainNode | null = null;
  private beeOsc: OscillatorNode | null = null;
  private beeLfo: OscillatorNode | null = null;
  private isMuted: boolean = false;
  private lastFootstepTime: number = 0;

  constructor() {
    // Lazy initialize on first user gesture
  }

  private initContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        this.ctx = new AudioContextClass();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.beeGain && this.ctx) {
      this.beeGain.gain.setValueAtTime(muted ? 0 : 0.05, this.ctx.currentTime);
    }
  }

  /**
   * Start continuous ambient bee buzzing swarm sound (active near beekeeping zone)
   */
  public startBeeSwarm(): void {
    if (this.beeOsc) return;
    const ctx = this.initContext();
    if (!ctx) return;

    try {
      // Harmonic sawtooth for insect wings
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(185, ctx.currentTime); // ~180-220Hz typical honey bee wingbeat

      // Filter to dampen harsh high frequencies
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(360, ctx.currentTime);
      filter.Q.setValueAtTime(2.5, ctx.currentTime);

      // Gentle frequency flutter (LFO)
      const lfo = ctx.createOscillator();
      lfo.frequency.setValueAtTime(6.5, ctx.currentTime);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(14, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(this.isMuted ? 0 : 0.04, ctx.currentTime);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      lfo.start();

      this.beeOsc = osc;
      this.beeLfo = lfo;
      this.beeGain = gain;
    } catch {
      // Audio autoplay policy safe
    }
  }

  /**
   * Modulate bee swarm volume based on player distance to hives
   */
  public updateBeeVolume(distanceToHives: number): void {
    if (!this.beeGain || !this.ctx || this.isMuted) return;
    // Volume falls off beyond 6 meters, silent past 35 meters
    const maxDist = 35;
    const norm = Math.max(0, Math.min(1, 1 - distanceToHives / maxDist));
    const targetGain = norm * norm * 0.08;
    this.beeGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.2);
  }

  public stopBeeSwarm(): void {
    if (this.beeOsc) {
      try {
        this.beeOsc.stop();
        this.beeLfo?.stop();
        this.beeOsc.disconnect();
        this.beeLfo?.disconnect();
      } catch {}
      this.beeOsc = null;
      this.beeLfo = null;
      this.beeGain = null;
    }
  }

  /**
   * Footstep rustle sound when walking on grass
   */
  public playFootstep(isRunning: boolean): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    const now = performance.now();
    const interval = isRunning ? 280 : 450;
    if (now - this.lastFootstepTime < interval) return;
    this.lastFootstepTime = now;

    try {
      const bufferSize = ctx.sampleRate * 0.06;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isRunning ? 900 : 700, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(isRunning ? 0.05 : 0.03, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.055);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      noise.start();
    } catch {}
  }

  /**
   * Smoker puff sound (air + billow of smoke)
   */
  public playSmokerPuff(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    try {
      const bufferSize = ctx.sampleRate * 0.35;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.4));
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(450, ctx.currentTime);
      filter.Q.setValueAtTime(1.5, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      noise.start();
    } catch {}
  }

  /**
   * Extractor spinning gear hum
   */
  public playExtractorSpin(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    try {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const now = ctx.currentTime;
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.4);
      osc.frequency.exponentialRampToValueAtTime(80, now + 1.2);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.07, now + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 1.25);
    } catch {}
  }

  /**
   * Liquid honey pouring sound
   */
  public playHoneyPour(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    try {
      const notes = [440, 520, 610, 480];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const start = ctx.currentTime + i * 0.12;
        osc.frequency.setValueAtTime(freq + Math.random() * 20, start);

        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.04, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.15);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(start);
        osc.stop(start + 0.16);
      });
    } catch {}
  }

  /**
   * Pleasant interaction chime when picking up, opening, or inspecting
   */
  public playInteractChime(type: 'pickup' | 'place' | 'open' | 'cart'): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx) return;

    try {
      const presets = {
        pickup: [587.33, 880.0],
        place: [783.99, 523.25],
        open: [440.0, 659.25, 880.0],
        cart: [523.25, 659.25, 783.99, 1046.5],
      };

      const freqs = presets[type] || presets.open;
      const now = ctx.currentTime;
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t0 = now + idx * 0.07;
        osc.frequency.setValueAtTime(freq, t0);

        gain.gain.setValueAtTime(0, t0);
        gain.gain.linearRampToValueAtTime(0.06, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(t0);
        osc.stop(t0 + 0.38);
      });
    } catch {}
  }

  public dispose(): void {
    this.stopBeeSwarm();
    if (this.ctx) {
      try {
        this.ctx.close();
      } catch {}
      this.ctx = null;
    }
  }
}
