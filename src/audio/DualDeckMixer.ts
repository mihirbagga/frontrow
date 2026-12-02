import type { DeckId, DeckState, DemoTrackId, MixerSnapshot } from '../types/wiber';
import { extractWaveformPeaks, renderDemoTrackBuffer } from './DemoTrackSynthesizer';

const EMPTY_PEAKS = new Array<number>(48).fill(0.18);

class DeckChannel {
  public readonly id: DeckId;
  public trackName = 'Empty Deck';
  public buffer: AudioBuffer | null = null;
  private reversedBuffer: AudioBuffer | null = null;
  public playing = false;
  public scratching = false;
  public vinylAngle = 0; // radians
  public cuePoint = 0;
  public rate = 1.0;
  public volume = 0.85;
  public eqLow = 0;   // -1..1
  public eqMid = 0;   // -1..1
  public eqHigh = 0;  // -1..1
  public filter = 0;  // -1..1
  public peaks: number[] = [...EMPTY_PEAKS];

  private source: AudioBufferSourceNode | null = null;
  private scratchSource: AudioBufferSourceNode | null = null;
  private scratchGain: GainNode;
  private wasPlayingBeforeScratch = false;
  private lastScratchGrainMs = 0;
  private anchorPos = 0;
  private anchorTime = 0;
  private lastAngleUpdateTime = 0;

  private lowNode: BiquadFilterNode;
  private midNode: BiquadFilterNode;
  private highNode: BiquadFilterNode;
  private djFilterNode: BiquadFilterNode;
  private volumeNode: GainNode;
  private xfadeNode: GainNode;

  constructor(
    id: DeckId,
    private ctx: AudioContext,
    masterBus: AudioNode,
  ) {
    this.id = id;

    this.lowNode = ctx.createBiquadFilter();
    this.lowNode.type = 'lowshelf';
    this.lowNode.frequency.value = 220;

    this.midNode = ctx.createBiquadFilter();
    this.midNode.type = 'peaking';
    this.midNode.frequency.value = 1000;
    this.midNode.Q.value = 1.0;

    this.highNode = ctx.createBiquadFilter();
    this.highNode.type = 'highshelf';
    this.highNode.frequency.value = 3800;

    this.djFilterNode = ctx.createBiquadFilter();
    this.djFilterNode.type = 'allpass';
    this.djFilterNode.frequency.value = 1000;
    this.djFilterNode.Q.value = 1.6;

    this.volumeNode = ctx.createGain();
    this.volumeNode.gain.value = this.volume;

    this.xfadeNode = ctx.createGain();
    this.xfadeNode.gain.value = 1;

    this.scratchGain = ctx.createGain();
    this.scratchGain.gain.value = 1;
    this.scratchGain.connect(this.lowNode);

    this.lowNode.connect(this.midNode);
    this.midNode.connect(this.highNode);
    this.highNode.connect(this.djFilterNode);
    this.djFilterNode.connect(this.volumeNode);
    this.volumeNode.connect(this.xfadeNode);
    this.xfadeNode.connect(masterBus);
  }

  public getPosition(): number {
    if (!this.buffer || this.buffer.duration <= 0) return 0;
    if (!this.playing) return this.anchorPos % this.buffer.duration;
    const elapsed = (this.ctx.currentTime - this.anchorTime) * this.rate;
    return (this.anchorPos + elapsed) % this.buffer.duration;
  }

  public loadBuffer(buffer: AudioBuffer, name: string, autoPlay = false): void {
    const wasPlaying = this.playing;
    this.stopSource();
    this.stopScratchSource();
    this.buffer = buffer;
    this.reversedBuffer = null;
    this.trackName = name;
    this.anchorPos = 0;
    this.cuePoint = 0;
    this.vinylAngle = 0;
    this.peaks = extractWaveformPeaks(buffer, 48);

    if (autoPlay || wasPlaying) {
      this.play();
    }
  }

  public play(): void {
    if (!this.buffer || this.playing) return;
    this.startSourceAt(this.anchorPos);
  }

  public pause(): void {
    if (!this.playing) return;
    this.anchorPos = this.getPosition();
    this.stopSource();
  }

