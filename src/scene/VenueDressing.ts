import * as THREE from 'three';
import type { AudioFrame, VenueId } from '../types/wiber';

/**
 * VenueDressing — realistic surfaces and props per venue.
 * Everything repeated is a single InstancedMesh, textures are procedural canvases,
 * and no extra lights are added, so each venue costs only ~10-20 draw calls.
 */

type Painter = (g: CanvasRenderingContext2D, s: number) => void;

function canvasTexture(size: number, paint: Painter, repeat = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}

function speckle(g: CanvasRenderingContext2D, s: number, n: number, colors: string[], maxR: number): void {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[i % colors.length];
    g.globalAlpha = 0.25 + Math.random() * 0.5;
    const r = Math.random() * maxR + 0.4;
    g.fillRect(Math.random() * s, Math.random() * s, r, r);
  }
  g.globalAlpha = 1;
}

const TEX = {
  sand: () =>
    canvasTexture(256, (g, s) => {
      g.fillStyle = '#d9b77c';
      g.fillRect(0, 0, s, s);
      speckle(g, s, 9000, ['#c9a466', '#ead1a0', '#b8915a', '#f3e2bd'], 1.6);
      for (let i = 0; i < 14; i++) {
        g.strokeStyle = 'rgba(160,120,70,0.18)';
        g.lineWidth = 2;
        g.beginPath();
        const y = Math.random() * s;
        g.moveTo(0, y);
        g.bezierCurveTo(s * 0.3, y + 8, s * 0.6, y - 8, s, y);
        g.stroke();
      }
    }, 14),
  grass: () =>
    canvasTexture(256, (g, s) => {
      g.fillStyle = '#1c2b17';
      g.fillRect(0, 0, s, s);
      speckle(g, s, 12000, ['#25391c', '#2f4a22', '#16220f', '#3a3424', '#4a3f2a'], 1.8);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = 'rgba(70,55,35,0.35)';
        g.beginPath();
        g.ellipse(Math.random() * s, Math.random() * s, 6 + Math.random() * 18, 3 + Math.random() * 8, Math.random() * 3, 0, Math.PI * 2);
        g.fill();
      }
    }, 12),
  concrete: () =>
    canvasTexture(256, (g, s) => {
      g.fillStyle = '#3a3a3e';
      g.fillRect(0, 0, s, s);
      speckle(g, s, 8000, ['#46464b', '#2f2f33', '#525258'], 1.4);
      g.strokeStyle = 'rgba(15,15,18,0.55)';
      g.lineWidth = 2;
      g.strokeRect(0, 0, s, s);
      for (let i = 0; i < 6; i++) {
        g.strokeStyle = 'rgba(20,20,22,0.35)';
        g.lineWidth = 1;
        g.beginPath();
        let x = Math.random() * s;
        let y = Math.random() * s;
        g.moveTo(x, y);
        for (let k = 0; k < 6; k++) {
          x += (Math.random() - 0.5) * 40;
          y += (Math.random() - 0.5) * 40;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    }, 10),
  deck: () =>
    canvasTexture(256, (g, s) => {
      const planks = 8;
      for (let i = 0; i < planks; i++) {
        const shade = 70 + Math.random() * 30;
        g.fillStyle = `rgb(${shade + 40},${shade + 10},${shade - 20})`;
        g.fillRect(0, (i * s) / planks, s, s / planks);
        for (let k = 0; k < 30; k++) {
          g.strokeStyle = `rgba(40,22,10,${0.1 + Math.random() * 0.15})`;
          g.beginPath();
          const y = (i * s) / planks + Math.random() * (s / planks);
          g.moveTo(0, y);
          g.lineTo(s, y + (Math.random() - 0.5) * 4);
          g.stroke();
        }
        g.fillStyle = 'rgba(20,10,4,0.7)';
        g.fillRect(0, (i * s) / planks, s, 2);
        g.fillRect(Math.random() * s, (i * s) / planks, 2, s / planks);
      }
    }, 10),
  clubTile: () =>
    canvasTexture(128, (g, s) => {
      g.fillStyle = '#0d0d14';
      g.fillRect(0, 0, s, s);
      speckle(g, s, 1500, ['#16161f', '#08080c'], 1.2);
      g.strokeStyle = '#1d1d2a';
      g.lineWidth = 3;
      g.strokeRect(0, 0, s, s);
    }, 22),
  woodFloor: () =>
    canvasTexture(256, (g, s) => {
      for (let row = 0; row < 16; row++) {
        let x = -Math.random() * 80;
        while (x < s) {
          const w = 60 + Math.random() * 70;
          const v = 55 + Math.random() * 25;
          g.fillStyle = `rgb(${v + 35},${v + 12},${v - 15})`;
          g.fillRect(x, row * 16, w, 16);
          g.fillStyle = 'rgba(15,8,3,0.6)';
          g.fillRect(x, row * 16, 1.5, 16);
          x += w;
        }
        g.fillStyle = 'rgba(15,8,3,0.6)';
        g.fillRect(0, row * 16, s, 1.2);
      }
    }, 8),
  brick: () =>
    canvasTexture(256, (g, s) => {
      g.fillStyle = '#2b1d18';
      g.fillRect(0, 0, s, s);
      const bh = 16;
      const bw = 42;
      for (let r = 0; r < s / bh; r++) {
        for (let c = -1; c < s / bw + 1; c++) {
          const x = c * bw + (r % 2 ? bw / 2 : 0);
          const v = 90 + Math.random() * 50;
          g.fillStyle = `rgb(${v + 30},${v * 0.55},${v * 0.42})`;
          g.fillRect(x + 1.5, r * bh + 1.5, bw - 3, bh - 3);
        }
      }
      speckle(g, s, 2500, ['#1a100c', '#5a3a2c'], 1.5);
    }),
  woodPanel: () =>
    canvasTexture(256, (g, s) => {
      for (let i = 0; i < 8; i++) {
        const v = 50 + Math.random() * 18;
        g.fillStyle = `rgb(${v + 30},${v + 8},${v - 12})`;
        g.fillRect((i * s) / 8, 0, s / 8, s);
        for (let k = 0; k < 20; k++) {
          g.strokeStyle = `rgba(20,10,4,${0.08 + Math.random() * 0.12})`;
          g.beginPath();
          const x = (i * s) / 8 + Math.random() * (s / 8);
          g.moveTo(x, 0);
          g.lineTo(x + (Math.random() - 0.5) * 5, s);
          g.stroke();
        }
        g.fillStyle = 'rgba(10,5,2,0.7)';
        g.fillRect((i * s) / 8, 0, 2, s);
      }
    }),
  windows: () =>
    canvasTexture(128, (g, s) => {
      g.fillStyle = '#14121f';
      g.fillRect(0, 0, s, s);
      for (let y = 4; y < s; y += 10) {
        for (let x = 4; x < s; x += 9) {
          const lit = Math.random() < 0.38;
          g.fillStyle = lit ? (Math.random() < 0.7 ? '#ffd98a' : '#bfe3ff') : '#232036';
          g.fillRect(x, y, 5, 6);
        }
      }
    }),
  curtain: () =>
    canvasTexture(128, (g, s) => {
      for (let x = 0; x < s; x++) {
        const v = 0.55 + 0.45 * Math.sin((x / s) * Math.PI * 12);
        g.fillStyle = `rgb(${Math.round(90 + 70 * v)},${Math.round(8 + 12 * v)},${Math.round(18 + 16 * v)})`;
        g.fillRect(x, 0, 1, s);
      }
    }),
};

/** Builds one InstancedMesh from a list of transforms (and optional per-instance colors). */
function instanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  items: Array<{ p: [number, number, number]; r?: [number, number, number]; s?: [number, number, number] | number; c?: string }>,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  items.forEach((it, i) => {
    o.position.set(...it.p);
    o.rotation.set(...(it.r ?? [0, 0, 0]));
    if (typeof it.s === 'number') o.scale.setScalar(it.s);
    else o.scale.set(...(it.s ?? [1, 1, 1]));
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    if (it.c) mesh.setColorAt(i, col.set(it.c));
  });
  mesh.count = items.length;
  return mesh;
}

