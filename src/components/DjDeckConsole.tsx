import { useRef, type ChangeEvent, type MouseEvent, type PointerEvent } from 'react';
import {
  ChevronDown,
  Disc3,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Upload,
  Zap,
} from 'lucide-react';
import { DEMO_TRACKS } from '../audio/DemoTrackSynthesizer';
import type { DeckId, DeckState, DemoTrackId, MixerSnapshot } from '../types/wiber';

interface DjDeckConsoleProps {
  mixer: MixerSnapshot;
  open: boolean;
  onClose: () => void;
  onTogglePlay: (deckId: DeckId) => void;
  onCue: (deckId: DeckId) => void;
  onSeek: (deckId: DeckId, seconds: number) => void;
  onSetRate: (deckId: DeckId, rate: number) => void;
  onSetVolume: (deckId: DeckId, volume: number) => void;
  onSetEq: (deckId: DeckId, band: 'low' | 'mid' | 'high', val: number) => void;
  onSetFilter: (deckId: DeckId, val: number) => void;
  onSetCrossfader: (val: number) => void;
  onLoadFile: (deckId: DeckId, file: File) => void;
  onLoadDemo: (deckId: DeckId, trackId: DemoTrackId) => void;
  onTriggerFx: (fx: 'riser' | 'roll' | 'horn' | 'brake') => void;
  onBeginScratch: (deckId: DeckId) => void;
  onMoveScratch: (deckId: DeckId, deltaRadians: number) => void;
  onEndScratch: (deckId: DeckId) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

interface DeckUnitProps {
  deck: DeckState;
  accent: 'cyan' | 'pink';
  onTogglePlay: (deckId: DeckId) => void;
  onCue: (deckId: DeckId) => void;
  onSeek: (deckId: DeckId, seconds: number) => void;
  onSetRate: (deckId: DeckId, rate: number) => void;
  onSetVolume: (deckId: DeckId, volume: number) => void;
  onSetEq: (deckId: DeckId, band: 'low' | 'mid' | 'high', val: number) => void;
  onSetFilter: (deckId: DeckId, val: number) => void;
  onLoadFile: (deckId: DeckId, file: File) => void;
  onLoadDemo: (deckId: DeckId, trackId: DemoTrackId) => void;
  onBeginScratch: (deckId: DeckId) => void;
  onMoveScratch: (deckId: DeckId, deltaRadians: number) => void;
  onEndScratch: (deckId: DeckId) => void;
}

function DeckUnit({
  deck,
  accent,
  onTogglePlay,
  onCue,
  onSeek,
  onSetRate,
  onSetVolume,
  onSetEq,
  onSetFilter,
  onLoadFile,
  onLoadDemo,
  onBeginScratch,
  onMoveScratch,
  onEndScratch,
}: DeckUnitProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const scratchAngleRef = useRef<number | null>(null);
  const progress = deck.duration > 0 ? deck.position / deck.duration : 0;
  const cueRatio = deck.duration > 0 ? deck.cuePoint / deck.duration : 0;

  const getPointerAngle = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    return Math.atan2(e.clientY - cy, e.clientX - cx);
  };

