import * as THREE from 'three';
import {
  LIGHT_THEMES,
  type AudioFrame,
  type CameraPresetId,
  type LightThemeId,
  type MixerSnapshot,
  type PerformerPose,
  type StageSetupId,
} from '../types/wiber';

interface PovArmRig {
  sideSign: 1 | -1;
  shoulderOrigin: THREE.Vector3;
  sleevePivot: THREE.Group;
  handGroup: THREE.Group;
  currentWrist: THREE.Vector3;
  targetWrist: THREE.Vector3;
}

export class PerformerAvatar {
  public readonly root = new THREE.Group();

  private legsGroup = new THREE.Group();
  private upperBody = new THREE.Group();
  private torsoMesh!: THREE.Mesh;
  private torsoExtras = new THREE.Group();
  private wristBands: THREE.Mesh[] = [];
  private headGroup = new THREE.Group();
  private visorMesh!: THREE.Mesh;
  private facePhotoMesh!: THREE.Mesh;
  private facePhotoMat!: THREE.MeshStandardMaterial;
  private faceTexture: THREE.CanvasTexture | null = null;
  private djHeadphones = new THREE.Group();
  private guitarProp = new THREE.Group();
  private micProp = new THREE.Group();

  private leftShoulder = new THREE.Group();
  private leftForearm = new THREE.Group();
  private rightShoulder = new THREE.Group();
  private rightForearm = new THREE.Group();

  // Dedicated first-person continuous forearms + anatomical palms-down hands for Stage POV
  private povHandsGroup = new THREE.Group();
  private povLeftArm!: PovArmRig;
  private povRightArm!: PovArmRig;
  private povGuitarGroup = new THREE.Group();

  private accentMat!: THREE.MeshStandardMaterial;
  private wristMat!: THREE.MeshStandardMaterial;

  private activeSetup: StageSetupId = 'dj';
  private cameraPreset: CameraPresetId = 'performer';

  constructor(private scene: THREE.Scene) {
    this.buildAvatar();
    this.buildPovHands();
    this.buildPovGuitar();
    this.root.position.set(0, 0.85, 0.18);
    this.scene.add(this.root);
    this.scene.add(this.povHandsGroup);
    this.scene.add(this.povGuitarGroup);
  }

