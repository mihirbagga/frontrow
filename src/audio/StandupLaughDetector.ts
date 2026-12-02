export type LaughTier = 'none' | 'chuckle' | 'laugh' | 'roar';

export interface LaughDecision {
  tier: LaughTier;
  strength: number;
  reason: string;
}

export interface LaughInputSample {
  rms: number;
  mid: number;
  high: number;
  pitchFreq: number;
  pitchClarity: number;
  nowMs: number;
  dtSec: number;
}

const PUNCHLINE_CUES = [
  'right?',
  'you know',
  'seriously',
  'literally',
  'plot twist',
  'turns out',
  'basically',
  'no offense',
  'believe me',
  'imagine',
  'anyway',
  'true story',
  'every time',
  'what happened',
  'of course',
  'thank you',
  'goodnight',
  'sorry',
];

/**
 * StandupLaughDetector — inspects real-time spoken-word prosody, setup duration,
 * vocal punch inflection, comedic pause timing, and optional speech-recognition cues
 * to decide when an auditorium audience should chuckle, laugh, or applaud.
 */
export class StandupLaughDetector {
  private noiseFloor = 0.018;
  private speechRunSec = 0;
  private activeVoiceSec = 0;
  private silenceSec = 0;
  private peakRms = 0;
  private sumRms = 0;
  private sampleCount = 0;
  private minPitchHz = 9999;
  private maxPitchHz = 0;
  private endRmsWindow = 0;

  private lastTriggerMs = 0;
  private lastLaughTier: LaughTier = 'none';
  private ignoreMicUntilMs = 0;
  private momentum = 0;
  private textCueBoost = 0;
  private textCueReason = '';

  public reset(): void {
    this.speechRunSec = 0;
    this.activeVoiceSec = 0;
    this.silenceSec = 0;
    this.peakRms = 0;
    this.sumRms = 0;
    this.sampleCount = 0;
    this.minPitchHz = 9999;
    this.maxPitchHz = 0;
    this.endRmsWindow = 0;
    this.textCueBoost = 0;
    this.textCueReason = '';
  }

  /** Suppresses false re-triggers from speaker bleed while the crowd laugh plays. */
  public notifyCrowdAudioStarted(durationMs: number, nowMs = performance.now()): void {
    this.ignoreMicUntilMs = Math.max(this.ignoreMicUntilMs, nowMs + durationMs);
  }

  /**
   * Optional Web Speech API hook: inspects spoken phrases for comedic cues,
   * rhetorical questions, or callback endings and adds a short-lived timing boost.
   */
  public pushTranscriptHint(transcript: string, isFinal: boolean): void {
    const clean = transcript.trim().toLowerCase();
    if (!clean) return;

    let boost = isFinal ? 0.16 : 0.06;
    let reason = isFinal ? 'completed line' : 'phrasing';

    if (clean.endsWith('?') || clean.endsWith('!')) {
      boost += 0.16;
      reason = 'rhetorical inflection';
    }
    for (const cue of PUNCHLINE_CUES) {
      if (clean.includes(cue)) {
        boost += 0.2;
        reason = `punchline cue ("${cue}")`;
        break;
      }
    }

    this.textCueBoost = Math.min(0.42, Math.max(this.textCueBoost, boost));
    this.textCueReason = reason;
  }

