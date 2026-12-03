/**
 * Zero-dependency Web Audio procedural studio synthesizer.
 * Lazily initializes AudioContext strictly on direct user gesture (autoplay-safe),
 * synthesizes subtle tactile foley SFX for desk/wall props, and drives an optional
 * warm midnight lo-fi pad + seamless Saigon rain ambience layer.
 */
export class WorkstationAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private ambientNodes: AudioNode[] = [];
  private ambientOscs: OscillatorNode[] = [];
  private rainSource: AudioBufferSourceNode | null = null;

  private ambientEnabled = false;
  private rainActive = false;
  private tabHidden = false;
  private sfxMuted = false;
  private clinkTimerId: number | null = null;
  private suspendTimerId: number | null = null;
  private disposed = false;

  private ensureContext(): AudioContext | null {
    if (this.disposed || typeof window === "undefined") return null;
    if (this.suspendTimerId !== null) {
      window.clearTimeout(this.suspendTimerId);
      this.suspendTimerId = null;
    }

    if (this.ctx) {
      if (this.ctx.state === "suspended" && !this.tabHidden) {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      if (ctx.state === "suspended" && !this.tabHidden) {
        ctx.resume().catch(() => {});
      }
      const master = ctx.createGain();
      master.gain.value = 0.7;
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.masterGain = master;
      return ctx;
    } catch {
      return null;
    }
  }

  isAmbientEnabled(): boolean {
    return this.ambientEnabled;
  }

  getEnergy(elapsedTime: number): number {
    if (!this.ambientEnabled) return 0.18;
    const rainBoost = this.rainActive ? 0.16 : 0;
    return Math.min(
      1.0,
      0.62 + rainBoost + 0.22 * Math.sin(elapsedTime * 2.4)
    );
  }

  setSfxMuted(muted: boolean) {
    this.sfxMuted = muted;
  }

  setTabHidden(hidden: boolean) {
    this.tabHidden = hidden;
    if (!this.ctx) return;
    if (hidden) {
      if (this.ctx.state === "running") {
        this.ctx.suspend().catch(() => {});
      }
    } else if (this.ambientEnabled && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setAmbientEnabled(enabled: boolean): boolean {
    this.ambientEnabled = enabled;
    if (!enabled && !this.ctx) {
      return false;
    }
    const ctx = enabled ? this.ensureContext() : this.ctx;
    if (!ctx || !this.masterGain) return this.ambientEnabled;

    if (enabled) {
      this.startAmbientGraph(ctx, this.masterGain);
    }

    const now = ctx.currentTime;
    if (this.ambientGain) {
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(enabled ? 0.11 : 0, now, 0.22);
    }
    if (this.rainGain) {
      this.rainGain.gain.cancelScheduledValues(now);
      this.rainGain.gain.setTargetAtTime(
        enabled && this.rainActive ? 0.085 : 0,
        now,
        0.22
      );
    }

    if (!enabled) {
      if (this.suspendTimerId !== null) window.clearTimeout(this.suspendTimerId);
      this.suspendTimerId = window.setTimeout(() => {
        this.suspendTimerId = null;
        if (!this.ambientEnabled && this.ctx && this.ctx.state === "running") {
          this.ctx.suspend().catch(() => {});
        }
      }, 900);
    }
    return this.ambientEnabled;
  }

  setRainActive(active: boolean) {
    this.rainActive = active;
    if (!this.ctx || !this.rainGain) return;
    const now = this.ctx.currentTime;
    this.rainGain.gain.cancelScheduledValues(now);
    this.rainGain.gain.setTargetAtTime(
      this.ambientEnabled && active ? 0.085 : 0,
      now,
      0.28
    );
  }

  private startAmbientGraph(ctx: AudioContext, master: GainNode) {
    if (this.ambientGain) return;

    const ambGain = ctx.createGain();
    ambGain.gain.value = 0;

    const lpf = ctx.createBiquadFilter();
    lpf.type = "lowpass";
    lpf.frequency.value = 540;
    lpf.Q.value = 0.8;

    ambGain.connect(lpf);
    lpf.connect(master);

    // Warm midnight lo-fi maj7 chord (C3, G3, B3, E4) with gentle detune
    const chordHz = [130.81, 196.0, 246.94, 329.63];
    for (let i = 0; i < chordHz.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? "triangle" : "sine";
      osc.frequency.value = chordHz[i];
      osc.detune.value = (i - 1.5) * 5;

      const voiceGain = ctx.createGain();
      voiceGain.gain.value = i === 0 ? 0.36 : 0.2;

      osc.connect(voiceGain);
      voiceGain.connect(ambGain);
      osc.start();
      this.ambientOscs.push(osc);
      this.ambientNodes.push(voiceGain);
    }

    // Gentle LFO breathing on low-pass filter
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.12;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(lpf.frequency);
    lfo.start();
    this.ambientOscs.push(lfo);
    this.ambientNodes.push(lfoGain, lpf, ambGain);
    this.ambientGain = ambGain;

    // Seamless equal-power crossfaded pink-noise layer for Saigon rain (warmed up, zero loop seam)
    const sr = ctx.sampleRate;
    const len = sr * 2;
    const fadeSamples = Math.min(2048, Math.floor(len * 0.08));
    const warmup = 512;
    const raw = new Float32Array(len + fadeSamples);
    let b0 = 0,
      b1 = 0,
      b2 = 0;
    for (let i = 0; i < warmup + len + fadeSamples; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      if (i >= warmup) {
        raw[i - warmup] = (b0 + b1 + b2 + white * 0.05) * 0.65;
      }
    }

    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    data.set(raw.subarray(0, len));
    // Equal-power overlap-add: extra tail raw[len..len+fade-1] blends smoothly into head raw[0..fade-1]
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const wTail = Math.cos(t * Math.PI * 0.5);
      const wHead = Math.sin(t * Math.PI * 0.5);
      data[i] = raw[len + i] * wTail + raw[i] * wHead;
    }

    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = "bandpass";
    rainFilter.frequency.value = 1250;
    rainFilter.Q.value = 0.65;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;

    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(master);
    rainSrc.start();

    this.rainSource = rainSrc;
    this.rainGain = rainGain;
    this.ambientNodes.push(rainFilter, rainGain);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    gainPeak: number,
    type: OscillatorType = "sine"
  ) {
    if (this.sfxMuted || this.tabHidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, freqEnd),
        now + durationSec
      );
    }

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.onended = () => {
      try {
        osc.disconnect();
        g.disconnect();
      } catch {}
    };
    osc.start(now);
    osc.stop(now + durationSec + 0.02);

    // Re-suspend AudioContext after transient SFX finishes if ambient audio is muted
    if (!this.ambientEnabled) {
      if (this.suspendTimerId !== null) window.clearTimeout(this.suspendTimerId);
      const delayMs = Math.ceil(durationSec * 1000) + 450;
      this.suspendTimerId = window.setTimeout(() => {
        this.suspendTimerId = null;
        if (!this.ambientEnabled && this.ctx && this.ctx.state === "running") {
          this.ctx.suspend().catch(() => {});
        }
      }, delayMs);
    }
  }

  playSwitch() {
    this.playTone(980, 420, 0.045, 0.09, "triangle");
  }

  playClink() {
    this.playTone(2450, 2220, 0.11, 0.055, "sine");
    if (this.clinkTimerId !== null) window.clearTimeout(this.clinkTimerId);
    this.clinkTimerId = window.setTimeout(() => {
      this.clinkTimerId = null;
      this.playTone(3120, 2940, 0.09, 0.04, "sine");
    }, 65);
  }

  playThock() {
    this.playTone(230, 92, 0.055, 0.11, "triangle");
    this.playTone(1380, 640, 0.022, 0.035, "sine");
  }

  playDetent() {
    this.playTone(760, 310, 0.032, 0.075, "triangle");
  }

  playOverclock(enabled: boolean) {
    if (enabled) {
      this.playTone(160, 440, 0.28, 0.08, "sawtooth");
    } else {
      this.playTone(380, 140, 0.26, 0.065, "triangle");
    }
  }

  playPaper() {
    this.playTone(540, 290, 0.065, 0.05, "sine");
  }

  playBeep() {
    this.playTone(880, 1174, 0.075, 0.055, "square");
  }

  playChime(step: number) {
    const notes = [523.25, 659.25, 783.99, 987.77];
    const f = notes[step % notes.length];
    this.playTone(f, f * 1.01, 0.34, 0.065, "sine");
  }

  playRustle() {
    this.playTone(420, 260, 0.09, 0.04, "sine");
  }

  playInspect() {
    this.playTone(392, 587.33, 0.14, 0.05, "sine");
  }

  dispose() {
    this.disposed = true;
    if (this.clinkTimerId !== null) {
      window.clearTimeout(this.clinkTimerId);
      this.clinkTimerId = null;
    }
    if (this.suspendTimerId !== null) {
      window.clearTimeout(this.suspendTimerId);
      this.suspendTimerId = null;
    }
    this.ambientOscs.forEach((o) => {
      try {
        o.stop();
        o.disconnect();
      } catch {}
    });
    this.ambientOscs = [];
    if (this.rainSource) {
      try {
        this.rainSource.stop();
        this.rainSource.disconnect();
      } catch {}
      this.rainSource = null;
    }
    this.ambientNodes.forEach((n) => {
      try {
        n.disconnect();
      } catch {}
    });
    this.ambientNodes = [];
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
