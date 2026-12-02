import type {
  DeckId,
  MidiBinding,
  MidiControlTarget,
  MidiDeviceInfo,
  MidiStatus,
} from '../types/wiber';

const STORAGE_KEY = 'wiber_midi_bindings_v1';

export interface MidiTargetMeta {
  target: MidiControlTarget;
  label: string;
  group: 'Deck A' | 'Deck B' | 'Mixer & FX';
  isMomentary?: boolean;
  isRelative?: boolean;
}

export const MIDI_TARGETS: MidiTargetMeta[] = [
  // Deck A
  { target: 'deckA.play', label: 'Play / Pause', group: 'Deck A', isMomentary: true },
  { target: 'deckA.cue', label: 'Cue', group: 'Deck A', isMomentary: true },
  { target: 'deckA.jogTouch', label: 'Jog Touch Plate', group: 'Deck A', isMomentary: true },
  { target: 'deckA.jogWheel', label: 'Jog Wheel Spin', group: 'Deck A', isRelative: true },
  { target: 'deckA.volume', label: 'Channel Volume', group: 'Deck A' },
  { target: 'deckA.eqLow', label: 'EQ Low', group: 'Deck A' },
  { target: 'deckA.eqMid', label: 'EQ Mid', group: 'Deck A' },
  { target: 'deckA.eqHigh', label: 'EQ High', group: 'Deck A' },
  { target: 'deckA.filter', label: 'Filter / Smart CFX', group: 'Deck A' },
  { target: 'deckA.rate', label: 'Tempo Slider', group: 'Deck A' },

  // Deck B
  { target: 'deckB.play', label: 'Play / Pause', group: 'Deck B', isMomentary: true },
  { target: 'deckB.cue', label: 'Cue', group: 'Deck B', isMomentary: true },
  { target: 'deckB.jogTouch', label: 'Jog Touch Plate', group: 'Deck B', isMomentary: true },
  { target: 'deckB.jogWheel', label: 'Jog Wheel Spin', group: 'Deck B', isRelative: true },
  { target: 'deckB.volume', label: 'Channel Volume', group: 'Deck B' },
  { target: 'deckB.eqLow', label: 'EQ Low', group: 'Deck B' },
  { target: 'deckB.eqMid', label: 'EQ Mid', group: 'Deck B' },
  { target: 'deckB.eqHigh', label: 'EQ High', group: 'Deck B' },
  { target: 'deckB.filter', label: 'Filter / Smart CFX', group: 'Deck B' },
  { target: 'deckB.rate', label: 'Tempo Slider', group: 'Deck B' },

  // Mixer & FX
  { target: 'mixer.crossfader', label: 'Crossfader', group: 'Mixer & FX' },
  { target: 'fx.riser', label: 'FX Pad 1 (Riser)', group: 'Mixer & FX', isMomentary: true },
  { target: 'fx.roll', label: 'FX Pad 2 (Snare Roll)', group: 'Mixer & FX', isMomentary: true },
  { target: 'fx.horn', label: 'FX Pad 3 (Airhorn)', group: 'Mixer & FX', isMomentary: true },
  { target: 'fx.brake', label: 'FX Pad 4 (Vinyl Brake)', group: 'Mixer & FX', isMomentary: true },
];

