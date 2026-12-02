import * as THREE from 'three';
import { LIGHT_THEMES, type AudioFrame, type LightThemeId } from '../types/wiber';

/**
 * Generates a realistic painted dark-brick texture for indoor club walls.
 */
export function createBrickWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d1018';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 8;
  const bh = 512 / rows;
  const bw = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const shade = 22 + ((r * 13 + c * 29) % 18);
      ctx.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 9})`;
      ctx.fillRect(c * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 2.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Live scrolling waveform screen for 3D CDJs.
 */
export class CdjScreenTexture {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private history: number[] = new Array<number>(56).fill(0.12);

  constructor(private accentColor: string, private deckLabel: string) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 256;
    this.canvas.height = 128;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.update(0.1, 124, false, 'READY');
  }

  public update(energy: number, bpm: number, playing: boolean, trackTitle: string): void {
    const ctx = this.ctx;
    if (playing) {
      this.history.shift();
      this.history.push(Math.max(0.08, Math.min(1, energy * 1.45 + Math.random() * 0.15)));
    }

    ctx.fillStyle = '#060913';
    ctx.fillRect(0, 0, 256, 128);

    // Header bar
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 24);
    ctx.fillStyle = this.accentColor;
    ctx.font = '700 11px Inter, sans-serif';
    ctx.fillText(`${this.deckLabel}  •  ${trackTitle.slice(0, 18)}`, 8, 16);

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'right';
    ctx.fillText(`${bpm} BPM`, 248, 16);
    ctx.textAlign = 'left';

    // Scrolling waveform bars
    const midY = 76;
    const barW = 240 / this.history.length;
    for (let i = 0; i < this.history.length; i++) {
      const h = this.history[i] * 42;
      ctx.fillStyle = i > 42 ? '#ffffff' : this.accentColor;
      ctx.fillRect(8 + i * barW, midY - h, Math.max(2, barW - 1), h * 2);
    }

    // Playhead needle
    ctx.fillStyle = '#ff2e93';
    ctx.fillRect(204, 30, 2, 90);

    this.texture.needsUpdate = true;
  }
}

/**
 * Live Set-Time display mounted behind the DJ mixer.
 */
export class SetTimerTexture {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private lastSec = -1;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 256;
    this.canvas.height = 128;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.update(0, 124);
  }

  public update(elapsedSec: number, bpm: number): void {
    const whole = Math.floor(elapsedSec);
    if (whole === this.lastSec) return;
    this.lastSec = whole;

    const m = Math.floor(whole / 60);
    const s = whole % 60;
    const timeStr = `${m}:${s.toString().padStart(2, '0')}`;

    const ctx = this.ctx;
    ctx.fillStyle = '#05070e';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 252, 124);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 11px Inter, sans-serif';
    ctx.fillText(`SET ${timeStr}`, 14, 22);
    ctx.textAlign = 'right';
    ctx.fillText(`${bpm} BPM`, 242, 22);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 48px Inter, sans-serif';
    ctx.fillText(timeStr, 128, 76);

    ctx.fillStyle = '#64748b';
    ctx.font = '700 11px Inter, sans-serif';
    ctx.fillText('SET TIME', 128, 106);
    ctx.textAlign = 'left';

    this.texture.needsUpdate = true;
  }
}

/**
 * Animated Main LED Backdrop Visuals + Artist Name Logo (like real club/festival LED walls).
 */
export class StageVisualWallTexture {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private mode: 'visuals' | 'logo' = 'visuals';
  private logoImg: HTMLImageElement | null = null;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
  }

  public setLogoImage(dataUrl: string | null): void {
    if (!dataUrl) {
      this.logoImg = null;
      return;
    }
    const img = new Image();
    img.onload = () => {
      this.logoImg = img;
    };
    img.src = dataUrl;
  }

  public toggleMode(): 'visuals' | 'logo' {
    this.mode = this.mode === 'visuals' ? 'logo' : 'visuals';
    return this.mode;
  }

  public getMode(): 'visuals' | 'logo' {
    return this.mode;
  }

  public update(
    frame: AudioFrame,
    elapsed: number,
    themeId: LightThemeId,
    artistName: string,
  ): void {
    const ctx = this.ctx;
    const t = LIGHT_THEMES[themeId];
    const w = 512;
    const h = 256;

    // Background radial glow reactive to bass & drops
    const bgGrad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      10,
      w * 0.5,
      h * 0.5,
      280 + frame.bass * 90,
    );

    if (this.mode === 'logo') {
      bgGrad.addColorStop(0, '#0c1328');
      bgGrad.addColorStop(1, '#04060d');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle glowing crest emblem + Artist Name hero typography
      const cx = 112;
      const cy = 128;
      const r = 48 + frame.beatImpulse * 6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = t.primary;
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, r - 8, 0, Math.PI * 2);
      ctx.fillStyle = '#0b1224';
      ctx.fill();

      const initials = artistName
        .trim()
        .split(/\s+/)
        .map((p) => p[0] || '')
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'WL';

      if (this.logoImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
        ctx.clip();
        const iw = this.logoImg.width;
        const ih = this.logoImg.height;
        const side = Math.min(iw, ih);
        ctx.drawImage(
          this.logoImg,
          (iw - side) * 0.5,
          (ih - side) * 0.5,
          side,
          side,
          cx - (r - 6),
          cy - (r - 6),
          (r - 6) * 2,
          (r - 6) * 2,
        );
        ctx.restore();
      } else {
        ctx.fillStyle = t.primary;
        ctx.font = '900 38px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(initials, cx, cy + 2);
      }

      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 46px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText((artistName || 'FRONTROW LIVE').toUpperCase().slice(0, 15), 182, cy + 2);
    } else {
      // Dynamic kaleidoscope mandala petals + reactive horizon rings (like club LED visuals)
      bgGrad.addColorStop(0, t.secondary);
      bgGrad.addColorStop(0.55, t.accent);
      bgGrad.addColorStop(1, '#12081d');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.rotate(elapsed * (0.18 + frame.energy * 0.25));

      const petals = 14;
      const outerR = 115 + frame.bass * 58 + frame.dropPulse * 45;
      const innerR = 26 + frame.mid * 20;

      for (let i = 0; i < petals; i++) {
        ctx.save();
        ctx.rotate((i / petals) * Math.PI * 2);
        ctx.beginPath();
        ctx.moveTo(innerR, 0);
        ctx.quadraticCurveTo(outerR * 0.65, -18 - frame.high * 18, outerR, 0);
        ctx.quadraticCurveTo(outerR * 0.65, 18 + frame.high * 18, innerR, 0);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(15, 23, 42, 0.55)' : 'rgba(255, 255, 255, 0.16)';
        ctx.fill();
        ctx.restore();
      }

      // Concentric audio rings
      for (let ring = 0; ring < 3; ring++) {
        ctx.beginPath();
        ctx.arc(0, 0, 40 + ring * 45 + frame.beatImpulse * 14, 0, Math.PI * 2);
        ctx.strokeStyle = ring === 0 ? t.primary : 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.restore();

      // Corner artist logo & name watermark (matches Image 2 stage LED corner badge)
      if (this.logoImg) {
        const badgeR = 16;
        const bx = w - 26;
        const by = h - 24;
        ctx.save();
        ctx.beginPath();
        ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(this.logoImg, bx - badgeR, by - badgeR, badgeR * 2, badgeR * 2);
        ctx.restore();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = '800 13px Inter, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText((artistName || 'FRONTROW LIVE').toUpperCase().slice(0, 16), bx - badgeR - 8, h - 19);
        ctx.textAlign = 'left';
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.font = '800 13px Inter, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText((artistName || 'FRONTROW LIVE').toUpperCase().slice(0, 16), w - 16, h - 14);
        ctx.textAlign = 'left';
      }
    }

    this.texture.needsUpdate = true;
  }
}

/**
 * Generates a hardware-accurate silkscreen faceplate texture for the 4-channel DJ mixer.
 * UV coordinate space matches Stage POV upright/left-to-right layout when rotated (-PI/2, PI, 0).
 */
export function createMixerFaceplateTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#0c1018';
    ctx.fillRect(0, 0, w, h);

    // Subtle brushed anodized hairline grain
    ctx.strokeStyle = 'rgba(255,255,255,0.025)';
    ctx.lineWidth = 1;
    for (let y = 0; y < h; y += 3) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Perimeter chrome border
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    // Top mixer header strip
    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 13px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FRONTROW DJM-PRO 4CH MIDI MIXER', w / 2, 24);

    // 4 Channel strips matching cx = [+0.21, +0.07, -0.07, -0.21] mapped across 0.68m mixer width
    // In Stage POV (+X screen-left = u near 0, -X screen-right = u near 1):
    // u = 0.5 - cx / 0.68 => [0.191, 0.397, 0.603, 0.809]
    const chU = [0.191, 0.397, 0.603, 0.809];
    const chNames = ['CH 1', 'CH 2 · A', 'CH 3 · B', 'CH 4'];
    const knobLabels = ['LOW', 'MID', 'HIGH', 'FILTER']; // k=0 (z=0.80) up to k=3 (z=1.04)
    const knobV = [0.528, 0.417, 0.306, 0.194];

    chU.forEach((u, idx) => {
      const x = u * w;
      const isPrimary = idx === 1 || idx === 2;

      // Channel lane divider
      ctx.fillStyle = isPrimary ? 'rgba(30, 41, 59, 0.55)' : 'rgba(15, 23, 42, 0.42)';
      ctx.fillRect(x - 38, 36, 76, 378);
      ctx.strokeStyle = isPrimary ? 'rgba(56, 189, 248, 0.45)' : 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 38, 36, 76, 378);

      ctx.fillStyle = idx === 1 ? '#22d3ee' : idx === 2 ? '#f472b6' : '#94a3b8';
      ctx.font = '800 13px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(chNames[idx], x, 55);

      // Rotary knob dial rings + crisp hardware labels
      knobV.forEach((v, k) => {
        const y = v * h;
        const r = 18;
        ctx.beginPath();
        ctx.arc(x, y, r, Math.PI * 0.75, Math.PI * 2.25);
        ctx.strokeStyle = k === 3 ? 'rgba(56, 189, 248, 0.72)' : 'rgba(203, 213, 225, 0.55)';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Radial calibration ticks
        for (let t = 0; t <= 8; t++) {
          const ang = Math.PI * 0.75 + (t / 8) * Math.PI * 1.5;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(ang) * (r - 2), y + Math.sin(ang) * (r - 2));
          ctx.lineTo(x + Math.cos(ang) * (r + 3.5), y + Math.sin(ang) * (r + 3.5));
          ctx.strokeStyle = t === 4 ? '#ffffff' : 'rgba(226, 232, 240, 0.65)';
          ctx.lineWidth = t === 4 ? 2.2 : 1.2;
          ctx.stroke();
        }

        ctx.fillStyle = k === 3 ? '#7dd3fc' : '#e2e8f0';
        ctx.font = '800 10.5px Inter, system-ui, sans-serif';
        ctx.fillText(knobLabels[k], x, y + 26);
      });

      // Vertical Channel Fader track (z = 0.60..0.72 -> v = 0.64..0.805)
      const fTop = 0.635 * h;
      const fBot = 0.805 * h;
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, fTop);
      ctx.lineTo(x, fBot);
      ctx.stroke();

      for (let t = 0; t <= 6; t++) {
        const ty = fTop + (t / 6) * (fBot - fTop);
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - 16, ty);
        ctx.lineTo(x - 7, ty);
        ctx.moveTo(x + 7, ty);
        ctx.lineTo(x + 16, ty);
        ctx.stroke();
      }
    });

    // Center VU Master section label
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 9px Inter, system-ui, sans-serif';
    ctx.fillText('MASTER dB', w / 2, 0.14 * h);

    // Bottom Crossfader slot (z = 0.54 -> local z = -0.28 -> v = 0.888)
    const xfY = 0.888 * h;
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(w * 0.25, xfY);
    ctx.lineTo(w * 0.75, xfY);
    ctx.stroke();

    for (let t = -4; t <= 4; t++) {
      const tx = w * 0.5 + t * 28;
      ctx.strokeStyle = t === 0 ? '#00f0ff' : 'rgba(226, 232, 240, 0.45)';
      ctx.lineWidth = t === 0 ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(tx, xfY - 12);
      ctx.lineTo(tx, xfY - 6);
      ctx.moveTo(tx, xfY + 6);
      ctx.lineTo(tx, xfY + 12);
      ctx.stroke();
    }

    ctx.fillStyle = '#00f0ff';
    ctx.font = '800 11px Inter, system-ui, sans-serif';
    ctx.fillText('A', w * 0.21, xfY + 4);
    ctx.fillStyle = '#ff2e93';
    ctx.fillText('B', w * 0.79, xfY + 4);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 10px Inter, system-ui, sans-serif';
    ctx.fillText('CROSSFADER', w / 2, xfY + 26);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a hardware-accurate silkscreen faceplate texture for a CDJ / MIDI jog deck.
 */
export function createDeckFaceplateTexture(deckLabel: string, accentColor: string): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#0a0d14';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    // Top banner under waveform display
    ctx.fillStyle = accentColor;
    ctx.font = '800 15px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`FRONTROW CDJ · ${deckLabel}`, 24, 34);

    ctx.fillStyle = '#64748b';
    ctx.font = '700 11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('MIDI / USB LINK', w - 24, 34);

    // Platter perimeter ring markings around (0, -0.04) -> v = 0.555
    const pcx = w * 0.5;
    const pcy = h * 0.555;
    ctx.beginPath();
    ctx.arc(pcx, pcy, 176, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 2;
    ctx.stroke();

    for (let deg = 0; deg < 360; deg += 15) {
      const a = (deg * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(pcx + Math.cos(a) * 176, pcy + Math.sin(a) * 176);
      ctx.lineTo(pcx + Math.cos(a) * (deg % 45 === 0 ? 186 : 181), pcy + Math.sin(a) * (deg % 45 === 0 ? 186 : 181));
      ctx.strokeStyle = deg % 90 === 0 ? accentColor : 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = deg % 90 === 0 ? 2.5 : 1;
      ctx.stroke();
    }

    // Left Tempo Pitch Fader scale (screen-right/outer or inner edge)
    const tx = 44;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TEMPO', tx, 170);
    ctx.fillText('-15%', tx, 184);
    ctx.fillText('+15%', tx, 382);
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(tx, 195);
    ctx.lineTo(tx, 365);
    ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const y = 195 + (i / 10) * 170;
      ctx.strokeStyle = i === 5 ? accentColor : 'rgba(203, 213, 225, 0.45)';
      ctx.lineWidth = i === 5 ? 2.5 : 1;
      ctx.beginPath();
      ctx.moveTo(tx - 14, y);
      ctx.lineTo(tx - 6, y);
      ctx.moveTo(tx + 6, y);
      ctx.lineTo(tx + 14, y);
      ctx.stroke();
    }

    // Loop / Sync markings upper right
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LOOP 4', w - 58, 148);
    ctx.fillText('SYNC', w - 58, 200);

    // Bottom Hot Cue / Play / Cue silkscreen labels
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 10px Inter, system-ui, sans-serif';
    ctx.fillText('PLAY     CUE          HOT CUES A · B · C · D', w * 0.52, h - 54);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
