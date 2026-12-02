import { memo, useEffect, useRef } from 'react';
import { Video, X } from 'lucide-react';
import type { PoseTracker } from '../motion/PoseTracker';
import type { PerformerPose } from '../types/wiber';

interface WebcamPipProps {
  poseTracker: PoseTracker;
  pose: PerformerPose;
  hidden?: boolean;
  onStop: () => void;
}

export const WebcamPip = memo(function WebcamPip({ poseTracker, pose, hidden, onStop }: WebcamPipProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!pose.active) return;
    poseTracker.attachPreview(videoRef.current, canvasRef.current);
    return () => {
      poseTracker.attachPreview(null, null);
    };
  }, [pose.active, poseTracker]);

  if (!pose.active) return null;

  return (
    <div className={`webcam-pip ${hidden ? 'is-hidden' : ''}`}>
      <div className="webcam-pip-header">
        <span className="webcam-pip-title">
          <Video size={12} />
          <span>Motion Mirror</span>
        </span>
        <span
          className={`pose-status-pill ${
            pose.handsUp ? 'is-handsup' : pose.detected ? 'is-locked' : 'is-searching'
          }`}
        >
          {pose.handsUp ? 'HANDS UP!' : pose.detected ? 'Pose Locked' : 'Step in frame'}
        </span>
        <button
          type="button"
          className="pip-close-btn"
          onClick={onStop}
          title="Turn off webcam motion mirroring"
        >
          <X size={13} />
        </button>
      </div>

      <div className="webcam-pip-stage">
        <video
          ref={videoRef}
          className="webcam-video"
          muted
          playsInline
          autoPlay
        />
        <canvas
          ref={canvasRef}
          className="webcam-skeleton"
          width={240}
          height={135}
        />
      </div>
    </div>
  );
});
