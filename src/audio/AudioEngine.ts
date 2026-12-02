import type {
  AudioFrame,
  AudioInputDevice,
  AudioSourceMode,
  CrowdDifficulty,
  CrowdVibe,
  DeckId,
  DemoTrackId,
  GrooveStyle,
  MixerSnapshot,
  MusicGenre,
  MusicMood,
  PitchInfo,
  StageSetupId,
} from '../types/wiber';
import { DropDetector } from './DropDetector';
import { DualDeckMixer } from './DualDeckMixer';
import { createEmptyPitch, PitchDetector } from './PitchDetector';

const INITIAL_BARS = new Array<number>(24).fill(0);

export function createEmptyAudioFrame(): AudioFrame {
  return {
    bass: 0,
    lowMid: 0,
    mid: 0,
    high: 0,
    energy: 0,
    rms: 0,
    isBeat: false,
    beatImpulse: 0,
    beatCount: 1,
    isDrop: false,
    dropPulse: 0,
    laughPulse: 0,
    bpm: 124,
    beatPhase: 0,
    hype: 12,
    vibe: 'waiting',
    mood: 'silent',
    genre: 'ambient',
    buildupIntensity: 0,
    melodyLift: 0,
    bars: [...INITIAL_BARS],
    pitch: createEmptyPitch(),
    active: false,
  };
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private inputGain: GainNode | null = null;
  private monitorGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdNoiseSource: AudioBufferSourceNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;

  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;

  private mode: AudioSourceMode = 'groove';
  private grooveStyle: GrooveStyle = 'house';
  private groovePlaying = false;
  private grooveBpm = 124;
  private grooveTimer: number | null = null;
  private grooveStep = 0;
  private nextNoteTime = 0;
  private grooveMaster: GainNode | null = null;
  private decksAnalyserGain: GainNode | null = null;
  private decksMaster: GainNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private mixer: DualDeckMixer | null = null;
  private pitchDetector = new PitchDetector();
  private dropDetector = new DropDetector();
  private stageSetup: StageSetupId = 'dj';
  private difficulty: CrowdDifficulty = 'standard';

  private gainAmount = 2.0;
  private grooveVolume = 0.72;
  private crowdVolume = 0.25;
  private micMonitoring = false;
  private externalMidiMirror = false;
  private resumeHookAttached = false;
  private micPeakEnv = 0.25;
  private remoteFrame: AudioFrame | null = null;
  private remoteFrameAtMs = 0;
  private remoteBeatPending = false;
  private remoteDropPending = false;

  private freqData: Uint8Array = new Uint8Array(512);
  private timeData: Uint8Array = new Uint8Array(512);
  private floatTimeData: Float32Array = new Float32Array(1024);
  private prevSpectrum: Float32Array = new Float32Array(512);
  private lastPitch: PitchInfo = createEmptyPitch();
  private pitchTick = 0;
  private beatCount = 1;

  // Beat & DSP tracking
  private lastTime = performance.now();
  private beatHistory: number[] = [];
  private energyRing = new Float32Array(48);
  private energyRingIdx = 0;
  private energyRingCount = 0;
  private energyRingSum = 0;
  private bassRing = new Float32Array(40);
  private bassRingIdx = 0;
  private bassRingCount = 0;
  private bassRingSum = 0;
  private barsBuffer = new Array<number>(24).fill(0);
  private lastBeatMs = 0;
  private detectedBpm = 124;
  private beatImpulse = 0;
  private dropPulse = 0;
  private laughPulse = 0;
  private crowdNoiseBuffer: AudioBuffer | null = null;
  private beatPhase = 0;
  private hype = 15;
  private quietFrames = 0;
  private wasBreakdown = false;

  private smoothBass = 0;
  private smoothLowMid = 0;
  private smoothMid = 0;
  private smoothHigh = 0;
  private smoothEnergy = 0;
  private soothingScore = 0;
  private buildupIntensity = 0;
  private melodyLift = 0;

  private async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.72;

      this.inputGain = this.ctx.createGain();
      this.inputGain.gain.value = this.gainAmount;

      this.monitorGain = this.ctx.createGain();
      this.monitorGain.gain.value = 0;

      this.grooveMaster = this.ctx.createGain();
      this.grooveMaster.gain.value = this.grooveVolume;

      this.decksAnalyserGain = this.ctx.createGain();
      this.decksAnalyserGain.gain.value = 0.92;

      this.decksMaster = this.ctx.createGain();
      this.decksMaster.gain.value = this.externalMidiMirror ? 0 : 0.92;

      this.decksAnalyserGain.connect(this.analyser);
      this.decksAnalyserGain.connect(this.decksMaster);
      this.decksMaster.connect(this.ctx.destination);
      this.mixer = new DualDeckMixer(this.ctx, this.decksAnalyserGain);

      this.recordDest = this.ctx.createMediaStreamDestination();
      this.decksMaster.connect(this.recordDest);
      this.grooveMaster.connect(this.recordDest);
      this.inputGain.connect(this.recordDest);

      this.inputGain.connect(this.analyser);
      this.inputGain.connect(this.monitorGain);
      this.monitorGain.connect(this.ctx.destination);

      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeData = new Uint8Array(this.analyser.frequencyBinCount);
      this.floatTimeData = new Float32Array(this.analyser.fftSize);
      this.prevSpectrum = new Float32Array(this.analyser.frequencyBinCount);

      this.initCrowdAmbience();
    }

    if (!this.resumeHookAttached && typeof window !== 'undefined') {
      this.resumeHookAttached = true;
      const unlock = () => {
        if (this.ctx && this.ctx.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
      };
      window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
      window.addEventListener('keydown', unlock, { capture: true, passive: true });
    }

    if (this.ctx.state === 'suspended') {
      // Do not deadlock Web MIDI / automated actions if browser waits for a click gesture
      await Promise.race([
        this.ctx.resume().catch(() => {}),
        new Promise<void>((resolve) => setTimeout(resolve, 40)),
      ]);
    }
    return this.ctx;
  }

  private initCrowdAmbience(): void {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Pink-ish warm room murmur noise
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.035;
      b6 = white * 0.115926;
    }

    this.crowdNoiseBuffer = buffer;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 650;
    filter.Q.value = 0.65;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    // Route directly to destination + recording bus, NEVER into analyser (avoids feedback loop!)
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    if (this.recordDest) gain.connect(this.recordDest);
    src.start();

    this.crowdNoiseSource = src;
    this.crowdFilter = filter;
    this.crowdGain = gain;
  }

  public triggerCheerBurst(strength = 1): void {
    if (!this.ctx || !this.crowdGain || this.crowdVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const peak = Math.min(0.42, this.crowdVolume * 0.45 * strength);

    // Cheer swell noise burst
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.35);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.Q.value = 1.4;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak * 0.18, now + 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.ctx.destination);
    if (this.recordDest) env.connect(this.recordDest);
    osc.start(now);
    osc.stop(now + 1.45);

    if (this.crowdFilter) {
      this.crowdFilter.frequency.cancelScheduledValues(now);
      this.crowdFilter.frequency.setValueAtTime(1500, now);
      this.crowdFilter.frequency.exponentialRampToValueAtTime(700, now + 2.2);
    }
    this.crowdGain.gain.cancelScheduledValues(now);
    this.crowdGain.gain.setTargetAtTime(peak, now, 0.08);
    this.crowdGain.gain.setTargetAtTime(this.crowdVolume * 0.06, now + 1.3, 0.6);
  }

  /**
   * Synthesizes a multi-voice organic auditorium laugh + chuckle / applause reaction
   * routed straight to speakers + broadcast destination (never back into analyser).
   */
  public triggerLaughBurst(tier: 'chuckle' | 'laugh' | 'roar' = 'laugh', strength = 1): void {
    const pulseTarget = tier === 'roar' ? 1.0 : tier === 'laugh' ? 0.78 : 0.48;
    this.laughPulse = Math.max(this.laughPulse, pulseTarget);
    this.hype = Math.min(100, this.hype + (tier === 'roar' ? 14 : tier === 'laugh' ? 9 : 5));

    if (!this.ctx) {
      void this.ensureContext().then(() => this.playLaughAudio(tier, strength));
      return;
    }
    this.playLaughAudio(tier, strength);
  }

  private playLaughAudio(tier: 'chuckle' | 'laugh' | 'roar', strength: number): void {
    if (!this.ctx || !this.crowdNoiseBuffer || this.crowdVolume <= 0.01) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vol = Math.max(0.12, Math.min(0.65, this.crowdVolume * 0.9 * strength));

    const voices = tier === 'roar' ? 8 : tier === 'laugh' ? 6 : 4;
    const syllables = tier === 'roar' ? 7 : tier === 'laugh' ? 5 : 4;

    // Layer staggered "ha-ha-ha" vocal formant noise bursts per audience member
    for (let v = 0; v < voices; v++) {
      const startOffset = v * 0.045 + Math.random() * 0.09;
      const formantFreq = 520 + v * 58 + Math.random() * 90;
      const syllableGap = 0.165 + Math.random() * 0.045;

      const src = ctx.createBufferSource();
      src.buffer = this.crowdNoiseBuffer;
      src.loop = true;

      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(formantFreq, now + startOffset);
      formant.Q.value = 3.2;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);

      for (let s = 0; s < syllables; s++) {
        const t = now + startOffset + s * syllableGap;
        const decayFactor = Math.max(0.22, 1 - s / (syllables + 1));
        const sylPeak = (vol / voices) * 2.2 * decayFactor;
        env.gain.setValueAtTime(0.0002, t);
        env.gain.linearRampToValueAtTime(sylPeak, t + 0.032);
        env.gain.exponentialRampToValueAtTime(0.0012, t + syllableGap * 0.88);
      }

      const endAt = now + startOffset + syllables * syllableGap + 0.18;
      src.connect(formant);
      formant.connect(env);
      env.connect(ctx.destination);
      if (this.recordDest) env.connect(this.recordDest);
      src.start(now + startOffset, Math.random() * 1.8);
      src.stop(endAt);
    }

    // Add soft applause / room swell for bigger laughs
    if (tier === 'laugh' || tier === 'roar') {
      const claps = tier === 'roar' ? 16 : 9;
      for (let c = 0; c < claps; c++) {
        const t = now + 0.28 + c * (tier === 'roar' ? 0.11 : 0.14) + Math.random() * 0.05;
        const clapSrc = ctx.createBufferSource();
        clapSrc.buffer = this.crowdNoiseBuffer;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1400 + Math.random() * 700;
        bp.Q.value = 1.6;

        const g = ctx.createGain();
        const clapAmp = vol * (tier === 'roar' ? 0.36 : 0.22) * (1 - (c / claps) * 0.45);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(clapAmp, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);

        clapSrc.connect(bp);
        bp.connect(g);
        g.connect(ctx.destination);
        if (this.recordDest) g.connect(this.recordDest);
        clapSrc.start(t, Math.random() * 1.5, 0.09);
      }
    }

    if (this.crowdGain) {
      const swell = Math.min(0.32, vol * (tier === 'roar' ? 0.45 : 0.28));
      this.crowdGain.gain.cancelScheduledValues(now);
      this.crowdGain.gain.setTargetAtTime(swell, now + 0.05, 0.1);
      this.crowdGain.gain.setTargetAtTime(this.crowdVolume * 0.04, now + 1.4, 0.65);
    }
  }

  /** Synthesizes crisp audience hand-clapping applause burst. */
  public triggerClapBurst(strength = 1): void {
    this.laughPulse = Math.max(this.laughPulse, 0.62);
    this.hype = Math.min(100, this.hype + 7);
    if (!this.ctx) {
      void this.ensureContext().then(() => this.playClapAudio(strength));
      return;
    }
    this.playClapAudio(strength);
  }

  private playClapAudio(strength: number): void {
    if (!this.ctx || !this.crowdNoiseBuffer || this.crowdVolume <= 0.01) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vol = Math.max(0.14, Math.min(0.65, this.crowdVolume * 0.9 * strength));

    const claps = 18;
    for (let i = 0; i < claps; i++) {
      const t = now + i * 0.082 + Math.random() * 0.045;
      const src = ctx.createBufferSource();
      src.buffer = this.crowdNoiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1250 + Math.random() * 900;
      bp.Q.value = 1.5;

      const g = ctx.createGain();
      const amp = vol * 0.4 * (1 - (i / claps) * 0.55);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

      src.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      if (this.recordDest) g.connect(this.recordDest);
      src.start(t, Math.random() * 1.4, 0.095);
    }
  }

  /** Synthesizes an enthusiastic two-note celebratory audience whistle. */
  public triggerWhistleBurst(strength = 1): void {
    this.dropPulse = Math.max(this.dropPulse, 0.35);
    this.hype = Math.min(100, this.hype + 8);
    if (!this.ctx) {
      void this.ensureContext().then(() => this.playWhistleAudio(strength));
      return;
    }
    this.playWhistleAudio(strength);
  }

  private playWhistleAudio(strength: number): void {
    if (!this.ctx || this.crowdVolume <= 0.01) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vol = Math.max(0.08, Math.min(0.28, this.crowdVolume * 0.32 * strength));

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1650, now);
    osc.frequency.exponentialRampToValueAtTime(2450, now + 0.14);
    osc.frequency.setValueAtTime(2420, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(1820, now + 0.38);
    osc.frequency.exponentialRampToValueAtTime(2680, now + 0.54);
    osc.frequency.setValueAtTime(2620, now + 0.82);

    // Subtle vibrato on sustained high note
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 18;
    lfoGain.gain.value = 28;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vol, now + 0.04);
    env.gain.setValueAtTime(vol * 0.85, now + 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.92);

    osc.connect(env);
    env.connect(ctx.destination);
    if (this.recordDest) env.connect(this.recordDest);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.94);
    lfo.stop(now + 0.94);
  }

  public async listAudioInputs(): Promise<AudioInputDevice[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Audio Input ${idx + 1}`,
      }));
  }

  public async startMic(deviceId?: string): Promise<void> {
    const ctx = await this.ensureContext();
    this.stopGroove();
    this.mixer?.pauseAll();
    this.stopMicStream();

    const constraints: MediaStreamConstraints = {
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    };

    this.micStream = await navigator.mediaDevices.getUserMedia(constraints);
    this.micSource = ctx.createMediaStreamSource(this.micStream);
    if (this.inputGain) {
      this.micSource.connect(this.inputGain);
      this.inputGain.gain.value = this.gainAmount;
    }
    if (this.monitorGain) {
      this.monitorGain.gain.value = this.micMonitoring ? 0.85 : 0;
    }
    if (this.decksAnalyserGain) {
      this.decksAnalyserGain.gain.value = 0;
    }
    this.micPeakEnv = 0.22;
    this.mode = 'mic';
  }

  private stopMicStream(): void {
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore
      }
      this.micSource = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
  }

  public async startGroove(style?: GrooveStyle): Promise<void> {
    const ctx = await this.ensureContext();
    if (style) {
      this.grooveStyle = style;
      if (style === 'house') this.grooveBpm = 124;
      if (style === 'techno') this.grooveBpm = 132;
      if (style === 'hiphop') this.grooveBpm = 94;
      if (style === 'lofi') this.grooveBpm = 84;
    }
    this.stopMicStream();
    this.mixer?.pauseAll();
    if (this.monitorGain) this.monitorGain.gain.value = 0;

    if (this.grooveMaster && this.analyser) {
      try {
        this.grooveMaster.disconnect();
      } catch {
        // ignore
      }
      this.grooveMaster.connect(this.analyser);
      this.grooveMaster.connect(ctx.destination);
      if (this.recordDest) this.grooveMaster.connect(this.recordDest);
      this.grooveMaster.gain.value = this.grooveVolume;
    }

    this.mode = 'groove';
    if (this.groovePlaying) return;
    this.groovePlaying = true;
    this.grooveStep = 0;
    this.nextNoteTime = ctx.currentTime + 0.05;
    this.detectedBpm = this.grooveBpm;

    const lookaheadMs = 25;
    this.grooveTimer = window.setInterval(() => {
      this.scheduleGrooveSteps();
    }, lookaheadMs);
  }

  public stopGroove(): void {
    this.groovePlaying = false;
    if (this.grooveTimer !== null) {
      clearInterval(this.grooveTimer);
      this.grooveTimer = null;
    }
  }

  public setGrooveBpm(bpm: number): void {
    this.grooveBpm = Math.max(70, Math.min(165, bpm));
    if (this.mode === 'groove') {
      this.detectedBpm = this.grooveBpm;
    }
  }

  public setGrooveStyle(style: GrooveStyle): void {
    this.grooveStyle = style;
    if (style === 'house') this.setGrooveBpm(124);
    if (style === 'techno') this.setGrooveBpm(132);
    if (style === 'hiphop') this.setGrooveBpm(94);
    if (style === 'lofi') this.setGrooveBpm(84);
    if (style === 'metronome') this.setGrooveBpm(100);
  }

  private scheduleGrooveSteps(): void {
    if (!this.ctx || !this.grooveMaster || !this.groovePlaying) return;
    const scheduleAhead = 0.12;
    const sixteenth = 60 / this.grooveBpm / 4;

    while (this.nextNoteTime < this.ctx.currentTime + scheduleAhead) {
      this.triggerGrooveStep(this.grooveStep, this.nextNoteTime);
      this.nextNoteTime += sixteenth;
      this.grooveStep = (this.grooveStep + 1) % 16;
    }
  }

  private triggerGrooveStep(step: number, time: number): void {
    if (!this.ctx || !this.grooveMaster) return;

    const style = this.grooveStyle;
    if (style === 'metronome') {
      if (step % 4 === 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(step === 0 ? 1560 : 1040, time);
        g.gain.setValueAtTime(step === 0 ? 0.55 : 0.35, time);
        g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
        osc.connect(g);
        g.connect(this.grooveMaster);
        osc.start(time);
        osc.stop(time + 0.05);
      }
      return;
    }

    const isFourOnFloor = style === 'house' || style === 'techno';

    // Kick
    const kickHit = isFourOnFloor
      ? step % 4 === 0
      : style === 'hiphop'
        ? step === 0 || step === 3 || step === 10
        : step === 0 || step === 6 || step === 10;

    if (kickHit) {
      this.playKick(time, style === 'techno' ? 1.15 : 1.0);
    }

    // Clap / Snare
    const snareHit =
      style === 'techno'
        ? step === 4 || step === 12
        : style === 'house'
          ? step === 4 || step === 12
          : step === 4 || step === 12;

    if (snareHit) {
      this.playSnare(time, style === 'lofi' ? 0.45 : 0.75);
    }

    // Hi-hats
    const hatHit = isFourOnFloor ? step % 2 === 1 || (style === 'techno' && step % 4 === 2) : step % 2 === 0;
    if (hatHit) {
      this.playHat(time, step % 4 === 2 ? 0.35 : 0.18);
    }

    // Bassline
    if (style === 'house' && (step === 2 || step === 6 || step === 10 || step === 14 || step === 15)) {
      const notes = [55, 55, 65.41, 73.42, 61.74];
      this.playBass(time, notes[step % notes.length], 0.16);
    } else if (style === 'techno' && step % 2 === 1) {
      const notes = [48.99, 48.99, 55, 48.99];
      this.playBass(time, notes[(step >> 1) % notes.length], 0.12);
    } else if ((style === 'hiphop' || style === 'lofi') && (step === 0 || step === 6 || step === 10)) {
      const notes = [55, 65.41, 48.99];
      this.playBass(time, notes[step % notes.length], 0.28);
    }

    // Chord stab / pad
    if (step === 0 || (style === 'house' && step === 6) || (style === 'lofi' && step === 8)) {
      const chord =
        style === 'lofi'
          ? [220, 261.63, 329.63, 392]
          : style === 'techno'
            ? [196, 233.08, 293.66]
            : [220, 261.63, 329.63];
      this.playChord(time, chord, style === 'lofi' ? 0.55 : 0.22);
    }
  }

  private playKick(time: number, punch: number): void {
    if (!this.ctx || !this.grooveMaster) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140 * punch, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);

    gain.gain.setValueAtTime(0.95, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.32);

    osc.connect(gain);
    gain.connect(this.grooveMaster);
    osc.start(time);
    osc.stop(time + 0.34);
  }

  private playSnare(time: number, level: number): void {
    if (!this.ctx || !this.grooveMaster) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.14);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 950;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(level * 0.55, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.grooveMaster);
    noise.start(time);
  }

  private playHat(time: number, level: number): void {
    if (!this.ctx || !this.grooveMaster) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.05);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.grooveMaster);
    noise.start(time);
  }

  private playBass(time: number, freq: number, dur: number): void {
    if (!this.ctx || !this.grooveMaster) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480, time);
    filter.frequency.exponentialRampToValueAtTime(140, time + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.32, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.grooveMaster);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private playChord(time: number, freqs: number[], dur: number): void {
    if (!this.ctx || !this.grooveMaster) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, time);
    filter.frequency.exponentialRampToValueAtTime(520, time + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    filter.connect(gain);
    gain.connect(this.grooveMaster);

    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.03);
    }
  }

  public setExternalMidiMirror(enabled: boolean): void {
    this.externalMidiMirror = enabled;
    if (this.decksAnalyserGain && this.ctx) {
      this.decksAnalyserGain.gain.setTargetAtTime(
        this.mode === 'mic' ? 0 : 0.92,
        this.ctx.currentTime,
        0.02,
      );
    }
    if (this.decksMaster && this.ctx) {
      this.decksMaster.gain.setTargetAtTime(enabled ? 0 : this.grooveVolume, this.ctx.currentTime, 0.02);
    }
  }

  public isExternalMidiMirror(): boolean {
    return this.externalMidiMirror;
  }

  public async ensureMixerForExternalSync(): Promise<MixerSnapshot | null> {
    await this.ensureContext();
    if (!this.mixer) return null;
    await this.mixer.ensureDemoTracksLoaded();
    if (this.decksAnalyserGain && this.ctx) {
      this.decksAnalyserGain.gain.setTargetAtTime(
        this.mode === 'mic' ? 0 : 0.92,
        this.ctx.currentTime,
        0.02,
      );
    }
    if (this.decksMaster && this.ctx) {
      this.decksMaster.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    }
    return this.mixer.getSnapshot();
  }

  public async startDecks(autoPlayDeckA = true): Promise<MixerSnapshot | null> {
    await this.ensureContext();
    this.stopMicStream();
    this.stopGroove();
    if (this.monitorGain) this.monitorGain.gain.value = 0;

    this.mode = 'decks';
    if (this.decksAnalyserGain && this.ctx) {
      this.decksAnalyserGain.gain.setTargetAtTime(0.92, this.ctx.currentTime, 0.02);
    }
    if (this.decksMaster && this.ctx) {
      this.decksMaster.gain.setTargetAtTime(
        this.externalMidiMirror ? 0 : Math.max(0.75, this.grooveVolume),
        this.ctx.currentTime,
        0.02,
      );
    }
    if (!this.mixer) return null;
    await this.mixer.ensureDemoTracksLoaded();
    if (autoPlayDeckA && !this.mixer.isAnyPlaying()) {
      this.mixer.getDeck('A').play();
    }
    return this.mixer.getSnapshot();
  }

  public getMixerSnapshot(): MixerSnapshot | null {
    return this.mixer ? this.mixer.getSnapshot() : null;
  }

  public async loadDeckFile(deckId: DeckId, file: File): Promise<void> {
    await this.startDecks(false);
    await this.mixer?.loadFile(deckId, file);
  }

  public async loadDeckDemo(deckId: DeckId, trackId: DemoTrackId): Promise<void> {
    await this.startDecks(false);
    await this.mixer?.loadDemoTrack(deckId, trackId);
  }

  public toggleDeckPlay(deckId: DeckId): void {
    if (this.mode !== 'decks' && !this.externalMidiMirror) {
      void this.startDecks(false).then(() => {
        this.mixer?.getDeck(deckId).togglePlay();
      });
      return;
    }
    this.mixer?.getDeck(deckId).togglePlay();
  }

  public cueDeck(deckId: DeckId): void {
    this.mixer?.getDeck(deckId).triggerCue();
  }

  public seekDeck(deckId: DeckId, seconds: number): void {
    this.mixer?.getDeck(deckId).seek(seconds);
  }

  public setDeckRate(deckId: DeckId, rate: number): void {
    this.mixer?.getDeck(deckId).setRate(rate);
  }

  public setDeckVolume(deckId: DeckId, volume: number): void {
    this.mixer?.getDeck(deckId).setVolume(volume);
  }

  public setDeckEq(deckId: DeckId, band: 'low' | 'mid' | 'high', value: number): void {
    this.mixer?.getDeck(deckId).setEq(band, value);
  }

  public setDeckFilter(deckId: DeckId, value: number): void {
    this.mixer?.getDeck(deckId).setFilter(value);
  }

  public setCrossfader(val: number): void {
    this.mixer?.setCrossfader(val);
  }

  public beginDeckScratch(deckId: DeckId): void {
    this.mixer?.getDeck(deckId).beginScratch();
  }

  public moveDeckScratch(deckId: DeckId, deltaRadians: number): void {
    this.mixer?.getDeck(deckId).moveScratch(deltaRadians);
  }

  public endDeckScratch(deckId: DeckId): void {
    this.mixer?.getDeck(deckId).endScratch();
  }

  public triggerDjFx(fx: 'riser' | 'roll' | 'horn' | 'brake'): void {
    if (!this.mixer) return;
    if (fx === 'riser') {
      this.mixer.triggerRiser();
      this.wasBreakdown = true;
      this.dropDetector.notifyTension();
    } else if (fx === 'roll') {
      this.mixer.triggerSnareRoll();
      this.wasBreakdown = true;
      this.dropDetector.notifyTension();
    } else if (fx === 'horn') {
      this.mixer.triggerAirhorn();
      this.boostHype(8);
    } else if (fx === 'brake') {
      this.mixer.triggerVinylBrake();
    }
  }

  public stopAll(): void {
    this.stopMicStream();
    this.stopGroove();
    this.mixer?.pauseAll();
    this.dropDetector.reset();
    if (this.crowdGain && this.ctx) {
      this.crowdGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
    }
  }

  public setGain(val: number): void {
    this.gainAmount = Math.max(0.2, Math.min(4.0, val));
    if (this.inputGain) {
      this.inputGain.gain.value = this.gainAmount;
    }
  }

  public setPlaybackVolume(val: number): void {
    this.grooveVolume = Math.max(0, Math.min(1, val));
    if (this.grooveMaster) {
      this.grooveMaster.gain.value = this.grooveVolume;
    }
    if (this.decksMaster) {
      this.decksMaster.gain.value = this.externalMidiMirror ? 0 : this.grooveVolume;
    }
  }

  public setCrowdVolume(val: number): void {
    this.crowdVolume = Math.max(0, Math.min(1, val));
  }

  public setDifficulty(diff: CrowdDifficulty): void {
    this.difficulty = diff;
  }

  public resetKeyEstimate(): void {
    this.pitchDetector.resetKey();
  }

  public async getRecordingStream(): Promise<MediaStream | null> {
    await this.ensureContext();
    return this.recordDest?.stream ?? null;
  }

  /** Live master audio output stream for WebRTC Audience broadcasting. */
  public async getBroadcastStream(): Promise<MediaStream | null> {
    await this.ensureContext();
    return this.recordDest?.stream ?? null;
  }

  public setStageSetup(setup: StageSetupId): void {
    this.stageSetup = setup;
    this.dropDetector.reset();
    if (setup !== 'dj') {
      this.dropPulse = 0;
      this.wasBreakdown = false;
    }
  }

  public boostHype(amount = 14): void {
    this.hype = Math.min(100, this.hype + amount);
    if (this.stageSetup === 'dj') {
      this.dropPulse = Math.max(this.dropPulse, 0.55);
    }
  }

  public setMicMonitoring(enabled: boolean): void {
    this.micMonitoring = enabled;
    if (this.monitorGain && this.mode === 'mic') {
      this.monitorGain.gain.value = enabled ? 0.85 : 0;
    }
  }

  public isActive(): boolean {
    if (!this.ctx) return false;
    if (this.mode === 'mic') return this.micStream !== null;
    if (this.mode === 'groove') return this.groovePlaying;
    if (this.mode === 'decks' || this.externalMidiMirror) return this.mixer?.isAnyPlaying() ?? false;
    return false;
  }

  public getMode(): AudioSourceMode {
    return this.mode;
  }

  public setRemoteAudioFrame(frame: AudioFrame | null): void {
    this.remoteFrame = frame;
    this.remoteFrameAtMs = frame ? performance.now() : 0;
    if (frame) {
      if (frame.isBeat) this.remoteBeatPending = true;
      if (frame.isDrop) this.remoteDropPending = true;
    } else {
      this.remoteBeatPending = false;
      this.remoteDropPending = false;
    }
  }

  public sample(): AudioFrame {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    const active = this.isActive();

    if (!active && this.remoteFrame && now - this.remoteFrameAtMs < 4500) {
      const rf = this.remoteFrame;
      this.beatPhase = rf.active
        ? rf.beatPhase + ((now - this.remoteFrameAtMs) / 1000) * ((rf.bpm / 60) * Math.PI * 2)
        : rf.beatPhase;
      const isBeat = this.remoteBeatPending;
      const isDrop = this.stageSetup === 'dj' && this.remoteDropPending;
      this.remoteBeatPending = false;
      this.remoteDropPending = false;
      return {
        ...rf,
        isBeat,
        isDrop,
        dropPulse: this.stageSetup === 'dj' ? rf.dropPulse : 0,
        vibe: this.stageSetup !== 'dj' && rf.vibe === 'drop' ? 'hyped' : rf.vibe,
        mood: this.stageSetup !== 'dj' && rf.mood === 'drop' ? 'groove' : rf.mood,
        beatPhase: this.beatPhase,
      };
    }

    this.laughPulse = Math.max(0, this.laughPulse - dt * 0.45);

    if (!this.analyser || !this.ctx || !active) {
      this.beatImpulse = Math.max(0, this.beatImpulse - dt * 3.5);
      this.dropPulse = Math.max(0, this.dropPulse - dt * 0.8);
      this.hype = Math.max(10, this.hype - dt * 4);
      this.smoothBass *= 0.88;
      this.smoothLowMid *= 0.88;
      this.smoothMid *= 0.88;
      this.smoothHigh *= 0.88;
      this.smoothEnergy *= 0.88;
      this.beatPhase += dt * ((this.detectedBpm / 60) * Math.PI * 2) * 0.25;

      return {
        bass: this.smoothBass,
        lowMid: this.smoothLowMid,
        mid: this.smoothMid,
        high: this.smoothHigh,
        energy: this.smoothEnergy,
        rms: 0,
        isBeat: false,
        beatImpulse: this.beatImpulse,
        beatCount: this.beatCount,
        isDrop: false,
        dropPulse: this.dropPulse,
        laughPulse: this.laughPulse,
        bpm: Math.round(this.detectedBpm),
        beatPhase: this.beatPhase,
        hype: this.hype,
        vibe: 'waiting',
        mood: 'silent',
        genre: 'ambient',
        buildupIntensity: 0,
        melodyLift: 0,
        bars: INITIAL_BARS,
        pitch: this.lastPitch,
        active: false,
      };
    }

    this.analyser.getByteFrequencyData(this.freqData);
    this.analyser.getByteTimeDomainData(this.timeData);
    this.pitchTick++;
    if (this.pitchTick % 2 === 0) {
      this.analyser.getFloatTimeDomainData(this.floatTimeData);
      this.lastPitch = this.pitchDetector.analyze(this.floatTimeData, this.ctx.sampleRate);
    }

    const sampleRate = this.ctx.sampleRate;
    const binHz = sampleRate / this.analyser.fftSize;

    let rawBass = this.bandAvg(24, 140, binHz);
    let rawLowMid = this.bandAvg(140, 420, binHz);
    let rawMid = this.bandAvg(420, 2400, binHz);
    let rawHigh = this.bandAvg(2400, 11000, binHz);

    // RMS from time domain
    let sq = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const v = (this.timeData[i] - 128) / 128;
      sq += v * v;
    }
    let rms = Math.min(1, Math.sqrt(sq / this.timeData.length) * 2.4);

    // Smart adaptive room/line-in gain boost so external speakers & Rekordbox audio cleanly drive the crowd
    if (this.mode === 'mic') {
      const sigPeak = Math.max(rawBass, rawLowMid, rawMid, rawHigh, rms * 0.55);
      if (sigPeak > 0.008) {
        this.micPeakEnv += (sigPeak - this.micPeakEnv) * (sigPeak > this.micPeakEnv ? 0.22 : 0.025);
        const boost = Math.min(4.8, 0.52 / Math.max(0.11, this.micPeakEnv));
        rawBass = Math.min(1, rawBass * boost);
        rawLowMid = Math.min(1, rawLowMid * boost);
        rawMid = Math.min(1, rawMid * boost);
        rawHigh = Math.min(1, rawHigh * boost);
        rms = Math.min(1, rms * Math.min(2.6, boost * 0.7));
      }
    }

    // Virtual Beat-Sync fallback if MIDI/Rekordbox is playing BEFORE WebAudio context unlocks via a mouse click
    const isMirrorOrDecks = this.mode === 'decks' || this.externalMidiMirror;
    let synthBars: number[] | null = null;
    if (isMirrorOrDecks && this.mode !== 'mic' && this.ctx.state === 'suspended' && this.mixer) {
      const snap = this.mixer.getSnapshot();
      const activeDeck = snap.deckA.playing ? snap.deckA : snap.deckB;
      const bpm = Math.round(124 * activeDeck.rate);
      this.detectedBpm = bpm;
      const prevPhase = this.beatPhase;
      this.beatPhase += dt * ((bpm / 60) * Math.PI * 2);
      const crossedBeat = Math.floor(this.beatPhase / (Math.PI * 2)) > Math.floor(prevPhase / (Math.PI * 2));
      const kickEnv = Math.exp(-((this.beatPhase % (Math.PI * 2)) / (Math.PI * 2)) * 5.2);
      const eqBassScale = Math.max(0.15, 0.7 + activeDeck.eqLow * 0.45);
      const eqHighScale = Math.max(0.2, 0.7 + activeDeck.eqHigh * 0.35);
      const volScale = Math.max(0.15, activeDeck.volume);

      rawBass = Math.min(1, (0.28 + kickEnv * 0.58) * eqBassScale * volScale);
      rawLowMid = Math.min(1, (0.24 + kickEnv * 0.36) * volScale);
      rawMid = Math.min(1, (0.3 + Math.abs(Math.sin(this.beatPhase * 0.5)) * 0.34) * volScale);
      rawHigh = Math.min(1, (0.22 + Math.abs(Math.cos(this.beatPhase * 2)) * 0.32) * eqHighScale * volScale);
      rms = Math.min(1, (rawBass * 0.5 + rawMid * 0.4));
      if (crossedBeat) {
        this.beatCount = (this.beatCount % 4) + 1;
        this.beatImpulse = 1.0;
      }
      for (let idx = 0; idx < 24; idx++) {
        const t = idx / 23;
        const base = t < 0.25 ? rawBass : t < 0.55 ? rawLowMid : t < 0.8 ? rawMid : rawHigh;
        this.barsBuffer[idx] = Math.min(1, base * (0.7 + 0.35 * Math.sin(this.beatPhase * (1 + (idx % 3)))));
      }
      synthBars = this.barsBuffer;
    }

    // Smooth bands (fast attack, musical release)
    const attack = (prev: number, next: number) =>
      next > prev ? prev + (next - prev) * 0.62 : prev + (next - prev) * 0.16;

    this.smoothBass = attack(this.smoothBass, rawBass);
    this.smoothLowMid = attack(this.smoothLowMid, rawLowMid);
    this.smoothMid = attack(this.smoothMid, rawMid);
    this.smoothHigh = attack(this.smoothHigh, rawHigh);

    const rawEnergy = rawBass * 0.42 + rawLowMid * 0.22 + rawMid * 0.24 + rawHigh * 0.12;
    this.smoothEnergy = attack(this.smoothEnergy, rawEnergy);

    // Spectral flux onset detection focused on kick/snare/vocal transients
    let flux = 0;
    const maxFluxBin = Math.min(this.freqData.length, Math.ceil(4000 / binHz));
    for (let i = 1; i < maxFluxBin; i++) {
      const val = this.freqData[i] / 255;
      const diff = val - this.prevSpectrum[i];
      if (diff > 0) flux += diff;
      this.prevSpectrum[i] = val;
    }
    flux /= maxFluxBin;

    this.energyRingSum -= this.energyRing[this.energyRingIdx];
    this.energyRing[this.energyRingIdx] = rawEnergy;
    this.energyRingSum += rawEnergy;
    this.energyRingIdx = (this.energyRingIdx + 1) % 48;
    if (this.energyRingCount < 48) this.energyRingCount++;
    const avgEnergy = this.energyRingSum / this.energyRingCount;

    this.bassRingSum -= this.bassRing[this.bassRingIdx];
    this.bassRing[this.bassRingIdx] = rawBass;
    this.bassRingSum += rawBass;
    this.bassRingIdx = (this.bassRingIdx + 1) % 40;
    if (this.bassRingCount < 40) this.bassRingCount++;
    const avgBass = this.bassRingSum / this.bassRingCount;

    const minBeatInterval = 260; // max ~230 BPM
    let isBeat = false;
    const beatThreshold = Math.max(this.mode === 'mic' ? 0.045 : 0.08, avgBass * 1.2);
    const minFlux = this.mode === 'mic' ? 0.005 : 0.014;

    if (
      synthBars
        ? this.beatImpulse > 0.95
        : now - this.lastBeatMs > minBeatInterval &&
          ((rawBass > beatThreshold && flux > minFlux) || (rawEnergy > avgEnergy * 1.28 && rawEnergy > (this.mode === 'mic' ? 0.06 : 0.14)))
    ) {
      isBeat = true;
      this.beatCount = (this.beatCount % 4) + 1;
      const ibi = now - this.lastBeatMs;
      this.lastBeatMs = now;
      this.beatImpulse = 1.0;

      if (this.mode !== 'groove' && ibi > 320 && ibi < 1100) {
        const instantBpm = 60000 / ibi;
        if (instantBpm >= 70 && instantBpm <= 165) {
          this.beatHistory.push(instantBpm);
          if (this.beatHistory.length > 10) this.beatHistory.shift();
          const sorted = [...this.beatHistory].sort((a, b) => a - b);
          const median = sorted[Math.floor(sorted.length / 2)];
          this.detectedBpm = this.detectedBpm * 0.78 + median * 0.22;
        }
      } else if (this.mode === 'groove') {
        this.detectedBpm = this.grooveBpm;
      }
    }

    this.beatImpulse = Math.max(0, this.beatImpulse - dt * 3.8);
    if (!synthBars) {
      this.beatPhase += dt * ((this.detectedBpm / 60) * Math.PI * 2);
    }

    // Breakdown & Drop detection — strictly active in DJ Booth mode using real buildup-to-bass intelligence
    const djTension =
      this.stageSetup === 'dj' &&
      (this.mode === 'decks' || this.externalMidiMirror) &&
      (this.mixer?.isTensionCut() ?? false);
    if (this.stageSetup === 'dj' && (rawEnergy < 0.09 || djTension)) {
      this.quietFrames++;
      if (this.quietFrames > 20) this.wasBreakdown = true;
    } else {
      this.quietFrames = Math.max(0, this.quietFrames - 2);
    }

    let isDrop = false;
    if (this.stageSetup === 'dj') {
      isDrop = this.dropDetector.update({
        rawBass,
        rawMid,
        rawHigh,
        rawEnergy,
        isBeat,
        djTension,
        nowMs: now,
        dtSec: dt,
      });
      if (isDrop) {
        this.wasBreakdown = false;
        this.dropPulse = 1.0;
        this.hype = Math.min(100, this.hype + 16);
        this.triggerCheerBurst(1.1);
      }
      this.dropPulse = Math.max(0, this.dropPulse - dt * 0.45);
    } else {
      this.dropPulse = 0;
      this.wasBreakdown = false;
    }

    // Update Hype Meter scaled by Crowd Difficulty
    const gainScale = this.difficulty === 'festival' ? 1.45 : this.difficulty === 'tough' ? 0.68 : 1.0;
    const decayScale = this.difficulty === 'festival' ? 0.65 : this.difficulty === 'tough' ? 1.65 : 1.0;
    const activeEnergyFloor = this.mode === 'mic' ? 0.035 : 0.08;
    if (rawEnergy > activeEnergyFloor) {
      const gainRate = (rawEnergy * 19 + (isBeat ? 4.8 : 0) + this.smoothMid * 6) * gainScale * dt;
      this.hype = Math.min(100, this.hype + gainRate - dt * 2.0 * decayScale);
    } else {
      this.hype = Math.max(12, this.hype - dt * 5.0 * decayScale);
    }

    // Continuous subtle room murmur proportional to hype
    if (this.crowdGain && this.ctx) {
      const targetMurmur = this.crowdVolume * (0.015 + (this.hype / 100) * 0.085);
      this.crowdGain.gain.setTargetAtTime(targetMurmur, this.ctx.currentTime, 0.25);
    }

    // Compute 24 log-ish spectrum bars into preallocated buffer
    const bars = synthBars ?? this.barsBuffer;
    if (!synthBars) {
      const barBoost = this.mode === 'mic' ? Math.min(3.8, 0.5 / Math.max(0.12, this.micPeakEnv)) : 1;
      for (let b = 0; b < 24; b++) {
        const t0 = Math.pow(b / 24, 1.55);
        const t1 = Math.pow((b + 1) / 24, 1.55);
        const i0 = Math.floor(t0 * (this.freqData.length * 0.72));
        const i1 = Math.max(i0 + 1, Math.floor(t1 * (this.freqData.length * 0.72)));
        let sum = 0;
        for (let i = i0; i < i1; i++) sum += this.freqData[i];
        bars[b] = Math.min(1, (sum / ((i1 - i0) * 255)) * barBoost);
      }
    }

    let vibe: CrowdVibe = 'waiting';
    if (this.stageSetup === 'dj' && (this.dropPulse > 0.35 || this.hype >= 82)) vibe = 'drop';
    else if (this.hype >= 58) vibe = 'hyped';
    else if (this.hype >= 34) vibe = 'grooving';
    else if (rawEnergy > 0.05) vibe = 'swaying';

    // Real-time musical mood, genre, buildup & melody intelligence
    const melodicWarmth = this.smoothMid + this.smoothLowMid;
    const isSoftMelodic =
      (rms > 0.035 || melodicWarmth > 0.09) &&
      this.smoothBass < 0.28 &&
      melodicWarmth > this.smoothBass * 1.25 &&
      !djTension &&
      this.dropPulse < 0.15;

    this.soothingScore = isSoftMelodic
      ? Math.min(1, this.soothingScore + dt * 0.75)
      : Math.max(0, this.soothingScore - dt * 1.3);

    const isRockEnergy =
      this.smoothMid > 0.27 &&
      this.smoothHigh > 0.18 &&
      this.smoothEnergy > 0.34 &&
      this.smoothMid >= this.smoothBass * 0.92;

    const isBuildupSignal =
      djTension ||
      (this.wasBreakdown && rawEnergy > 0.13 && (this.smoothHigh > this.smoothBass * 1.1 || rawEnergy > avgEnergy * 1.08));

    this.buildupIntensity = isBuildupSignal && this.dropPulse < 0.2
      ? Math.min(1, this.buildupIntensity + dt * 0.35)
      : Math.max(0, this.buildupIntensity - dt * 1.8);

    const pitchNorm =
      this.lastPitch.freq > 90
        ? Math.max(0, Math.min(1, (this.lastPitch.freq - 120) / 480))
        : 0;
    const targetMelody = Math.min(1, this.smoothMid * 1.6 + pitchNorm * 0.45);
    this.melodyLift += (targetMelody - this.melodyLift) * Math.min(1, dt * 6);

    let genre: MusicGenre = 'ambient';
    if (this.soothingScore > 0.55) genre = 'acoustic';
    else if (isRockEnergy) genre = 'rock';
    else if (this.detectedBpm < 108 && this.smoothBass > 0.24) genre = 'hiphop';
    else if (rawEnergy > 0.08) genre = 'edm';

    let mood: MusicMood = 'silent';
    if (this.dropPulse > 0.25 || isDrop) {
      mood = 'drop';
    } else if (this.buildupIntensity > 0.25) {
      mood = 'buildup';
    } else if (this.soothingScore > 0.6) {
      mood = 'soothing';
    } else if (isRockEnergy) {
      mood = 'rock';
    } else if (rawEnergy > 0.05 || rms > 0.04) {
      mood = 'groove';
    }

    return {
      bass: this.smoothBass,
      lowMid: this.smoothLowMid,
      mid: this.smoothMid,
      high: this.smoothHigh,
      energy: this.smoothEnergy,
      rms,
      isBeat,
      beatImpulse: this.beatImpulse,
      beatCount: this.beatCount,
      isDrop,
      dropPulse: this.dropPulse,
      laughPulse: this.laughPulse,
      bpm: Math.round(this.detectedBpm),
      beatPhase: this.beatPhase,
      hype: Math.round(this.hype),
      vibe,
      mood,
      genre,
      buildupIntensity: this.buildupIntensity,
      melodyLift: this.melodyLift,
      bars,
      pitch: this.lastPitch,
      active: true,
    };
  }

  private bandAvg(minHz: number, maxHz: number, binHz: number): number {
    const start = Math.max(0, Math.floor(minHz / binHz));
    const end = Math.min(this.freqData.length - 1, Math.ceil(maxHz / binHz));
    if (end <= start) return 0;
    let sum = 0;
    for (let i = start; i <= end; i++) {
      sum += this.freqData[i];
    }
    return sum / ((end - start + 1) * 255);
  }

  public dispose(): void {
    this.stopAll();
    this.mixer?.dispose();
    if (this.crowdNoiseSource) {
      try {
        this.crowdNoiseSource.stop();
      } catch {
        // ignore
      }
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