/** Points along a sagging cable between two anchors (for festoon lights). */
function catenary(a: THREE.Vector3, b: THREE.Vector3, n: number, sag: number): Array<[number, number, number]> {
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * sag, a.z + (b.z - a.z) * t]);
  }
  return pts;
}

interface FloorLook {
  map: THREE.Texture;
  color: string;
  roughness: number;
  metalness: number;
  grid: boolean;
}

export class VenueDressing {
  public readonly root = new THREE.Group();
  private groups: Partial<Record<VenueId, THREE.Group>> = {};
  private floors: Partial<Record<VenueId, FloorLook>> = {};
  private active: VenueId = 'dayafterland';
  private buildingVenue: VenueId = 'dayafterland';

  // animated bits
  private screenCanvas = document.createElement('canvas');
  private screenCtx: CanvasRenderingContext2D;
  private screenTex: THREE.CanvasTexture;
  private screenFrame = 0;
  private beachWaveFrame = 0;
  private waveGeo: THREE.PlaneGeometry | null = null;
  private waveBase: Float32Array | null = null;
  private flames: THREE.InstancedMesh | null = null;
  private flameBase: THREE.Matrix4[] = [];
  private flags: THREE.InstancedMesh | null = null;
  private flagBase: THREE.Matrix4[] = [];
  private mirrorBall: THREE.Mesh | null = null;
  private ballSpots: THREE.InstancedMesh | null = null;
  private candles: THREE.InstancedMesh | null = null;
  private glowMatsByVenue: Partial<Record<VenueId, THREE.MeshBasicMaterial[]>> = {};
  private tmpM = new THREE.Matrix4();
  private tmpM2 = new THREE.Matrix4();

  constructor() {
    this.screenCanvas.width = 128;
    this.screenCanvas.height = 72;
    this.screenCtx = this.screenCanvas.getContext('2d')!;
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
  }

  private getFloor(venue: VenueId): FloorLook {
    const cached = this.floors[venue];
    if (cached) return cached;
    let look: FloorLook;
    switch (venue) {
      case 'dayafterland':
        look = { map: TEX.grass(), color: '#9aa58f', roughness: 0.95, metalness: 0, grid: false };
        break;
      case 'beach':
        look = { map: TEX.sand(), color: '#ffffff', roughness: 0.95, metalness: 0, grid: false };
        break;
      case 'sundowner':
        look = { map: TEX.deck(), color: '#c9b39a', roughness: 0.7, metalness: 0.05, grid: false };
        break;
      case 'club':
        look = { map: TEX.clubTile(), color: '#ffffff', roughness: 0.3, metalness: 0.4, grid: true };
        break;
      case 'lounge':
        look = { map: TEX.woodFloor(), color: '#d8c0a8', roughness: 0.55, metalness: 0.05, grid: false };
        break;
      case 'boiler360':
        look = { map: TEX.concrete(), color: '#b8b8c0', roughness: 0.8, metalness: 0.1, grid: false };
        break;
      case 'auditorium':
        look = { map: TEX.clubTile(), color: '#3b1520', roughness: 0.94, metalness: 0.02, grid: false };
        break;
    }
    this.floors[venue] = look;
    return look;
  }

