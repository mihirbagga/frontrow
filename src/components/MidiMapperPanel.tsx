import { Cable, RotateCcw, Trash2, Usb, X } from 'lucide-react';
import { MIDI_TARGETS } from '../midi/MidiController';
import type { MidiBinding, MidiControlTarget, MidiStatus } from '../types/wiber';

interface MidiMapperPanelProps {
  open: boolean;
  status: MidiStatus;
  bindings: MidiBinding[];
  onClose: () => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onStartLearn: (target: MidiControlTarget) => void;
  onCancelLearn: () => void;
  onToggleInvert: (target: MidiControlTarget) => void;
  onRemoveBinding: (target: MidiControlTarget) => void;
  onResetFlx4: () => void;
  onClearAll: () => void;
  externalSync: boolean;
  onToggleExternalSync: () => void;
}

const GROUPS: Array<'Deck A' | 'Deck B' | 'Mixer & FX'> = ['Deck A', 'Deck B', 'Mixer & FX'];

function formatBinding(b: MidiBinding | undefined): string {
  if (!b) return 'Unmapped';
  const hex = b.number.toString(16).toUpperCase().padStart(2, '0');
  return `Ch ${b.channel} • ${b.kind.toUpperCase()} 0x${hex}`;
}

export function MidiMapperPanel({
  open,
  status,
  bindings,
  onClose,
  onConnect,
  onDisconnect,
  onStartLearn,
  onCancelLearn,
  onToggleInvert,
  onRemoveBinding,
  onResetFlx4,
  onClearAll,
  externalSync,
  onToggleExternalSync,
}: MidiMapperPanelProps) {
  if (!open) return null;

  return (
    <div className="midi-modal-backdrop" onClick={onClose}>
      <div
        className="midi-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Web MIDI & DDJ-FLX4 Controller Setup"
      >
        <div className="midi-modal-header">
          <div className="midi-title-cluster">
            <Usb size={17} />
            <div>
              <h2>Rekordbox / Serato &amp; USB MIDI Controller</h2>
              <p>
                Plug in your controller via USB (e.g. DDJ-FLX4), enable MIDI, and turn on
                Rekordbox Sync when playing from external DJ software.
              </p>
            </div>
          </div>

          <button type="button" className="pip-close-btn" onClick={onClose} title="Close">
            <X size={15} />
          </button>
        </div>

        <div className="midi-toolbar">
          <div className="midi-conn-row">
            {status.connected ? (
              <button type="button" className="action-btn is-live" onClick={onDisconnect}>
                <Cable size={14} />
                <span>MIDI Active ({status.devices.length} device{status.devices.length === 1 ? '' : 's'})</span>
              </button>
            ) : (
              <button
                type="button"
                className="action-btn"
                onClick={onConnect}
                disabled={!status.supported}
              >
                <Usb size={14} />
                <span>Connect USB MIDI</span>
              </button>
            )}

            <button
              type="button"
              className="ghost-mini-btn"
              onClick={onResetFlx4}
              title="Restore Pioneer DDJ-FLX4 default mapping"
            >
              <RotateCcw size={12} />
              <span>Load DDJ-FLX4 Preset</span>
            </button>

            <button
              type="button"
              className="ghost-mini-btn"
              onClick={onClearAll}
              title="Clear all MIDI bindings"
            >
              <Trash2 size={12} />
              <span>Clear</span>
            </button>

            <button
              type="button"
              className={`ghost-mini-btn ${externalSync ? 'is-active' : ''}`}
              onClick={onToggleExternalSync}
              title="Mute FrontRow's built-in deck tracks while mirroring MIDI to 3D platters/knobs (for playing alongside Rekordbox / Serato)"
            >
              <span>{externalSync ? 'Rekordbox / Serato Sync: ON' : 'Rekordbox / Serato Sync: OFF'}</span>
            </button>
          </div>

          {externalSync && (
            <div className="sub-hint" style={{ maxWidth: '100%' }}>
              External DJ Sync ON: FrontRow deck audio muted — your controller animates the 3D booth &amp; hands while Rekordbox audio via Mic / Loopback drives the crowd.
            </div>
          )}

          <div className="midi-telemetry">
            {status.devices.length > 0 ? (
              <div className="midi-devices-list">
                {status.devices.map((d) => (
                  <span key={d.id} className="midi-device-badge">
                    {d.name}
                  </span>
                ))}
              </div>
            ) : (
              <span className="midi-muted">
                {status.connected
                  ? 'No MIDI controller detected yet — plug in USB & power on your controller.'
                  : 'Click "Connect USB MIDI" to grant browser MIDI access (Chrome / Edge).'}
              </span>
            )}

            {status.lastSignal && (
              <span className="midi-signal-pill">Last: {status.lastSignal}</span>
            )}
          </div>

          {status.error && <div className="error-hint">{status.error}</div>}
        </div>

        <div className="midi-groups-grid">
          {GROUPS.map((group) => {
            const items = MIDI_TARGETS.filter((t) => t.group === group);
            return (
              <div key={group} className="midi-group-card">
                <div className="midi-group-title">{group}</div>
                <div className="midi-rows">
                  {items.map((item) => {
                    const binding = bindings.find((b) => b.target === item.target);
                    const isLearning = status.learningTarget === item.target;

                    return (
                      <div key={item.target} className={`midi-row ${isLearning ? 'is-learning' : ''}`}>
                        <div className="midi-row-info">
                          <span className="midi-row-label">{item.label}</span>
                          <span className="midi-row-map">
                            {isLearning ? 'Move knob, fader, or button...' : formatBinding(binding)}
                          </span>
                        </div>

                        <div className="midi-row-actions">
                          {binding && !item.isMomentary && (
                            <button
                              type="button"
                              className={`midi-tiny-btn ${binding.invert ? 'is-on' : ''}`}
                              onClick={() => onToggleInvert(item.target)}
                              title="Invert direction"
                            >
                              Inv
                            </button>
                          )}

                          {isLearning ? (
                            <button
                              type="button"
                              className="midi-learn-btn is-armed"
                              onClick={onCancelLearn}
                            >
                              Cancel
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="midi-learn-btn"
                              onClick={() => onStartLearn(item.target)}
                            >
                              Learn
                            </button>
                          )}

                          {binding && !isLearning && (
                            <button
                              type="button"
                              className="midi-tiny-btn"
                              onClick={() => onRemoveBinding(item.target)}
                              title="Unbind"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