  public update(sample: LaughInputSample): LaughDecision {
    const { rms, mid, pitchFreq, pitchClarity, nowMs, dtSec } = sample;
    const dt = Math.max(0.005, Math.min(0.08, dtSec));

    this.momentum = Math.max(0, this.momentum - dt * 0.055);
    this.textCueBoost = Math.max(0, this.textCueBoost - dt * 0.22);

    if (nowMs < this.ignoreMicUntilMs) {
      this.reset();
      return { tier: 'none', strength: 0, reason: '' };
    }

    // Adaptive ambient noise floor: drops fast on quiet frames, creeps up very slowly
    if (rms < this.noiseFloor * 1.4) {
      this.noiseFloor += (Math.max(0.01, rms) - this.noiseFloor) * Math.min(1, dt * 4);
    } else {
      this.noiseFloor += (Math.min(0.075, rms) - this.noiseFloor) * Math.min(1, dt * 0.12);
    }

    const speechThresh = Math.max(0.032, this.noiseFloor * 2.05);
    const isVocalSpeaking = rms > speechThresh && (mid > 0.035 || rms > speechThresh * 1.35);

    if (isVocalSpeaking) {
      this.speechRunSec += dt;
      this.activeVoiceSec += dt;
      this.silenceSec = 0;

      this.peakRms = Math.max(this.peakRms, rms);
      this.sumRms += rms;
      this.sampleCount += 1;
      this.endRmsWindow += (rms - this.endRmsWindow) * Math.min(1, dt * 8);

      if (pitchClarity > 0.28 && pitchFreq >= 75 && pitchFreq <= 520) {
        this.minPitchHz = Math.min(this.minPitchHz, pitchFreq);
        this.maxPitchHz = Math.max(this.maxPitchHz, pitchFreq);
      }

      return { tier: 'none', strength: 0, reason: '' };
    }

    // Currently pausing after speech
    if (this.speechRunSec <= 0) {
      return { tier: 'none', strength: 0, reason: '' };
    }

    this.silenceSec += dt;

    // Wait for a genuine comedic beat pause (~260ms) so quick breaths mid-sentence aren't interrupted
    if (this.silenceSec < 0.26) {
      return { tier: 'none', strength: 0, reason: '' };
    }

    const sinceLastLaughSec = (nowMs - this.lastTriggerMs) / 1000;
    const isQuickTagWindow = this.lastLaughTier !== 'none' && sinceLastLaughSec >= 2.1 && sinceLastLaughSec <= 6.8;
    const minActiveSec = isQuickTagWindow ? 0.55 : 0.95;

    if (this.activeVoiceSec < minActiveSec) {
      this.reset();
      return { tier: 'none', strength: 0, reason: '' };
    }

    const cooldownSec = this.lastLaughTier === 'roar' ? 5.0 : this.lastLaughTier === 'laugh' ? 3.8 : 2.8;
    if (sinceLastLaughSec < cooldownSec) {
      this.reset();
      return { tier: 'none', strength: 0, reason: '' };
    }

    // Score the comedic beat: setup buildup + delivery punch + pitch inflection + transcript hint
    const setupScore = Math.min(0.32, (this.speechRunSec / 4.2) * 0.32);
    const avgRms = this.sampleCount > 0 ? this.sumRms / this.sampleCount : this.peakRms;
    const punchContrast = Math.max(0, Math.min(0.28, ((this.peakRms - avgRms) / Math.max(0.03, avgRms)) * 0.22));
    const endEmphasis = Math.max(0, Math.min(0.14, (this.endRmsWindow - avgRms * 0.9) * 1.4));
    const pitchSpan = this.maxPitchHz > this.minPitchHz ? this.maxPitchHz - this.minPitchHz : 0;
    const pitchScore = Math.min(0.22, (pitchSpan / 110) * 0.22);
    const tagBonus = isQuickTagWindow ? 0.1 : 0;

    const totalScore =
      setupScore +
      punchContrast +
      endEmphasis +
      pitchScore +
      tagBonus +
      this.momentum * 0.14 +
      this.textCueBoost;

    let reason = this.textCueReason || 'comedic beat after setup';
    if (!this.textCueReason) {
      if (isQuickTagWindow) reason = 'tag punchline cadence';
      else if (pitchScore >= 0.14) reason = 'expressive vocal punch + pause';
      else if (setupScore >= 0.22) reason = 'setup landed into pause';
    }

    this.reset();

    if (totalScore < 0.34) {
      return { tier: 'none', strength: 0, reason: '' };
    }

    this.lastTriggerMs = nowMs;

    if (totalScore >= 0.78) {
      this.lastLaughTier = 'roar';
      this.momentum = Math.min(1, this.momentum + 0.35);
      return { tier: 'roar', strength: 1.2, reason };
    }
    if (totalScore >= 0.54) {
      this.lastLaughTier = 'laugh';
      this.momentum = Math.min(1, this.momentum + 0.22);
      return { tier: 'laugh', strength: 0.9, reason };
    }

    this.lastLaughTier = 'chuckle';
    this.momentum = Math.min(1, this.momentum + 0.12);
    return { tier: 'chuckle', strength: 0.58, reason };
  }
}