  public togglePlay(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  public seek(seconds: number): void {
    if (!this.buffer) return;
    const clamped = Math.max(0, Math.min(this.buffer.duration - 0.01, seconds));
    this.anchorPos = clamped;
    if (this.playing) {
      this.stopSource();
      this.startSourceAt(clamped);
    }
  }

  public triggerCue(): void {
    if (!this.buffer) return;
    if (!this.playing) {
      // Set cue point at current position if paused near a new spot, else jump & preview
      if (Math.abs(this.anchorPos - this.cuePoint) > 0.15) {
        this.cuePoint = this.anchorPos;
      } else {
        this.anchorPos = this.cuePoint;
        this.startSourceAt(this.cuePoint);
      }
    } else {
      // Jump back to cue point and pause cleanly (classic CDJ Cue behavior)
      this.stopSource();
      this.anchorPos = this.cuePoint;
    }
  }

  public setRate(nextRate: number): void {
    const clamped = Math.max(0.85, Math.min(1.15, nextRate));
    if (this.playing) {
      this.anchorPos = this.getPosition();
      this.anchorTime = this.ctx.currentTime;
      if (this.source) {
        this.source.playbackRate.setTargetAtTime(clamped, this.ctx.currentTime, 0.02);
      }
    }
    this.rate = clamped;
  }

  public triggerBrake(): void {
    if (!this.playing || !this.source) return;
    const now = this.ctx.currentTime;
    this.source.playbackRate.cancelScheduledValues(now);
    this.source.playbackRate.setValueAtTime(this.rate, now);
    this.source.playbackRate.exponentialRampToValueAtTime(0.18, now + 0.36);
    this.source.playbackRate.exponentialRampToValueAtTime(this.rate, now + 0.54);
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    this.volumeNode.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
  }

  public setXfadeGain(g: number): void {
    this.xfadeNode.gain.setTargetAtTime(g, this.ctx.currentTime, 0.015);
  }

  public setEq(band: 'low' | 'mid' | 'high', value: number): void {
    const v = Math.max(-1, Math.min(1, value));
    const db = v < 0 ? v * 28 : v * 7; // -28 dB cut to +7 dB boost
    const now = this.ctx.currentTime;
    if (band === 'low') {
      this.eqLow = v;
      this.lowNode.gain.setTargetAtTime(db, now, 0.02);
    } else if (band === 'mid') {
      this.eqMid = v;
      this.midNode.gain.setTargetAtTime(db, now, 0.02);
    } else {
      this.eqHigh = v;
      this.highNode.gain.setTargetAtTime(db, now, 0.02);
    }
  }

  public setFilter(value: number): void {
    const v = Math.max(-1, Math.min(1, value));
    this.filter = v;
    const now = this.ctx.currentTime;

    if (Math.abs(v) < 0.04) {
      this.djFilterNode.type = 'allpass';
      this.djFilterNode.Q.setTargetAtTime(0.7, now, 0.02);
    } else if (v < 0) {
      // Low-pass sweep from 16kHz down to 160Hz
      const norm = 1 + v; // 0..1
      const freq = 160 * Math.pow(100, norm);
      this.djFilterNode.type = 'lowpass';
      this.djFilterNode.frequency.setTargetAtTime(Math.min(18000, freq), now, 0.02);
      this.djFilterNode.Q.setTargetAtTime(2.6, now, 0.02);
    } else {
      // High-pass sweep from 45Hz up to 5500Hz
      const freq = 45 * Math.pow(120, v);
      this.djFilterNode.type = 'highpass';
      this.djFilterNode.frequency.setTargetAtTime(Math.min(6000, freq), now, 0.02);
      this.djFilterNode.Q.setTargetAtTime(2.6, now, 0.02);
    }
  }

  private ensureReversedBuffer(): AudioBuffer | null {
    if (!this.buffer) return null;
    if (this.reversedBuffer) return this.reversedBuffer;
    // Cap reversal at 6 minutes to keep memory & CPU instant
    if (this.buffer.duration > 360) return null;

    const rev = this.ctx.createBuffer(
      this.buffer.numberOfChannels,
      this.buffer.length,
      this.buffer.sampleRate,
    );
    for (let ch = 0; ch < this.buffer.numberOfChannels; ch++) {
      const src = this.buffer.getChannelData(ch);
      const dst = rev.getChannelData(ch);
      const n = src.length;
      for (let i = 0; i < n; i++) {
        dst[i] = src[n - 1 - i];
      }
    }
    this.reversedBuffer = rev;
    return rev;
  }

  public beginScratch(): void {
    if (!this.buffer || this.scratching) return;
    this.wasPlayingBeforeScratch = this.playing;
    if (this.playing) {
      this.anchorPos = this.getPosition();
      this.stopSource();
    }
    this.scratching = true;
  }

  public moveScratch(deltaRadians: number): void {
    if (!this.buffer || !this.scratching) return;
    this.vinylAngle += deltaRadians;

    // 1 revolution (2*PI) = 1.8s audio (33.3 RPM vinyl feel)
    const deltaSec = (deltaRadians / (Math.PI * 2)) * 1.8;
    const dur = this.buffer.duration;
    this.anchorPos = (((this.anchorPos + deltaSec) % dur) + dur) % dur;

    const nowMs = performance.now();
    if (Math.abs(deltaRadians) < 0.012 || nowMs - this.lastScratchGrainMs < 28) {
      return;
    }
    this.lastScratchGrainMs = nowMs;

    const speed = Math.max(0.42, Math.min(2.8, Math.abs(deltaSec) * 34));
    const grainDur = 0.068;
    const isForward = deltaSec >= 0;

    let playBuf: AudioBuffer | null = this.buffer;
    let offset = this.anchorPos;

    if (!isForward) {
      const rev = this.ensureReversedBuffer();
      if (rev) {
        playBuf = rev;
        offset = Math.max(0, Math.min(dur - 0.02, dur - this.anchorPos));
      }
    }

    if (!playBuf) return;
    this.stopScratchSource();

    const src = this.ctx.createBufferSource();
    src.buffer = playBuf;
    src.loop = true;
    src.playbackRate.value = speed;

    const now = this.ctx.currentTime;
    this.scratchGain.gain.cancelScheduledValues(now);
    this.scratchGain.gain.setValueAtTime(0.05, now);
    this.scratchGain.gain.linearRampToValueAtTime(1.0, now + 0.008);
    this.scratchGain.gain.exponentialRampToValueAtTime(0.02, now + grainDur);

    src.connect(this.scratchGain);
    src.start(now, Math.max(0, offset % dur), grainDur + 0.01);
    this.scratchSource = src;
  }

  public endScratch(): void {
    if (!this.scratching) return;
    this.scratching = false;
    this.stopScratchSource();
    if (this.wasPlayingBeforeScratch && this.buffer) {
      this.startSourceAt(this.anchorPos);
    }
    this.wasPlayingBeforeScratch = false;
  }

  private stopScratchSource(): void {
    if (this.scratchSource) {
      try {
        this.scratchSource.stop();
        this.scratchSource.disconnect();
      } catch {
        // ignore
      }
      this.scratchSource = null;
    }
  }

  public getState(): DeckState {
    const now = performance.now() * 0.001;
    if (this.playing && !this.scratching) {
      const dt = this.lastAngleUpdateTime > 0 ? Math.min(0.1, now - this.lastAngleUpdateTime) : 0;
      // 33.3 RPM = ~3.49 rad/s
      this.vinylAngle += dt * 3.49 * this.rate;
    }
    this.lastAngleUpdateTime = now;

    return {
      id: this.id,
      trackName: this.trackName,
      playing: this.playing,
      scratching: this.scratching,
      vinylAngle: this.vinylAngle,
      duration: this.buffer?.duration ?? 0,
      position: this.getPosition(),
      cuePoint: this.cuePoint,
      rate: this.rate,
      volume: this.volume,
      eqLow: this.eqLow,
      eqMid: this.eqMid,
      eqHigh: this.eqHigh,
      filter: this.filter,
      peaks: this.peaks,
    };
  }

  private startSourceAt(offset: number): void {
    if (!this.buffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.loop = true;
    src.playbackRate.value = this.rate;
    src.connect(this.lowNode);

    const safeOffset = Math.max(0, offset % this.buffer.duration);
    src.start(0, safeOffset);

    this.source = src;
    this.anchorPos = safeOffset;
    this.anchorTime = this.ctx.currentTime;
    this.playing = true;
  }

  private stopSource(): void {
    if (this.source) {
      try {
        this.source.stop();
        this.source.disconnect();
      } catch {
        // ignore
      }
      this.source = null;
    }
    this.playing = false;
  }

  public dispose(): void {
    this.stopSource();
    this.stopScratchSource();
  }
}

export class DualDeckMixer {
  private deckA: DeckChannel;
  private deckB: DeckChannel;
  private crossfader = 0; // -1..1
  private demoLoadPromise: Promise<void> | null = null;

  constructor(
    private ctx: AudioContext,
    private masterBus: AudioNode,
  ) {
    this.deckA = new DeckChannel('A', ctx, masterBus);
    this.deckB = new DeckChannel('B', ctx, masterBus);
    this.setCrossfader(0);
  }

  public ensureDemoTracksLoaded(): Promise<void> {
    if (!this.demoLoadPromise) {
      this.demoLoadPromise = (async () => {
        const [a, b] = await Promise.all([
          renderDemoTrackBuffer(this.ctx.sampleRate, 'neon-pulse'),
          renderDemoTrackBuffer(this.ctx.sampleRate, 'acid-warehouse'),
        ]);
        if (!this.deckA.buffer) this.deckA.loadBuffer(a.buffer, a.label, false);
        if (!this.deckB.buffer) this.deckB.loadBuffer(b.buffer, b.label, false);
      })();
    }
    return this.demoLoadPromise;
  }

  public async loadDemoTrack(deckId: DeckId, trackId: DemoTrackId): Promise<void> {
    const rendered = await renderDemoTrackBuffer(this.ctx.sampleRate, trackId);
    this.getDeck(deckId).loadBuffer(rendered.buffer, rendered.label, true);
  }

  public async loadFile(deckId: DeckId, file: File): Promise<void> {
    const arrayBuf = await file.arrayBuffer();
    const decoded = await this.ctx.decodeAudioData(arrayBuf);
    this.getDeck(deckId).loadBuffer(decoded, file.name, true);
  }

  public getDeck(id: DeckId): DeckChannel {
    return id === 'A' ? this.deckA : this.deckB;
  }

  public setCrossfader(val: number): void {
    const x = Math.max(-1, Math.min(1, val));
    this.crossfader = x;
    // Equal-power crossfade curve
    const norm = (x + 1) * 0.5; // 0..1
    const gainA = Math.cos(norm * Math.PI * 0.5);
    const gainB = Math.sin(norm * Math.PI * 0.5);
    this.deckA.setXfadeGain(gainA);
    this.deckB.setXfadeGain(gainB);
  }

  public pauseAll(): void {
    this.deckA.pause();
    this.deckB.pause();
  }

  public isAnyPlaying(): boolean {
    return this.deckA.playing || this.deckB.playing;
  }

  public isTensionCut(): boolean {
    const activeA = this.deckA.playing && this.crossfader < 0.75;
    const activeB = this.deckB.playing && this.crossfader > -0.75;
    const cutA = activeA && (this.deckA.eqLow < -0.55 || this.deckA.filter > 0.45);
    const cutB = activeB && (this.deckB.eqLow < -0.55 || this.deckB.filter > 0.45);
    return (activeA && cutA && !activeB) || (activeB && cutB && !activeA) || (cutA && cutB);
  }

  public triggerRiser(): void {
    const now = this.ctx.currentTime;
    const dur = 1.9;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(240, now);
    bp.frequency.exponentialRampToValueAtTime(5200, now + dur);
    bp.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.02, now);
    g.gain.exponentialRampToValueAtTime(0.42, now + dur * 0.92);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterBus);
    src.start(now);
  }

