import type { PitchInfo } from '../types/wiber';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Krumhansl-Schmuckler major & minor key profiles
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

export function createEmptyPitch(): PitchInfo {
  return {
    note: '--',
    cents: 0,
    freq: 0,
    clarity: 0,
    keyEstimate: '--',
  };
}

export class PitchDetector {
  private histogram = new Float32Array(12);
  private lastNote = '--';
  private lastCents = 0;
  private lastFreq = 0;
  private lastClarity = 0;
  private keyEstimate = '--';
  private frameCounter = 0;

  public resetKey(): void {
    this.histogram.fill(0);
    this.keyEstimate = '--';
  }

  public analyze(samples: Float32Array, sampleRate: number): PitchInfo {
    this.frameCounter++;
    // Decay histogram gently so key adapts if performer modulates
    for (let i = 0; i < 12; i++) {
      this.histogram[i] *= 0.992;
    }

    // RMS check so silence doesn't produce random pitch
    let rms = 0;
    const len = samples.length;
    for (let i = 0; i < len; i++) {
      rms += samples[i] * samples[i];
    }
    rms = Math.sqrt(rms / len);

    if (rms < 0.018) {
      this.lastClarity *= 0.7;
      if (this.lastClarity < 0.15) {
        this.lastNote = '--';
        this.lastFreq = 0;
        this.lastCents = 0;
      }
      return {
        note: this.lastNote,
        cents: this.lastCents,
        freq: this.lastFreq,
        clarity: this.lastClarity,
        keyEstimate: this.keyEstimate,
      };
    }

    // Normalized autocorrelation (80 Hz .. 1100 Hz covers vocals, guitar, keys)
    const minLag = Math.max(8, Math.floor(sampleRate / 1100));
    const maxLag = Math.min(Math.floor(len * 0.5), Math.floor(sampleRate / 72));

    let bestLag = -1;
    let bestCorr = 0;

    for (let lag = minLag; lag <= maxLag; lag++) {
      let num = 0;
      let denA = 0;
      let denB = 0;
      const limit = len - lag;
      for (let i = 0; i < limit; i++) {
        const a = samples[i];
        const b = samples[i + lag];
        num += a * b;
        denA += a * a;
        denB += b * b;
      }
      const denom = Math.sqrt(denA * denB);
      const corr = denom > 1e-6 ? num / denom : 0;
      if (corr > bestCorr) {
        bestCorr = corr;
        bestLag = lag;
      }
    }

    if (bestLag <= 0 || bestCorr < 0.62) {
      this.lastClarity *= 0.8;
      return {
        note: this.lastNote,
        cents: this.lastCents,
        freq: this.lastFreq,
        clarity: this.lastClarity,
        keyEstimate: this.keyEstimate,
      };
    }

    const freq = sampleRate / bestLag;
    const midiFloat = 69 + 12 * Math.log2(freq / 440);
    const midiRounded = Math.round(midiFloat);
    const cents = Math.round((midiFloat - midiRounded) * 100);
    const pc = ((midiRounded % 12) + 12) % 12;
    const octave = Math.floor(midiRounded / 12) - 1;

    this.lastNote = `${NOTE_NAMES[pc]}${octave}`;
    this.lastCents = Math.max(-50, Math.min(50, cents));
    this.lastFreq = Math.round(freq * 10) / 10;
    this.lastClarity = bestCorr;

    this.histogram[pc] += bestCorr * Math.min(1.5, rms * 8);

    if (this.frameCounter % 15 === 0) {
      this.keyEstimate = this.estimateKey();
    }

    return {
      note: this.lastNote,
      cents: this.lastCents,
      freq: this.lastFreq,
      clarity: this.lastClarity,
      keyEstimate: this.keyEstimate,
    };
  }

  private estimateKey(): string {
    let total = 0;
    for (let i = 0; i < 12; i++) total += this.histogram[i];
    if (total < 1.2) return '--';

    let bestScore = -Infinity;
    let bestKey = '--';

    for (let root = 0; root < 12; root++) {
      let maj = 0;
      let min = 0;
      for (let i = 0; i < 12; i++) {
        const val = this.histogram[(root + i) % 12];
        maj += val * MAJOR_PROFILE[i];
        min += val * MINOR_PROFILE[i];
      }
      if (maj > bestScore) {
        bestScore = maj;
        bestKey = `${NOTE_NAMES[root]} Major`;
      }
      if (min > bestScore) {
        bestScore = min;
        bestKey = `${NOTE_NAMES[root]} Minor`;
      }
    }

    return bestKey;
  }
}