  private ensureVenueGroup(venue: VenueId): THREE.Group {
    const existing = this.groups[venue];
    if (existing) return existing;
    this.buildingVenue = venue;
    let grp: THREE.Group;
    switch (venue) {
      case 'dayafterland':
        grp = this.buildFestival();
        break;
      case 'beach':
        grp = this.buildBeach(this.getFloor('beach').map);
        break;
      case 'sundowner':
        grp = this.buildRooftop();
        break;
      case 'club':
        grp = this.buildClub();
        break;
      case 'lounge':
        grp = this.buildLounge();
        break;
      case 'boiler360':
        grp = this.buildBoiler();
        break;
      case 'auditorium':
        grp = this.buildAuditorium();
        break;
    }
    grp.visible = false;
    this.groups[venue] = grp;
    this.root.add(grp);
    return grp;
  }

  // ------------------------------------------------------------------ builders
  private glow(color: string): THREE.MeshBasicMaterial {
    const m = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    const list = this.glowMatsByVenue[this.buildingVenue] ?? (this.glowMatsByVenue[this.buildingVenue] = []);
    list.push(m);
    return m;
  }

  private buildFestival(): THREE.Group {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: '#3b3f4a', metalness: 0.85, roughness: 0.3 });

    // Side IMAG LED screens on truss towers
    const screenMat = new THREE.MeshBasicMaterial({ map: this.screenTex, toneMapped: false });
    for (const side of [-1, 1]) {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.95), screenMat);
      scr.position.set(side * 7.9, 4.6, 2.0);
      scr.rotation.y = side * -0.32;
      g.add(scr);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.15, 0.12), steel);
      frame.position.set(side * 7.92, 4.6, 1.94);
      frame.rotation.y = side * -0.32;
      g.add(frame);
    }
    // Truss towers (instanced legs)
    const legs: Array<{ p: [number, number, number] }> = [];
    for (const side of [-1, 1]) for (const dx of [-1.75, 1.75]) legs.push({ p: [side * 7.9 + dx * Math.cos(0.32), 3.1, 2.0 - side * dx * 0.33] });
    g.add(instanced(new THREE.BoxGeometry(0.22, 6.2, 0.22), steel, legs));

    // Steel crowd barrier (mojo barrier) across the stage front
    const barrier: Array<{ p: [number, number, number] }> = [];
    for (let x = -6.5; x <= 6.5; x += 1.0) barrier.push({ p: [x, 0.55, 2.62] });
    g.add(instanced(new THREE.BoxGeometry(0.96, 1.1, 0.06), new THREE.MeshStandardMaterial({ color: '#8a8f99', metalness: 0.8, roughness: 0.35 }), barrier));

    // Festival flags on tall poles at the field edges
    const poles: Array<{ p: [number, number, number] }> = [];
    const flagItems: Array<{ p: [number, number, number]; c: string }> = [];
    const flagColors = ['#ff2e93', '#00f0ff', '#facc15', '#a855f7', '#22c55e', '#fb923c'];
    let k = 0;
    for (const side of [-1, 1]) {
      for (let z = 4; z <= 22; z += 4.5) {
        const x = side * (10.5 + (z - 4) * 0.35);
        poles.push({ p: [x, 3.2, z] });
        flagItems.push({ p: [x + 0.55, 5.6, z], c: flagColors[k++ % flagColors.length] });
      }
    }
    g.add(instanced(new THREE.CylinderGeometry(0.04, 0.05, 6.4, 6), steel, poles));
    const flagGeo = new THREE.PlaneGeometry(1.1, 1.6, 6, 1);
    this.flags = instanced(flagGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), flagItems);
    for (let i = 0; i < flagItems.length; i++) {
      const m = new THREE.Matrix4();
      this.flags.getMatrixAt(i, m);
      this.flagBase.push(m);
    }
    g.add(this.flags);

    // Dark forest treeline ringing the festival grounds
    const trees: Array<{ p: [number, number, number]; s: [number, number, number]; c: string }> = [];
    for (let i = 0; i < 70; i++) {
      const a = -0.25 + (i / 69) * (Math.PI + 0.5);
      const r = 33 + Math.random() * 5;
      const h = 6 + Math.random() * 6;
      trees.push({
        p: [Math.cos(a) * r, h / 2, 6 + Math.sin(a) * r],
        s: [1 + Math.random() * 0.6, h / 8, 1 + Math.random() * 0.6],
        c: Math.random() < 0.5 ? '#0d1a12' : '#12241a',
      });
    }
    g.add(instanced(new THREE.ConeGeometry(2.2, 8, 7), new THREE.MeshStandardMaterial({ roughness: 1 }), trees));

    // Front-of-house mix riser at the back of the field
    const foh = new THREE.Group();
    foh.position.set(0, 0, 27.5);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.6, 3), new THREE.MeshStandardMaterial({ color: '#1f2230', roughness: 0.7 }));
    deck.position.y = 0.3;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 3.4), new THREE.MeshStandardMaterial({ color: '#111318', roughness: 0.6 }));
    roof.position.y = 3.1;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 0.8), this.glow('#1c3a5c'));
    desk.position.set(0, 1.05, -0.6);
    foh.add(deck, roof, desk);
    foh.add(instanced(new THREE.BoxGeometry(0.1, 2.5, 0.1), steel, [
      { p: [-2.2, 1.85, -1.6] }, { p: [2.2, 1.85, -1.6] }, { p: [-2.2, 1.85, 1.6] }, { p: [2.2, 1.85, 1.6] },
    ]));
    g.add(foh);
    return g;
  }

  private buildBeach(sand: THREE.Texture): THREE.Group {
    const g = new THREE.Group();

    // Animated ocean surface with rolling swell
    this.waveGeo = new THREE.PlaneGeometry(90, 40, 60, 28);
    this.waveGeo.rotateX(-Math.PI / 2);
    this.waveBase = Float32Array.from(this.waveGeo.attributes.position.array as Float32Array);
    const sea = new THREE.Mesh(
      this.waveGeo,
      new THREE.MeshStandardMaterial({ color: '#0e6f9c', roughness: 0.18, metalness: 0.35, emissive: '#06344d', emissiveIntensity: 0.4, flatShading: true }),
    );
    sea.position.set(0, 0.05, 31.5);
    g.add(sea);
    // Wet-sand shoreline band
    const wet = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 2.4),
      new THREE.MeshStandardMaterial({ map: sand, color: '#8f7550', roughness: 0.35, metalness: 0.1 }),
    );
    wet.rotation.x = -Math.PI / 2;
    wet.position.set(0, 0.025, 11.2);
    g.add(wet);

    // Beach umbrellas & loungers off to the sides
    const umbPoles: Array<{ p: [number, number, number]; r: [number, number, number] }> = [];
    const canopies: Array<{ p: [number, number, number]; r: [number, number, number]; c: string }> = [];
    const loungers: Array<{ p: [number, number, number]; r: [number, number, number]; c: string }> = [];
    const cols = ['#ef4444', '#f8fafc', '#0ea5e9', '#facc15', '#f97316', '#22c55e'];
    let i = 0;
    for (const side of [-1, 1]) {
      for (const [ax, az] of [[14.5, 2], [16, 6.5], [14, 10.5], [18, 3.5], [18.5, 9]]) {
        const x = side * ax;
        const tilt = (Math.random() - 0.5) * 0.25;
        umbPoles.push({ p: [x, 1.2, az], r: [tilt, 0, tilt] });
        canopies.push({ p: [x, 2.35, az], r: [tilt, Math.random() * 3, tilt], c: cols[i % cols.length] });
        loungers.push({ p: [x + 0.9, 0.22, az + 0.4], r: [0, side * 0.4, 0], c: cols[(i + 2) % cols.length] });
        i++;
      }
    }
    g.add(instanced(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 6), new THREE.MeshStandardMaterial({ color: '#e7e5e4', roughness: 0.5 }), umbPoles));
    g.add(instanced(new THREE.ConeGeometry(1.25, 0.5, 10, 1, true), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 }), canopies));
    g.add(instanced(new THREE.BoxGeometry(0.62, 0.12, 1.8), new THREE.MeshStandardMaterial({ roughness: 0.8 }), loungers));

    // Lifeguard tower
    const wood = new THREE.MeshStandardMaterial({ color: '#9a6b3f', roughness: 0.85 });
    const tower = new THREE.Group();
    tower.position.set(-12.5, 0, 13.8);
    tower.add(instanced(new THREE.BoxGeometry(0.14, 2.6, 0.14), wood, [
      { p: [-0.8, 1.3, -0.8] }, { p: [0.8, 1.3, -0.8] }, { p: [-0.8, 1.3, 0.8] }, { p: [0.8, 1.3, 0.8] },
    ]));
    const hut = new THREE.Mesh(new THREE.BoxGeometry(2, 1.4, 2), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 }));
    hut.position.y = 3.3;
    const hutRoof = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.7, 4), new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.6 }));
    hutRoof.position.y = 4.35;
    hutRoof.rotation.y = Math.PI / 4;
    tower.add(hut, hutRoof);
    g.add(tower);

    // Tiki torches with flickering flames along the dancefloor edges
    const torchPoles: Array<{ p: [number, number, number] }> = [];
    const flameItems: Array<{ p: [number, number, number] }> = [];
    for (const side of [-1, 1]) {
      for (let z = 2.5; z <= 10.5; z += 2.7) {
        torchPoles.push({ p: [side * 9.6, 0.9, z] });
        flameItems.push({ p: [side * 9.6, 2.0, z] });
      }
    }
    g.add(instanced(new THREE.CylinderGeometry(0.05, 0.06, 1.8, 6), new THREE.MeshStandardMaterial({ color: '#5c3b1e', roughness: 0.9 }), torchPoles));
    this.flames = instanced(new THREE.ConeGeometry(0.11, 0.42, 8), this.glow('#ff9a3c'), flameItems);
    for (let k = 0; k < flameItems.length; k++) {
      const m = new THREE.Matrix4();
      this.flames.getMatrixAt(k, m);
      this.flameBase.push(m);
    }
    g.add(this.flames);
    return g;
  }

  private buildRooftop(): THREE.Group {
    const g = new THREE.Group();

    // Frameless glass balustrade around the roof edge
    const glassMat = new THREE.MeshStandardMaterial({ color: '#a5d8ff', transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.4, depthWrite: false });
    const panels: Array<{ p: [number, number, number]; r: [number, number, number] }> = [];
    const W = 15;
    const zF = -3;
    const zB = 22;
    for (let x = -W + 1; x < W; x += 2) panels.push({ p: [x, 0.55, zB], r: [0, 0, 0] });
    for (let z = zF + 1; z < zB; z += 2) {
      panels.push({ p: [-W, 0.55, z], r: [0, Math.PI / 2, 0] });
      panels.push({ p: [W, 0.55, z], r: [0, Math.PI / 2, 0] });
    }
    g.add(instanced(new THREE.BoxGeometry(1.96, 1.1, 0.03), glassMat, panels));
    const railItems = [
      { p: [0, 1.12, zB] as [number, number, number], s: [W * 2, 1, 1] as [number, number, number] },
      { p: [-W, 1.12, (zF + zB) / 2] as [number, number, number], r: [0, Math.PI / 2, 0] as [number, number, number], s: [zB - zF, 1, 1] as [number, number, number] },
      { p: [W, 1.12, (zF + zB) / 2] as [number, number, number], r: [0, Math.PI / 2, 0] as [number, number, number], s: [zB - zF, 1, 1] as [number, number, number] },
    ];
    g.add(instanced(new THREE.BoxGeometry(1, 0.05, 0.08), new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.2 }), railItems));

    // Dense city skyline with lit window grids
    const winTex = TEX.windows();
    const bldgMat = new THREE.MeshStandardMaterial({ map: winTex, emissiveMap: winTex, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.6 });
    const towers: Array<{ p: [number, number, number]; s: [number, number, number] }> = [];
    for (let i = 0; i < 46; i++) {
      const a = -1.25 + (i / 45) * 2.5;
      const d = 30 + Math.random() * 12;
      const h = 6 + Math.random() * 16;
      const w = 2.2 + Math.random() * 2.6;
      towers.push({ p: [Math.sin(a) * d, h / 2 - 6, 8 + Math.cos(a) * d], s: [w, h, w] });
    }
    g.add(instanced(new THREE.BoxGeometry(1, 1, 1), bldgMat, towers));
    // Rooftop antennas with red aviation beacons on the tallest towers
    const beacons = towers.filter((t) => t.s[1] > 15).map((t) => ({ p: [t.p[0], t.p[1] + t.s[1] / 2 + 0.6, t.p[2]] as [number, number, number] }));
    g.add(instanced(new THREE.SphereGeometry(0.18, 6, 5), this.glow('#ff3b3b'), beacons));

    // Festoon string lights criss-crossing above the dancefloor
    const bulbs: Array<{ p: [number, number, number] }> = [];
    const spans: Array<[THREE.Vector3, THREE.Vector3]> = [];
    for (let z = 3; z <= 19; z += 4) spans.push([new THREE.Vector3(-W, 4.2, z), new THREE.Vector3(W, 4.2, z + 2)]);
    spans.push([new THREE.Vector3(-W, 4.2, 3), new THREE.Vector3(W, 4.2, 19)], [new THREE.Vector3(W, 4.2, 3), new THREE.Vector3(-W, 4.2, 19)]);
    spans.forEach(([a, b]) => catenary(a, b, 30, 0.9).forEach((p) => bulbs.push({ p })));
    g.add(instanced(new THREE.SphereGeometry(0.06, 6, 5), this.glow('#ffd58a'), bulbs));

    // Planters with olive trees along the railing
    const pots: Array<{ p: [number, number, number] }> = [];
    const crowns: Array<{ p: [number, number, number]; s: number }> = [];
    for (const side of [-1, 1]) {
      for (let z = 1; z <= 19; z += 6) {
        pots.push({ p: [side * (W - 0.8), 0.35, z] });
        crowns.push({ p: [side * (W - 0.8), 1.7, z], s: 0.9 + Math.random() * 0.3 });
      }
    }
    g.add(instanced(new THREE.BoxGeometry(0.9, 0.7, 0.9), new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.85 }), pots));
    g.add(instanced(new THREE.IcosahedronGeometry(0.75, 1), new THREE.MeshStandardMaterial({ color: '#4d6b3a', roughness: 0.9, flatShading: true }), crowns));
    return g;
  }

  private room(w: number, h: number, zFront: number, zBack: number, wallTex: THREE.Texture, tint: string): THREE.Group {
    const g = new THREE.Group();
    const depth = zBack - zFront;
    wallTex.repeat.set(w / 4, h / 4);
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, color: tint, roughness: 0.85, side: THREE.BackSide });
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), [wallMat, wallMat, new THREE.MeshStandardMaterial({ color: '#0b0b10', roughness: 0.9, side: THREE.BackSide }), new THREE.MeshBasicMaterial({ visible: false }), wallMat, wallMat]);
    box.position.set(0, h / 2, zFront + depth / 2);
    g.add(box);
    return g;
  }

  private buildClub(): THREE.Group {
    const g = this.room(38, 9.5, -4.5, 30, TEX.concrete(), '#3a3550');

    // Ceiling LED strips pulsing with the music
    const strips: Array<{ p: [number, number, number] }> = [];
    for (let z = 1; z < 28; z += 3) strips.push({ p: [0, 9.3, z] });
    g.add(instanced(new THREE.BoxGeometry(30, 0.08, 0.14), this.glow('#7c3aed'), strips));

    // Mirror ball + light flecks it throws around the room
    this.mirrorBall = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.75, 2),
      new THREE.MeshStandardMaterial({ color: '#e5e7eb', metalness: 1, roughness: 0.08, flatShading: true }),
    );
    this.mirrorBall.position.set(0, 7.6, 9);
    g.add(this.mirrorBall);
    const flecks: Array<{ p: [number, number, number] }> = [];
    for (let i = 0; i < 160; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(Math.random() * 1.6 - 0.6);
      flecks.push({ p: [Math.sin(ph) * Math.cos(th) * 16, 7.6 + Math.cos(ph) * 5, 9 + Math.sin(ph) * Math.sin(th) * 16] });
    }
    this.ballSpots = instanced(new THREE.SphereGeometry(0.06, 4, 3), this.glow('#ffffff'), flecks);
    this.ballSpots.position.set(0, 7.6, 9);
    this.ballSpots.geometry.translate(0, 0, 0);
    // re-center so the group can rotate around the ball
    const m = new THREE.Matrix4();
    for (let i = 0; i < flecks.length; i++) {
      this.ballSpots.getMatrixAt(i, m);
      m.elements[13] -= 7.6;
      m.elements[14] -= 9;
      this.ballSpots.setMatrixAt(i, m);
    }
    g.add(this.ballSpots);

    // Backlit bar along the right wall
    const bar = new THREE.Group();
    bar.position.set(17.2, 0, 14);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 10), new THREE.MeshStandardMaterial({ color: '#16141f', roughness: 0.3, metalness: 0.5 }));
    counter.position.y = 0.55;
    const counterGlow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 10), this.glow('#ff2e93'));
    counterGlow.position.set(-0.62, 1.0, 0);
    const shelf = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.2), this.glow('#3b1d5c'));
    shelf.position.set(0.75, 2.6, 0);
    shelf.rotation.y = -Math.PI / 2;
    bar.add(counter, counterGlow, shelf);
    const bottles: Array<{ p: [number, number, number]; c: string }> = [];
    const bCols = ['#22c55e', '#f59e0b', '#e5e7eb', '#38bdf8', '#be123c'];
    for (let r = 0; r < 3; r++) for (let z = -4.6; z <= 4.6; z += 0.28) bottles.push({ p: [0.68, 1.85 + r * 0.6, z + (Math.random() - 0.5) * 0.08], c: bCols[Math.floor(Math.random() * bCols.length)] });
    bar.add(instanced(new THREE.CylinderGeometry(0.045, 0.05, 0.3, 6), new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.85 }), bottles));
    g.add(bar);

    // Side wall LED pillars
    const pillars: Array<{ p: [number, number, number] }> = [];
    for (const side of [-1, 1]) for (let z = 3; z < 28; z += 6) pillars.push({ p: [side * 18.8, 4.5, z] });
    g.add(instanced(new THREE.BoxGeometry(0.12, 8, 0.4), this.glow('#00c8ff'), pillars));
    return g;
  }

  private buildLounge(): THREE.Group {
    const g = this.room(30, 6.5, -4.5, 20, TEX.woodPanel(), '#8a6a52');

    // Exposed brick back wall behind the stage
    const brick = TEX.brick();
    brick.repeat.set(6, 1.6);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(30, 6.5), new THREE.MeshStandardMaterial({ map: brick, roughness: 0.9 }));
    back.position.set(0, 3.25, -4.4);
    g.add(back);

    // Velvet stage curtain (folded plane)
    const curtainGeo = new THREE.PlaneGeometry(10, 4.6, 60, 1);
    const pos = curtainGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 4.2) * 0.12);
    curtainGeo.computeVertexNormals();
    const curtain = new THREE.Mesh(curtainGeo, new THREE.MeshStandardMaterial({ map: TEX.curtain(), roughness: 0.75, side: THREE.DoubleSide }));
    curtain.position.set(0, 3.15, -2.3);
    g.add(curtain);

    // Cabaret tables with candles + chairs along the sides and back
    const tables: Array<{ p: [number, number, number] }> = [];
    const tops: Array<{ p: [number, number, number] }> = [];
    const candleItems: Array<{ p: [number, number, number] }> = [];
    const chairs: Array<{ p: [number, number, number]; r: [number, number, number] }> = [];
    const spots: Array<[number, number]> = [];
    for (const side of [-1, 1]) for (let z = 3; z <= 15; z += 3) spots.push([side * 11.5, z]);
    for (let x = -6; x <= 6; x += 3) spots.push([x, 16.8]);
    spots.forEach(([x, z]) => {
      tables.push({ p: [x, 0.38, z] });
      tops.push({ p: [x, 0.76, z] });
      candleItems.push({ p: [x, 0.86, z] });
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + 0.4;
        chairs.push({ p: [x + Math.cos(a) * 0.85, 0.25, z + Math.sin(a) * 0.85], r: [0, -a + Math.PI / 2, 0] });
      }
    });
    const dark = new THREE.MeshStandardMaterial({ color: '#1c1410', metalness: 0.4, roughness: 0.4 });
    g.add(instanced(new THREE.CylinderGeometry(0.05, 0.22, 0.76, 8), dark, tables));
    g.add(instanced(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 16), new THREE.MeshStandardMaterial({ color: '#3d2a1e', roughness: 0.35 }), tops));
    g.add(instanced(new THREE.BoxGeometry(0.42, 0.5, 0.42), new THREE.MeshStandardMaterial({ color: '#5a1a1a', roughness: 0.8 }), chairs));
    this.candles = instanced(new THREE.SphereGeometry(0.05, 6, 5), this.glow('#ffb347'), candleItems);
    g.add(this.candles);

    // Edison pendant bulbs over the floor
    const cords: Array<{ p: [number, number, number] }> = [];
    const bulbs: Array<{ p: [number, number, number] }> = [];
    for (let x = -9; x <= 9; x += 3) {
      for (let z = 3; z <= 15; z += 4) {
        const drop = 1.2 + Math.random() * 0.9;
        cords.push({ p: [x, 6.5 - drop / 2, z] });
        bulbs.push({ p: [x, 6.5 - drop, z] });
      }
    }
    g.add(instanced(new THREE.CylinderGeometry(0.008, 0.008, 1, 4), dark, cords.map((c, i) => ({ ...c, s: [1, 6.5 - bulbs[i].p[1], 1] as [number, number, number] }))));
    g.add(instanced(new THREE.SphereGeometry(0.08, 8, 6), this.glow('#ffc370'), bulbs));

    // Persian rug in front of the stage
    const rugTex = canvasTexture(128, (c, s) => {
      c.fillStyle = '#5b1720';
      c.fillRect(0, 0, s, s);
      c.strokeStyle = '#c99a3e';
      c.lineWidth = 6;
      c.strokeRect(8, 8, s - 16, s - 16);
      c.strokeStyle = '#1f3a5f';
      c.lineWidth = 4;
      c.strokeRect(22, 22, s - 44, s - 44);
      c.fillStyle = '#c99a3e';
      c.beginPath();
      c.ellipse(s / 2, s / 2, 22, 34, 0, 0, Math.PI * 2);
      c.fill();
    });
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(7, 4.5), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.012, 3.6);
    g.add(rug);
    return g;
  }

  private buildBoiler(): THREE.Group {
    const g = new THREE.Group();
    const brick = TEX.brick();
    brick.repeat.set(16, 2.2);
    const walls = new THREE.Mesh(
      new THREE.CylinderGeometry(15.5, 15.5, 7, 40, 1, true),
      new THREE.MeshStandardMaterial({ map: brick, roughness: 0.92, side: THREE.BackSide }),
    );
    walls.position.set(0, 3.5, 0.1);
    const ceiling = new THREE.Mesh(new THREE.CircleGeometry(15.5, 40), new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.9, side: THREE.DoubleSide }));
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 7, 0.1);
    g.add(walls, ceiling);

    // Exposed industrial pipes along the ceiling
    const pipes: Array<{ p: [number, number, number]; r: [number, number, number]; s?: [number, number, number] }> = [];
    for (let x = -12; x <= 12; x += 3) pipes.push({ p: [x, 6.55 - Math.abs(x) * 0.02, 0.1], r: [Math.PI / 2, 0, 0] });
    for (let z = -9; z <= 9; z += 6) pipes.push({ p: [0, 6.25, z], r: [0, 0, Math.PI / 2], s: [1.4, 1, 1.4] });
    g.add(instanced(new THREE.CylinderGeometry(0.12, 0.12, 30, 8), new THREE.MeshStandardMaterial({ color: '#6b4f3a', metalness: 0.7, roughness: 0.45 }), pipes));

    // Bare hanging bulbs
    const bulbs: Array<{ p: [number, number, number] }> = [];
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 5 + Math.random() * 9;
      bulbs.push({ p: [Math.cos(a) * r, 5.2 + Math.random() * 1.2, 0.1 + Math.sin(a) * r] });
    }
    g.add(instanced(new THREE.SphereGeometry(0.07, 6, 5), this.glow('#ffcf7a'), bulbs));

    // Speaker stacks at the four "corners" of the ring
    const stacks: Array<{ p: [number, number, number]; r: [number, number, number] }> = [];
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      stacks.push({ p: [Math.cos(a) * 14.2, 1.3, 0.1 + Math.sin(a) * 14.2], r: [0, -a - Math.PI / 2, 0] });
    }
    g.add(instanced(new THREE.BoxGeometry(1.4, 2.6, 1), new THREE.MeshStandardMaterial({ color: '#111114', roughness: 0.6 }), stacks));
    return g;
  }

  private buildAuditorium(): THREE.Group {
    // Grand dark theater auditorium hall with crimson proscenium drapes, tiered seating, and center aisle
    const g = this.room(30, 8.6, -4.5, 25, TEX.woodPanel(), '#4d3225');

    // Deep velvet stage proscenium drapes framing left, right & upper arch
    const curtainMat = new THREE.MeshStandardMaterial({ map: TEX.curtain(), roughness: 0.82 });
    const topValance = new THREE.Mesh(new THREE.BoxGeometry(14, 1.3, 0.3), curtainMat);
    topValance.position.set(0, 6.4, -1.6);
    g.add(topValance);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(3.8, 7.2, 0.25), curtainMat);
      wing.position.set(side * 6.8, 3.6, -1.5);
      g.add(wing);
    }

    // Tiered auditorium seating risers + plush crimson theater chairs behind front floor (z = 11.2 .. 22.8)
    const riserMat = new THREE.MeshStandardMaterial({ color: '#180c11', roughness: 0.92 });
    const velvetSeatMat = new THREE.MeshStandardMaterial({ color: '#6b1122', roughness: 0.85 });
    const seatFrameMat = new THREE.MeshStandardMaterial({ color: '#1a1a22', roughness: 0.5, metalness: 0.4 });
    const seatCushions: Array<{ p: [number, number, number] }> = [];
    const seatBacks: Array<{ p: [number, number, number] }> = [];
    const aisleLights: Array<{ p: [number, number, number] }> = [];

    const rowCount = 10;
    for (let r = 0; r < rowCount; r++) {
      const z = 11.4 + r * 1.15;
      const tierH = 0.22 + r * 0.22;

      const riser = new THREE.Mesh(new THREE.BoxGeometry(26, tierH, 1.15), riserMat);
      riser.position.set(0, tierH * 0.5, z);
      g.add(riser);

      aisleLights.push({ p: [-0.88, tierH + 0.03, z - 0.52] });
      aisleLights.push({ p: [0.88, tierH + 0.03, z - 0.52] });

      for (let x = -11.2; x <= 11.2; x += 0.72) {
        if (Math.abs(x) < 1.05) continue; // Center walk aisle
        seatCushions.push({ p: [x, tierH + 0.36, z - 0.05] });
        seatBacks.push({ p: [x, tierH + 0.68, z + 0.18] });
      }
    }

    g.add(instanced(new THREE.BoxGeometry(0.56, 0.14, 0.5), velvetSeatMat, seatCushions));
    g.add(instanced(new THREE.BoxGeometry(0.56, 0.62, 0.12), velvetSeatMat, seatBacks));
    g.add(instanced(new THREE.BoxGeometry(0.58, 0.1, 0.52), seatFrameMat, seatCushions.map((s) => ({ p: [s.p[0], s.p[1] - 0.14, s.p[2]] }))));
    g.add(instanced(new THREE.BoxGeometry(0.14, 0.03, 0.08), this.glow('#f59e0b'), aisleLights));

    // Subtle warm theater wall sconces along dark wood side walls
    const sconces: Array<{ p: [number, number, number] }> = [];
    for (const side of [-1, 1]) {
      for (let z = 1; z < 23; z += 4.5) {
        sconces.push({ p: [side * 14.8, 3.6, z] });
      }
    }
    g.add(instanced(new THREE.BoxGeometry(0.14, 0.42, 0.22), this.glow('#ffb347'), sconces));

    return g;
  }

  // ------------------------------------------------------------------ runtime
  public setVenue(venue: VenueId, floorMat: THREE.MeshStandardMaterial, grid: THREE.Object3D): void {
    this.active = venue;
    this.ensureVenueGroup(venue);
    Object.entries(this.groups).forEach(([id, grp]) => {
      if (grp) grp.visible = id === venue;
    });
    const f = this.getFloor(venue);
    floorMat.map = f.map;
    floorMat.color.set(f.color);
    floorMat.roughness = f.roughness;
    floorMat.metalness = f.metalness;
    floorMat.needsUpdate = true;
    grid.visible = f.grid;
  }

  public update(frame: AudioFrame, elapsed: number): void {
    const pulse = 0.7 + frame.energy * 0.6 + frame.beatImpulse * 0.4;
    const activeGlows = this.glowMatsByVenue[this.active];
    if (activeGlows) {
      for (let i = 0; i < activeGlows.length; i++) {
        const m = activeGlows[i];
        if (!m.userData.base) m.userData.base = m.color.clone();
        m.color.copy(m.userData.base as THREE.Color).multiplyScalar(pulse);
      }
    }

    switch (this.active) {
      case 'dayafterland': {
        if (this.screenFrame++ % 3 === 0) this.paintScreen(frame, elapsed);
        if (this.flags) {
          for (let i = 0; i < this.flagBase.length; i++) {
            this.tmpM.makeRotationY(Math.sin(elapsed * 2.2 + i) * 0.35);
            this.tmpM2.multiplyMatrices(this.flagBase[i], this.tmpM);
            this.flags.setMatrixAt(i, this.tmpM2);
          }
          this.flags.instanceMatrix.needsUpdate = true;
        }
        break;
      }
      case 'beach': {
        if (this.waveGeo && this.waveBase && this.beachWaveFrame++ % 2 === 0) {
          const pos = this.waveGeo.attributes.position as THREE.BufferAttribute;
          const arr = pos.array as Float32Array;
          for (let i = 0; i < pos.count; i++) {
            const x = this.waveBase[i * 3];
            const z = this.waveBase[i * 3 + 2];
            arr[i * 3 + 1] =
              Math.sin(z * 0.45 - elapsed * 1.4) * 0.22 + Math.sin(x * 0.25 + elapsed * 0.8) * 0.1;
          }
          pos.needsUpdate = true;
          this.waveGeo.computeVertexNormals();
        }
        this.flickerFlames(elapsed);
        break;
      }
      case 'club': {
        if (this.mirrorBall) this.mirrorBall.rotation.y = elapsed * 0.35;
        if (this.ballSpots) this.ballSpots.rotation.y = elapsed * 0.35;
        break;
      }
      case 'lounge': {
        if (this.candles) this.candles.scale.setScalar(1 + Math.sin(elapsed * 9) * 0.06);
        break;
      }
      default:
        break;
    }
  }

  private flickerFlames(elapsed: number): void {
    if (!this.flames) return;
    for (let i = 0; i < this.flameBase.length; i++) {
      const f = 1 + Math.sin(elapsed * 13 + i * 2.3) * 0.12 + Math.sin(elapsed * 23 + i) * 0.08;
      this.tmpM.makeScale(1, f, 1);
      this.tmpM2.multiplyMatrices(this.flameBase[i], this.tmpM);
      this.flames.setMatrixAt(i, this.tmpM2);
    }
    this.flames.instanceMatrix.needsUpdate = true;
  }

  /** Cheap spectrum visualizer for the festival side screens (128x72 canvas). */
  private paintScreen(frame: AudioFrame, elapsed: number): void {
    const g = this.screenCtx;
    const w = 128;
    const h = 72;
    const grad = g.createLinearGradient(0, 0, w, h);
    const hue = (elapsed * 20) % 360;
    grad.addColorStop(0, `hsl(${hue},80%,12%)`);
    grad.addColorStop(1, `hsl(${(hue + 60) % 360},80%,8%)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const bars = frame.bars;
    const bw = w / bars.length;
    for (let i = 0; i < bars.length; i++) {
      const v = frame.active ? Math.pow(bars[i], 0.7) : 0.05;
      const bh = 4 + v * (h - 14);
      g.fillStyle = `hsl(${(hue + i * 8) % 360},95%,60%)`;
      g.fillRect(i * bw + 1, h - bh, bw - 2, bh);
    }
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.font = 'bold 11px sans-serif';
    g.fillText(frame.active ? `${frame.bpm} BPM` : 'LIVE', 6, 13);
    this.screenTex.needsUpdate = true;
  }
}
