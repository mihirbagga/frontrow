// Types only — the MediaPipe runtime is loaded on demand when motion tracking starts
import type { NormalizedLandmark, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { PerformerPose } from '../types/wiber';

export function createEmptyPose(): PerformerPose {
  return {
    active: false,
    detected: false,
    torsoX: 0,
    torsoY: 0,
    torsoLean: 0,
    headYaw: 0,
    headPitch: 0,
    leftArmRaise: 0.05,
    leftArmSpread: 0.15,
    rightArmRaise: 0.05,
    rightArmSpread: 0.15,
    handsUp: false,
    movementEnergy: 0,
  };
}

const UPPER_BODY_CONNECTIONS: Array<[number, number]> = [
  [11, 12], // shoulders
  [11, 13], // left upper arm
  [13, 15], // left forearm
  [12, 14], // right upper arm
  [14, 16], // right forearm
  [11, 23], // left torso
  [12, 24], // right torso
  [23, 24], // hips
  [0, 11],  // nose to left shoulder
  [0, 12],  // nose to right shoulder
];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export class PoseTracker {
  private landmarker: PoseLandmarker | null = null;
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private active = false;
  private loading = false;

  private lastInferMs = 0;
  private lastVideoTime = -1;
  private baselineShoulderY: number | null = null;
  private prevMotionSig = 0;

  private pose: PerformerPose = createEmptyPose();

  public isRunning(): boolean {
    return this.active;
  }

  public isLoading(): boolean {
    return this.loading;
  }

  public attachPreview(videoEl: HTMLVideoElement | null, canvasEl: HTMLCanvasElement | null): void {
    this.video = videoEl;
    this.overlayCanvas = canvasEl;
    if (this.video && this.stream && this.video.srcObject !== this.stream) {
      this.video.srcObject = this.stream;
      void this.video.play();
    }
  }

  private async ensureLandmarker(): Promise<PoseLandmarker> {
    if (this.landmarker) return this.landmarker;

    const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
    const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
    try {
      this.landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: '/mediapipe/pose_landmarker_lite.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
    } catch {
      // Automatic CPU fallback if WebGL GPU delegate is unavailable
      this.landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: '/mediapipe/pose_landmarker_lite.task',
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
    }
    return this.landmarker;
  }

  public async start(): Promise<void> {
    if (this.active || this.loading) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Webcam is not supported in this browser.');
    }

    this.loading = true;
    try {
      const [stream, landmarker] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 360 },
            facingMode: 'user',
          },
          audio: false,
        }),
        this.ensureLandmarker(),
      ]);

      void landmarker;
      this.stream = stream;
      this.baselineShoulderY = null;
      this.lastVideoTime = -1;
      this.active = true;
      this.pose.active = true;

      if (this.video) {
        this.video.srcObject = stream;
        await this.video.play();
      }
    } catch (err) {
      this.stop();
      throw err;
    } finally {
      this.loading = false;
    }
  }

  public stop(): void {
    this.active = false;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
    if (this.overlayCanvas) {
      const ctx = this.overlayCanvas.getContext('2d');
      ctx?.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    }
    this.baselineShoulderY = null;
    this.pose = createEmptyPose();
  }

  public sample(): PerformerPose {
    if (!this.active || !this.landmarker || !this.video) {
      return this.pose;
    }

    if (this.video.readyState < 2 || this.video.videoWidth === 0) {
      return this.pose;
    }

    const now = performance.now();
    // Cap pose inference at ~28fps so 3D rendering stays silky smooth
    if (now - this.lastInferMs < 35 || this.video.currentTime === this.lastVideoTime) {
      return this.pose;
    }

    this.lastInferMs = now;
    this.lastVideoTime = this.video.currentTime;

    const result = this.landmarker.detectForVideo(this.video, now);
    const lm = result.landmarks?.[0];

    if (!lm || lm.length < 25) {
      this.pose.detected = false;
      this.pose.handsUp = false;
      this.pose.movementEnergy *= 0.85;
      this.clearOverlay();
      return this.pose;
    }

    this.pose.detected = true;
    this.updatePoseFromLandmarks(lm);
    this.drawOverlay(lm);
    return this.pose;
  }

  private updatePoseFromLandmarks(lm: NormalizedLandmark[]): void {
    const nose = lm[0];
    const leftEar = lm[7];
    const rightEar = lm[8];
    const leftShoulder = lm[11];
    const rightShoulder = lm[12];
    const leftElbow = lm[13];
    const rightElbow = lm[14];
    const leftWrist = lm[15];
    const rightWrist = lm[16];

    const shoulderMidX = (leftShoulder.x + rightShoulder.x) * 0.5;
    const shoulderMidY = (leftShoulder.y + rightShoulder.y) * 0.5;
    const shoulderSpan = Math.max(0.12, Math.hypot(leftShoulder.x - rightShoulder.x, leftShoulder.y - rightShoulder.y));

    // Slowly adapt neutral standing shoulder height so jumps/bounces stand out
    if (this.baselineShoulderY === null) {
      this.baselineShoulderY = shoulderMidY;
    } else {
      this.baselineShoulderY = this.baselineShoulderY * 0.985 + shoulderMidY * 0.015;
    }

    // In raw unmirrored selfie video:
    // Moving user's body right moves raw x toward 0; moving left moves raw x toward 1.
    // Avatar faces +Z (Stage POV looks along +Z, so +X is screen-left, -X is screen-right).
    // Thus raw shoulderMidX > 0.5 -> +X (left), raw shoulderMidX < 0.5 -> -X (right)!
    const targetTorsoX = clamp((shoulderMidX - 0.5) * 2.4, -1, 1);
    const targetTorsoY = clamp((this.baselineShoulderY - shoulderMidY) / (shoulderSpan * 0.65), -1, 1);
    const targetLean = clamp((leftShoulder.y - rightShoulder.y) / shoulderSpan * 2.2, -1, 1);

    // Head yaw & pitch
    const earMidX = (leftEar.x + rightEar.x) * 0.5;
    const targetYaw = clamp((nose.x - earMidX) / (shoulderSpan * 0.45), -1, 1);
    const headBaseY = shoulderMidY - shoulderSpan * 0.58;
    const targetPitch = clamp((nose.y - headBaseY) / (shoulderSpan * 0.45), -1, 1);

    // Arm elevation relative to shoulder (positive = raised up above waist/shoulder)
    // Lower y in image coordinates means HIGHER in real life.
    const computeArm = (shoulder: NormalizedLandmark, elbow: NormalizedLandmark, wrist: NormalizedLandmark, isLeft: boolean) => {
      const handY = wrist.visibility !== undefined && wrist.visibility < 0.35 ? elbow.y : wrist.y;
      const handX = wrist.visibility !== undefined && wrist.visibility < 0.35 ? elbow.x : wrist.x;

      // Normalized vertical height relative to shoulder
      // Waist/deck is ~ +1.35 * shoulderSpan below shoulder -> raise = 0
      // Shoulder level -> raise = 0.72
      // Overhead -> raise = 1.3
      const dy = (shoulder.y - handY) / shoulderSpan;
      const raise = clamp((dy + 1.15) * 0.62, -0.2, 1.4);

      // Outward spread from torso
      const outward = isLeft
        ? (handX - shoulder.x) / shoulderSpan
        : (shoulder.x - handX) / shoulderSpan;
      const spread = clamp(outward * 0.9, -0.5, 1.25);
      return { raise, spread };
    };

    const leftArm = computeArm(leftShoulder, leftElbow, leftWrist, true);
    const rightArm = computeArm(rightShoulder, rightElbow, rightWrist, false);

    // Movement energy from frame-to-frame joint delta
    const sig =
      leftWrist.x + leftWrist.y + rightWrist.x + rightWrist.y + shoulderMidX + shoulderMidY;
    const rawDelta = Math.abs(sig - this.prevMotionSig);
    this.prevMotionSig = sig;
    const instantEnergy = clamp(rawDelta * 11, 0, 1);

    // Smooth values
    const s = 0.34;
    const lerp = (a: number, b: number) => a + (b - a) * s;

    this.pose.torsoX = lerp(this.pose.torsoX, targetTorsoX);
    this.pose.torsoY = lerp(this.pose.torsoY, targetTorsoY);
    this.pose.torsoLean = lerp(this.pose.torsoLean, targetLean);
    this.pose.headYaw = lerp(this.pose.headYaw, targetYaw);
    this.pose.headPitch = lerp(this.pose.headPitch, targetPitch);
    this.pose.leftArmRaise = lerp(this.pose.leftArmRaise, leftArm.raise);
    this.pose.leftArmSpread = lerp(this.pose.leftArmSpread, leftArm.spread);
    this.pose.rightArmRaise = lerp(this.pose.rightArmRaise, rightArm.raise);
    this.pose.rightArmSpread = lerp(this.pose.rightArmSpread, rightArm.spread);
    this.pose.movementEnergy = this.pose.movementEnergy * 0.82 + instantEnergy * 0.18;
    this.pose.handsUp = this.pose.leftArmRaise > 0.92 && this.pose.rightArmRaise > 0.92;
  }

  private clearOverlay(): void {
    if (!this.overlayCanvas) return;
    const ctx = this.overlayCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    }
  }

  private drawOverlay(lm: NormalizedLandmark[]): void {
    const canvas = this.overlayCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Mirror X so skeleton matches mirrored selfie video
    const px = (idx: number) => (1 - lm[idx].x) * w;
    const py = (idx: number) => lm[idx].y * h;

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = this.pose.handsUp ? '#ff2e93' : '#00f0ff';
    ctx.beginPath();
    for (const [a, b] of UPPER_BODY_CONNECTIONS) {
      ctx.moveTo(px(a), py(a));
      ctx.lineTo(px(b), py(b));
    }
    ctx.stroke();

    const keyPoints = [0, 11, 12, 13, 14, 15, 16, 23, 24];
    for (const idx of keyPoints) {
      ctx.beginPath();
      ctx.arc(px(idx), py(idx), idx === 15 || idx === 16 ? 4.2 : 3, 0, Math.PI * 2);
      ctx.fillStyle = idx === 15 || idx === 16 ? '#ff2e93' : '#f8fafc';
      ctx.fill();
    }
  }

  public dispose(): void {
    this.stop();
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
  }
}