// Pioneer DJ / AlphaTheta DDJ-FLX4 (and DDJ-400) standard MIDI mapping
export const DDJ_FLX4_PRESET: MidiBinding[] = [
  // Deck A (MIDI Ch 1)
  { target: 'deckA.play', kind: 'note', channel: 1, number: 0x0b },
  { target: 'deckA.cue', kind: 'note', channel: 1, number: 0x0c },
  { target: 'deckA.jogTouch', kind: 'note', channel: 1, number: 0x36 },
  { target: 'deckA.jogWheel', kind: 'cc', channel: 1, number: 0x22, relative: true },
  { target: 'deckA.volume', kind: 'cc', channel: 1, number: 0x13 },
  { target: 'deckA.eqHigh', kind: 'cc', channel: 1, number: 0x07 },
  { target: 'deckA.eqMid', kind: 'cc', channel: 1, number: 0x0b },
  { target: 'deckA.eqLow', kind: 'cc', channel: 1, number: 0x0f },
  { target: 'deckA.rate', kind: 'cc', channel: 1, number: 0x00, invert: true },
  { target: 'deckA.filter', kind: 'cc', channel: 7, number: 0x17 },

  // Deck B (MIDI Ch 2)
  { target: 'deckB.play', kind: 'note', channel: 2, number: 0x0b },
  { target: 'deckB.cue', kind: 'note', channel: 2, number: 0x0c },
  { target: 'deckB.jogTouch', kind: 'note', channel: 2, number: 0x36 },
  { target: 'deckB.jogWheel', kind: 'cc', channel: 2, number: 0x22, relative: true },
  { target: 'deckB.volume', kind: 'cc', channel: 2, number: 0x13 },
  { target: 'deckB.eqHigh', kind: 'cc', channel: 2, number: 0x07 },
  { target: 'deckB.eqMid', kind: 'cc', channel: 2, number: 0x0b },
  { target: 'deckB.eqLow', kind: 'cc', channel: 2, number: 0x0f },
  { target: 'deckB.rate', kind: 'cc', channel: 2, number: 0x00, invert: true },
  { target: 'deckB.filter', kind: 'cc', channel: 7, number: 0x18 },

  // Global Mixer & Deck A Performance Pads 1-4 (Ch 7 & Ch 8)
  { target: 'mixer.crossfader', kind: 'cc', channel: 7, number: 0x1f },
  { target: 'fx.riser', kind: 'note', channel: 8, number: 0x00 },
  { target: 'fx.roll', kind: 'note', channel: 8, number: 0x01 },
  { target: 'fx.horn', kind: 'note', channel: 8, number: 0x02 },
  { target: 'fx.brake', kind: 'note', channel: 8, number: 0x03 },
];

export interface MidiActionCallbacks {
  onPlay: (deck: DeckId) => void;
  onCue: (deck: DeckId) => void;
  onVolume: (deck: DeckId, val: number) => void;
  onEq: (deck: DeckId, band: 'low' | 'mid' | 'high', val: number) => void;
  onFilter: (deck: DeckId, val: number) => void;
  onRate: (deck: DeckId, rate: number) => void;
  onJogTouch: (deck: DeckId, pressed: boolean) => void;
  onJogWheel: (deck: DeckId, delta: number, touching: boolean) => void;
  onCrossfader: (val: number) => void;
  onTriggerFx: (fx: 'riser' | 'roll' | 'horn' | 'brake') => void;
}

export class MidiController {
  private access: MIDIAccess | null = null;
  private bindings: MidiBinding[] = [];
  private learningTarget: MidiControlTarget | null = null;
  private lastSignal: string | null = null;
  private error: string | null = null;
  private jogTouched: Record<DeckId, boolean> = { A: false, B: false };
  private disposed = false;

  private onStatusChange: ((status: MidiStatus) => void) | null = null;
  private onBindingsChange: ((bindings: MidiBinding[]) => void) | null = null;

  constructor(private callbacks: MidiActionCallbacks) {
    this.bindings = this.loadBindings();
  }

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  public subscribe(
    onStatus: (status: MidiStatus) => void,
    onBindings: (bindings: MidiBinding[]) => void,
  ): void {
    this.disposed = false;
    this.onStatusChange = onStatus;
    this.onBindingsChange = onBindings;
    onStatus(this.getStatus());
    onBindings([...this.bindings]);
  }

  public getBindings(): MidiBinding[] {
    return [...this.bindings];
  }

  public getStatus(): MidiStatus {
    const devices = this.listDevices();
    return {
      supported: this.isSupported(),
      connected: this.access !== null,
      devices,
      learningTarget: this.learningTarget,
      lastSignal: this.lastSignal,
      error: this.error,
    };
  }

  private listDevices(): MidiDeviceInfo[] {
    if (!this.access) return [];
    const list: MidiDeviceInfo[] = [];
    this.access.inputs.forEach((input) => {
      if (input.state === 'connected') {
        list.push({
          id: input.id,
          name: input.name || 'MIDI Controller',
          manufacturer: input.manufacturer || '',
        });
      }
    });
    return list;
  }

