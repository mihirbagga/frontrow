import type { AudioFrame, GigReport, GigSample } from '../types/wiber';

export class SessionRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private samples: GigSample[] = [];
  private recording = false;
  private startMs = 0;
  private lastSampleMs = 0;
  private dropsCount = 0;
  private lastKey = '--';
  private previousAudioUrl: string | null = null;

  public isRecording(): boolean {
    return this.recording;
  }

  public start(stream: MediaStream): void {
    if (this.recording) return;
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('Audio recording is not supported in this browser.');
    }

    this.chunks = [];
    this.samples = [];
    this.dropsCount = 0;
    this.lastKey = '--';
    this.startMs = performance.now();
    this.lastSampleMs = 0;

    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

    const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    rec.start(250);
    this.recorder = rec;
    this.recording = true;
  }

  public pushFrame(frame: AudioFrame): void {
    if (!this.recording) return;
    const now = performance.now();
    if (frame.isDrop) this.dropsCount++;
    if (frame.pitch.keyEstimate !== '--') this.lastKey = frame.pitch.keyEstimate;

    if (now - this.lastSampleMs >= 500) {
      this.lastSampleMs = now;
      this.samples.push({
        timeSec: Math.round(((now - this.startMs) / 1000) * 10) / 10,
        hype: frame.hype,
        energy: Math.round(frame.energy * 100),
        bpm: frame.bpm,
      });
    }
  }

  public async stop(): Promise<GigReport> {
    if (!this.recording || !this.recorder) {
      throw new Error('Not currently recording.');
    }

    const rec = this.recorder;
    this.recording = false;
    this.recorder = null;

    const blob = await new Promise<Blob>((resolve) => {
      rec.onstop = () => {
        resolve(new Blob(this.chunks, { type: rec.mimeType || 'audio/webm' }));
      };
      rec.stop();
    });

    if (this.previousAudioUrl) {
      URL.revokeObjectURL(this.previousAudioUrl);
    }
    const audioUrl = URL.createObjectURL(blob);
    this.previousAudioUrl = audioUrl;

    const durationSec = Math.max(1, Math.round((performance.now() - this.startMs) / 1000));
    const count = Math.max(1, this.samples.length);
    const peakHype = this.samples.reduce((m, s) => Math.max(m, s.hype), 0);
    const avgHype = Math.round(this.samples.reduce((a, s) => a + s.hype, 0) / count);
    const avgBpm = Math.round(this.samples.reduce((a, s) => a + s.bpm, 0) / count);

    return {
      durationSec,
      peakHype,
      avgHype,
      avgBpm,
      dropsCount: this.dropsCount,
      topKey: this.lastKey,
      audioUrl,
      samples: [...this.samples],
    };
  }

  public dispose(): void {
    if (this.recorder && this.recording) {
      try {
        this.recorder.stop();
      } catch {
        // ignore
      }
    }
    if (this.previousAudioUrl) {
      URL.revokeObjectURL(this.previousAudioUrl);
      this.previousAudioUrl = null;
    }
  }
}
