import * as THREE from 'three';
import type { AudioFrame } from '../types/wiber';

interface FlameNozzle {
  root: THREE.Group;
  outerFlame: THREE.Mesh;
  midFlame: THREE.Mesh;
  coreFlame: THREE.Mesh;
  outerMat: THREE.MeshBasicMaterial;
  midMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  phase: number;
  x: number;
}

const NOZZLE_XS = [-2.85, -1.75, -0.65, 0.65, 1.75, 2.85];
const CONFETTI_COLORS = [
  new THREE.Color('#00f0ff'),
  new THREE.Color('#ff2e93'),
  new THREE.Color('#fbbf24'),
  new THREE.Color('#34d399'),
  new THREE.Color('#a855f7'),
  new THREE.Color('#ffffff'),
];

export class PyroSystem {
  public readonly root = new THREE.Group();

  private nozzles: FlameNozzle[] = [];
  private fireLight!: THREE.PointLight;
  private fireLevel = 0;
  private fireStrength = 1;

  // Ember sparks
  private sparkCount = 150;
  private sparkPositions: Float32Array;
  private sparkVelocities: Float32Array;
  private sparkLife: Float32Array;
  private sparkGeo!: THREE.BufferGeometry;
  private sparkMat!: THREE.PointsMaterial;

  // Confetti burst
  private confettiCount = 180;
  private confettiPositions: Float32Array;
  private confettiVelocities: Float32Array;
  private confettiLife: Float32Array;
  private confettiGeo!: THREE.BufferGeometry;
  private confettiMat!: THREE.PointsMaterial;

  constructor(private scene: THREE.Scene) {
    this.sparkPositions = new Float32Array(this.sparkCount * 3);
    this.sparkVelocities = new Float32Array(this.sparkCount * 3);
    this.sparkLife = new Float32Array(this.sparkCount);

    this.confettiPositions = new Float32Array(this.confettiCount * 3);
    this.confettiVelocities = new Float32Array(this.confettiCount * 3);
    this.confettiLife = new Float32Array(this.confettiCount);

    this.buildNozzles();
    this.buildSparks();
    this.buildConfetti();
    this.scene.add(this.root);
  }

