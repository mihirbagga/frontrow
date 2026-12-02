export interface DropSample {
  rawBass: number;
  rawMid: number;
  rawHigh: number;
  rawEnergy: number;
  isBeat: boolean;
  djTension: boolean;
  nowMs: number;
  dtSec: number;
}

/**
 * DropDetector — identifies real musical drops in DJ sets by requiring:
 * 1) Active playback warmup (>= 3s so track start isn't mistaken for a drop)
 * 2) A genuine breakdown / bass-cut / riser tension build before the drop
 * 3) Sustained sub-bass + full-energy impact returning well above breakdown bass
 * 4) 10s minimum cooldown between drops
 */
export class DropDetector {
  private activePlaySec = 0;
  private recentFullBass = 0.28;
  private breakdownSec = 0;
  private preDropBassSum = 0;
  private preDropBassCount = 0;
  private armedUntilMs = 0;
  private impactConfirmFrames = 0;
  private lastDropMs = -Infinity;

  public reset(): void {
    this.activePlaySec = 0;
    this.recentFullBass = 0.28;
    this.breakdownSec = 0;
    this.preDropBassSum = 0;
    this.preDropBassCount = 0;
    this.armedUntilMs = 0;
    this.impactConfirmFrames = 0;
  }

  /** Arms tension immediately when DJ fires a manual Riser or Snare Roll FX. */
  public notifyTension(nowMs = performance.now()): void {
    if (this.activePlaySec >= 2.0) {
      this.armedUntilMs = Math.max(this.armedUntilMs, nowMs + 6500);
      if (this.preDropBassCount === 0) {
        this.preDropBassSum = 0.14;
        this.preDropBassCount = 1;
      }
    }
  }

  public update(sample: DropSample): boolean {
    const { rawBass, rawMid, rawHigh, rawEnergy, isBeat, djTension, nowMs, dtSec } = sample;
    const dt = Math.max(0.004, Math.min(0.08, dtSec));

    if (rawEnergy < 0.025 && !djTension) {
      // Silence: decay active play slowly, don't build fake tension at idle
      this.activePlaySec = Math.max(0, this.activePlaySec - dt * 0.8);
      this.impactConfirmFrames = 0;
      return false;
    }

    this.activePlaySec += dt;

    // Track rolling peak bass during groove/body sections for contrast comparison
    if (!djTension && rawBass > 0.24) {
      this.recentFullBass += (rawBass - this.recentFullBass) * Math.min(1, dt * 0.8);
    }

    // Ignore first 3 seconds of starting a track from stop
    if (this.activePlaySec < 3.0) {
      this.breakdownSec = 0;
      this.armedUntilMs = 0;
      return false;
    }

    // Detect real breakdown / filter sweep / drumless vocal-synth bridge
    const isQuietBridge = rawBass < 0.17 && rawEnergy < 0.24;
    const isBuildupTension =
      rawBass < Math.max(0.2, this.recentFullBass * 0.5) &&
      (rawHigh >= rawBass * 0.85 || rawMid >= rawBass * 1.1);

    if (djTension || isQuietBridge || isBuildupTension) {
      this.breakdownSec += dt * (djTension ? 1.8 : 1.0);
      this.preDropBassSum += rawBass;
      this.preDropBassCount += 1;
      this.impactConfirmFrames = 0;

      if (this.breakdownSec >= 0.7) {
        this.armedUntilMs = Math.max(this.armedUntilMs, nowMs + 6000);
      }
      return false;
    }

    // Not currently in breakdown: gradually decay breakdownSec
    this.breakdownSec = Math.max(0, this.breakdownSec - dt * 1.6);

    const isArmed = nowMs < this.armedUntilMs;
    const cooldownOk = nowMs - this.lastDropMs > 10_000;
    if (!isArmed || !cooldownOk) {
      this.impactConfirmFrames = 0;
      return false;
    }

    const preDropBass =
      this.preDropBassCount > 0 ? this.preDropBassSum / this.preDropBassCount : 0.16;

    // Require heavy kick + sub-bass impact (prevents mid-heavy vocal shouts or pops firing drops)
    const heavyBassReturn =
      rawBass >= 0.44 &&
      rawEnergy >= 0.34 &&
      rawBass >= Math.max(0.44, preDropBass * 1.85) &&
      rawBass >= rawMid * 0.78;

    if (heavyBassReturn) {
      this.impactConfirmFrames += 1;
      if (this.impactConfirmFrames >= 2 || (isBeat && rawBass >= 0.52)) {
        this.lastDropMs = nowMs;
        this.armedUntilMs = 0;
        this.breakdownSec = 0;
        this.preDropBassSum = 0;
        this.preDropBassCount = 0;
        this.impactConfirmFrames = 0;
        return true;
      }
    } else {
      this.impactConfirmFrames = 0;
    }

    return false;
  }
}