  private buildAvatar(): void {
    const suitMat = new THREE.MeshStandardMaterial({
      color: '#131620',
      roughness: 0.65,
      metalness: 0.12,
    });

    this.accentMat = new THREE.MeshStandardMaterial({
      color: '#00f0ff',
      emissive: '#00f0ff',
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });

    this.wristMat = new THREE.MeshStandardMaterial({
      color: '#ff2e93',
      emissive: '#ff2e93',
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });

    // Legs (y = 0 .. 0.78)
    const legGeo = new THREE.CylinderGeometry(0.08, 0.065, 0.78, 10);
    for (const lx of [-0.11, 0.11]) {
      const leg = new THREE.Mesh(legGeo, suitMat);
      leg.position.set(lx, 0.39, 0);
      this.legsGroup.add(leg);
    }
    this.root.add(this.legsGroup);

    // Upper body pivot at hips (y = 0.78)
    this.upperBody.position.set(0, 0.78, 0);
    this.root.add(this.upperBody);

    // Torso
    this.torsoMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.16, 0.62, 12),
      suitMat,
    );
    this.torsoMesh.position.y = 0.31;
    this.upperBody.add(this.torsoMesh);

    // Glowing jacket collar & chest trim (hidden in first-person POV)
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.022, 8, 20),
      this.accentMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.61;
    this.torsoExtras.add(collar);

    const chestLine = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.48, 0.04),
      this.accentMat,
    );
    chestLine.position.set(0, 0.32, 0.175);
    this.torsoExtras.add(chestLine);
    this.upperBody.add(this.torsoExtras);

    // Guitar prop (shown when setup === 'guitar')
    const guitarBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.26, 0.06),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.28, metalness: 0.4 }),
    );
    const guitarNeck = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.055, 0.04),
      new THREE.MeshStandardMaterial({ color: '#d6b48a', roughness: 0.4 }),
    );
    guitarNeck.position.set(0.38, 0.06, 0);
    this.guitarProp.add(guitarBody, guitarNeck);
    this.guitarProp.position.set(0, 0.2, 0.23);
    this.guitarProp.rotation.z = 0.34;
    this.guitarProp.visible = false;
    this.upperBody.add(this.guitarProp);

    // Head group
    this.headGroup.position.set(0, 0.76, 0);
    const headMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.155, 16, 16),
      new THREE.MeshStandardMaterial({ color: '#e0ac69', roughness: 0.5 }),
    );
    this.headGroup.add(headMesh);

    this.visorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.055, 0.09),
      this.accentMat,
    );
    this.visorMesh.position.set(0, 0.02, 0.13);
    this.headGroup.add(this.visorMesh);

    // Custom user portrait face disc (shown when user uploads or snaps a photo)
    this.facePhotoMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.42,
      metalness: 0.04,
      transparent: true,
    });
    this.facePhotoMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.142, 32),
      this.facePhotoMat,
    );
    this.facePhotoMesh.position.set(0, 0.006, 0.144);
    this.facePhotoMesh.visible = false;
    this.headGroup.add(this.facePhotoMesh);

    // DJ Headphones around head
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.018, 8, 20, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7, roughness: 0.25 }),
    );
    band.position.y = 0.03;
    this.djHeadphones.add(band);
    for (const cx of [-0.165, 0.165]) {
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.045, 12),
        this.wristMat,
      );
      cup.rotation.z = Math.PI / 2;
      cup.position.set(cx, 0, 0);
      this.djHeadphones.add(cup);
    }
    this.headGroup.add(this.djHeadphones);
    this.upperBody.add(this.headGroup);

    // Articulated Left (+X) & Right (-X) Arms with Sleek Sleeves & Sculpted Hands
    const skinMat = new THREE.MeshStandardMaterial({
      color: '#dfb095',
      roughness: 0.58,
      metalness: 0.04,
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: '#10121a',
      roughness: 0.72,
      metalness: 0.08,
    });

    const buildArm = (x: number, shoulderGroup: THREE.Group, forearmGroup: THREE.Group) => {
      const sideSign = x >= 0 ? 1 : -1;
      shoulderGroup.position.set(x, 0.56, 0);

      const upperGeo = new THREE.CylinderGeometry(0.056, 0.048, 0.32, 10);
      upperGeo.translate(0, -0.16, 0);
      const upperMesh = new THREE.Mesh(upperGeo, sleeveMat);
      shoulderGroup.add(upperMesh);

      forearmGroup.position.set(0, -0.31, 0);
      const foreGeo = new THREE.CylinderGeometry(0.052, 0.042, 0.31, 12);
      foreGeo.translate(0, -0.155, 0);
      const foreMesh = new THREE.Mesh(foreGeo, sleeveMat);
      forearmGroup.add(foreMesh);

      const wrist = new THREE.Mesh(
        new THREE.TorusGeometry(0.044, 0.011, 6, 14),
        this.wristMat,
      );
      wrist.rotation.x = Math.PI / 2;
      wrist.position.y = -0.28;
      forearmGroup.add(wrist);
      this.wristBands.push(wrist);

      // Sculpted realistic hand (palm, 4 curved fingers, inner thumb)
      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.305, 0);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.082, 0.024), skinMat);
      palm.position.set(0, -0.042, 0);
      handGroup.add(palm);

      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0085, 0.007, 0.068, 8),
          skinMat,
        );
        finger.position.set((-0.027 + f * 0.018), -0.105, -0.01);
        finger.rotation.x = 0.34;
        handGroup.add(finger);
      }

      const thumb = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0095, 0.008, 0.052, 8),
        skinMat,
      );
      thumb.position.set(-sideSign * 0.045, -0.058, -0.012);
      thumb.rotation.z = sideSign * 0.42;
      thumb.rotation.x = 0.25;
      handGroup.add(thumb);

      if (sideSign === -1) {
        // Handheld dynamic stage mic for Stand-Up Comedy / Poetry
        const handle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.015, 0.011, 0.16, 10),
          new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.6, roughness: 0.35 }),
        );
        handle.rotation.x = Math.PI * 0.38;
        handle.position.set(0, -0.06, -0.02);
        this.micProp.add(handle);

        const capsule = new THREE.Mesh(
          new THREE.SphereGeometry(0.027, 12, 12),
          new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.2 }),
        );
        capsule.position.set(0, -0.03, -0.1);
        this.micProp.add(capsule);
        this.micProp.visible = false;
        handGroup.add(this.micProp);
      }

      forearmGroup.add(handGroup);
      shoulderGroup.add(forearmGroup);
      this.upperBody.add(shoulderGroup);
    };

    buildArm(0.25, this.leftShoulder, this.leftForearm);
    buildArm(-0.25, this.rightShoulder, this.rightForearm);
  }

  private buildPovHands(): void {
    const skinMat = new THREE.MeshStandardMaterial({
      color: '#e0ad8e',
      roughness: 0.62,
      metalness: 0.03,
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: '#0e1017',
      roughness: 0.78,
      metalness: 0.06,
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: '#1b1f2b',
      roughness: 0.65,
      metalness: 0.1,
    });

    const createRig = (sideSign: 1 | -1): PovArmRig => {
      // Anchor well behind/outside camera (camera at [0, 2.48, -0.22]) so sleeve enters cleanly off-screen
      const shoulderOrigin = new THREE.Vector3(sideSign * 0.44, 2.08, -0.34);
      const sleevePivot = new THREE.Group();
      sleevePivot.position.copy(shoulderOrigin);

      const sleeveGeo = new THREE.CylinderGeometry(0.043, 0.064, 1.0, 16);
      sleeveGeo.rotateX(Math.PI / 2);
      sleeveGeo.translate(0, 0, 0.5);
      const sleeveMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
      sleevePivot.add(sleeveMesh);
      this.povHandsGroup.add(sleevePivot);

      const handGroup = new THREE.Group();
      const startWrist = new THREE.Vector3(sideSign * 0.25, 1.98, 0.62);
      handGroup.position.copy(startWrist);

      // Tailored sleeve cuff collar right at wrist seam
      const cuffGeo = new THREE.CylinderGeometry(0.044, 0.046, 0.022, 16);
      cuffGeo.rotateX(Math.PI / 2);
      const cuff = new THREE.Mesh(cuffGeo, cuffMat);
      cuff.scale.set(1.0, 0.72, 1.0);
      cuff.position.set(0, 0, -0.005);
      handGroup.add(cuff);

      // Sculpted rounded metacarpal palm / back of hand (palm down, +Z forward)
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), skinMat);
      palm.scale.set(1.02, 0.34, 1.15);
      palm.position.set(0, 0, 0.044);
      handGroup.add(palm);

      // 4 articulated 2-segment fingers + knuckles (Index is inner toward -sideSign * X, Pinky outer)
      const fingerSpecs = [
        { x: -sideSign * 0.028, len1: 0.036, len2: 0.031, r: 0.0085 }, // Index
        { x: -sideSign * 0.009, len1: 0.04, len2: 0.034, r: 0.0088 },  // Middle
        { x: sideSign * 0.01, len1: 0.037, len2: 0.031, r: 0.0082 },   // Ring
        { x: sideSign * 0.027, len1: 0.029, len2: 0.024, r: 0.0072 },  // Pinky
      ];

      fingerSpecs.forEach((f, idx) => {
        const knuckle = new THREE.Mesh(new THREE.SphereGeometry(f.r * 1.18, 8, 8), skinMat);
        knuckle.position.set(f.x, 0.002, 0.088);
        handGroup.add(knuckle);

        const seg1Pivot = new THREE.Group();
        seg1Pivot.position.set(f.x, 0.001, 0.088);
        seg1Pivot.rotation.x = 0.16;
        seg1Pivot.rotation.y = (idx - 1.5) * -sideSign * 0.035;

        const seg1Geo = new THREE.CylinderGeometry(f.r * 0.88, f.r, f.len1, 8);
        seg1Geo.rotateX(Math.PI / 2);
        seg1Geo.translate(0, 0, f.len1 * 0.5);
        seg1Pivot.add(new THREE.Mesh(seg1Geo, skinMat));

        const seg2Pivot = new THREE.Group();
        seg2Pivot.position.set(0, 0, f.len1);
        seg2Pivot.rotation.x = 0.28;

        const seg2Geo = new THREE.CylinderGeometry(f.r * 0.72, f.r * 0.88, f.len2, 8);
        seg2Geo.rotateX(Math.PI / 2);
        seg2Geo.translate(0, 0, f.len2 * 0.5);
        seg2Pivot.add(new THREE.Mesh(seg2Geo, skinMat));

        const tip = new THREE.Mesh(new THREE.SphereGeometry(f.r * 0.72, 8, 8), skinMat);
        tip.position.set(0, 0, f.len2);
        seg2Pivot.add(tip);

        seg1Pivot.add(seg2Pivot);
        handGroup.add(seg1Pivot);
      });

      // Anatomical 2-segment opposable thumb on inner (-sideSign * X) edge
      const thumbRoot = new THREE.Group();
      thumbRoot.position.set(-sideSign * 0.038, -0.003, 0.032);
      thumbRoot.rotation.y = -sideSign * 0.42;
      thumbRoot.rotation.x = 0.18;

      const t1Geo = new THREE.CylinderGeometry(0.009, 0.0105, 0.034, 8);
      t1Geo.rotateX(Math.PI / 2);
      t1Geo.translate(0, 0, 0.017);
      thumbRoot.add(new THREE.Mesh(t1Geo, skinMat));

      const t2Pivot = new THREE.Group();
      t2Pivot.position.set(0, 0, 0.034);
      t2Pivot.rotation.y = sideSign * 0.22;
      t2Pivot.rotation.x = 0.14;
      const t2Geo = new THREE.CylinderGeometry(0.0075, 0.009, 0.026, 8);
      t2Geo.rotateX(Math.PI / 2);
      t2Geo.translate(0, 0, 0.013);
      t2Pivot.add(new THREE.Mesh(t2Geo, skinMat));
      const tTip = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 8, 8), skinMat);
      tTip.position.set(0, 0, 0.026);
      t2Pivot.add(tTip);
      thumbRoot.add(t2Pivot);

      handGroup.add(thumbRoot);
      this.povHandsGroup.add(handGroup);

      return {
        sideSign,
        shoulderOrigin,
        sleevePivot,
        handGroup,
        currentWrist: startWrist.clone(),
        targetWrist: startWrist.clone(),
      };
    };

    this.povLeftArm = createRig(1);
    this.povRightArm = createRig(-1);
  }

  private buildPovGuitar(): void {
    // Contoured crimson sunburst electric guitar held diagonally in front of player in Stage POV
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#991b1b',
      roughness: 0.2,
      metalness: 0.25,
    });
    const guardMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.3,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.15,
      metalness: 0.9,
    });
    const neckMat = new THREE.MeshStandardMaterial({
      color: '#d6a972',
      roughness: 0.45,
    });
    const boardMat = new THREE.MeshStandardMaterial({
      color: '#2a1d17',
      roughness: 0.55,
    });

    // Lower + upper waist body contours (aligned horizontally along +X neck direction)
    const lowerBout = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.044, 24), bodyMat);
    lowerBout.rotation.x = Math.PI / 2;
    lowerBout.scale.set(1.15, 1, 0.92);
    lowerBout.position.set(-0.08, -0.01, 0);
    this.povGuitarGroup.add(lowerBout);

    const upperBout = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.044, 24), bodyMat);
    upperBout.rotation.x = Math.PI / 2;
    upperBout.scale.set(1.2, 1, 0.9);
    upperBout.position.set(0.06, 0.015, 0);
    this.povGuitarGroup.add(upperBout);

    // Cream pearloid pickguard
    const pickguard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.006), guardMat);
    pickguard.position.set(-0.01, -0.005, 0.024);
    this.povGuitarGroup.add(pickguard);

    // 3 Pickups + Chrome Bridge + Knobs
    for (const px of [-0.045, 0.015, 0.075]) {
      const pickup = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.085, 0.012), chromeMat);
      pickup.position.set(px, 0.012, 0.028);
      this.povGuitarGroup.add(pickup);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.095, 0.014), chromeMat);
    bridge.position.set(-0.12, 0.012, 0.028);
    this.povGuitarGroup.add(bridge);

    for (let k = 0; k < 2; k++) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.016, 12), chromeMat);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(-0.06 + k * 0.045, -0.065, 0.028);
      this.povGuitarGroup.add(knob);
    }

    // Maple Neck + Rosewood Fingerboard extending left (+X)
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.056, 0.024), neckMat);
    neck.position.set(0.41, 0.015, 0.008);
    this.povGuitarGroup.add(neck);

    const fretboard = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.052, 0.008), boardMat);
    fretboard.position.set(0.41, 0.015, 0.022);
    this.povGuitarGroup.add(fretboard);

    for (let f = 0; f < 14; f++) {
      const fx = 0.17 + f * 0.036;
      const fret = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.05, 0.004), chromeMat);
      fret.position.set(fx, 0.015, 0.027);
      this.povGuitarGroup.add(fret);
    }

    // Headstock & Tuners
    const headstock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.072, 0.02), bodyMat);
    headstock.position.set(0.75, 0.022, 0.006);
    headstock.rotation.z = 0.08;
    this.povGuitarGroup.add(headstock);

    // 6 Glistening Steel Strings running from bridge to headstock
    for (let s = 0; s < 6; s++) {
      const sy = -0.008 + s * 0.0082;
      const str = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.0022, 0.0022), chromeMat);
      str.position.set(0.28, sy + 0.01, 0.031);
      this.povGuitarGroup.add(str);
    }

    this.povGuitarGroup.position.set(0.02, 1.97, 0.34);
    this.povGuitarGroup.rotation.set(-0.26, -0.26, 0.18);
    this.povGuitarGroup.visible = false;
  }

  public setSetup(setup: StageSetupId): void {
    this.activeSetup = setup;
    this.djHeadphones.visible = setup === 'dj';
    this.guitarProp.visible = setup === 'guitar';
    this.micProp.visible = setup === 'standup';
    this.root.position.z = setup === 'guitar' ? 0.25 : setup === 'standup' ? 0.22 : 0.16;
  }

  public setCameraPreset(preset: CameraPresetId): void {
    this.cameraPreset = preset;
  }

  public setTheme(themeId: LightThemeId): void {
    const t = LIGHT_THEMES[themeId];
    this.accentMat.color.set(t.primary);
    this.accentMat.emissive.set(t.primary);
    this.wristMat.color.set(t.secondary);
    this.wristMat.emissive.set(t.secondary);
  }

  public setFacePhoto(dataUrl: string | null): void {
    if (!dataUrl) {
      this.facePhotoMesh.visible = false;
      this.visorMesh.visible = true;
      return;
    }

    const img = new Image();
    img.onload = () => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Center-crop square + circular feather clip so portrait blends cleanly onto head
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) * 0.5;
      const sy = (img.height - minSide) * 0.5;

      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      ctx.restore();

      if (this.faceTexture) {
        this.faceTexture.dispose();
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      this.faceTexture = tex;

      this.facePhotoMat.map = tex;
      this.facePhotoMat.needsUpdate = true;
      this.facePhotoMesh.visible = true;
      this.visorMesh.visible = false;
    };
    img.src = dataUrl;
  }

  public update(
    pose: PerformerPose,
    frame: AudioFrame,
    elapsed: number,
    mixer: MixerSnapshot | null = null,
    isDecksMode = false,
  ): void {
    const isPov = this.cameraPreset === 'performer';
    const showBody = !isPov;
    const showPovArms =
      isPov &&
      ((pose.active && pose.detected) ||
        this.activeSetup === 'dj' ||
        this.activeSetup === 'guitar' ||
        this.activeSetup === 'piano');

    this.legsGroup.visible = showBody;
    this.torsoMesh.visible = showBody;
    this.torsoExtras.visible = showBody;
    this.wristBands.forEach((w) => {
      w.visible = showBody;
    });
    this.headGroup.visible = showBody;
    this.guitarProp.visible = showBody && this.activeSetup === 'guitar';
    this.micProp.visible = showBody && this.activeSetup === 'standup';
    this.povGuitarGroup.visible = isPov && this.activeSetup === 'guitar';
    this.leftShoulder.visible = showBody;
    this.rightShoulder.visible = showBody;
    this.povHandsGroup.visible = showPovArms;

    const scratchA = this.activeSetup === 'dj' && isDecksMode && !!mixer?.deckA.scratching;
    const scratchB = this.activeSetup === 'dj' && isDecksMode && !!mixer?.deckB.scratching;

    // Update continuous off-camera sleeves + anatomical hands for DJ, Guitar & Piano Stage POV
    if (showPovArms) {
      const updatePovRig = (
        rig: PovArmRig,
        isScratching: boolean,
        otherScratching: boolean,
        vinylAngle: number,
        armRaise: number,
        armSpread: number,
      ) => {
        const s = rig.sideSign;
        const torsoX = pose.active && pose.detected ? pose.torsoX * 0.25 : 0;
        rig.shoulderOrigin.set(s * 0.44 + torsoX, 2.08, -0.34);
        rig.sleevePivot.position.copy(rig.shoulderOrigin);

        let pitch = 0.2;
        let yaw = -s * 0.24;
        let roll = s * 0.06;

        if (this.activeSetup === 'guitar') {
          const strumCycle = frame.active ? Math.sin(frame.beatPhase * 2) : Math.sin(elapsed * 2.2) * 0.25;
          const neckSlide = frame.active ? (0.3 + frame.melodyLift * 0.7) * Math.sin(elapsed * 1.4) : 0;
          if (s === 1) {
            // Left fretting hand gripping along the rosewood fretboard
            rig.targetWrist.set(0.28 + neckSlide * 0.14, 2.01 + neckSlide * 0.025, 0.36 + neckSlide * 0.04);
            pitch = 0.14;
            yaw = -0.34;
            roll = -0.42;
          } else {
            // Right strumming hand sweeping across pickups & strings
            const strumDrop = strumCycle * (0.022 + frame.energy * 0.032);
            rig.targetWrist.set(-0.04, 1.995 + strumDrop, 0.34);
            pitch = 0.26 + strumCycle * 0.12;
            yaw = 0.24;
            roll = -0.15;
          }
          rig.currentWrist.lerp(rig.targetWrist, 0.35);
        } else if (this.activeSetup === 'piano') {
          // Both hands resting directly over the piano keybed (y ≈ 1.835, z ≈ 0.54..0.66)
          const walk = s === 1
            ? Math.sin(elapsed * 1.15) * (0.04 + frame.lowMid * 0.12)
            : Math.cos(elapsed * 2.25) * (0.06 + frame.mid * 0.16);
          const press = s === 1
            ? (frame.active ? (0.5 + 0.5 * Math.sin(frame.beatPhase * 2)) * 0.016 : 0)
            : (frame.active ? (0.5 + 0.5 * Math.cos(frame.beatPhase * 4)) * 0.018 : 0);
          rig.targetWrist.set(s * 0.26 + walk, 1.835 - press, 0.55);
          pitch = 0.22 + press * 2.2;
          yaw = -s * 0.12;
          roll = s * 0.04;
          rig.currentWrist.lerp(rig.targetWrist, 0.28);
        } else if (isScratching) {
          // Flat fingertips right over the deck's spinning vinyl platter, scrubbing in exact sync
          const cx = s * 0.58 + Math.cos(vinylAngle * 2.2) * 0.042;
          const cz = 0.67 + Math.sin(vinylAngle * 2.2) * 0.052;
          rig.targetWrist.set(cx, 1.965, cz);
          rig.currentWrist.lerp(rig.targetWrist, 0.55);
          pitch = 0.09;
          yaw = -s * 0.12;
          roll = 0;
        } else if (otherScratching && mixer) {
          // Hold crossfader cleanly while opposite hand scratches
          const xfX = -mixer.crossfader * 0.12 - s * 0.03;
          rig.targetWrist.set(xfX, 1.965, 0.44);
          rig.currentWrist.lerp(rig.targetWrist, 0.35);
        } else if (pose.active && pose.detected && armRaise > 0.25) {
          // Lift hand into Stage POV when performer raises hands on webcam
          const raiseLift = Math.min(0.42, (armRaise - 0.25) * 0.45);
          rig.targetWrist.set(
            s * (0.28 + Math.max(0, armSpread) * 0.24) + torsoX,
            2.02 + raiseLift,
            0.54 - raiseLift * 0.15,
          );
          rig.currentWrist.lerp(rig.targetWrist, 0.28);
        } else {
          // Natural resting DJ stance over mixer EQ knobs & channel controls
          const xfadeBias = isDecksMode && mixer ? -mixer.crossfader * 0.08 : 0;
          const groove = frame.active ? Math.sin(frame.beatPhase + s) * (0.008 + frame.energy * 0.015) : 0;
          const knobSlide = Math.sin(elapsed * (1.7 + s * 0.2)) * (frame.active ? 0.018 : 0.005);
          rig.targetWrist.set(
            s * 0.24 + xfadeBias * 0.45,
            1.985 + Math.abs(groove) * 0.5,
            0.61 + knobSlide,
          );
          rig.currentWrist.lerp(rig.targetWrist, 0.18);
        }

        rig.handGroup.position.copy(rig.currentWrist);
        rig.handGroup.rotation.set(pitch, yaw, roll);

        // Stretch tapered black sleeve seamlessly from off-camera shoulder to wrist cuff
        const dist = rig.shoulderOrigin.distanceTo(rig.currentWrist);
        rig.sleevePivot.lookAt(rig.currentWrist);
        rig.sleevePivot.scale.set(1, 1, dist);
      };

      updatePovRig(
        this.povLeftArm,
        scratchA,
        scratchB,
        mixer?.deckA.vinylAngle ?? 0,
        pose.leftArmRaise,
        pose.leftArmSpread,
      );
      updatePovRig(
        this.povRightArm,
        scratchB,
        scratchA,
        mixer?.deckB.vinylAngle ?? 0,
        pose.rightArmRaise,
        pose.rightArmSpread,
      );
    }

    const applyScratchArm = (
      shoulder: THREE.Group,
      forearm: THREE.Group,
      vinylAngle: number,
      sideSign: 1 | -1,
    ) => {
      // Back-and-forth circular scrub arc locked directly to live vinylAngle
      const pushPull = Math.sin(vinylAngle * 2.2) * 0.14;
      const arcLat = Math.cos(vinylAngle * 2.2) * 0.1;
      shoulder.rotation.x += (-1.16 + pushPull - shoulder.rotation.x) * 0.45;
      shoulder.rotation.y += (sideSign * 0.54 + sideSign * arcLat - shoulder.rotation.y) * 0.45;
      shoulder.rotation.z += (sideSign * 0.08 - shoulder.rotation.z) * 0.45;
      forearm.rotation.x += (-0.18 + pushPull * 0.35 - forearm.rotation.x) * 0.45;
      forearm.rotation.z += (-sideSign * 0.05 - forearm.rotation.z) * 0.45;
    };

    const applyCrossfadeHoldArm = (
      shoulder: THREE.Group,
      forearm: THREE.Group,
      crossfader: number,
      sideSign: 1 | -1,
    ) => {
      const xBias = -crossfader * 0.16;
      shoulder.rotation.x += (-1.2 - shoulder.rotation.x) * 0.25;
      shoulder.rotation.y += (xBias - shoulder.rotation.y) * 0.25;
      shoulder.rotation.z += (sideSign * 0.08 - shoulder.rotation.z) * 0.25;
      forearm.rotation.x += (-0.28 - forearm.rotation.x) * 0.25;
      forearm.rotation.z += (-sideSign * 0.28 - forearm.rotation.z) * 0.25;
    };

    // Position and animate either from live webcam pose or audio/deck groove
    if (pose.active && pose.detected) {
      // Mirror real-time webcam movement
      this.root.position.x = pose.torsoX * 0.45;
      this.upperBody.position.y = 0.78 + pose.torsoY * 0.14;
      this.upperBody.rotation.z = -pose.torsoLean * 0.24;
      this.upperBody.rotation.y += ((scratchA ? 0.18 : scratchB ? -0.18 : 0) - this.upperBody.rotation.y) * 0.16;

      this.headGroup.rotation.y = pose.headYaw * 0.55;
      this.headGroup.rotation.x = pose.headPitch * 0.35;

      // Map arm raise (-0.2..1.4) & spread (-0.5..1.25) to shoulder & elbow angles
      // Shoulder X rotation: 0 = straight down, -PI/2 = forward toward decks, -2.7 = overhead!
      const applyArm = (
        shoulder: THREE.Group,
        forearm: THREE.Group,
        raise: number,
        spread: number,
        sideSign: number, // +1 for +X left arm, -1 for -X right arm
      ) => {
        const clampedRaise = Math.max(-0.15, Math.min(1.4, raise));
        const targetRotX = -0.35 - clampedRaise * 1.95;
        const targetRotZ = sideSign * (0.14 + Math.max(-0.2, spread) * 0.58);
        const elbowBend = clampedRaise > 0.85 ? -0.32 : -0.95 + clampedRaise * 0.35;

        shoulder.rotation.x += (targetRotX - shoulder.rotation.x) * 0.32;
        shoulder.rotation.y += (0 - shoulder.rotation.y) * 0.32;
        shoulder.rotation.z += (targetRotZ - shoulder.rotation.z) * 0.32;
        forearm.rotation.x += (elbowBend - forearm.rotation.x) * 0.32;
        forearm.rotation.z += (0 - forearm.rotation.z) * 0.32;
      };

      if (scratchA && mixer) {
        applyScratchArm(this.leftShoulder, this.leftForearm, mixer.deckA.vinylAngle, 1);
      } else {
        applyArm(this.leftShoulder, this.leftForearm, pose.leftArmRaise, pose.leftArmSpread, 1);
      }

      if (scratchB && mixer) {
        applyScratchArm(this.rightShoulder, this.rightForearm, mixer.deckB.vinylAngle, -1);
      } else {
        applyArm(this.rightShoulder, this.rightForearm, pose.rightArmRaise, pose.rightArmSpread, -1);
      }

      // Wristband glow pops brighter when hands are up!
      this.wristMat.emissiveIntensity = pose.handsUp ? 3.0 : 1.5 + pose.movementEnergy * 1.2;
      return;
    }

    // Audio-driven idle/groove animation when webcam is off
    this.root.position.x *= 0.9;
    const grooveBounce = frame.active
      ? Math.abs(Math.sin(frame.beatPhase)) * (0.02 + frame.energy * 0.05)
      : Math.sin(elapsed * 1.4) * 0.01;
    this.upperBody.position.y = isPov ? 0.78 + grooveBounce * 0.35 : 0.78 + grooveBounce;
    this.upperBody.rotation.z = frame.active && !isPov
      ? Math.sin(frame.beatPhase * 0.5) * 0.06 * (0.4 + frame.energy)
      : Math.sin(elapsed * 1.1) * (isPov ? 0.005 : 0.02);
    const leanTargetY = !isPov ? (scratchA ? 0.2 : scratchB ? -0.2 : 0) : 0;
    this.upperBody.rotation.y += (leanTargetY - this.upperBody.rotation.y) * 0.16;

    this.headGroup.rotation.x = frame.active
      ? Math.sin(frame.beatPhase * 2) * (0.08 + frame.energy * 0.14)
      : Math.sin(elapsed * 1.3) * 0.04;
    this.headGroup.rotation.y = scratchA
      ? 0.28
      : scratchB
        ? -0.28
        : Math.sin(elapsed * 0.8) * 0.12;

    if (scratchA || scratchB) {
      // Lock onto scratched virtual platter in BOTH Stage POV and 3rd-person cameras!
      if (scratchA && mixer) {
        applyScratchArm(this.leftShoulder, this.leftForearm, mixer.deckA.vinylAngle, 1);
      } else if (mixer) {
        applyCrossfadeHoldArm(this.leftShoulder, this.leftForearm, mixer.crossfader, 1);
      }

      if (scratchB && mixer) {
        applyScratchArm(this.rightShoulder, this.rightForearm, mixer.deckB.vinylAngle, -1);
      } else if (mixer) {
        applyCrossfadeHoldArm(this.rightShoulder, this.rightForearm, mixer.crossfader, -1);
      }
    } else if (this.activeSetup === 'piano') {
      // 3rd-person pianist hands resting & playing directly across the piano keybed
      const playL = frame.active ? Math.sin(frame.beatPhase * 2) * (0.04 + frame.lowMid * 0.06) : 0;
      const playR = frame.active ? Math.cos(frame.beatPhase * 4) * (0.05 + frame.mid * 0.08) : 0;

      this.leftShoulder.rotation.x += (-1.04 + playL - this.leftShoulder.rotation.x) * 0.18;
      this.leftShoulder.rotation.y += (Math.sin(elapsed * 1.15) * 0.14 - this.leftShoulder.rotation.y) * 0.18;
      this.leftShoulder.rotation.z += (0.08 - this.leftShoulder.rotation.z) * 0.18;
      this.leftForearm.rotation.x += (-0.36 - this.leftForearm.rotation.x) * 0.18;
      this.leftForearm.rotation.z += (0 - this.leftForearm.rotation.z) * 0.18;

      this.rightShoulder.rotation.x += (-1.04 + playR - this.rightShoulder.rotation.x) * 0.18;
      this.rightShoulder.rotation.y += (Math.cos(elapsed * 2.2) * 0.16 - this.rightShoulder.rotation.y) * 0.18;
      this.rightShoulder.rotation.z += (-0.08 - this.rightShoulder.rotation.z) * 0.18;
      this.rightForearm.rotation.x += (-0.36 - this.rightForearm.rotation.x) * 0.18;
      this.rightForearm.rotation.z += (0 - this.rightForearm.rotation.z) * 0.18;
    } else if (this.activeSetup === 'guitar') {
      // 3rd-person guitarist: left arm holds fretboard neck, right strums body
      const strum = frame.active ? Math.sin(frame.beatPhase * 2) * (0.14 + frame.energy * 0.16) : 0.03;
      this.leftShoulder.rotation.x += (-0.98 - this.leftShoulder.rotation.x) * 0.16;
      this.leftShoulder.rotation.y += (0.42 - this.leftShoulder.rotation.y) * 0.16;
      this.leftShoulder.rotation.z += (0.14 - this.leftShoulder.rotation.z) * 0.16;
      this.leftForearm.rotation.x += (-0.38 - this.leftForearm.rotation.x) * 0.16;
      this.leftForearm.rotation.z += (0 - this.leftForearm.rotation.z) * 0.16;

      this.rightShoulder.rotation.x += (-0.82 + strum - this.rightShoulder.rotation.x) * 0.18;
      this.rightShoulder.rotation.y += (0.18 - this.rightShoulder.rotation.y) * 0.18;
      this.rightShoulder.rotation.z += (-0.1 - this.rightShoulder.rotation.z) * 0.18;
      this.rightForearm.rotation.x += (-0.75 + strum * 0.6 - this.rightForearm.rotation.x) * 0.18;
      this.rightForearm.rotation.z += (0 - this.rightForearm.rotation.z) * 0.18;
    } else if (this.activeSetup === 'standup') {
      // Stand-Up Comedy / Poetry: right hand holds wireless mic near voice, left hand gestures naturally
      const voiceDrive = frame.active ? Math.min(1, frame.rms * 2.2 + frame.mid * 0.8) : 0.05;
      const gesture = Math.sin(elapsed * 2.3) * (0.12 + voiceDrive * 0.34);
      const gestureOut = Math.cos(elapsed * 1.4) * (0.08 + voiceDrive * 0.18);

      this.leftShoulder.rotation.x += (-0.65 - voiceDrive * 0.45 + gesture - this.leftShoulder.rotation.x) * 0.14;
      this.leftShoulder.rotation.y += (gestureOut - this.leftShoulder.rotation.y) * 0.14;
      this.leftShoulder.rotation.z += (0.22 + Math.abs(gestureOut) * 0.25 - this.leftShoulder.rotation.z) * 0.14;
      this.leftForearm.rotation.x += (-0.85 - voiceDrive * 0.35 - this.leftForearm.rotation.x) * 0.14;
      this.leftForearm.rotation.z += (0 - this.leftForearm.rotation.z) * 0.14;

      // Mic held close when speaking, relaxed slightly during audience laughter/pause
      const micRaise = voiceDrive > 0.18 ? -1.18 : -0.92;
      this.rightShoulder.rotation.x += (micRaise - this.rightShoulder.rotation.x) * 0.14;
      this.rightShoulder.rotation.y += (-0.28 - this.rightShoulder.rotation.y) * 0.14;
      this.rightShoulder.rotation.z += (-0.08 - this.rightShoulder.rotation.z) * 0.14;
      this.rightForearm.rotation.x += ((voiceDrive > 0.18 ? -1.35 : -0.95) - this.rightForearm.rotation.x) * 0.14;
      this.rightForearm.rotation.z += (-0.18 - this.rightForearm.rotation.z) * 0.14;
    } else {
      const hypeArm = frame.hype > 75 && frame.active ? Math.sin(frame.beatPhase * 2) * 0.35 - 1.9 : -0.88;
      const deckGroove = Math.sin(frame.beatPhase) * 0.14 * (frame.active ? 1 : 0.2);

      this.leftShoulder.rotation.x += (-0.82 + deckGroove - this.leftShoulder.rotation.x) * 0.14;
      this.leftShoulder.rotation.y += (0 - this.leftShoulder.rotation.y) * 0.14;
      this.leftShoulder.rotation.z += (0.14 - this.leftShoulder.rotation.z) * 0.14;
      this.leftForearm.rotation.x += (-0.75 - this.leftForearm.rotation.x) * 0.14;
      this.leftForearm.rotation.z += (0 - this.leftForearm.rotation.z) * 0.14;

      this.rightShoulder.rotation.x += (hypeArm - deckGroove - this.rightShoulder.rotation.x) * 0.14;
      this.rightShoulder.rotation.y += (0 - this.rightShoulder.rotation.y) * 0.14;
      this.rightShoulder.rotation.z += (-0.14 - this.rightShoulder.rotation.z) * 0.14;
      this.rightForearm.rotation.x += (-0.65 - this.rightForearm.rotation.x) * 0.14;
      this.rightForearm.rotation.z += (0 - this.rightForearm.rotation.z) * 0.14;
    }

    this.wristMat.emissiveIntensity = 1.2 + frame.energy * 1.4;
  }
}
