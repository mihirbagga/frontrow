import type { DemoTrackId } from '../types/wiber';

export const DEMO_TRACKS: Array<{ id: DemoTrackId; label: string; bpm: number }> = [
  { id: 'neon-pulse', label: 'Neon Pulse (124)', bpm: 124 },
  { id: 'midnight-bass', label: 'Midnight Bass (124)', bpm: 124 },
  { id: 'acid-warehouse', label: 'Acid Warehouse (128)', bpm: 128 },
  { id: 'sunset-arp', label: 'Sunset Arp (122)', bpm: 122 },
];

export function extractWaveformPeaks(buffer: AudioBuffer, bars = 48): number[] {
  const data = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(data.length / bars));
  const peaks: number[] = [];
  let maxPeak = 0.001;

  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    const end = Math.min(data.length, start + blockSize);
    let peak = 0;
    const step = Math.max(1, Math.floor((end - start) / 120));
    for (let j = start; j < end; j += step) {
      const v = Math.abs(data[j]);
      if (v > peak) peak = v;
    }
    if (peak > maxPeak) maxPeak = peak;
    peaks.push(peak);
  }

  return peaks.map((p) => Math.max(0.12, Math.min(1, p / maxPeak)));
}

export async function renderDemoTrackBuffer(
  sampleRate: number,
  trackId: DemoTrackId,
): Promise<{ buffer: AudioBuffer; label: string; bpm: number }> {
  const meta = DEMO_TRACKS.find((t) => t.id === trackId) ?? DEMO_TRACKS[0];
  const bpm = meta.bpm;
  const beats = 16; // 4-bar seamless loop
  const duration = (60 / bpm) * beats;
  const length = Math.floor(sampleRate * duration);

  const offline = new OfflineAudioContext(2, length, sampleRate);
  const master = offline.createGain();
  master.gain.value = 0.82;
  master.connect(offline.destination);

  const stepDur = 60 / bpm / 4; // 16th note
  const totalSteps = 64;

  // Pre-build noise buffer for hats/claps
  const noiseLen = Math.floor(sampleRate * 0.25);
  const noiseBuf = offline.createBuffer(1, noiseLen, sampleRate);
  const noiseData = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseLen; i++) noiseData[i] = Math.random() * 2 - 1;

  for (let step = 0; step < totalSteps; step++) {
    const t = step * stepDur;
    const barStep = step % 16;

    // 4-on-the-floor kick
    if (barStep % 4 === 0) {
      const osc = offline.createOscillator();
      const g = offline.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(trackId === 'acid-warehouse' ? 165 : 138, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      g.gain.setValueAtTime(0.95, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.32);
    }

    // Clap / Snare on 2 and 4
    if (barStep === 4 || barStep === 12) {
      const src = offline.createBufferSource();
      src.buffer = noiseBuf;
      const bp = offline.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = trackId === 'acid-warehouse' ? 1650 : 1250;
      bp.Q.value = 0.8;
      const g = offline.createGain();
      g.gain.setValueAtTime(0.42, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      src.connect(bp);
      bp.connect(g);
      g.connect(master);
      src.start(t);
      src.stop(t + 0.16);
    }

    // Hi-hats
    if (barStep % 2 === 1 || (trackId === 'acid-warehouse' && barStep % 2 === 0)) {
      const isOpen = barStep % 4 === 2;
      const src = offline.createBufferSource();
      src.buffer = noiseBuf;
      const hp = offline.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6800;
      const g = offline.createGain();
      g.gain.setValueAtTime(isOpen ? 0.24 : 0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (isOpen ? 0.11 : 0.04));
      src.connect(hp);
      hp.connect(g);
      g.connect(master);
      src.start(t);
      src.stop(t + 0.12);
    }

    // Bassline pattern
    const bassPatterns: Record<DemoTrackId, number[]> = {
      'neon-pulse': [55, 0, 55, 0, 0, 55, 65.41, 0, 55, 0, 73.42, 0, 61.74, 0, 65.41, 0],
      'midnight-bass': [49, 0, 0, 49, 0, 49, 58.27, 0, 49, 0, 0, 65.41, 0, 55, 0, 49],
      'acid-warehouse': [55, 55, 110, 55, 55, 82.41, 55, 110, 55, 65.41, 55, 110, 73.42, 55, 82.41, 55],
      'sunset-arp': [65.41, 0, 65.41, 0, 73.42, 0, 73.42, 0, 82.41, 0, 82.41, 0, 73.42, 0, 65.41, 0],
    };

    const bassFreq = bassPatterns[trackId][barStep];
    if (bassFreq > 0) {
      const osc = offline.createOscillator();
      osc.type = trackId === 'acid-warehouse' ? 'sawtooth' : 'triangle';
      const filt = offline.createBiquadFilter();
      filt.type = 'lowpass';
      const cutoff = trackId === 'acid-warehouse' ? 420 + (step % 8) * 180 : 540;
      filt.frequency.setValueAtTime(cutoff, t);
      filt.frequency.exponentialRampToValueAtTime(140, t + stepDur * 0.9);
      filt.Q.value = trackId === 'acid-warehouse' ? 7 : 2;
      const g = offline.createGain();
      g.gain.setValueAtTime(0.38, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 0.92);
      osc.frequency.setValueAtTime(bassFreq, t);
      osc.connect(filt);
      filt.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + stepDur);
    }

    // Chord stab or melodic arp
    if (trackId === 'sunset-arp' && step % 2 === 0) {
      const arpNotes = [261.63, 329.63, 392, 493.88, 392, 329.63, 293.66, 392];
      const freq = arpNotes[(step / 2) % arpNotes.length];
      const osc = offline.createOscillator();
      osc.type = 'sawtooth';
      const lp = offline.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, t);
      lp.frequency.exponentialRampToValueAtTime(600, t + stepDur * 1.6);
      const g = offline.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 1.6);
      osc.frequency.setValueAtTime(freq, t);
      osc.connect(lp);
      lp.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + stepDur * 1.7);
    } else if (
      (trackId === 'neon-pulse' || trackId === 'midnight-bass') &&
      (barStep === 0 || barStep === 6 || barStep === 12)
    ) {
      const chord =
        trackId === 'neon-pulse'
          ? [220, 261.63, 329.63, 392]
          : [196, 233.08, 293.66, 349.23];
      const lp = offline.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1900, t);
      lp.frequency.exponentialRampToValueAtTime(480, t + stepDur * 2.5);
      const g = offline.createGain();
      g.gain.setValueAtTime(0.085, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 2.5);
      lp.connect(g);
      g.connect(master);
      for (const f of chord) {
        const osc = offline.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        osc.connect(lp);
        osc.start(t);
        osc.stop(t + stepDur * 2.6);
      }
    }
  }

  const buffer = await offline.startRendering();
  return { buffer, label: meta.label, bpm };
}