  private buildNozzles(): void {
    const housingMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.85,
      roughness: 0.25,
    });

    const outerGeo = new THREE.ConeGeometry(0.38, 2.6, 12, 1, true);
    outerGeo.translate(0, 1.3, 0);
    const midGeo = new THREE.ConeGeometry(0.25, 2.0, 12, 1, true);
    midGeo.translate(0, 1.0, 0);
    const coreGeo = new THREE.ConeGeometry(0.14, 1.35, 10, 1, true);
    coreGeo.translate(0, 0.67, 0);

    NOZZLE_XS.forEach((x, idx) => {
      const root = new THREE.Group();
      root.position.set(x, 0.86, 2.06);

      const box = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.14, 10), housingMat);
      root.add(box);

      const outerMat = new THREE.MeshBasicMaterial({
        color: '#ff3b00',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const midMat = new THREE.MeshBasicMaterial({
        color: '#ff8c00',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: '#fff6b3',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const outerFlame = new THREE.Mesh(outerGeo, outerMat);
      const midFlame = new THREE.Mesh(midGeo, midMat);
      const coreFlame = new THREE.Mesh(coreGeo, coreMat);
      root.add(outerFlame, midFlame, coreFlame);

      this.root.add(root);
      this.nozzles.push({
        root,
        outerFlame,
        midFlame,
        coreFlame,
        outerMat,
        midMat,
        coreMat,
        phase: idx * 1.17,
        x,
      });
    });

    this.fireLight = new THREE.PointLight('#ff6a00', 0, 22, 1.3);
    this.fireLight.position.set(0, 2.5, 2.4);
    this.root.add(this.fireLight);
  }

  private buildSparks(): void {
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    this.sparkMat = new THREE.PointsMaterial({
      color: '#ffbe3d',
      size: 0.09,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pts = new THREE.Points(this.sparkGeo, this.sparkMat);
    pts.frustumCulled = false;
    this.root.add(pts);
  }

  private buildConfetti(): void {
    const colors = new Float32Array(this.confettiCount * 3);
    for (let i = 0; i < this.confettiCount; i++) {
      const c = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    this.confettiGeo = new THREE.BufferGeometry();
    this.confettiGeo.setAttribute('position', new THREE.BufferAttribute(this.confettiPositions, 3));
    this.confettiGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.confettiMat = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const pts = new THREE.Points(this.confettiGeo, this.confettiMat);
    pts.frustumCulled = false;
    this.root.add(pts);
  }

  public triggerFire(strength = 1.0): void {
    this.fireLevel = 1.0;
    this.fireStrength = Math.max(0.55, Math.min(1.5, strength));

    // Launch glowing ember sparks upward from the 6 nozzles
    for (let i = 0; i < this.sparkCount; i++) {
      const nozzleX = NOZZLE_XS[i % NOZZLE_XS.length];
      this.sparkPositions[i * 3] = nozzleX + (Math.random() - 0.5) * 0.2;
      this.sparkPositions[i * 3 + 1] = 0.95 + Math.random() * 0.4;
      this.sparkPositions[i * 3 + 2] = 2.06 + (Math.random() - 0.5) * 0.2;

      this.sparkVelocities[i * 3] = (Math.random() - 0.5) * 2.4;
      this.sparkVelocities[i * 3 + 1] = (4.8 + Math.random() * 5.2) * this.fireStrength;
      this.sparkVelocities[i * 3 + 2] = (Math.random() - 0.3) * 2.2;
      this.sparkLife[i] = 0.7 + Math.random() * 0.8;
    }
    (this.sparkGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  public triggerConfetti(): void {
    for (let i = 0; i < this.confettiCount; i++) {
      const fromLeft = i % 2 === 0;
      this.confettiPositions[i * 3] = fromLeft ? -3.1 : 3.1;
      this.confettiPositions[i * 3 + 1] = 1.2;
      this.confettiPositions[i * 3 + 2] = 2.0;

      const spreadX = fromLeft ? 1.5 + Math.random() * 4.5 : -(1.5 + Math.random() * 4.5);
      this.confettiVelocities[i * 3] = spreadX;
      this.confettiVelocities[i * 3 + 1] = 5.5 + Math.random() * 4.5;
      this.confettiVelocities[i * 3 + 2] = 2.2 + Math.random() * 5.2;
      this.confettiLife[i] = 2.6 + Math.random() * 1.4;
    }
    (this.confettiGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  public update(frame: AudioFrame, elapsed: number, dt: number): void {
    // Auto-trigger pyrotechnic fire & confetti precisely on impactful drops!
    if (frame.isDrop) {
      this.triggerFire(0.9 + frame.energy * 0.5);
      this.triggerConfetti();
    } else if (
      frame.active &&
      frame.isBeat &&
      frame.beatCount === 1 &&
      frame.hype >= 85 &&
      frame.bass > 0.52 &&
      this.fireLevel < 0.15
    ) {
      // Short beat-synced fire punch during peak drop bars
      this.triggerFire(0.68 + frame.bass * 0.35);
    }

    // Animate 6 volumetric flame nozzles
    if (this.fireLevel > 0.01) {
      this.fireLevel = Math.max(0, this.fireLevel - dt * 0.92);
      const envelope = Math.sin(Math.min(1, this.fireLevel) * Math.PI * 0.9);
      const bassBoost = 1 + frame.bass * 0.35;

      this.nozzles.forEach((n) => {
        const flicker = 0.82 + Math.sin(elapsed * 34 + n.phase) * 0.18;
        const flickerW = 0.88 + Math.cos(elapsed * 27 + n.phase) * 0.14;
        const h = envelope * this.fireStrength * bassBoost * flicker;

        n.outerFlame.scale.set(flickerW, Math.max(0.05, h), flickerW);
        n.midFlame.scale.set(flickerW * 0.95, Math.max(0.05, h * 1.05), flickerW * 0.95);
        n.coreFlame.scale.set(flickerW * 0.9, Math.max(0.05, h * 1.08), flickerW * 0.9);

        n.outerMat.opacity = Math.min(0.85, envelope * 0.78);
        n.midMat.opacity = Math.min(0.92, envelope * 0.88);
        n.coreMat.opacity = Math.min(0.96, envelope * 0.92);
      });

      this.fireLight.intensity = envelope * (14 + Math.sin(elapsed * 38) * 3) * this.fireStrength;
    } else {
      this.nozzles.forEach((n) => {
        n.outerMat.opacity = 0;
        n.midMat.opacity = 0;
        n.coreMat.opacity = 0;
      });
      this.fireLight.intensity = 0;
    }

    // Update ember sparks
    let anySpark = false;
    for (let i = 0; i < this.sparkCount; i++) {
      if (this.sparkLife[i] <= 0) {
        this.sparkPositions[i * 3 + 1] = -10;
        continue;
      }
      anySpark = true;
      this.sparkLife[i] -= dt;
      this.sparkVelocities[i * 3 + 1] -= 7.8 * dt;
      this.sparkPositions[i * 3] += this.sparkVelocities[i * 3] * dt;
      this.sparkPositions[i * 3 + 1] += this.sparkVelocities[i * 3 + 1] * dt;
      this.sparkPositions[i * 3 + 2] += this.sparkVelocities[i * 3 + 2] * dt;
    }
    if (anySpark) {
      (this.sparkGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }

    // Update fluttering confetti
    let anyConfetti = false;
    for (let i = 0; i < this.confettiCount; i++) {
      if (this.confettiLife[i] <= 0) {
        this.confettiPositions[i * 3 + 1] = -10;
        continue;
      }
      anyConfetti = true;
      this.confettiLife[i] -= dt;
      // High air drag + gentle flutter
      this.confettiVelocities[i * 3] *= 1 - Math.min(0.9, dt * 1.8);
      this.confettiVelocities[i * 3 + 2] *= 1 - Math.min(0.9, dt * 1.8);
      this.confettiVelocities[i * 3 + 1] = Math.max(-1.6, this.confettiVelocities[i * 3 + 1] - 4.6 * dt);

      this.confettiPositions[i * 3] +=
        (this.confettiVelocities[i * 3] + Math.sin(elapsed * 4 + i) * 0.55) * dt;
      this.confettiPositions[i * 3 + 1] += this.confettiVelocities[i * 3 + 1] * dt;
      this.confettiPositions[i * 3 + 2] += this.confettiVelocities[i * 3 + 2] * dt;

      if (this.confettiPositions[i * 3 + 1] < 0.05) {
        this.confettiLife[i] = 0;
      }
    }
    if (anyConfetti) {
      (this.confettiGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}
