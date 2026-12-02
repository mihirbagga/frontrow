import { Award, Download, X } from 'lucide-react';
import type { GigReport, StageSetupId } from '../types/wiber';

interface GigReportModalProps {
  report: GigReport | null;
  setup?: StageSetupId;
  onClose: () => void;
}

function getVerdict(peakHype: number, avgHype: number): string {
  if (peakHype >= 85 && avgHype >= 58) return 'Headliner Energy! You owned the room.';
  if (peakHype >= 65) return 'Crowd Locked In — Solid live energy!';
  if (avgHype >= 35) return 'Smooth Warm-Up Set — Keep building those drops.';
  return 'Intimate Soundcheck — Dial up energy or drops next run!';
}

export function GigReportModal({ report, setup = 'dj', onClose }: GigReportModalProps) {
  if (!report) return null;

  const w = 480;
  const h = 110;
  const samples = report.samples;
  const points =
    samples.length > 1
      ? samples
          .map((s, idx) => {
            const x = (idx / (samples.length - 1)) * w;
            const y = h - (s.hype / 100) * (h - 14) - 7;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : `0,${h - 10} ${w},${h - 10}`;

  const mins = Math.floor(report.durationSec / 60);
  const secs = report.durationSec % 60;

  return (
    <div className="midi-modal-backdrop" onClick={onClose}>
      <div
        className="gig-report-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Practice Gig Performance Report"
      >
        <div className="midi-modal-header">
          <div className="midi-title-cluster">
            <Award size={18} />
            <div>
              <h2>Gig Practice Summary</h2>
              <p>{getVerdict(report.peakHype, report.avgHype)}</p>
            </div>
          </div>
          <button type="button" className="pip-close-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="gig-stats-grid">
          <div className="gig-stat-box">
            <span>DURATION</span>
            <strong>
              {mins}:{secs.toString().padStart(2, '0')}
            </strong>
          </div>
          <div className="gig-stat-box">
            <span>PEAK HYPE</span>
            <strong>{report.peakHype}%</strong>
          </div>
          <div className="gig-stat-box">
            <span>AVG HYPE</span>
            <strong>{report.avgHype}%</strong>
          </div>
          {setup !== 'standup' && (
            <>
              <div className="gig-stat-box">
                <span>AVG BPM</span>
                <strong>{report.avgBpm}</strong>
              </div>
              {setup === 'dj' && (
                <div className="gig-stat-box">
                  <span>DROPS</span>
                  <strong>{report.dropsCount}</strong>
                </div>
              )}
              <div className="gig-stat-box">
                <span>TOP KEY</span>
                <strong>{report.topKey}</strong>
              </div>
            </>
          )}
        </div>

        <div className="gig-graph-wrap">
          <div className="studio-sub-label">CROWD HYPE TIMELINE (0–100%)</div>
          <svg viewBox={`0 0 ${w} ${h}`} className="gig-svg">
            <defs>
              <linearGradient id="hypeGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#00f0ff" />
                <stop offset="100%" stopColor="#ff2e93" />
              </linearGradient>
            </defs>
            <polyline
              fill="none"
              stroke="url(#hypeGrad)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points}
            />
          </svg>
        </div>

        {report.hasVideo ? (
          <video
            controls
            playsInline
            src={report.audioUrl}
            className={`gig-video-player ${report.isReels ? 'is-reels' : ''}`}
          />
        ) : (
          <audio controls src={report.audioUrl} className="gig-audio-player" />
        )}

        <div className="gig-footer-actions">
          <a
            href={report.audioUrl}
            download={`frontrow-${report.isReels ? 'reel' : report.hasVideo ? 'stage-set' : 'session'}-${Date.now()}.${report.mimeType.includes('mp4') ? 'mp4' : 'webm'}`}
            className="action-btn is-live"
          >
            <Download size={14} />
            <span>
              {report.isReels
                ? 'Download Reel Video'
                : report.hasVideo
                  ? 'Download Stage Video'
                  : 'Download Audio Recording'}
            </span>
          </a>
        </div>
      </div>
    </div>
  );
}