  public async autoDetect(): Promise<void> {
    if (!this.isSupported() || this.access) return;
    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      if (this.disposed) return;
      this.access = access;
      this.attachInputs();
      access.onstatechange = () => {
        this.attachInputs();
        this.emitStatus();
      };
      this.emitStatus();
    } catch {
      // Silently ignore before explicit user click if browser blocks auto MIDI prompt
    }
  }

  public async connect(): Promise<void> {
    if (!this.isSupported()) {
      this.error = 'Web MIDI API requires Chrome, Edge, or Opera (not supported in this browser).';
      this.emitStatus();
      return;
    }

    this.disposed = false;
    this.error = null;
    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      if (this.disposed) return;
      this.access = access;
      this.attachInputs();
      access.onstatechange = () => {
        this.attachInputs();
        this.emitStatus();
      };
      this.emitStatus();
    } catch (err) {
      this.error =
        err instanceof Error
          ? err.message
          : 'MIDI permission denied. Allow MIDI device access in browser settings.';
      this.emitStatus();
    }
  }

  public disconnect(): void {
    if (this.access) {
      this.access.inputs.forEach((input) => {
        input.onmidimessage = null;
      });
      this.access.onstatechange = null;
      this.access = null;
    }
    this.learningTarget = null;
    this.emitStatus();
  }

  private attachInputs(): void {
    if (!this.access) return;
    this.access.inputs.forEach((input) => {
      input.onmidimessage = (event) => this.handleMidiMessage(event);
    });
  }

  public startLearn(target: MidiControlTarget): void {
    this.learningTarget = target;
    this.emitStatus();
  }

  public cancelLearn(): void {
    this.learningTarget = null;
    this.emitStatus();
  }

  public toggleInvert(target: MidiControlTarget): void {
    this.bindings = this.bindings.map((b) =>
      b.target === target ? { ...b, invert: !b.invert } : b,
    );
    this.saveBindings();
    this.onBindingsChange?.([...this.bindings]);
  }

  public removeBinding(target: MidiControlTarget): void {
    this.bindings = this.bindings.filter((b) => b.target !== target);
    this.saveBindings();
    this.onBindingsChange?.([...this.bindings]);
  }

  public resetToDdjFlx4Preset(): void {
    this.bindings = DDJ_FLX4_PRESET.map((b) => ({ ...b }));
    this.saveBindings();
    this.onBindingsChange?.([...this.bindings]);
  }

  public clearBindings(): void {
    this.bindings = [];
    this.saveBindings();
    this.onBindingsChange?.([]);
  }

  private loadBindings(): MidiBinding[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as MidiBinding[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DDJ_FLX4_PRESET.map((b) => ({ ...b }));
  }

  private saveBindings(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.bindings));
    } catch {
      // ignore
    }
  }

  private emitStatus(): void {
    this.onStatusChange?.(this.getStatus());
  }

  private handleMidiMessage(event: MIDIMessageEvent): void {
    const data = event.data;
    if (!data || data.length < 2) return;

    const status = data[0];
    const msgType = status & 0xf0;
    const channel = (status & 0x0f) + 1; // 1..16
    const num = data[1];
    const val = data.length > 2 ? data[2] : 0;

    // Ignore MIDI clock / active sensing noise
    if (status >= 0xf0) return;

    let kind: 'note' | 'cc' | null = null;
    let isNoteOff = false;

    if (msgType === 0x90) {
      kind = 'note';
      isNoteOff = val === 0;
    } else if (msgType === 0x80) {
      kind = 'note';
      isNoteOff = true;
    } else if (msgType === 0xb0) {
      kind = 'cc';
    }

    if (!kind) return;

    this.lastSignal = `Ch ${channel} • ${kind.toUpperCase()} 0x${num
      .toString(16)
      .toUpperCase()
      .padStart(2, '0')} (${num}) = ${val}`;

    // Handle MIDI Learn capture (skip Note Off so releasing a button doesn't double-bind)
    if (this.learningTarget) {
      if (kind === 'note' && isNoteOff) {
        this.emitStatus();
        return;
      }
      const meta = MIDI_TARGETS.find((m) => m.target === this.learningTarget);
      const nextBinding: MidiBinding = {
        target: this.learningTarget,
        kind,
        channel,
        number: num,
        relative: meta?.isRelative ?? false,
      };
      this.bindings = [
        ...this.bindings.filter((b) => b.target !== this.learningTarget),
        nextBinding,
      ];
      this.learningTarget = null;
      this.saveBindings();
      this.onBindingsChange?.([...this.bindings]);
      this.emitStatus();
      return;
    }

    this.emitStatus();

    // Also support DDJ-FLX4 secondary jog CC (0x21 pitch-bend rim) on mapped jogWheel channels
    const matched = this.bindings.filter(
      (b) =>
        b.kind === kind &&
        b.channel === channel &&
        (b.number === num ||
          ((b.target === 'deckA.jogWheel' || b.target === 'deckB.jogWheel') &&
            b.number === 0x22 &&
            num === 0x21)),
    );

    for (const binding of matched) {
      this.dispatchBinding(binding, val, isNoteOff);
    }
  }

  private dispatchBinding(binding: MidiBinding, rawVal: number, isNoteOff: boolean): void {
    const norm = binding.invert ? 1 - rawVal / 127 : rawVal / 127;
    const bipolar = norm * 2 - 1; // -1 .. +1
    const t = binding.target;
    const isRelease = isNoteOff || (binding.kind === 'cc' && rawVal === 0);

    switch (t) {
      case 'deckA.play':
        if (!isRelease) this.callbacks.onPlay('A');
        break;
      case 'deckB.play':
        if (!isRelease) this.callbacks.onPlay('B');
        break;
      case 'deckA.cue':
        if (!isRelease) this.callbacks.onCue('A');
        break;
      case 'deckB.cue':
        if (!isRelease) this.callbacks.onCue('B');
        break;
      case 'deckA.volume':
        this.callbacks.onVolume('A', norm);
        break;
      case 'deckB.volume':
        this.callbacks.onVolume('B', norm);
        break;
      case 'deckA.eqLow':
        this.callbacks.onEq('A', 'low', bipolar);
        break;
      case 'deckA.eqMid':
        this.callbacks.onEq('A', 'mid', bipolar);
        break;
      case 'deckA.eqHigh':
        this.callbacks.onEq('A', 'high', bipolar);
        break;
      case 'deckB.eqLow':
        this.callbacks.onEq('B', 'low', bipolar);
        break;
      case 'deckB.eqMid':
        this.callbacks.onEq('B', 'mid', bipolar);
        break;
      case 'deckB.eqHigh':
        this.callbacks.onEq('B', 'high', bipolar);
        break;
      case 'deckA.filter':
        this.callbacks.onFilter('A', bipolar);
        break;
      case 'deckB.filter':
        this.callbacks.onFilter('B', bipolar);
        break;
      case 'deckA.rate':
        this.callbacks.onRate('A', 0.85 + norm * 0.3);
        break;
      case 'deckB.rate':
        this.callbacks.onRate('B', 0.85 + norm * 0.3);
        break;
      case 'deckA.jogTouch':
        this.jogTouched.A = !isRelease;
        this.callbacks.onJogTouch('A', !isRelease);
        break;
      case 'deckB.jogTouch':
        this.jogTouched.B = !isRelease;
        this.callbacks.onJogTouch('B', !isRelease);
        break;
      case 'deckA.jogWheel': {
        const delta = rawVal - 64;
        if (delta !== 0) {
          this.callbacks.onJogWheel('A', binding.invert ? -delta : delta, this.jogTouched.A);
        }
        break;
      }
      case 'deckB.jogWheel': {
        const delta = rawVal - 64;
        if (delta !== 0) {
          this.callbacks.onJogWheel('B', binding.invert ? -delta : delta, this.jogTouched.B);
        }
        break;
      }
      case 'mixer.crossfader':
        this.callbacks.onCrossfader(bipolar);
        break;
      case 'fx.riser':
        if (!isRelease) this.callbacks.onTriggerFx('riser');
        break;
      case 'fx.roll':
        if (!isRelease) this.callbacks.onTriggerFx('roll');
        break;
      case 'fx.horn':
        if (!isRelease) this.callbacks.onTriggerFx('horn');
        break;
      case 'fx.brake':
        if (!isRelease) this.callbacks.onTriggerFx('brake');
        break;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.disconnect();
  }
}
