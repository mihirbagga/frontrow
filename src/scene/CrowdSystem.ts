import * as THREE from 'three';
import { LIGHT_THEMES, type AudioFrame, type LightThemeId, type VenueId } from '../types/wiber';
import { CrowdBackdrop } from './CrowdBackdrop';

type CrowdRole = 'dancer' | 'chatter' | 'filmer';
type CrowdEnergyTier = 'chill' | 'groove' | 'hype' | 'observer';

/**
 * Rendering model: every bot keeps a lightweight Object3D "skeleton" (bones + part
 * placeholders) that drives the animation exactly as before, but nothing in that
 * skeleton is drawn. Each body part is instead one instance in a shared
 * InstancedMesh (one per geometry+material kind), so ~2,500 draw calls collapse
 * into a few dozen.
 */
type PartKind = 'matte' | 'matteDouble' | 'gloss' | 'glow' | 'emit' | 'halo' | 'shadow' | 'clear';

interface PartPool {
  geo: THREE.BufferGeometry;
  kind: PartKind;
  slots: PartSlot[];
  mesh: THREE.InstancedMesh | null;
}

interface PartSlot {
  obj: THREE.Object3D;
  pool: PartPool;
  index: number;
  color: THREE.Color;
  gated: boolean; // visibility can be toggled by an ancestor (phone, glowstick, cup…)
  dynamic: boolean; // local transform animates (cup leveling)
}

interface CrowdBot {
  root: THREE.Group;
  hips: THREE.Group;
  chest: THREE.Group;
  head: THREE.Object3D;
  leftThigh: THREE.Group;
  leftShin: THREE.Group;
  rightThigh: THREE.Group;
  rightShin: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  glowstickMesh: THREE.Object3D | null;
  glowSlot: PartSlot | null;
  phoneGroup: THREE.Group;
  flashGroup: THREE.Group;
  cupMesh: THREE.Object3D | null;
  totem: THREE.Group | null;
  slots: PartSlot[];
  hiddenWritten: boolean;
  frontX: number;
  frontZ: number;
  frontRotY: number;
  entryX: number;
  entryZ: number;
  boilerX: number;
  boilerZ: number;
  boilerRotY: number;
  distToStage: number;
  spawnProgress: number;
  excitement: number;
  reactionSpeed: number;
  clusterId: number;
  neighbors: number[];
  baseHeight: number;
  rowNorm: number;
  phaseOffset: number;
  flashDelay: number;
  energyBias: number;
  energyTier: CrowdEnergyTier;
  danceStyle: number; // 0..5 varied moves
  baseGlowColor: THREE.Color;
  role: CrowdRole;
  halfTime: boolean;
  timingLag: number;
  cheerTimer: number;
  sipPhase: number;
  rider: CrowdBot | null;
  isRider: boolean;
}

// GTA-inspired streetwear palettes: Los Santos darks/denim + Vice City resort hues + Grove/Ballas accents
const TOP_COLORS_NEUTRAL = [
  '#111116', '#18181b', '#222630', '#27272a', '#f8fafc', '#e5e7eb',
  '#166534', '#581c87', '#7f1d1d', '#1e3a8a', '#78350f', '#374151',
];
const TOP_COLORS_VICE = [
  '#06b6d4', '#ec4899', '#f97316', '#eab308', '#10b981', '#8b5cf6',
  '#e11d48', '#14b8a6', '#f43f5e', '#3b82f6', '#a855f7',
];
const JACKET_COLORS = ['#111217', '#1e293b', '#7f1d1d', '#14532d', '#7c2d12', '#312e81', '#451a03', '#3f3f46'];
const PANTS_COLORS = ['#11131a', '#1e293b', '#1f2a44', '#2d3b55', '#27272a', '#3f3f46', '#57534e', '#4b5563', '#a8a29e', '#365314'];
const SKIN_TONES = ['#ffe0bd', '#f7cba4', '#e8b484', '#d89b6a', '#be7d4a', '#985d34', '#7b4926', '#58331a'];
const HAIR_COLORS = ['#0b0a09', '#1c1917', '#2c1f15', '#4a3728', '#6b4423', '#8b5a2b', '#b7894c', '#d4b483', '#7c2d12', '#f472b6', '#38bdf8', '#e5e7eb'];
const SHOE_COLORS = ['#f8fafc', '#111114', '#b91c1c', '#1d4ed8', '#ca8a04', '#047857', '#374151'];
const BANDANA_COLORS = ['#16a34a', '#7e22ce', '#dc2626', '#111827', '#eab308', '#0284c7', '#f8fafc'];
const METAL_COLORS = ['#f5c451', '#facc15', '#e2e8f0', '#cbd5e1'];
const ACCENT_COLORS = ['#00f0ff', '#ff2e93', '#a855f7', '#38bdf8', '#f59e0b', '#10b981', '#facc15'];
const TOTEM_TEXTS = ['FRONTROW FAM', '♥ VICE VIBES ♥', 'DROP IT!', 'ONE MORE!', '✦ LOS SANTOS ✦'];

const HIP_HEIGHT = 0.72;
const ZERO_MATRIX = new THREE.Matrix4().makeScale(0, 0, 0);