  public triggerSnareRoll(): void {
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.08);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }

    // Accelerating snare roll hits
    const offsets = [0, 0.22, 0.44, 0.62, 0.78, 0.92, 1.04, 1.14, 1.22, 1.29, 1.35, 1.4];
    offsets.forEach((off, idx) => {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 950 + idx * 120;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18 + (idx / offsets.length) * 0.35, now + off);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.masterBus);
      src.start(now + off);
    });
  }

  public triggerAirhorn(): void {
    const now = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.025);
    g.gain.setValueAtTime(0.22, now + 0.24);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2800;
    lp.connect(g);
    g.connect(this.masterBus);

    for (const freq of [392, 493.88, 587.33]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.96, now + 0.55);
      osc.connect(lp);
      osc.start(now);
      osc.stop(now + 0.6);
    }
  }

  public triggerVinylBrake(): void {
    if (this.deckA.playing) this.deckA.triggerBrake();
    if (this.deckB.playing) this.deckB.triggerBrake();
  }

  public getSnapshot(): MixerSnapshot {
    return {
      deckA: this.deckA.getState(),
      deckB: this.deckB.getState(),
      crossfader: this.crossfader,
    };
  }

  public dispose(): void {
    this.deckA.dispose();
    this.deckB.dispose();
  }
}
