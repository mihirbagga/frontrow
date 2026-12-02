import type { AudioFrame, GigReport, GigSample } from '../types/wiber';

function pickMimeType(hasVideo: boolean): string {
  const candidates = hasVideo
    ? [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4',
      ]
    : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];

  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

export class SessionRecorder {
  private recorder: MediaRecorder | null = null;
  private videoStream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private samples: GigSample[] = [];
  private recording = false;
  private hasVideo = false;
  private isReels = false;
  private mimeType = 'audio/webm';
  private startMs = 0;
  private lastSampleMs = 0;
  private dropsCount = 0;
  private lastKey = '--';
  private previousMediaUrl: string | null = null;

  public isRecording(): boolean {
    return this.recording;
  }

  public start(
    audioStream: MediaStream | null,
    stageCanvas?: HTMLCanvasElement | null,
    opts?: { isReels?: boolean },
  ): void {
    if (this.recording) return;
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('Recording is not supported in this browser.');
    }

    this.stopVideoCapture();
    this.chunks = [];
    this.samples = [];
    this.dropsCount = 0;
    this.lastKey = '--';
    this.isReels = Boolean(opts?.isReels);
    this.startMs = performance.now();
    this.lastSampleMs = 0;

    const combined = new MediaStream();
    if (stageCanvas && typeof stageCanvas.captureStream === 'function') {
      try {
        const vs = stageCanvas.captureStream(30);
        const vTracks = vs.getVideoTracks();
        if (vTracks.length > 0) {
          this.videoStream = vs;
          vTracks.forEach((t) => combined.addTrack(t));
        }
      } catch {
        // Fall back to audio-only if canvas capture is blocked
      }
    }

    if (audioStream) {
      audioStream.getAudioTracks().forEach((t) => combined.addTrack(t));
    }

    if (combined.getTracks().length === 0) {
      throw new Error('No stage video or audio tracks available to record.');
    }

    this.hasVideo = combined.getVideoTracks().length > 0;
    const chosenMime = pickMimeType(this.hasVideo);
    this.mimeType = chosenMime || (this.hasVideo ? 'video/webm' : 'audio/webm');

    const options: MediaRecorderOptions = {};
    if (chosenMime) options.mimeType = chosenMime;
    if (this.hasVideo) options.videoBitsPerSecond = 3_500_000;

    const rec = new MediaRecorder(combined, options);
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
        resolve(new Blob(this.chunks, { type: rec.mimeType || this.mimeType }));
      };
      rec.stop();
    });

    this.stopVideoCapture();

    if (this.previousMediaUrl) {
      URL.revokeObjectURL(this.previousMediaUrl);
    }
    const audioUrl = URL.createObjectURL(blob);
    this.previousMediaUrl = audioUrl;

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
      hasVideo: this.hasVideo,
      isReels: this.isReels,
      mimeType: rec.mimeType || this.mimeType,
      samples: [...this.samples],
    };
  }

  private stopVideoCapture(): void {
    if (this.videoStream) {
      this.videoStream.getTracks().forEach((t) => t.stop());
      this.videoStream = null;
    }
  }

  public dispose(): void {
    if (this.recorder && this.recording) {
      try {
        this.recorder.stop();
      } catch {
        // ignore
      }
    }
    this.stopVideoCapture();
    if (this.previousMediaUrl) {
      URL.revokeObjectURL(this.previousMediaUrl);
      this.previousMediaUrl = null;
    }
  }
}