  const handleVinylDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    scratchAngleRef.current = getPointerAngle(e);
    onBeginScratch(deck.id);
  };

  const handleVinylMove = (e: PointerEvent<HTMLDivElement>) => {
    if (scratchAngleRef.current === null) return;
    const nextAngle = getPointerAngle(e);
    let delta = nextAngle - scratchAngleRef.current;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    scratchAngleRef.current = nextAngle;
    onMoveScratch(deck.id, delta);
  };

  const handleVinylUp = (e: PointerEvent<HTMLDivElement>) => {
    if (scratchAngleRef.current === null) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    scratchAngleRef.current = null;
    onEndScratch(deck.id);
  };

  const handleWaveformClick = (e: MouseEvent<HTMLDivElement>) => {
    if (deck.duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(deck.id, ratio * deck.duration);
  };

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) onLoadFile(deck.id, f);
  };

  return (
    <div className={`dj-deck-unit accent-${accent}`}>
      <div className="deck-top-row">
        <div className="deck-id-wrap">
          <Disc3 size={16} className={`deck-disc ${deck.playing ? 'is-spinning' : ''}`} />
          <span className="deck-badge">DECK {deck.id}</span>
          <span className="deck-track-name" title={deck.trackName}>
            {deck.trackName}
          </span>
        </div>

        <div className="deck-load-row">
          <select
            className="deck-demo-select"
            value=""
            onChange={(e) => {
              if (e.target.value) onLoadDemo(deck.id, e.target.value as DemoTrackId);
            }}
            aria-label={`Load demo loop into Deck ${deck.id}`}
          >
            <option value="">Demo Loops...</option>
            {DEMO_TRACKS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="deck-mini-btn"
            onClick={() => fileRef.current?.click()}
            title={`Load local audio file into Deck ${deck.id}`}
          >
            <Upload size={12} />
            <span>File</span>
          </button>

          <input ref={fileRef} type="file" accept="audio/*" hidden onChange={handleFile} />
        </div>
      </div>

      {/* Vinyl Platter + Waveform & Transport */}
      <div className="deck-main-split">
        <div
          className={`vinyl-turntable ${deck.playing ? 'is-playing' : ''} ${deck.scratching ? 'is-scratching' : ''}`}
          onPointerDown={handleVinylDown}
          onPointerMove={handleVinylMove}
          onPointerUp={handleVinylUp}
          onPointerCancel={handleVinylUp}
          title="Grab & drag the vinyl record to scratch!"
        >
          <div
            className="vinyl-disc"
            style={{ transform: `rotate(${deck.vinylAngle}rad)` }}
          >
            <div className="vinyl-grooves" />
            <div className="vinyl-cue-stripe" />
            <div className="vinyl-label">
              <span>{deck.id}</span>
            </div>
            <div className="vinyl-spindle" />
          </div>
          <div
            className={`vinyl-tonearm ${deck.playing || deck.scratching ? 'is-engaged' : ''}`}
          />
        </div>

        <div className="deck-right-col">
          {/* Clickable 48-bar Waveform */}
          <div
            className="deck-waveform"
            onClick={handleWaveformClick}
            role="slider"
            aria-label={`Deck ${deck.id} waveform seek`}
            aria-valuenow={Math.round(progress * 100)}
            tabIndex={0}
          >
            {deck.peaks.map((pk, idx) => {
              const barPos = (idx + 0.5) / deck.peaks.length;
              const played = barPos <= progress;
              return (
                <div
                  key={idx}
                  className={`wf-bar ${played ? 'is-played' : ''}`}
                  style={{ height: `${Math.round(pk * 100)}%` }}
                />
              );
            })}
            <div className="wf-cue-marker" style={{ left: `${cueRatio * 100}%` }} />
            <div className="wf-playhead" style={{ left: `${progress * 100}%` }} />
            <span className="wf-time">
              {formatTime(deck.position)} / {formatTime(deck.duration)}
            </span>
          </div>

          {/* Transport + Tempo */}
          <div className="deck-transport-row">
            <div className="transport-btns">
              <button
                type="button"
                className={`transport-btn play-btn ${deck.playing ? 'is-playing' : ''}`}
                onClick={() => onTogglePlay(deck.id)}
              >
                {deck.playing ? <Pause size={14} /> : <Play size={14} />}
                <span>{deck.playing ? 'PAUSE' : 'PLAY'}</span>
              </button>

              <button
                type="button"
                className="transport-btn cue-btn"
                onClick={() => onCue(deck.id)}
                title="Set cue when paused, or jump back to cue when playing"
              >
                <RotateCcw size={13} />
                <span>CUE</span>
              </button>
            </div>

            <div className="tempo-wrap">
              <button
                type="button"
                className="tempo-reset"
                onClick={() => onSetRate(deck.id, 1.0)}
                title="Reset pitch to 1.00x"
              >
                {((deck.rate - 1) * 100 >= 0 ? '+' : '')}
                {((deck.rate - 1) * 100).toFixed(1)}%
              </button>
              <input
                type="range"
                min={0.85}
                max={1.15}
                step={0.005}
                value={deck.rate}
                onChange={(e) => onSetRate(deck.id, parseFloat(e.target.value))}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 3-Band EQ + Filter + Volume */}
      <div className="deck-eq-grid">
        {(['low', 'mid', 'high'] as const).map((band) => {
          const val = band === 'low' ? deck.eqLow : band === 'mid' ? deck.eqMid : deck.eqHigh;
          return (
            <div key={band} className="eq-cell">
              <div className="eq-head">
                <button
                  type="button"
                  className="eq-label-btn"
                  onClick={() => onSetEq(deck.id, band, 0)}
                  title={`Reset ${band.toUpperCase()} EQ`}
                >
                  {band.toUpperCase()}
                </button>
                <button
                  type="button"
                  className={`eq-kill-btn ${val <= -0.9 ? 'is-killed' : ''}`}
                  onClick={() => onSetEq(deck.id, band, val <= -0.9 ? 0 : -1)}
                  title={`Kill ${band.toUpperCase()}`}
                >
                  KILL
                </button>
              </div>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={val}
                onChange={(e) => onSetEq(deck.id, band, parseFloat(e.target.value))}
              />
            </div>
          );
        })}

        <div className="eq-cell">
          <div className="eq-head">
            <button
              type="button"
              className="eq-label-btn"
              onClick={() => onSetFilter(deck.id, 0)}
              title="Reset Filter"
            >
              FILTER
            </button>
            <span className="eq-val-tag">
              {Math.abs(deck.filter) < 0.05 ? 'FLAT' : deck.filter < 0 ? 'LPF' : 'HPF'}
            </span>
          </div>
          <input
            type="range"
            min={-1}
            max={1}
            step={0.04}
            value={deck.filter}
            onChange={(e) => onSetFilter(deck.id, parseFloat(e.target.value))}
          />
        </div>

        <div className="eq-cell">
          <div className="eq-head">
            <span className="eq-label-btn">VOL</span>
            <span className="eq-val-tag">{Math.round(deck.volume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={deck.volume}
            onChange={(e) => onSetVolume(deck.id, parseFloat(e.target.value))}
          />
        </div>
      </div>
    </div>
  );
}

export function DjDeckConsole({
  mixer,
  open,
  onClose,
  onTogglePlay,
  onCue,
  onSeek,
  onSetRate,
  onSetVolume,
  onSetEq,
  onSetFilter,
  onSetCrossfader,
  onLoadFile,
  onLoadDemo,
  onTriggerFx,
  onBeginScratch,
  onMoveScratch,
  onEndScratch,
}: DjDeckConsoleProps) {
  if (!open) return null;

  return (
    <section className="dj-console" aria-label="Dual-Deck DJ Mixer">
      <div className="dj-console-header">
        <div className="dj-console-title">
          <Disc3 size={14} />
          <span>DUAL-DECK VINYL MIXER</span>
          <span className="dj-tip">Drag vinyl discs to scratch • Cut LOW / HPF → drop back in</span>
        </div>
        <button
          type="button"
          className="pip-close-btn"
          onClick={onClose}
          title="Collapse Mixer Console"
        >
          <ChevronDown size={15} />
        </button>
      </div>

      <div className="dj-console-body">
        <DeckUnit
          deck={mixer.deckA}
          accent="cyan"
          onTogglePlay={onTogglePlay}
          onCue={onCue}
          onSeek={onSeek}
          onSetRate={onSetRate}
          onSetVolume={onSetVolume}
          onSetEq={onSetEq}
          onSetFilter={onSetFilter}
          onLoadFile={onLoadFile}
          onLoadDemo={onLoadDemo}
          onBeginScratch={onBeginScratch}
          onMoveScratch={onMoveScratch}
          onEndScratch={onEndScratch}
        />

        {/* Center Mixer & Performance FX Pads */}
        <div className="dj-center-mixer">
          <div className="fx-pads-label">LIVE FX PADS</div>
          <div className="fx-pads-grid">
            <button
              type="button"
              className="fx-pad"
              onClick={() => onTriggerFx('riser')}
              title="Sweep up tension riser"
            >
              <Flame size={13} />
              <span>Riser</span>
            </button>
            <button
              type="button"
              className="fx-pad"
              onClick={() => onTriggerFx('roll')}
              title="Trigger accelerating snare roll"
            >
              <Zap size={13} />
              <span>Snare Roll</span>
            </button>
            <button
              type="button"
              className="fx-pad"
              onClick={() => onTriggerFx('horn')}
              title="Club airhorn stab"
            >
              <span>Airhorn</span>
            </button>
            <button
              type="button"
              className="fx-pad"
              onClick={() => onTriggerFx('brake')}
              title="Vinyl spinback brake on playing decks"
            >
              <span>Brake</span>
            </button>
          </div>

          <div className="crossfader-box">
            <div className="xfade-labels">
              <button type="button" onClick={() => onSetCrossfader(-1)}>
                A
              </button>
              <button type="button" onClick={() => onSetCrossfader(0)}>
                CENTER
              </button>
              <button type="button" onClick={() => onSetCrossfader(1)}>
                B
              </button>
            </div>
            <input
              type="range"
              className="crossfader-slider"
              min={-1}
              max={1}
              step={0.02}
              value={mixer.crossfader}
              onChange={(e) => onSetCrossfader(parseFloat(e.target.value))}
              aria-label="Crossfader"
            />
          </div>
        </div>

        <DeckUnit
          deck={mixer.deckB}
          accent="pink"
          onTogglePlay={onTogglePlay}
          onCue={onCue}
          onSeek={onSeek}
          onSetRate={onSetRate}
          onSetVolume={onSetVolume}
          onSetEq={onSetEq}
          onSetFilter={onSetFilter}
          onLoadFile={onLoadFile}
          onLoadDemo={onLoadDemo}
          onBeginScratch={onBeginScratch}
          onMoveScratch={onMoveScratch}
          onEndScratch={onEndScratch}
        />
      </div>
    </section>
  );
}