function rnd<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function chance(p: number): boolean {
  return Math.random() < p;
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function chainVisible(o: THREE.Object3D | null, stop: THREE.Object3D): boolean {
  while (o && o !== stop) {
    if (!o.visible) return false;
    o = o.parent;
  }
  return true;
}

export class CrowdSystem {
  public readonly root = new THREE.Group();
  private skeleton = new THREE.Group(); // never added to the scene
  private bots: CrowdBot[] = [];
  private allBots: CrowdBot[] = [];
  private riders: Array<{ rider: CrowdBot; host: CrowdBot }> = [];
  private totems: Array<{ anchor: THREE.Group; render: THREE.Group; bot: CrowdBot }> = [];
  private backdrop = new CrowdBackdrop();
  private maxCapacity = 190;
  private maxBots = 220;
  private themeId: LightThemeId = 'neon';
  private activeVenue: VenueId = 'dayafterland';
  private lighterMode = false;
  private dynamicGrowth = true;
  private currentCrowdFloat = 85;
  private autoSoothingBlend = 0;
  private smoothSongIntensity = 0;
  private dropWaveAge = 10;

  // Instanced part pools
  private pools = new Map<string, PartPool>();
  private pendingSlots: PartSlot[] = [];
  private kindMats: Record<PartKind, THREE.Material>;
  private glowMat: THREE.MeshBasicMaterial;
  private themePrimary = new THREE.Color();
  private themeSecondary = new THREE.Color();
  private tmpColor = new THREE.Color();

  // Shared stylized low-poly GTA geometries
  private shadowGeo = new THREE.CircleGeometry(0.32, 10);
  private thighGeo = new THREE.CylinderGeometry(0.082, 0.068, 0.36, 8);
  private shinGeo = new THREE.CylinderGeometry(0.064, 0.048, 0.36, 8);
  private shoeGeo = new THREE.BoxGeometry(0.115, 0.065, 0.23);
  private soleGeo = new THREE.BoxGeometry(0.122, 0.025, 0.24);
  private bootGeo = new THREE.BoxGeometry(0.125, 0.13, 0.22);
  private pelvisGeo = new THREE.CylinderGeometry(0.155, 0.145, 0.18, 8);
  private beltGeo = new THREE.CylinderGeometry(0.158, 0.158, 0.036, 8);
  private buckleGeo = new THREE.BoxGeometry(0.055, 0.038, 0.02);
  private skirtGeo = new THREE.CylinderGeometry(0.15, 0.24, 0.29, 9, 1, true);
  private torsoGeo: THREE.LatheGeometry;
  private jacketGeo: THREE.LatheGeometry;
  private vestGeo: THREE.LatheGeometry;
  private collarGeo = new THREE.BoxGeometry(0.07, 0.08, 0.02);
  private stripeGeo = new THREE.BoxGeometry(0.022, 0.23, 0.022);
  private chainGeo = new THREE.TorusGeometry(0.092, 0.013, 6, 12, Math.PI * 1.15);
  private pendantGeo = new THREE.OctahedronGeometry(0.022, 0);
  private watchGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.024, 8);
  private hoodGeo = new THREE.SphereGeometry(0.135, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
  private neckGeo = new THREE.CylinderGeometry(0.054, 0.064, 0.12, 7);
  // Sculpted GTA head + jawline + nose + ears + eyes
  private headGeo = new THREE.SphereGeometry(0.128, 9, 7);
  private jawGeo = new THREE.BoxGeometry(0.145, 0.088, 0.155);
  private noseGeo = new THREE.ConeGeometry(0.022, 0.055, 4);
  private earGeo = new THREE.BoxGeometry(0.022, 0.052, 0.036);
  private eyeGeo = new THREE.BoxGeometry(0.026, 0.015, 0.015);
  private browGeo = new THREE.BoxGeometry(0.038, 0.01, 0.018);
  // GTA hairstyles & headwear
  private hairShortGeo = new THREE.SphereGeometry(0.137, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.52);
  private hairBuzzGeo = new THREE.SphereGeometry(0.131, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.45);
  private hairFadeTopGeo = new THREE.BoxGeometry(0.155, 0.075, 0.19);
  private hairHighTopGeo = new THREE.CylinderGeometry(0.115, 0.105, 0.11, 8);
  private hairLongBackGeo = new THREE.CylinderGeometry(0.136, 0.156, 0.33, 8, 1, true, Math.PI * 0.5, Math.PI);
  private hairAfroGeo = new THREE.DodecahedronGeometry(0.178, 1);
  private dreadGeo = new THREE.CylinderGeometry(0.018, 0.014, 0.24, 5);
  private bunGeo = new THREE.DodecahedronGeometry(0.058, 0);
  private ponytailGeo = new THREE.CylinderGeometry(0.034, 0.022, 0.2, 6);
  private bandanaGeo = new THREE.TorusGeometry(0.13, 0.022, 5, 10);
  private capCrownGeo = new THREE.SphereGeometry(0.143, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
  private capBrimGeo = new THREE.BoxGeometry(0.18, 0.016, 0.145);
  private beanieGeo = new THREE.SphereGeometry(0.148, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.56);
  private pompomGeo = new THREE.DodecahedronGeometry(0.04, 0);
  private bucketTopGeo = new THREE.CylinderGeometry(0.115, 0.14, 0.1, 10);
  private bucketBrimGeo = new THREE.CylinderGeometry(0.215, 0.215, 0.012, 12);
  private crownGeo = new THREE.TorusGeometry(0.135, 0.022, 5, 12);
  private shadesLensGeo = new THREE.BoxGeometry(0.074, 0.04, 0.022);
  private shadesBridgeGeo = new THREE.BoxGeometry(0.18, 0.012, 0.018);
  private upperArmGeo = new THREE.CylinderGeometry(0.052, 0.044, 0.25, 8);
  private forearmGeo = new THREE.CylinderGeometry(0.042, 0.033, 0.24, 8);
  private handGeo = new THREE.BoxGeometry(0.068, 0.078, 0.052);
  private bandGeo = new THREE.TorusGeometry(0.042, 0.011, 5, 8);
  private stickGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.26, 6);
  private cupGeo = new THREE.CylinderGeometry(0.036, 0.027, 0.115, 8);
  private cupRimGeo = new THREE.TorusGeometry(0.036, 0.0045, 5, 10);
  private strawGeo = new THREE.CylinderGeometry(0.0035, 0.0035, 0.085, 5);
  private bottleBodyGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.125, 8);
  private bottleNeckGeo = new THREE.CylinderGeometry(0.012, 0.024, 0.07, 7);
  private canGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.105, 8);
  private backpackGeo = new THREE.BoxGeometry(0.27, 0.34, 0.13);
  private phoneBodyGeo = new THREE.BoxGeometry(0.055, 0.1, 0.012);
  private flashBulbGeo = new THREE.SphereGeometry(0.045, 8, 6);
  private flashHaloGeo = new THREE.SphereGeometry(0.11, 8, 6);

  constructor(private scene: THREE.Scene) {
    this.glowMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    this.kindMats = {
      matte: new THREE.MeshStandardMaterial({ roughness: 0.68, metalness: 0.06, flatShading: true }),
      matteDouble: new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.04, side: THREE.DoubleSide, flatShading: true }),
      gloss: new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0.88, flatShading: true }),
      glow: this.glowMat,
      emit: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
      halo: new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      shadow: new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.4, depthWrite: false }),
      clear: new THREE.MeshStandardMaterial({ roughness: 0.15, transparent: true, opacity: 0.75 }),
    };

    // Sculpted athletic GTA torso: broad shoulders, tapered waist
    const torsoProfile = [
      [0.0, -0.02], [0.132, -0.02], [0.136, 0.05], [0.148, 0.14], [0.175, 0.25],
      [0.202, 0.33], [0.212, 0.388], [0.194, 0.432], [0.14, 0.464], [0.068, 0.476], [0.0, 0.48],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    this.torsoGeo = new THREE.LatheGeometry(torsoProfile, 9);
    this.torsoGeo.scale(1, 1, 0.66);
    // Open-front jacket / Vice City open-collar shirt shell
    this.jacketGeo = new THREE.LatheGeometry(
      torsoProfile.map((v) => new THREE.Vector2(v.x * 1.09 + (v.x > 0 ? 0.008 : 0), v.y)),
      9,
      0.52,
      Math.PI * 2 - 1.04,
    );
    this.jacketGeo.scale(1, 1, 0.72);
    // Puffer vest shell (slightly shorter & puffier)
    this.vestGeo = new THREE.LatheGeometry(
      torsoProfile.slice(1, -1).map((v) => new THREE.Vector2(v.x * 1.13, v.y)),
      9,
      0.38,
      Math.PI * 2 - 0.76,
    );
    this.vestGeo.scale(1, 1, 0.76);

    this.thighGeo.translate(0, -0.18, 0);
    this.shinGeo.translate(0, -0.18, 0);
    this.upperArmGeo.translate(0, -0.125, 0);
    this.forearmGeo.translate(0, -0.12, 0);
    this.stickGeo.translate(0, 0.12, 0);
    this.headGeo.scale(0.88, 1.06, 0.96);
    this.ponytailGeo.translate(0, -0.1, 0);
    this.hoodGeo.scale(1.18, 0.66, 0.92);
    this.noseGeo.rotateX(Math.PI * 0.42);
    this.dreadGeo.translate(0, -0.11, 0);

    this.spawnCrowd();
    this.computeSocialNeighbors();
    this.spawnShoulderRiders();
    this.spawnTotems();
    this.finalizePools();
    this.setCrowdCount(this.maxCapacity);
    this.root.add(this.backdrop.root);
    this.scene.add(this.root);
  }

  // ---------- instanced part helpers ----------
  /** Creates an invisible placeholder node that drives one instance of `geo`. */
  private part(
    geo: THREE.BufferGeometry,
    kind: PartKind,
    color: string | THREE.Color,
    opts: { gated?: boolean; dynamic?: boolean } = {},
  ): THREE.Object3D {
    const obj = new THREE.Object3D();
    const key = `${geo.uuid}|${kind}`;
    let pool = this.pools.get(key);
    if (!pool) {
      pool = { geo, kind, slots: [], mesh: null };
      this.pools.set(key, pool);
    }
    const slot: PartSlot = {
      obj,
      pool,
      index: pool.slots.length,
      color: new THREE.Color(color),
      gated: !!opts.gated,
      dynamic: !!opts.dynamic,
    };
    pool.slots.push(slot);
    this.pendingSlots.push(slot);
    return obj;
  }

  private finalizePools(): void {
    this.pools.forEach((pool) => {
      const mesh = new THREE.InstancedMesh(pool.geo, this.kindMats[pool.kind], pool.slots.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      pool.slots.forEach((slot, i) => {
        slot.index = i;
        mesh.setColorAt(i, slot.color);
        mesh.setMatrixAt(i, ZERO_MATRIX);
        if (!slot.dynamic) {
          slot.obj.updateMatrix();
          slot.obj.matrixAutoUpdate = false;
        }
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      pool.mesh = mesh;
      this.root.add(mesh);
    });
  }

  private takeSlots(): PartSlot[] {
    const s = this.pendingSlots;
    this.pendingSlots = [];
    return s;
  }

  private computeSocialNeighbors(): void {
    for (let i = 0; i < this.bots.length; i++) {
      const a = this.bots[i];
      const dists: Array<{ idx: number; d: number }> = [];
      for (let j = 0; j < this.bots.length; j++) {
        if (i === j) continue;
        const b = this.bots[j];
        const dx = a.frontX - b.frontX;
        const dz = a.frontZ - b.frontZ;
        const d = dx * dx + dz * dz;
        if (d < 5.5) dists.push({ idx: j, d });
      }
      dists.sort((p, q) => p.d - q.d);
      a.neighbors = dists.slice(0, 4).map((n) => n.idx);
    }
  }

  private spawnCrowd(): void {
    let created = 0;
    const rows = 11;

    for (let r = 0; r < rows && created < this.maxBots; r++) {
      const rowZ = 2.48 + r * 0.78;
      const botsInRow = Math.min(this.maxBots - created, 16 + r * 2);
      const rowSpan = Math.min(20.6, 8.2 + r * 1.15);

      for (let c = 0; c < botsInRow && created < this.maxBots; c++) {
        const u = botsInRow === 1 ? 0.5 : c / (botsInRow - 1);
        const jitterX = (Math.random() - 0.5) * 0.36;
        const jitterZ = (Math.random() - 0.5) * 0.34;
        const x = Math.max(-11.4, Math.min(11.4, (u - 0.5) * rowSpan + jitterX));
        const z = rowZ + jitterZ + Math.pow(Math.abs(u - 0.5), 1.65) * 0.65;

        const bot = this.createBot(x, z, r / (rows - 1), created);
        this.bots.push(bot);
        this.allBots.push(bot);
        this.skeleton.add(bot.root);
        created++;
      }
    }
  }

  /** A couple of fans riding on their friends' shoulders — classic festival silhouette. */
  private spawnShoulderRiders(): void {
    const hosts = this.bots
      .map((b, idx) => ({ b, idx }))
      .filter(({ b, idx }) => idx >= 26 && idx < 80 && Math.abs(b.frontX) < 2.6 && b.role === 'dancer');
    const chosen: CrowdBot[] = [];
    for (const h of hosts.sort(() => Math.random() - 0.5)) {
      if (chosen.every((c) => Math.abs(c.frontX - h.b.frontX) > 2.2)) chosen.push(h.b);
      if (chosen.length >= 2) break;
    }
    chosen.forEach((host, k) => {
      const rider = this.createBot(0, 0, host.rowNorm, 1000 + k, { rider: true });
      rider.root.position.set(0, -0.06, -0.15);
      rider.root.rotation.set(0, 0, 0);
      rider.root.scale.setScalar(0.86);
      host.chest.add(rider.root);
      host.rider = rider;
      this.riders.push({ rider, host });
      this.allBots.push(rider);
    });
  }

  /** Festival totems — LED signs on poles held up by fans in the middle of the floor. */
  private spawnTotems(): void {
    const candidates = this.bots
      .map((b, idx) => ({ b, idx }))
      .filter(({ b, idx }) => idx >= 60 && idx < 140 && !b.rider && b.role === 'dancer' && Math.abs(b.frontX) > 1.6);
    const chosen: CrowdBot[] = [];
    for (const c of candidates.sort(() => Math.random() - 0.5)) {
      if (chosen.every((o) => Math.abs(o.frontX - c.b.frontX) > 2.4)) chosen.push(c.b);
      if (chosen.length >= 3) break;
    }
    const poleGeo = new THREE.CylinderGeometry(0.013, 0.013, 1.5, 6).translate(0, -0.75, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: '#d4d4d8', roughness: 0.3, metalness: 0.8 });
    const signGeo = new THREE.PlaneGeometry(0.62, 0.36);
    chosen.forEach((bot, k) => {
      // Virtual anchor rides the forearm; a real render group copies its world matrix each frame
      const anchor = new THREE.Group();
      anchor.position.set(0, -0.25, 0.02);
      bot.rightForearm.add(anchor);

      const render = new THREE.Group();
      render.matrixAutoUpdate = false;
      render.add(new THREE.Mesh(poleGeo, poleMat));
      const tex = this.makeTotemTexture(TOTEM_TEXTS[k % TOTEM_TEXTS.length], ACCENT_COLORS[(k * 2) % ACCENT_COLORS.length]);
      const signMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      const front = new THREE.Mesh(signGeo, signMat);
      front.position.set(0, -1.62, 0.006);
      front.rotation.set(Math.PI, 0, 0); // arm is raised overhead, flip so text reads upright
      const back = new THREE.Mesh(signGeo, signMat);
      back.position.set(0, -1.62, -0.006);
      back.rotation.set(Math.PI, Math.PI, 0);
      render.add(front, back);
      render.visible = false;
      this.root.add(render);

      bot.totem = anchor;
      if (bot.glowstickMesh) bot.glowstickMesh.visible = false;
      bot.glowstickMesh = null;
      bot.glowSlot = null;
      this.totems.push({ anchor, render, bot });
    });
  }

  private makeTotemTexture(text: string, color: string): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 150;
    const g = c.getContext('2d')!;
    g.fillStyle = '#0a0612';
    g.fillRect(0, 0, 256, 150);
    g.strokeStyle = color;
    g.lineWidth = 8;
    g.shadowColor = color;
    g.shadowBlur = 18;
    g.strokeRect(10, 10, 236, 130);
    g.fillStyle = '#ffffff';
    g.font = 'bold 40px Impact, Arial Black, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 78);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createBot(
    x: number,
    z: number,
    rowNorm: number,
    index: number,
    opts: { rider?: boolean } = {},
  ): CrowdBot {
    const root = new THREE.Group();
    root.position.set(x, 0, z);

    const angleToStage = Math.atan2(-x, 0.8 - z);
    const frontRotY = angleToStage + (Math.random() - 0.5) * 0.32;
    root.rotation.y = frontRotY;

    // ---- GTA Body type & streetwear outfit ----
    const femme = opts.rider ? true : chance(0.46);
    const height = femme ? 0.87 + Math.random() * 0.14 : 0.96 + Math.random() * 0.18;
    const shoulderW = femme ? 0.88 + Math.random() * 0.1 : 1.02 + Math.random() * 0.18;
    const hipW = femme ? 1.06 + Math.random() * 0.12 : 0.96 + Math.random() * 0.08;
    const girth = 0.94 + Math.random() * 0.2;
    root.scale.setScalar(height);

    const skin = rnd(SKIN_TONES);
    const topColor = chance(0.28) ? rnd(TOP_COLORS_VICE) : rnd(TOP_COLORS_NEUTRAL);
    const topRoll = Math.random();
    const top: 'tee' | 'tank' | 'hoodie' | 'jacket' | 'vice' | 'vest' | 'track' =
      topRoll < 0.22 ? 'tee'
        : topRoll < 0.36 ? 'tank'
          : topRoll < 0.5 ? 'hoodie'
            : topRoll < 0.66 ? 'jacket'
              : topRoll < 0.8 ? 'vice'
                : topRoll < 0.9 ? 'vest'
                  : 'track';
    const bottomRoll = Math.random();
    const bottom: 'jeans' | 'shorts' | 'skirt' =
      femme && bottomRoll < 0.18 ? 'skirt' : bottomRoll < 0.78 ? 'jeans' : 'shorts';
    const pants = top === 'track' ? topColor : rnd(PANTS_COLORS);
    const accentHex = rnd(ACCENT_COLORS);
    const metalColor = rnd(METAL_COLORS);

    // Ground contact shadow
    if (!opts.rider) {
      const shadow = this.part(this.shadowGeo, 'shadow', '#ffffff');
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.015;
      root.add(shadow);
    }

    // Hips root
    const hips = new THREE.Group();
    hips.position.set(0, HIP_HEIGHT, 0);
    root.add(hips);

    const pelvis = this.part(this.pelvisGeo, 'matte', pants);
    pelvis.position.y = 0.04;
    pelvis.scale.set(hipW * girth, 1, girth);
    hips.add(pelvis);

    // Belt + metallic GTA buckle
    if (bottom !== 'skirt') {
      const belt = this.part(this.beltGeo, 'matte', '#0c0c10');
      belt.position.y = 0.105;
      belt.scale.set(hipW * girth * 1.02, 1, girth * 1.02);
      hips.add(belt);
      const buckle = this.part(this.buckleGeo, 'gloss', metalColor);
      buckle.position.set(0, 0.105, 0.155 * girth);
      hips.add(buckle);
    }

    if (bottom === 'skirt') {
      const skirt = this.part(this.skirtGeo, 'matteDouble', rnd(PANTS_COLORS.concat(TOP_COLORS_VICE)));
      skirt.position.y = -0.08;
      skirt.scale.set(hipW, 1, 0.8);
      hips.add(skirt);
    }

    const legUpper = bottom === 'skirt' ? (chance(0.5) ? skin : '#111114') : pants;
    const legLower = bottom === 'jeans' ? pants : legUpper === pants ? skin : legUpper;
    const boots = chance(0.22);
    const shoeColor = rnd(SHOE_COLORS);

    const buildLeg = (lx: number) => {
      const thigh = new THREE.Group();
      thigh.position.set(lx * hipW, 0, 0);
      const tMesh = this.part(this.thighGeo, 'matte', legUpper);
      tMesh.scale.set(girth, 1, girth);
      thigh.add(tMesh);

      const shin = new THREE.Group();
      shin.position.set(0, -0.36, 0);
      shin.add(this.part(this.shinGeo, 'matte', legLower));

      if (boots) {
        const shoe = this.part(this.bootGeo, 'matte', shoeColor);
        shoe.position.set(0, -0.31, 0.045);
        shin.add(shoe);
      } else {
        const sneaker = this.part(this.shoeGeo, 'matte', shoeColor);
        sneaker.position.set(0, -0.33, 0.045);
        const sole = this.part(this.soleGeo, 'matte', '#f8fafc');
        sole.position.set(0, -0.365, 0.045);
        shin.add(sneaker, sole);
      }

      thigh.add(shin);
      hips.add(thigh);
      return { thigh, shin };
    };

    const leftLeg = buildLeg(-0.105);
    const rightLeg = buildLeg(0.105);

    // Upper spine / chest pivot
    const chest = new THREE.Group();
    chest.position.set(0, 0.12, 0);
    hips.add(chest);

    const teeBaseColor = top === 'vice' ? '#f8fafc' : top === 'vest' ? rnd(['#f8fafc', '#18181b', '#ca8a04']) : topColor;
    const torso = this.part(this.torsoGeo, 'matte', teeBaseColor);
    torso.scale.set(shoulderW * girth, 1, girth * (femme ? 1.04 : 1));
    chest.add(torso);

    let sleeveColor = top === 'tank' ? skin : top === 'vest' ? teeBaseColor : topColor;
    let sleeveKind: PartKind = 'matte';
    let forearmColor = top === 'hoodie' || top === 'track' ? topColor : skin;
    let forearmKind: PartKind = 'matte';

    if (top === 'jacket' || top === 'vice') {
      const shellColor = top === 'vice' ? rnd(TOP_COLORS_VICE) : rnd(JACKET_COLORS);
      const isLeather = top === 'jacket' && chance(0.45);
      const shell = this.part(this.jacketGeo, 'matteDouble', shellColor);
      shell.scale.copy(torso.scale);
      chest.add(shell);
      if (top === 'vice') {
        // Open resort-shirt lapels
        for (const s of [-1, 1]) {
          const lapel = this.part(this.collarGeo, 'matte', shellColor);
          lapel.position.set(s * 0.075 * shoulderW, 0.41, 0.115 * girth);
          lapel.rotation.set(-0.2, s * 0.2, s * 0.32);
          chest.add(lapel);
        }
      }
      sleeveColor = shellColor;
      forearmColor = top === 'vice' ? skin : shellColor;
      sleeveKind = isLeather ? 'gloss' : 'matte';
      forearmKind = isLeather ? 'gloss' : 'matte';
    } else if (top === 'vest') {
      const vestColor = rnd(JACKET_COLORS);
      const vest = this.part(this.vestGeo, 'matteDouble', vestColor);
      vest.scale.copy(torso.scale);
      chest.add(vest);
    } else if (top === 'hoodie') {
      const hood = this.part(this.hoodGeo, 'matte', topColor);
      hood.position.set(0, 0.43, -0.1);
      hood.rotation.x = -0.6;
      chest.add(hood);
    }

    // Gold / Platinum Cuban-Link Chain + Pendant (~42% of crowd)
    if (chance(0.42)) {
      const chain = this.part(this.chainGeo, 'gloss', metalColor);
      chain.position.set(0, 0.435, 0.052 * girth);
      chain.rotation.x = Math.PI * 0.62;
      chain.rotation.z = -Math.PI * 0.08;
      chest.add(chain);
      if (chance(0.55)) {
        const pendant = this.part(this.pendantGeo, 'gloss', metalColor);
        pendant.position.set(0, 0.35, 0.138 * girth);
        chest.add(pendant);
      }
    }

    if (chance(0.11) && !opts.rider) {
      const pack = this.part(this.backpackGeo, 'matte', rnd(['#111827', '#1f2937', '#7f1d1d', '#0e7490', '#4d7c0f', '#f59e0b']));
      pack.position.set(0, 0.24, -0.175 * girth);
      chest.add(pack);
    }

    const neck = this.part(this.neckGeo, 'matte', skin);
    neck.position.y = 0.5;
    chest.add(neck);

    // ---- Sculpted GTA Head, facial features, hair & headwear ----
    const head = new THREE.Object3D();
    head.position.y = 0.625;
    chest.add(head);
    const skull = this.part(this.headGeo, 'matte', skin);
    head.add(skull);

    // Jawline, ears & nose bridge for recognizable GTA character silhouette
    const jaw = this.part(this.jawGeo, 'matte', skin);
    jaw.position.set(0, -0.065, 0.022);
    jaw.scale.set(femme ? 0.88 : 1.0, 1, 0.95);
    head.add(jaw);

    const nose = this.part(this.noseGeo, 'matte', skin);
    nose.position.set(0, 0.005, 0.118);
    head.add(nose);

    for (const side of [-1, 1]) {
      const ear = this.part(this.earGeo, 'matte', skin);
      ear.position.set(side * 0.114, 0.0, -0.005);
      head.add(ear);
    }

    const headwear = head;

    const hairColor = chance(0.08) ? rnd(['#f472b6', '#60a5fa', '#a78bfa', '#34d399']) : rnd(HAIR_COLORS.slice(0, 9));
    const styleRoll = Math.random();
    const hairStyle = femme
      ? styleRoll < 0.36 ? 'long' : styleRoll < 0.56 ? 'ponytail' : styleRoll < 0.7 ? 'dreads' : styleRoll < 0.82 ? 'bun' : styleRoll < 0.92 ? 'afro' : 'short'
      : styleRoll < 0.32 ? 'fade' : styleRoll < 0.5 ? 'buzz' : styleRoll < 0.66 ? 'hightop' : styleRoll < 0.8 ? 'dreads' : styleRoll < 0.9 ? 'afro' : 'short';

    if (hairStyle === 'afro') {
      const afro = this.part(this.hairAfroGeo, 'matte', hairColor);
      afro.position.set(0, 0.048, -0.022);
      afro.scale.set(femme ? 1.05 : 0.9, 0.92, 1.0);
      headwear.add(afro);
    } else if (hairStyle === 'hightop') {
      const base = this.part(this.hairBuzzGeo, 'matte', hairColor);
      base.rotation.x = -0.3;
      headwear.add(base);
      const topBlock = this.part(this.hairHighTopGeo, 'matte', hairColor);
      topBlock.position.set(0, 0.125, -0.008);
      headwear.add(topBlock);
    } else if (hairStyle === 'fade') {
      const base = this.part(this.hairBuzzGeo, 'matte', hairColor);
      base.rotation.x = -0.32;
      headwear.add(base);
      const pompadour = this.part(this.hairFadeTopGeo, 'matte', hairColor);
      pompadour.position.set(0, 0.105, 0.012);
      pompadour.rotation.x = -0.12;
      headwear.add(pompadour);
    } else if (hairStyle === 'dreads') {
      const crown = this.part(this.hairBuzzGeo, 'matte', hairColor);
      crown.rotation.x = -0.3;
      headwear.add(crown);
      for (const [dx, dz, rz] of [
        [-0.09, -0.05, 0.18],
        [0.09, -0.05, -0.18],
        [-0.05, -0.11, 0.08],
        [0.05, -0.11, -0.08],
        [0, -0.12, 0],
      ]) {
        const lock = this.part(this.dreadGeo, 'matte', hairColor);
        lock.position.set(dx, 0.04, dz);
        lock.rotation.set(0.18, 0, rz);
        headwear.add(lock);
      }
    } else {
      const cap = this.part(hairStyle === 'buzz' ? this.hairBuzzGeo : this.hairShortGeo, 'matte', hairColor);
      cap.rotation.x = -0.32;
      cap.position.y = 0.01;
      headwear.add(cap);
      if (hairStyle === 'long') {
        const back = this.part(this.hairLongBackGeo, 'matteDouble', hairColor);
        back.position.set(0, -0.12, -0.008);
        headwear.add(back);
      } else if (hairStyle === 'ponytail') {
        const tie = this.part(this.bunGeo, 'matte', hairColor);
        tie.scale.setScalar(0.75);
        tie.position.set(0, 0.04, -0.13);
        headwear.add(tie);
        const tail = this.part(this.ponytailGeo, 'matte', hairColor);
        tail.position.set(0, 0.03, -0.15);
        tail.rotation.x = 0.35;
        headwear.add(tail);
      } else if (hairStyle === 'bun') {
        const bun = this.part(this.bunGeo, 'matte', hairColor);
        bun.position.set(0, 0.13, -0.05);
        headwear.add(bun);
      }
    }

    const hatRoll = Math.random();
    if (hairStyle !== 'afro' && hairStyle !== 'bun' && hairStyle !== 'hightop' && hatRoll < 0.18) {
      const capColor = chance(0.45) ? accentHex : rnd(['#111827', '#f8fafc', '#1e3a8a', '#7f1d1d', '#166534']);
      const capGroup = new THREE.Group();
      const crown = this.part(this.capCrownGeo, 'matte', capColor);
      crown.position.y = 0.02;
      capGroup.add(crown);
      const brim = this.part(this.capBrimGeo, 'matte', capColor);
      brim.position.set(0, 0.035, 0.13);
      capGroup.add(brim);
      if (chance(0.42)) capGroup.rotation.y = Math.PI; // backwards snapback
      headwear.add(capGroup);
    } else if (hairStyle !== 'afro' && hatRoll < 0.28) {
      // Iconic GTA Gang / Street Bandana wrapped around forehead
      const bandana = this.part(this.bandanaGeo, 'matte', rnd(BANDANA_COLORS));
      bandana.rotation.x = Math.PI / 2 - 0.14;
      bandana.position.set(0, 0.055, 0.005);
      headwear.add(bandana);
    } else if (hairStyle !== 'afro' && hatRoll < 0.35) {
      const bucketColor = rnd(['#e7e5e4', '#1f2937', '#fde68a', '#a3e635', '#f9a8d4']);
      const topPart = this.part(this.bucketTopGeo, 'matte', bucketColor);
      topPart.position.y = 0.1;
      const brim = this.part(this.bucketBrimGeo, 'matte', bucketColor);
      brim.position.y = 0.05;
      headwear.add(topPart, brim);
    } else if (hairStyle !== 'afro' && hatRoll < 0.42) {
      const beanieColor = rnd(['#111827', '#991b1b', '#ca8a04', '#334155', '#be185d']);
      const beanie = this.part(this.beanieGeo, 'matte', beanieColor);
      beanie.position.y = 0.008;
      headwear.add(beanie);
      if (chance(0.35)) {
        const pom = this.part(this.pompomGeo, 'matte', beanieColor);
        pom.position.y = 0.155;
        headwear.add(pom);
      }
    } else if (hatRoll < 0.47 && femme) {
      const crown = this.part(this.crownGeo, 'glow', accentHex);
      crown.rotation.x = Math.PI / 2 - 0.2;
      crown.position.y = 0.06;
      headwear.add(crown);
    }

    if (chance(0.4)) {
      // Iconic GTA Aviator / Wayfarer shades (2 lenses + metallic bridge)
      const frameColor = chance(0.5) ? metalColor : '#090d16';
      const bridge = this.part(this.shadesBridgeGeo, 'gloss', frameColor);
      bridge.position.set(0, 0.032, 0.122);
      headwear.add(bridge);
      for (const side of [-1, 1]) {
        const lens = this.part(this.shadesLensGeo, 'gloss', '#070b14');
        lens.position.set(side * 0.048, 0.02, 0.12);
        headwear.add(lens);
      }
    } else {
      // Visible eyes + expressive brows when not wearing shades
      for (const side of [-1, 1]) {
        const eye = this.part(this.eyeGeo, 'matte', '#0f172a');
        eye.position.set(side * 0.044, 0.018, 0.118);
        const brow = this.part(this.browGeo, 'matte', hairColor);
        brow.position.set(side * 0.044, 0.042, 0.12);
        brow.rotation.z = side * -0.08;
        headwear.add(eye, brow);
      }
    }

    // ---- Articulated arms ----
    const shoulderX = 0.215 * shoulderW * girth;
    const buildArm = (side: number) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * shoulderX, 0.41, 0);
      shoulder.add(this.part(this.upperArmGeo, sleeveKind, sleeveColor));
      if (top === 'track') {
        const stripe = this.part(this.stripeGeo, 'matte', '#f8fafc');
        stripe.position.set(side * 0.046, -0.125, 0);
        shoulder.add(stripe);
      }

      const forearm = new THREE.Group();
      forearm.position.set(0, -0.25, 0);
      forearm.add(this.part(this.forearmGeo, forearmKind, forearmColor));

      const hand = this.part(this.handGeo, 'matte', skin);
      hand.position.y = -0.24;
      forearm.add(hand);

      shoulder.add(forearm);
      chest.add(shoulder);
      return { shoulder, forearm };
    };

    const left = buildArm(-1);
    const right = buildArm(1);

    // Luxury watch or festival LED wristband
    if (chance(0.35)) {
      const watch = this.part(this.watchGeo, 'gloss', metalColor);
      watch.position.y = -0.195;
      left.forearm.add(watch);
    } else if (chance(0.55)) {
      const band = this.part(this.bandGeo, 'glow', accentHex);
      band.rotation.x = Math.PI / 2;
      band.position.y = -0.19;
      left.forearm.add(band);
    }

    // Glowstick
    let glowstickMesh: THREE.Object3D | null = null;
    if (chance(0.34)) {
      glowstickMesh = this.part(this.stickGeo, 'glow', accentHex, { gated: true });
      glowstickMesh.position.set(0, -0.24, 0.04);
      glowstickMesh.rotation.x = 0.6;
      right.forearm.add(glowstickMesh);
    }

    // ---- % Crowd Energy Personas (20% chill, 45% groove, 25% hype, 10% observer) ----
    // Deterministic stratified mix + front-row bias so the crowd looks naturally varied
    const tierRoll = ((index * 37) % 100) / 100;
    const energyTier: CrowdEnergyTier = opts.rider
      ? 'hype'
      : tierRoll < 0.2
        ? 'chill'
        : tierRoll < 0.65
          ? 'groove'
          : tierRoll < 0.9
            ? 'hype'
            : 'observer';

    const role: CrowdRole = opts.rider
      ? 'dancer'
      : energyTier === 'observer'
        ? (chance(0.55) ? 'filmer' : 'chatter')
        : energyTier === 'chill' && chance(0.35)
          ? 'chatter'
          : 'dancer';

    const energyBias =
      energyTier === 'chill'
        ? 0.28 + Math.random() * 0.2
        : energyTier === 'groove'
          ? 0.64 + Math.random() * 0.28
          : energyTier === 'hype'
            ? 1.04 + Math.random() * 0.32
            : 0.44 + Math.random() * 0.24;

    const reactionSpeed =
      energyTier === 'hype'
        ? 3.0 + Math.random() * 1.6
        : energyTier === 'groove'
          ? 1.9 + Math.random() * 1.1
          : 1.1 + Math.random() * 0.8;

    // Drinks in hand (~80% of chill/chatters, ~45% of groovers, ~20% of hype crew)
    let cupMesh: THREE.Object3D | null = null;
    const drinkChance =
      opts.rider ? 0 : role === 'chatter' ? 0.85 : energyTier === 'chill' ? 0.78 : energyTier === 'groove' ? 0.44 : energyTier === 'hype' ? 0.2 : 0.45;
    if (chance(drinkChance)) {
      const drinkGroup = new THREE.Group();
      const drinkRoll = Math.random();
      if (drinkRoll < 0.32) {
        // Red / Neon Solo Party Cup with white rim
        const cupColor = chance(0.7) ? '#dc2626' : rnd(['#2563eb', '#ec4899', '#16a34a']);
        drinkGroup.add(this.part(this.cupGeo, 'matte', cupColor, { dynamic: true }));
        const rim = this.part(this.cupRimGeo, 'matte', '#f8fafc', { dynamic: true });
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.056;
        drinkGroup.add(rim);
      } else if (drinkRoll < 0.62) {
        // Clear Iced Cocktail / Beer Pint with straw
        const liqColor = rnd(['#fbbf24', '#38bdf8', '#f472b6', '#a3e635']);
        drinkGroup.add(this.part(this.cupGeo, 'clear', liqColor, { dynamic: true }));
        const straw = this.part(this.strawGeo, 'matte', '#f8fafc', { dynamic: true });
        straw.position.set(0.012, 0.06, 0);
        straw.rotation.z = -0.22;
        drinkGroup.add(straw);
      } else if (drinkRoll < 0.84) {
        // Tall Green / Amber Bottle
        const bottleCol = chance(0.55) ? '#15803d' : '#92400e';
        drinkGroup.add(this.part(this.bottleBodyGeo, 'clear', bottleCol, { dynamic: true }));
        const neckPart = this.part(this.bottleNeckGeo, 'clear', bottleCol, { dynamic: true });
        neckPart.position.y = 0.095;
        drinkGroup.add(neckPart);
      } else {
        // Metallic Soda / Energy Can
        const canCol = rnd(['#e2e8f0', '#ef4444', '#06b6d4', '#facc15', '#18181b']);
        drinkGroup.add(this.part(this.canGeo, 'gloss', canCol, { dynamic: true }));
      }
      drinkGroup.position.set(0, -0.27, 0.042);
      left.forearm.add(drinkGroup);
      cupMesh = drinkGroup;
    }

    // Smartphone + flashlight
    const phoneGroup = new THREE.Group();
    phoneGroup.position.set(0, -0.26, 0.04);
    phoneGroup.add(this.part(this.phoneBodyGeo, 'emit', '#5b9fc4', { gated: true }));
    const flashGroup = new THREE.Group();
    const flashBulb = this.part(this.flashBulbGeo, 'emit', '#fff6c4', { gated: true });
    flashBulb.position.set(0, 0.02, 0.02);
    flashGroup.add(flashBulb);
    const flashHalo = this.part(this.flashHaloGeo, 'halo', '#fef08a', { gated: true });
    flashHalo.position.set(0, 0.02, 0.03);
    flashGroup.add(flashHalo);
    phoneGroup.add(flashGroup);
    phoneGroup.visible = false;
    right.forearm.add(phoneGroup);

    // 360 Boiler Room & perimeter entry coordinates
    const angle = (index / this.maxBots) * Math.PI * 2 * 5 + (Math.random() - 0.5) * 0.2;
    const radius = 3.9 + ((index % this.maxBots) / this.maxBots) * 3.8 + (Math.random() - 0.5) * 0.4;
    const boilerX = Math.cos(angle) * radius;
    const boilerZ = 0.1 + Math.sin(angle) * radius;
    const boilerRotY = Math.atan2(-boilerX, 0.2 - boilerZ);

    const sideDir = index % 3 === 0 ? -1 : index % 3 === 1 ? 1 : 0;
    const entryX = sideDir === 0 ? x + (Math.random() - 0.5) * 2.5 : sideDir * (8.5 + Math.random() * 3.0);
    const entryZ = sideDir === 0 ? 12.5 + Math.random() * 3.0 : z + 2.2 + Math.random() * 2.5;
    const distToStage = Math.hypot(x, z - 2.1);
    const clusterId = x < -1.8 ? 0 : x > 1.8 ? 2 : rowNorm > 0.55 ? 3 : 1;
    const slots = this.takeSlots();

    return {
      root,
      hips,
      chest,
      head,
      leftThigh: leftLeg.thigh,
      leftShin: leftLeg.shin,
      rightThigh: rightLeg.thigh,
      rightShin: rightLeg.shin,
      leftArm: left.shoulder,
      leftForearm: left.forearm,
      rightArm: right.shoulder,
      rightForearm: right.forearm,
      glowstickMesh,
      glowSlot: glowstickMesh ? slots.find((s) => s.obj === glowstickMesh) ?? null : null,
      phoneGroup,
      flashGroup,
      cupMesh,
      totem: null,
      slots,
      hiddenWritten: false,
      frontX: x,
      frontZ: z,
      frontRotY,
      entryX,
      entryZ,
      boilerX,
      boilerZ,
      boilerRotY,
      distToStage,
      spawnProgress: index < 85 ? 1 : 0,
      excitement: 0.15,
      reactionSpeed,
      clusterId,
      neighbors: [],
      baseHeight: height,
      rowNorm,
      phaseOffset: Math.random() * Math.PI * 2,
      flashDelay: Math.random() * 0.65,
      energyBias,
      energyTier,
      danceStyle: Math.floor(Math.random() * 6),
      baseGlowColor: new THREE.Color(accentHex),
      role,
      halfTime: energyTier === 'chill' ? chance(0.55) : chance(0.18),
      timingLag: (Math.random() - 0.5) * 0.5,
      cheerTimer: 0,
      sipPhase: Math.random() * Math.PI * 2,
      rider: null,
      isRider: !!opts.rider,
    };
  }

  /** Pushes every visible bot's skeleton into the instanced part buffers. */
  private writeInstances(): void {
    for (const bot of this.bots) {
      if (bot.root.visible) bot.root.updateMatrixWorld(true); // also updates any rider subtree
    }
    for (const t of this.totems) {
      const vis = t.bot.root.visible && t.anchor.visible;
      t.render.visible = vis;
      if (vis) {
        t.render.matrix.copy(t.anchor.matrixWorld);
        t.render.matrixWorldNeedsUpdate = true;
      }
    }

    for (const bot of this.allBots) {
      const vis = bot.isRider
        ? bot.root.visible && !!bot.root.parent && chainVisible(bot.root, this.skeleton)
        : bot.root.visible;
      if (!vis) {
        if (!bot.hiddenWritten) {
          for (const s of bot.slots) s.pool.mesh!.setMatrixAt(s.index, ZERO_MATRIX);
          bot.hiddenWritten = true;
        }
        continue;
      }
      bot.hiddenWritten = false;
      for (const s of bot.slots) {
        if (s.gated && !chainVisible(s.obj, bot.root)) {
          s.pool.mesh!.setMatrixAt(s.index, ZERO_MATRIX);
        } else {
          s.pool.mesh!.setMatrixAt(s.index, s.obj.matrixWorld);
        }
      }
    }
    this.pools.forEach((p) => {
      p.mesh!.instanceMatrix.needsUpdate = true;
    });
  }

  public setCrowdCount(count: number): void {
    this.maxCapacity = Math.max(25, Math.min(this.maxBots, count));
    if (!this.dynamicGrowth) {
      this.currentCrowdFloat = this.maxCapacity;
      this.bots.forEach((bot, idx) => {
        bot.root.visible = idx < this.maxCapacity;
        if (idx < this.maxCapacity) bot.spawnProgress = 1;
      });
    }
  }

  public setDynamicGrowth(enabled: boolean): void {
    this.dynamicGrowth = enabled;
    if (!enabled) {
      this.setCrowdCount(this.maxCapacity);
    }
  }

  public getVisibleCount(): number {
    return this.bots.reduce((acc, b) => acc + (b.root.visible ? 1 : 0), 0);
  }

  public setTheme(themeId: LightThemeId): void {
    this.themeId = themeId;
  }

  public setVenue(venue: VenueId): void {
    this.activeVenue = venue;
    this.backdrop.setVenue(venue);
    const isBoiler = venue === 'boiler360';
    this.bots.forEach((bot) => {
      const tx = isBoiler ? bot.boilerX : bot.frontX;
      const tz = isBoiler ? bot.boilerZ : bot.frontZ;
      const p = bot.spawnProgress;
      bot.root.position.set(
        bot.entryX + (tx - bot.entryX) * p,
        0,
        bot.entryZ + (tz - bot.entryZ) * p,
      );
      bot.root.rotation.y = isBoiler ? bot.boilerRotY : bot.frontRotY;
    });
  }

  public setLighterMode(enabled: boolean): void {
    this.lighterMode = enabled;
  }

  public update(frame: AudioFrame, elapsed: number, dt = 0.016): void {
    const hypeNorm = frame.hype / 100;
    const theme = LIGHT_THEMES[this.themeId];
    const themePrimary = this.themePrimary.set(theme.primary);
    const themeSecondary = this.themeSecondary.set(theme.secondary);
    const isBoiler = this.activeVenue === 'boiler360';
    const isAuditorium = this.activeVenue === 'auditorium';

    if (frame.isDrop) {
      this.dropWaveAge = 0;
    } else {
      this.dropWaveAge = Math.min(10, this.dropWaveAge + dt);
    }
    const waveRadius = this.dropWaveAge * 13.5;

    // Dynamic Crowd Growth
    if (this.dynamicGrowth) {
      const minStart = Math.min(this.maxCapacity, 85);
      const targetPop = frame.active
        ? minStart + Math.pow(hypeNorm, 0.85) * (this.maxCapacity - minStart)
        : minStart;
      const rate = targetPop > this.currentCrowdFloat ? 4.5 : 0.8;
      this.currentCrowdFloat += (targetPop - this.currentCrowdFloat) * Math.min(1, dt * rate);
    } else {
      this.currentCrowdFloat = this.maxCapacity;
    }
    const activeLimit = Math.min(this.maxCapacity, Math.round(this.currentCrowdFloat));

    const targetSoothing = this.lighterMode || frame.mood === 'soothing' ? 1 : 0;
    this.autoSoothingBlend += (targetSoothing - this.autoSoothingBlend) * Math.min(1, dt * 2.4);

    // Musical intensity intelligence: quiet/light songs scale down motion across ALL crowd tiers
    const rawIntensity = frame.active
      ? Math.min(1, frame.energy * 0.64 + frame.bass * 0.34 + frame.beatImpulse * 0.16 + frame.dropPulse * 0.34)
      : 0;
    const softGenreScale =
      frame.mood === 'soothing' || frame.genre === 'acoustic' || frame.genre === 'ambient' ? 0.5 : 1.0;
    const targetIntensity = rawIntensity * softGenreScale;
    this.smoothSongIntensity += (targetIntensity - this.smoothSongIntensity) * Math.min(1, dt * 3.5);
    const songIntensity = this.smoothSongIntensity;
    const isLightSong = frame.active && songIntensity < 0.34 && frame.mood !== 'drop' && frame.mood !== 'rock';

    const glowLevel = 0.45 + frame.energy * 1.4 + frame.beatImpulse * 1.1 + frame.dropPulse * 1.4;
    this.glowMat.color.setScalar(Math.min(1.8, 0.55 + glowLevel * 0.32));
    const armBlend = 1 - Math.exp(-dt * 15);

    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      const shouldBeActive = i < activeLimit;

      if (shouldBeActive) {
        bot.spawnProgress = this.dynamicGrowth
          ? Math.min(1, bot.spawnProgress + dt * 0.42)
          : 1;
        bot.root.visible = true;
      } else {
        bot.spawnProgress = Math.max(0, bot.spawnProgress - dt * 0.4);
        bot.root.visible = bot.spawnProgress > 0.04;
      }
      if (!bot.root.visible) continue;

      const targetX = isBoiler ? bot.boilerX : bot.frontX;
      const targetZ = isBoiler ? bot.boilerZ : bot.frontZ;
      const targetRotY = isBoiler ? bot.boilerRotY : bot.frontRotY;
      const isWalking = bot.spawnProgress < 0.99;

      if (isWalking) {
        const ease = 1 - Math.pow(1 - bot.spawnProgress, 2);
        bot.root.position.set(
          bot.entryX + (targetX - bot.entryX) * ease,
          0,
          bot.entryZ + (targetZ - bot.entryZ) * ease,
        );
        const walkYaw = Math.atan2(targetX - bot.entryX, targetZ - bot.entryZ);
        bot.root.rotation.y = walkYaw + (targetRotY - walkYaw) * ease;
      } else {
        bot.root.position.set(targetX, 0, targetZ);
        bot.root.rotation.y = targetRotY;
      }

      // Social contagion across nearby neighbors scaled by song intensity & individual tier
      let neighborSum = 0;
      for (let n = 0; n < bot.neighbors.length; n++) {
        neighborSum += this.bots[bot.neighbors[n]].excitement;
      }
      const neighborAvg = bot.neighbors.length > 0 ? neighborSum / bot.neighbors.length : hypeNorm;
      const waveReached = this.dropWaveAge < 1.8 && bot.distToStage <= waveRadius;
      const beatLift = frame.isBeat ? frame.beatImpulse * 0.12 * bot.energyBias : 0;
      const baseTargetExc = frame.active
        ? Math.min(1, (hypeNorm * 0.55 + songIntensity * 0.55) * bot.energyBias + beatLift + (waveReached ? 0.36 : 0))
        : 0.08;
      const socialTarget = baseTargetExc * 0.68 + neighborAvg * 0.32;
      bot.excitement += (socialTarget - bot.excitement) * Math.min(1, dt * bot.reactionSpeed);

      // Spontaneous "WOO!" fist-throws only when song has real beat energy (not light songs)
      bot.cheerTimer = Math.max(0, bot.cheerTimer - dt);
      if (
        frame.isBeat &&
        frame.active &&
        !isLightSong &&
        bot.energyTier !== 'chill' &&
        bot.cheerTimer === 0 &&
        Math.random() < 0.04 * bot.excitement
      ) {
        bot.cheerTimer = 0.7 + Math.random() * 0.6;
      }
      const cheering = bot.cheerTimer > 0;

      const clusterShift = bot.clusterId * 0.28;
      const rowDelay = bot.rowNorm * 0.68;
      const p = frame.beatPhase - rowDelay + bot.phaseOffset * 0.14 + clusterShift + bot.timingLag;
      const halfP = frame.beatPhase * 0.5 + bot.phaseOffset * 0.25 + clusterShift;

      const localEnergy = Math.min(1.25, songIntensity * bot.energyBias);
      const vibeDrive = Math.min(1.25, bot.excitement * (0.65 + songIntensity * 0.55));

      const isSoothing = !isWalking && this.autoSoothingBlend > bot.flashDelay + 0.18;
      const isDropMode =
        !isWalking &&
        !isSoothing &&
        !isLightSong &&
        (waveReached || frame.mood === 'drop' || frame.dropPulse > 0.28 || (bot.energyTier === 'hype' && bot.excitement > 0.82));
      const isBuildup = !isWalking && !isSoothing && !isDropMode && !isLightSong && frame.mood === 'buildup';
      const isRock = !isWalking && !isSoothing && !isDropMode && !isBuildup && !isLightSong && frame.mood === 'rock';
      const isChatting =
        bot.role === 'chatter' &&
        frame.active &&
        !isWalking &&
        !isSoothing &&
        !isDropMode &&
        !isBuildup &&
        bot.excitement < 0.75 &&
        Math.sin(elapsed * 0.21 + bot.phaseOffset * 5) > -0.25;
      const isFilming =
        bot.role === 'filmer' &&
        frame.active &&
        !isWalking &&
        !isSoothing &&
        (bot.excitement > 0.28 || isDropMode) &&
        Math.sin(elapsed * 0.17 + bot.phaseOffset * 3) > -0.35;
      const hostingRider = !isAuditorium && !!bot.rider && !isWalking;

      // Knee compression, hip shift, chest counter-twist & jumps
      const beatPulse = 0.5 + 0.5 * Math.cos(bot.halfTime ? p : p * 2);
      let kneeFlex = 0.12;
      let jumpAir = 0;
      let hipShiftX = 0;
      let hipTwistY = 0;
      let hipTiltZ = 0;
      let chestTwistY = 0;
      let chestLeanX = 0.04;
      let chestRollZ = 0;
      let chatYaw = 0;

      if (isChatting && bot.neighbors.length > 0) {
        const nb = this.bots[bot.neighbors[0]];
        const dx = nb.root.position.x - bot.root.position.x;
        const dz = nb.root.position.z - bot.root.position.z;
        chatYaw = Math.max(-1.1, Math.min(1.1, wrapAngle(Math.atan2(dx, dz) - bot.root.rotation.y)));
      }

      if (isWalking) {
        const w = elapsed * 7.5;
        const lStep = Math.sin(w + bot.phaseOffset);
        const rStep = -lStep;
        bot.leftThigh.rotation.x = -lStep * 0.45;
        bot.leftShin.rotation.x = Math.max(0, lStep * 0.7);
        bot.rightThigh.rotation.x = -rStep * 0.45;
        bot.rightShin.rotation.x = Math.max(0, rStep * 0.7);
        bot.hips.position.set(0, HIP_HEIGHT - Math.abs(lStep) * 0.04, 0);
        bot.chest.rotation.set(0.08, -lStep * 0.12, 0);
        bot.head.rotation.set(0.04, 0, 0);
      } else if (isAuditorium) {
        // Darkened theater audience: attentive posture, shoulder-shaking laughs & applause
        const idle = Math.sin(elapsed * 1.15 + bot.phaseOffset);
        const lp = frame.laughPulse ?? 0;
        const laughing = lp > 0.14 || (frame.active && (frame.energy > 0.44 || frame.dropPulse > 0.2 || cheering));
        kneeFlex = 0.08;
        hipShiftX = idle * 0.015;
        chestLeanX = laughing ? 0.12 + Math.sin(elapsed * 12 + bot.phaseOffset) * (0.06 + lp * 0.08) : 0.04;
        chestRollZ = laughing ? Math.sin(elapsed * 9.5 + bot.phaseOffset) * (0.04 + lp * 0.06) : idle * 0.02;
      } else if (isSoothing) {
        const sway = Math.sin(elapsed * 1.25 + bot.phaseOffset * 0.3);
        kneeFlex = 0.18 + Math.abs(sway) * 0.12;
        hipShiftX = sway * 0.075;
        hipTiltZ = sway * 0.06;
        chestRollZ = -sway * 0.09;
        chestTwistY = sway * 0.1;
        chestLeanX = 0.03;
      } else if (isChatting) {
        // Light groove while turned toward a friend
        kneeFlex = 0.14 + beatPulse * 0.1;
        hipShiftX = Math.sin(halfP) * 0.03;
        chestTwistY = chatYaw * 0.45;
        chestLeanX = 0.06;
      } else if (frame.active) {
        if (isLightSong) {
          // Light song: gentle pocket sway, soft knee dip & subtle head nod — zero jumping
          const lightSway = Math.sin(halfP * 0.75);
          const amp = 0.35 + songIntensity * 0.9 * bot.energyBias;
          kneeFlex = 0.08 + beatPulse * 0.09 * amp;
          hipShiftX = lightSway * 0.032 * amp;
          hipTiltZ = lightSway * 0.025 * amp;
          chestRollZ = -lightSway * 0.035 * amp;
          chestTwistY = lightSway * 0.05 * amp;
          chestLeanX = 0.035 + beatPulse * 0.03 * amp;
        } else if ((isDropMode || isRock) && !hostingRider) {
          const jumpWave = Math.sin(p);
          // Only hype & high-excitement groovers actually leave the ground; chill crew bounces in place
          const canJump =
            bot.energyTier === 'hype' ||
            (bot.energyTier === 'groove' && bot.excitement > 0.74 && bot.danceStyle % 2 === 0);
          const jumpPower = canJump
            ? isDropMode
              ? (bot.energyTier === 'hype' ? 0.22 : 0.12) + frame.dropPulse * 0.14
              : 0.1 + localEnergy * 0.08
            : 0;
          if (jumpPower > 0 && jumpWave > 0.15) {
            jumpAir = (jumpWave - 0.15) * jumpPower;
            kneeFlex = 0.16;
          } else {
            jumpAir = 0;
            const bounceDepth = bot.energyTier === 'chill' ? 0.22 : 0.52;
            kneeFlex = 0.2 + Math.abs(Math.min(0, jumpWave)) * bounceDepth * bot.energyBias;
          }
          const bodyMul = bot.energyTier === 'chill' ? 0.45 : bot.energyTier === 'groove' ? 0.85 : 1.1;
          hipShiftX = Math.sin(halfP) * 0.06 * bodyMul;
          hipTwistY = Math.sin(halfP) * 0.18 * bodyMul;
          chestTwistY = -hipTwistY * 0.8;
          chestLeanX = (isRock ? 0.18 + beatPulse * 0.18 : 0.08 + beatPulse * 0.12) * bodyMul;
          chestRollZ = Math.sin(halfP) * 0.08 * bodyMul;
        } else if (hostingRider) {
          kneeFlex = 0.16 + beatPulse * 0.12;
          hipShiftX = Math.sin(halfP) * 0.03;
          chestLeanX = 0.05;
        } else if (isBuildup) {
          const bInt = frame.buildupIntensity;
          const bScale = bot.energyTier === 'chill' ? 0.4 : bot.energyTier === 'hype' ? 1.15 : 0.85;
          kneeFlex = 0.18 + (0.5 + 0.5 * Math.cos(p * 4)) * (0.18 + bInt * 0.2) * bScale;
          hipShiftX = Math.sin(p) * 0.04 * bScale;
          chestLeanX = 0.08 + bInt * 0.1 * bScale;
          chestTwistY = Math.sin(p * 2) * 0.1 * bScale;
        } else {
          const style = bot.danceStyle;
          const tierScale =
            bot.energyTier === 'chill' ? 0.42 : bot.energyTier === 'observer' ? 0.55 : bot.energyTier === 'groove' ? 0.92 : 1.18;
          const grooveDepth = (0.16 + vibeDrive * 0.34) * tierScale;
          kneeFlex = 0.12 + beatPulse * grooveDepth;

          if (style === 0) {
            const step = Math.sin(halfP);
            hipShiftX = step * (0.05 + vibeDrive * 0.055) * tierScale;
            hipTiltZ = step * 0.07 * tierScale;
            hipTwistY = step * 0.15 * tierScale;
            chestTwistY = -step * 0.2 * tierScale;
            chestRollZ = -step * 0.09 * tierScale;
            chestLeanX = 0.05 + beatPulse * 0.09 * tierScale;
          } else if (style === 1) {
            const tw = Math.sin(halfP);
            hipShiftX = tw * 0.04 * tierScale;
            hipTwistY = tw * 0.22 * tierScale;
            chestTwistY = -tw * 0.25 * tierScale;
            chestLeanX = 0.05 + beatPulse * 0.12 * tierScale;
            chestRollZ = Math.cos(halfP) * 0.06 * tierScale;
          } else if (style === 2) {
            const shuf = Math.sin(halfP);
            hipShiftX = shuf * 0.065 * tierScale;
            hipTwistY = shuf * 0.18 * tierScale;
            chestTwistY = -shuf * 0.16 * tierScale;
            chestLeanX = 0.08 + beatPulse * 0.08 * tierScale;
          } else if (style === 3) {
            const roll = Math.sin(halfP);
            hipShiftX = roll * 0.045 * tierScale;
            hipTiltZ = -roll * 0.055 * tierScale;
            chestRollZ = roll * 0.13 * tierScale;
            chestTwistY = roll * 0.14 * tierScale;
            chestLeanX = 0.05 + Math.cos(p * 2) * 0.07 * tierScale;
          } else if (style === 4) {
            // Laid-back pocket sway
            const cool = Math.sin(halfP * 0.8);
            hipShiftX = cool * 0.035 * tierScale;
            chestRollZ = -cool * 0.05 * tierScale;
            chestTwistY = cool * 0.09 * tierScale;
            chestLeanX = 0.03 + beatPulse * 0.05 * tierScale;
          } else {
            // Snare-clap / upbeat bounce
            hipShiftX = Math.sin(halfP) * 0.04 * tierScale;
            chestLeanX = 0.06 + beatPulse * 0.1 * tierScale;
            chestTwistY = Math.sin(p) * 0.1 * tierScale;
          }
        }
        if (cheering && !hostingRider) {
          jumpAir = Math.max(jumpAir, Math.sin(Math.min(1, (1.3 - bot.cheerTimer) * 2.2) * Math.PI) * 0.11);
        }
      } else {
        // Idle: breathing + weight shift + glancing around
        const idle = Math.sin(elapsed * 1.1 + bot.phaseOffset);
        kneeFlex = 0.14 + Math.abs(idle) * 0.06;
        hipShiftX = idle * 0.03;
        chestRollZ = -idle * 0.03;
        chestLeanX = 0.03 + Math.sin(elapsed * 1.6 + bot.phaseOffset) * 0.012;
      }

      if (!isWalking) {
        const thighFwd = kneeFlex * 0.56;
        const hipDrop = HIP_HEIGHT * (1 - Math.cos(thighFwd));
        const shuffling =
          frame.active && !isLightSong && !isSoothing && !isChatting && !hostingRider && bot.danceStyle === 2;
        const altLiftL = shuffling ? Math.max(0, Math.sin(halfP)) * 0.28 : 0;
        const altLiftR = shuffling ? Math.max(0, -Math.sin(halfP)) * 0.28 : 0;

        bot.leftThigh.rotation.x = -(thighFwd + altLiftL);
        bot.leftShin.rotation.x = (thighFwd + altLiftL) * 2.0;
        bot.rightThigh.rotation.x = -(thighFwd + altLiftR);
        bot.rightShin.rotation.x = (thighFwd + altLiftR) * 2.0;

        bot.leftThigh.rotation.z = -hipTiltZ * 0.5;
        bot.rightThigh.rotation.z = -hipTiltZ * 0.5;

        bot.hips.position.set(hipShiftX, HIP_HEIGHT - hipDrop + jumpAir, 0);
        bot.hips.rotation.set(0, hipTwistY, hipTiltZ);

        bot.chest.rotation.set(chestLeanX, chestTwistY, chestRollZ);

        // Head: beat nod + natural gaze wander when less engaged
        const gaze = Math.sin(elapsed * 0.31 + bot.phaseOffset * 2) * 0.24 * (1 - Math.min(1, bot.excitement));
        bot.head.rotation.x = isFilming
          ? 0.12
          : isChatting
            ? Math.sin(elapsed * 2.4 + bot.phaseOffset) * 0.06
            : isSoothing
              ? Math.sin(elapsed * 1.35 + bot.phaseOffset) * 0.07
              : isRock
                ? Math.sin(p * 2) * (0.34 + localEnergy * 0.25)
                : isLightSong
                  ? beatPulse * (0.05 + localEnergy * 0.06) - 0.015
                  : frame.active
                    ? beatPulse * (0.14 + localEnergy * 0.18) - 0.04
                    : Math.sin(elapsed * 1.2 + bot.phaseOffset) * 0.03;
        bot.head.rotation.y = isChatting
          ? chatYaw * 0.55
          : -chestTwistY * 0.45 + Math.sin(halfP * 0.5) * 0.1 + gaze;
      }

      // --- Arm & elbow choreography ---
      let lShX = -0.14;
      let rShX = -0.14;
      let lShZ = 0.16;
      let rShZ = -0.16;
      let lElbX = -0.55;
      let rElbX = -0.55;

      if (isWalking) {
        const wSwing = Math.sin(elapsed * 7.5 + bot.phaseOffset) * 0.4;
        lShX = -wSwing;
        rShX = wSwing;
        lElbX = -0.45;
        rElbX = -0.45;
      } else if (isAuditorium) {
        const lp = frame.laughPulse ?? 0;
        const applaud = lp > 0.48 || (frame.active && (frame.dropPulse > 0.2 || frame.energy > 0.44 || cheering));
        if (applaud) {
          const clap = Math.abs(Math.sin(elapsed * 10.5 + bot.phaseOffset)) * 0.26;
          lShX = -0.82;
          rShX = -0.82;
          lShZ = -0.2 + clap;
          rShZ = 0.2 - clap;
          lElbX = -1.25;
          rElbX = -1.25;
        } else if (lp > 0.14) {
          // Chuckling belly/hand bounce
          const chuckle = Math.sin(elapsed * 11 + bot.phaseOffset) * 0.09;
          lShX = -0.35 + chuckle;
          rShX = -0.35 - chuckle;
          lShZ = 0.18;
          rShZ = -0.18;
          lElbX = -0.95;
          rElbX = -0.95;
        } else {
          lShX = -0.14;
          rShX = -0.14;
          lShZ = 0.14;
          rShZ = -0.14;
          lElbX = -0.68;
          rElbX = -0.68;
        }
      } else if (isSoothing) {
        const mel = frame.melodyLift * 0.32;
        lShX = bot.danceStyle === 3 ? -1.4 - mel : -0.22;
        lShZ = bot.danceStyle === 3 ? 0.22 + Math.sin(elapsed * 1.4 + bot.phaseOffset) * 0.18 : 0.16;
        lElbX = bot.cupMesh ? -1.2 : -0.55;
        rShX = -2.05 - mel;
        rShZ = -0.16 + Math.sin(elapsed * 1.45 + bot.phaseOffset * 0.25) * 0.38;
        rElbX = -0.35;
      } else if (hostingRider) {
        // Holding the rider's shins in front of the chest
        lShX = -0.75;
        rShX = -0.75;
        lShZ = -0.1;
        rShZ = 0.1;
        lElbX = -1.35 + beatPulse * 0.1;
        rElbX = -1.35 + beatPulse * 0.1;
      } else if (isChatting) {
        // Drink at chest height + talking hand gestures
        const talk = Math.sin(elapsed * 3.1 + bot.phaseOffset) * Math.max(0, Math.sin(elapsed * 0.9 + bot.phaseOffset * 2));
        lShX = -0.4;
        lShZ = 0.12;
        lElbX = -1.55;
        rShX = -0.55 + talk * 0.35;
        rShZ = -0.2 + talk * 0.12;
        rElbX = -1.25 + talk * 0.3;
      } else if (isBuildup) {
        const bInt = frame.buildupIntensity;
        const speedMul = bInt > 0.65 ? 4 : 2;
        const clap = Math.abs(Math.sin(p * speedMul)) * (0.28 + bInt * 0.22);
        lShX = -0.9 - bInt * 1.15;
        rShX = -0.9 - bInt * 1.15;
        lShZ = -0.2 + clap;
        rShZ = 0.2 - clap;
        lElbX = -1.1 + bInt * 0.45;
        rElbX = -1.1 + bInt * 0.45;
      } else if (isRock) {
        if (bot.clusterId === 1) {
          const pump = Math.sin(p * 2) * 0.42;
          lShX = -2.15 + pump;
          rShX = -2.15 - pump;
          lElbX = -0.65;
          rElbX = -0.65;
        } else {
          lShX = -0.85 + Math.sin(p * 2) * 0.32;
          rShX = -1.35 + Math.cos(p * 2) * 0.45;
          lElbX = -1.18;
          rElbX = -0.95;
        }
      } else if (frame.active) {
        if (isLightSong) {
          // Light song: arms stay relaxed/low with gentle beat sway (no wild rave arms)
          const sway = Math.sin(halfP) * 0.1;
          lShX = -0.2 + sway * 0.6;
          rShX = -0.22 - sway * 0.6;
          lShZ = 0.14;
          rShZ = -0.14;
          lElbX = bot.cupMesh ? -1.35 + beatPulse * 0.06 : -0.62 + beatPulse * 0.1;
          rElbX = -0.62 + beatPulse * 0.1;
        } else if (isDropMode) {
          if (bot.energyTier === 'hype') {
            const pump = Math.sin(p * 2) * (0.38 + frame.dropPulse * 0.28);
            lShX = -2.35 + pump;
            rShX = -2.35 + (bot.danceStyle % 2 === 1 ? -pump : pump);
            lShZ = 0.24 + Math.sin(halfP) * 0.16;
            rShZ = -0.24 - Math.sin(halfP) * 0.16;
            lElbX = -0.45;
            rElbX = -0.45;
          } else if (bot.energyTier === 'groove') {
            const pump = Math.sin(p * 2) * 0.3;
            lShX = bot.cupMesh ? -0.95 + Math.sin(halfP) * 0.18 : -1.85 + pump;
            rShX = -2.15 - pump;
            lShZ = 0.2;
            rShZ = -0.2;
            lElbX = bot.cupMesh ? -1.2 : -0.65;
            rElbX = -0.5;
          } else {
            // Chill / observer crew cheers with a raised drink toast or steady clap/sway
            lShX = bot.cupMesh ? -0.82 : -0.55;
            rShX = -1.45 + Math.sin(p) * 0.2;
            lElbX = -1.25;
            rElbX = -0.75;
          }
        } else if (vibeDrive > 0.48) {
          const armPump = Math.sin(p * 2) * (bot.energyTier === 'hype' ? 0.36 : 0.22);
          if (bot.energyTier === 'chill') {
            // Chill tier keeps it cool even in medium grooves
            lShX = -0.3 + Math.sin(halfP) * 0.08;
            rShX = -0.32 - Math.sin(halfP) * 0.12;
            lElbX = bot.cupMesh ? -1.42 : -0.85;
            rElbX = -0.95 + beatPulse * 0.15;
          } else if (bot.danceStyle === 5 && (frame.beatCount === 2 || frame.beatCount === 4)) {
            // Clap on the 2 and 4 snare beat
            const clapClose = Math.max(0, Math.sin(frame.beatPhase * 2)) * 0.22;
            lShX = -0.78;
            rShX = -0.78;
            lShZ = -0.14 + clapClose;
            rShZ = 0.14 - clapClose;
            lElbX = -1.25;
            rElbX = -1.25;
          } else if ((bot.danceStyle === 0 || bot.danceStyle === 2) && bot.energyTier === 'hype') {
            lShX = -0.65 + Math.sin(halfP) * 0.28;
            lElbX = -1.35 + beatPulse * 0.25;
            rShX = -1.85 + armPump;
            rShZ = -0.22 + Math.cos(halfP) * 0.22;
            rElbX = -0.55;
          } else {
            lShX = -0.65 + Math.sin(p) * 0.24;
            rShX = -0.75 - Math.sin(p) * 0.26;
            lShZ = 0.2;
            rShZ = -0.2;
            lElbX = -1.35 + beatPulse * 0.28;
            rElbX = -1.35 + (1 - beatPulse) * 0.28;
          }
        } else {
          const swayArm = Math.sin(halfP) * 0.2;
          lShX = -0.35 + swayArm;
          rShX = -0.35 - swayArm;
          lShZ = 0.16 + Math.cos(halfP) * 0.06;
          rShZ = -0.16 + Math.cos(halfP) * 0.06;
          lElbX = bot.cupMesh ? -1.38 + beatPulse * 0.12 : -1.05 + beatPulse * 0.22;
          rElbX = -1.05 + beatPulse * 0.22;
        }
        if (cheering && !isDropMode) {
          rShX = -2.65;
          rShZ = -0.12;
          rElbX = -0.25;
        }
      }

      // Filmers hold the phone up at eye level, framing the stage
      if (isFilming) {
        rShX = -1.62 + Math.sin(elapsed * 0.7 + bot.phaseOffset) * 0.05;
        rShZ = 0.12;
        rElbX = -0.62;
      }
      // Totem holders keep their sign high and sway it with the groove
      if (bot.totem && !isWalking) {
        rShX = -2.95 + Math.sin(halfP) * 0.12;
        rShZ = -0.05 + Math.sin(elapsed * 1.1 + bot.phaseOffset) * 0.12;
        rElbX = -0.12;
      }
      // Drink-holders keep drink level and take natural occasional sips during chill / light moments
      if (bot.cupMesh) {
        const sipGate = !isWalking && !isDropMode && !isBuildup && !hostingRider && !isAuditorium
          ? Math.max(0, Math.sin(elapsed * 0.42 + bot.sipPhase) - 0.86) / 0.14
          : 0;
        if (sipGate > 0) {
          lShX = lShX + (-0.65 - lShX) * sipGate;
          lShZ = lShZ + (-0.18 - lShZ) * sipGate;
          lElbX = lElbX + (-1.95 - lElbX) * sipGate;
        } else if (!isDropMode && !isSoothing && !hostingRider && !isAuditorium && lShX < -0.95) {
          // Avoid flinging a held drink upside down during moderate dancing
          lShX = -0.65;
          lElbX = -1.38;
        }
        bot.cupMesh.rotation.x = -(bot.leftArm.rotation.x + bot.leftForearm.rotation.x + chestLeanX);
      }
      if (bot.totem) {
        bot.totem.visible = !isWalking && this.activeVenue !== 'lounge' && !isAuditorium;
      }

      bot.leftArm.rotation.x += (lShX - bot.leftArm.rotation.x) * armBlend;
      bot.rightArm.rotation.x += (rShX - bot.rightArm.rotation.x) * armBlend;
      bot.leftArm.rotation.z += (lShZ - bot.leftArm.rotation.z) * armBlend;
      bot.rightArm.rotation.z += (rShZ - bot.rightArm.rotation.z) * armBlend;
      bot.leftForearm.rotation.x += (lElbX - bot.leftForearm.rotation.x) * armBlend;
      bot.rightForearm.rotation.x += (rElbX - bot.rightForearm.rotation.x) * armBlend;

      const showPhone = !isAuditorium && !bot.totem && (isSoothing || isFilming || (isDropMode && i % 4 === 0));
      bot.phoneGroup.visible = showPhone;
      bot.flashGroup.visible = showPhone && !isFilming;
      if (bot.glowstickMesh) {
        bot.glowstickMesh.visible = !isAuditorium && !showPhone;
      }
      if (bot.glowSlot) {
        const targetColor = i % 2 === 0 ? themePrimary : themeSecondary;
        this.tmpColor.copy(bot.baseGlowColor).lerp(targetColor, 0.55);
        bot.glowSlot.pool.mesh!.setColorAt(bot.glowSlot.index, this.tmpColor);
      }
    }

    this.updateRiders(frame, elapsed, armBlend);
    this.writeInstances();
    this.pools.forEach((p) => {
      if (p.kind === 'glow' && p.mesh!.instanceColor) p.mesh!.instanceColor.needsUpdate = true;
    });

    // Far crowd fills in alongside the foreground crowd
    const capRatio = (this.maxCapacity - 25) / (this.maxBots - 25);
    const growRatio = this.dynamicGrowth
      ? Math.max(0, Math.min(1, (this.currentCrowdFloat - 25) / Math.max(1, this.maxCapacity - 25)))
      : 1;
    const fill = (0.12 + 0.88 * capRatio) * (0.2 + 0.8 * growRatio);
    this.backdrop.update(frame, elapsed, dt, fill, this.autoSoothingBlend, themePrimary, themeSecondary);
  }

  private updateRiders(frame: AudioFrame, elapsed: number, armBlend: number): void {
    for (const { rider, host } of this.riders) {
      const visible = host.root.visible && host.spawnProgress >= 0.99;
      rider.root.visible = visible;
      if (!visible) continue;

      // Seated on the shoulders: thighs forward & splayed, shins hanging down the host's chest
      rider.hips.position.set(0, HIP_HEIGHT, 0);
      rider.hips.rotation.set(-0.08, 0, 0);
      rider.leftThigh.rotation.set(-1.42, 0, -0.55);
      rider.rightThigh.rotation.set(-1.42, 0, 0.55);
      rider.leftShin.rotation.set(1.5, 0, 0);
      rider.rightShin.rotation.set(1.5, 0, 0);

      const p = frame.beatPhase + rider.phaseOffset * 0.1;
      const soothing = this.autoSoothingBlend > 0.5;
      const sway = Math.sin(frame.beatPhase * 0.5 + rider.phaseOffset);
      rider.chest.rotation.set(0.04, sway * 0.12, sway * 0.1);
      rider.head.rotation.set(frame.active ? (0.5 + 0.5 * Math.cos(p * 2)) * 0.15 : 0, -sway * 0.1, 0);

      let lShX = -0.5;
      let rShX = -0.5;
      let lShZ = 0.4;
      let rShZ = -0.4;
      let lElbX = -1.3;
      let rElbX = -1.3;
      if (frame.active && soothing) {
        lShX = -0.5;
        rShX = -2.3;
        rShZ = -0.1 + Math.sin(elapsed * 1.4) * 0.35;
        rElbX = -0.3;
      } else if (frame.active) {
        const pump = Math.sin(p * 2) * (0.25 + frame.dropPulse * 0.3);
        lShX = -2.5 + pump;
        rShX = -2.5 - pump;
        lShZ = 0.35 + sway * 0.2;
        rShZ = -0.35 + sway * 0.2;
        lElbX = -0.3;
        rElbX = -0.3;
      }
      rider.leftArm.rotation.x += (lShX - rider.leftArm.rotation.x) * armBlend;
      rider.rightArm.rotation.x += (rShX - rider.rightArm.rotation.x) * armBlend;
      rider.leftArm.rotation.z += (lShZ - rider.leftArm.rotation.z) * armBlend;
      rider.rightArm.rotation.z += (rShZ - rider.rightArm.rotation.z) * armBlend;
      rider.leftForearm.rotation.x += (lElbX - rider.leftForearm.rotation.x) * armBlend;
      rider.rightForearm.rotation.x += (rElbX - rider.rightForearm.rotation.x) * armBlend;

      const phone = frame.active && soothing;
      rider.phoneGroup.visible = phone;
      rider.flashGroup.visible = phone;
      if (rider.glowstickMesh) rider.glowstickMesh.visible = !phone;
    }
  }
}
