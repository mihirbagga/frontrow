import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AudioFrame, VenueId } from '../types/wiber';

/**
 * CrowdBackdrop — a dense, GPU-instanced "far crowd" that fills the venue behind
 * (or around) the fully articulated foreground audience. Thousands of draw calls
 * collapse into six, so the dancefloor finally reads as a packed festival field.
 */

interface BackPerson {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  phase: number;
  rowDelay: number;
  bias: number;
  armThreshold: number;
  armStyle: number; // 0 = both hands up, 1 = one fist, 2 = clap overhead, 3 = keeps hands low
  halfTime: boolean;
  phone: boolean;
  glow: boolean;
  dist: number;
  leftArm: number;
  rightArm: number;
}

const MAX_BACK = 1400;
const SHOULDER_Y = 1.34;
const HEAD_Y = 1.53;

const CLOTHES = [
  '#111114', '#17171c', '#1f2937', '#26262b', '#334155', '#3f3f46', '#e5e7eb', '#f8fafc',
  '#1e3a8a', '#273c6b', '#3b4f7a', '#57534e', '#7f1d1d', '#365314', '#78350f',
  '#ec4899', '#f43f5e', '#8b5cf6', '#22d3ee', '#facc15', '#10b981', '#fb923c',
];
const SKIN = ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a1e'];
const HAIR = ['#0b0a09', '#1e1b18', '#3b2a1e', '#6b4423', '#a16207', '#d6b37a', '#7c2d12'];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function makeGlowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.25)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CrowdBackdrop {
  public readonly root = new THREE.Group();

  private activeVenue: VenueId = 'dayafterland';
  private people: BackPerson[] = [];
  private bodyMesh: THREE.InstancedMesh;
  private headMesh: THREE.InstancedMesh;
  private hairMesh: THREE.InstancedMesh;
  private leftArmMesh: THREE.InstancedMesh;
  private rightArmMesh: THREE.InstancedMesh;
  private phonePoints: THREE.Points;
  private glowPoints: THREE.Points;
  private phonePos: Float32Array;
  private glowPos: Float32Array;
  private glowCol: Float32Array;
  private phoneMat: THREE.PointsMaterial;
  private glowMat: THREE.PointsMaterial;

  // scratch objects (no per-frame allocations)
  private mBase = new THREE.Matrix4();
  private mLocal = new THREE.Matrix4();
  private mOut = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YZX');
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private v = new THREE.Vector3();
  private cA = new THREE.Color();
  private cB = new THREE.Color();

  constructor() {
    // Body = legs + hips + torso merged into one silhouette
    const legL = new THREE.CapsuleGeometry(0.075, 0.62, 3, 6);
    legL.translate(-0.09, 0.39, 0);
    const legR = new THREE.CapsuleGeometry(0.075, 0.62, 3, 6);
    legR.translate(0.09, 0.39, 0);
    const torso = new THREE.CapsuleGeometry(0.18, 0.36, 4, 8);
    torso.scale(1, 1, 0.68);
    torso.translate(0, 1.07, 0);
    const neck = new THREE.CylinderGeometry(0.05, 0.055, 0.12, 6);
    neck.translate(0, 1.4, 0);
    [legL, legR, torso, neck].forEach((g) => g.deleteAttribute('uv'));
    const bodyGeo = mergeGeometries([legL, legR, torso, neck])!;

    const headGeo = new THREE.SphereGeometry(0.115, 10, 8);
    headGeo.scale(0.92, 1.06, 0.98);
    const hairGeo = new THREE.SphereGeometry(0.124, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
    hairGeo.rotateX(-0.25);
    hairGeo.translate(0, 0.012, -0.01);

    const armGeo = new THREE.CapsuleGeometry(0.045, 0.46, 3, 6);
    armGeo.translate(0, -0.27, 0);

    const clothMat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.02 });
    const skinMat = new THREE.MeshStandardMaterial({ roughness: 0.62 });
    const hairMat = new THREE.MeshStandardMaterial({ roughness: 0.75 });

    this.bodyMesh = new THREE.InstancedMesh(bodyGeo, clothMat, MAX_BACK);
    this.headMesh = new THREE.InstancedMesh(headGeo, skinMat, MAX_BACK);
    this.hairMesh = new THREE.InstancedMesh(hairGeo, hairMat, MAX_BACK);
    this.leftArmMesh = new THREE.InstancedMesh(armGeo, clothMat, MAX_BACK);
    this.rightArmMesh = new THREE.InstancedMesh(armGeo, clothMat, MAX_BACK);

    [this.bodyMesh, this.headMesh, this.hairMesh, this.leftArmMesh, this.rightArmMesh].forEach((m) => {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      this.root.add(m);
    });

    // Phone flashlights + glowsticks as additive sprites
    const glowTex = makeGlowTexture();
    this.phonePos = new Float32Array(MAX_BACK * 3);
    this.glowPos = new Float32Array(MAX_BACK * 3);
    this.glowCol = new Float32Array(MAX_BACK * 3);

    const phoneGeo = new THREE.BufferGeometry();
    phoneGeo.setAttribute('position', new THREE.BufferAttribute(this.phonePos, 3).setUsage(THREE.DynamicDrawUsage));
    this.phoneMat = new THREE.PointsMaterial({
      color: '#fff7d6',
      size: 0.32,
      map: glowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.phonePoints = new THREE.Points(phoneGeo, this.phoneMat);
    this.phonePoints.frustumCulled = false;
    this.root.add(this.phonePoints);

    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute('position', new THREE.BufferAttribute(this.glowPos, 3).setUsage(THREE.DynamicDrawUsage));
    glowGeo.setAttribute('color', new THREE.BufferAttribute(this.glowCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.glowMat = new THREE.PointsMaterial({
      size: 0.26,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.glowPoints = new THREE.Points(glowGeo, this.glowMat);
    this.glowPoints.frustumCulled = false;
    this.root.add(this.glowPoints);

    this.setVenue('dayafterland');
  }

  public setVenue(venue: VenueId): void {
    this.activeVenue = venue;
    const spots: Array<{ x: number; y: number; z: number; yaw: number }> = [];
    const jitter = () => (Math.random() - 0.5) * 0.3;

    const frontField = (zStart: number, zEnd: number, halfW0: number, spread: number) => {
      for (let z = zStart; z < zEnd; z += 0.56) {
        const halfW = halfW0 + (z - zStart) * spread;
        for (let x = -halfW; x <= halfW; x += 0.56) {
          const px = x + jitter();
          const pz = z + jitter() + Math.pow(Math.abs(px) / 10, 2) * 0.8;
          spots.push({ x: px, y: 0, z: pz, yaw: Math.atan2(-px, 0.8 - pz) + (Math.random() - 0.5) * 0.35 });
        }
      }
    };

    if (venue === 'dayafterland' || venue === 'club') {
      frontField(11.3, 26, 7.6, 0.62);
    } else if (venue === 'sundowner') {
      frontField(11.3, 20.5, 7.4, 0.45);
    } else if (venue === 'beach') {
      const palms = [
        [-6.8, 1.5], [6.8, 1.5], [-8.4, 6.2], [8.4, 6.2], [-5.6, 10.6], [5.6, 10.6],
      ];
      for (let side = -1; side <= 1; side += 2) {
        for (let z = 1.8; z < 10.2; z += 0.56) {
          for (let ax = 6.9; ax < 13.5; ax += 0.56) {
            const px = side * ax + jitter();
            const pz = z + jitter();
            if (palms.some(([tx, tz]) => Math.hypot(px - tx, pz - tz) < 0.8)) continue;
            spots.push({ x: px, y: 0, z: pz, yaw: Math.atan2(-px, 0.8 - pz) + (Math.random() - 0.5) * 0.35 });
          }
        }
      }
    } else if (venue === 'boiler360') {
      for (let r = 8.3; r < 13.2; r += 0.56) {
        const circ = Math.PI * 2 * r;
        const n = Math.floor(circ / 0.56);
        const offset = Math.random() * Math.PI * 2;
        for (let k = 0; k < n; k++) {
          const a = offset + (k / n) * Math.PI * 2;
          const px = Math.cos(a) * (r + jitter());
          const pz = 0.1 + Math.sin(a) * (r + jitter());
          spots.push({ x: px, y: 0, z: pz, yaw: Math.atan2(-px, 0.2 - pz) + (Math.random() - 0.5) * 0.35 });
        }
      }
    } else if (venue === 'auditorium') {
      for (let r = 0; r < 10; r++) {
        const pz = 11.35 + r * 1.15;
        const py = 0.22 + r * 0.22;
        for (let x = -11.2; x <= 11.2; x += 0.72) {
          if (Math.abs(x) < 1.05) continue;
          if (Math.random() < 0.08) continue;
          spots.push({
            x,
            y: py,
            z: pz,
            yaw: Math.atan2(-x, 0.4 - pz) + (Math.random() - 0.5) * 0.12,
          });
        }
      }
    }
    // lounge: intimate room, no far crowd

    // Nearest first, so trimming the count removes the farthest fans first
    spots.forEach((s) => ((s as { d?: number }).d = Math.hypot(s.x, s.z - 1)));
    spots.sort((a, b) => (a as { d?: number }).d! - (b as { d?: number }).d!);
    const list = spots.slice(0, MAX_BACK);

    const isAudi = venue === 'auditorium';
    this.people = list.map((s) => {
      const r = Math.random();
      return {
        x: s.x,
        y: s.y,
        z: s.z,
        yaw: s.yaw,
        scale: 0.86 + Math.random() * 0.26,
        phase: Math.random() * Math.PI * 2,
        rowDelay: Math.min(1.4, (s as { d?: number }).d! * 0.045),
        bias: 0.7 + Math.random() * 0.6,
        armThreshold: 0.3 + Math.random() * 0.6,
        armStyle: r < 0.42 ? 0 : r < 0.72 ? 1 : r < 0.85 ? 2 : 3,
        halfTime: Math.random() < 0.25,
        phone: isAudi ? false : Math.random() < 0.38,
        glow: isAudi ? false : Math.random() < 0.3,
        dist: (s as { d?: number }).d!,
        leftArm: 0.1,
        rightArm: 0.1,
      };
    });

    // Colors (static per instance)
    for (let i = 0; i < this.people.length; i++) {
      const depthShade = (isAudi ? 0.58 : 0.95) - Math.min(0.35, this.people[i].dist * 0.012);
      this.cA.set(pick(CLOTHES)).multiplyScalar(depthShade);
      this.bodyMesh.setColorAt(i, this.cA);
      this.leftArmMesh.setColorAt(i, this.cA);
      this.rightArmMesh.setColorAt(i, this.cA);
      this.cB.set(pick(SKIN)).multiplyScalar(depthShade);
      this.headMesh.setColorAt(i, this.cB);
      this.cB.set(pick(HAIR));
      this.hairMesh.setColorAt(i, this.cB);
    }
    [this.bodyMesh, this.headMesh, this.hairMesh, this.leftArmMesh, this.rightArmMesh].forEach((m) => {
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
  }

  /**
   * @param fill 0..1 share of the far crowd that has shown up (follows hype growth)
   * @param soothing 0..1 phone-light ballad blend
   */
  public update(
    frame: AudioFrame,
    elapsed: number,
    dt: number,
    fill: number,
    soothing: number,
    themePrimary: THREE.Color,
    themeSecondary: THREE.Color,
  ): void {
    const count = Math.floor(this.people.length * Math.max(0, Math.min(1, fill)));
    const hype = frame.hype / 100;
    const active = frame.active;
    const blend = 1 - Math.exp(-dt * 10);

    for (let i = 0; i < count; i++) {
      const c = this.people[i];
      const p = frame.beatPhase - c.rowDelay + c.phase * 0.12;
      const bob = 0.5 + 0.5 * Math.cos(c.halfTime ? p : p * 2);
      const half = frame.beatPhase * 0.5 + c.phase;

      let y = 0;
      let roll = 0;
      let nod = 0;
      let targetL = 0.12 + Math.sin(elapsed * 0.9 + c.phase) * 0.04;
      let targetR = 0.12 + Math.cos(elapsed * 0.8 + c.phase) * 0.04;

      if (!active) {
        roll = Math.sin(elapsed * 0.9 + c.phase) * 0.025;
      } else if (this.activeVenue === 'auditorium') {
        // Theater auditorium audience: calm attentive nods, or chuckle + applaud on laughPulse
        const lp = frame.laughPulse ?? 0;
        const laughing = lp > 0.14 || frame.dropPulse > 0.2 || frame.energy > 0.45 || hype > 0.65;
        roll = laughing
          ? Math.sin(elapsed * 10 + c.phase) * (0.045 + lp * 0.04)
          : Math.sin(elapsed * 0.9 + c.phase) * 0.02;
        if (laughing) {
          const clap = Math.abs(Math.sin(elapsed * 11 + c.phase));
          nod = Math.sin(elapsed * 12 + c.phase) * (0.12 + lp * 0.12);
          if (lp > 0.52 || frame.dropPulse > 0.2 || hype > 0.65) {
            targetL = 1.05 + clap * 0.35;
            targetR = 1.05 + clap * 0.35;
          } else {
            targetL = 0.35 + clap * 0.14;
            targetR = 0.35 + clap * 0.14;
          }
        } else {
          nod = Math.sin(elapsed * 1.4 + c.phase) * 0.04;
          targetL = 0.12;
          targetR = 0.12;
        }
      } else if (soothing > 0.5) {
        roll = Math.sin(elapsed * 1.2 + c.phase * 0.2) * 0.08;
        if (c.phone) targetR = 2.55 + Math.sin(elapsed * 1.3 + c.phase * 0.3) * 0.25;
        if (c.armStyle === 0) targetL = 2.4 + Math.sin(elapsed * 1.3 + c.phase * 0.3) * 0.3;
      } else {
        const exc = Math.min(1.2, hype * c.bias + frame.dropPulse * 0.6);
        const drop = frame.mood === 'drop' || frame.dropPulse > 0.25;
        y = -bob * (0.035 + frame.energy * 0.05);
        if (drop && exc > 0.5) {
          y = Math.max(0, Math.sin(p)) * (0.12 + frame.dropPulse * 0.14) - (1 - bob) * 0.03;
        }
        roll = Math.sin(half) * (0.04 + exc * 0.05);
        nod = bob * 0.18 * exc;

        if (frame.mood === 'buildup') {
          const clap = Math.abs(Math.sin(p * (frame.buildupIntensity > 0.65 ? 4 : 2)));
          const up = 1.6 + frame.buildupIntensity * 1.1;
          targetL = up + clap * 0.35;
          targetR = up + clap * 0.35;
        } else if (exc > c.armThreshold && c.armStyle !== 3) {
          const pump = Math.sin(p * 2) * 0.28;
          if (c.armStyle === 0) {
            targetL = 2.55 + pump;
            targetR = 2.55 - pump;
          } else if (c.armStyle === 1) {
            targetR = 2.7 + pump;
            targetL = 0.35 + bob * 0.2;
          } else {
            const clap = Math.abs(Math.sin(p * 2));
            targetL = 2.75 + clap * 0.25;
            targetR = 2.75 + clap * 0.25;
          }
        } else {
          targetL = 0.3 + bob * 0.25;
          targetR = 0.3 + (1 - bob) * 0.25;
        }
      }

      c.leftArm += (targetL - c.leftArm) * blend;
      c.rightArm += (targetR - c.rightArm) * blend;

      // Base transform
      this.e.set(0, c.yaw, roll);
      this.q.setFromEuler(this.e);
      this.p.set(c.x, c.y + y, c.z);
      this.s.setScalar(c.scale);
      this.mBase.compose(this.p, this.q, this.s);
      this.bodyMesh.setMatrixAt(i, this.mBase);

      // Head + hair
      this.mLocal.makeRotationX(nod);
      this.mLocal.setPosition(0, HEAD_Y, 0);
      this.mOut.multiplyMatrices(this.mBase, this.mLocal);
      this.headMesh.setMatrixAt(i, this.mOut);
      this.hairMesh.setMatrixAt(i, this.mOut);

      // Arms (rotate about Z from the shoulder; left arm swings out toward -X)
      this.mLocal.makeRotationZ(-c.leftArm);
      this.mLocal.setPosition(-0.22, SHOULDER_Y, 0);
      this.mOut.multiplyMatrices(this.mBase, this.mLocal);
      this.leftArmMesh.setMatrixAt(i, this.mOut);
      if (c.glow) {
        this.v.set(0, -0.56, 0).applyMatrix4(this.mOut);
        this.glowPos[i * 3] = this.v.x;
        this.glowPos[i * 3 + 1] = this.v.y;
        this.glowPos[i * 3 + 2] = this.v.z;
        const col = i % 2 === 0 ? themePrimary : themeSecondary;
        this.glowCol[i * 3] = col.r;
        this.glowCol[i * 3 + 1] = col.g;
        this.glowCol[i * 3 + 2] = col.b;
      } else {
        this.glowPos[i * 3 + 1] = -50;
      }

      this.mLocal.makeRotationZ(c.rightArm);
      this.mLocal.setPosition(0.22, SHOULDER_Y, 0);
      this.mOut.multiplyMatrices(this.mBase, this.mLocal);
      this.rightArmMesh.setMatrixAt(i, this.mOut);
      if (c.phone && c.rightArm > 1.6) {
        this.v.set(0, -0.58, 0.04).applyMatrix4(this.mOut);
        this.phonePos[i * 3] = this.v.x;
        this.phonePos[i * 3 + 1] = this.v.y;
        this.phonePos[i * 3 + 2] = this.v.z;
      } else {
        this.phonePos[i * 3 + 1] = -50;
      }
    }

    // Hide unused light sprites
    for (let i = count; i < this.people.length; i++) {
      this.phonePos[i * 3 + 1] = -50;
      this.glowPos[i * 3 + 1] = -50;
    }

    [this.bodyMesh, this.headMesh, this.hairMesh, this.leftArmMesh, this.rightArmMesh].forEach((m) => {
      m.count = count;
      m.instanceMatrix.needsUpdate = true;
    });

    (this.phonePoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.glowPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.glowPoints.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    this.phonePoints.geometry.setDrawRange(0, count);
    this.glowPoints.geometry.setDrawRange(0, count);

    const twinkle = 0.85 + Math.sin(elapsed * 6) * 0.08;
    this.phoneMat.opacity = active ? soothing * 0.95 * twinkle : 0;
    const glowTarget = active
      ? Math.min(1, 0.2 + hype * 0.55 + frame.dropPulse * 0.5 + frame.beatImpulse * 0.25) * (1 - soothing * 0.7)
      : 0;
    this.glowMat.opacity += (glowTarget - this.glowMat.opacity) * Math.min(1, dt * 8);
  }
}
