import * as THREE from 'three';
import {
  LIGHT_THEMES,
  type AudioFrame,
  type LightThemeId,
  type MixerSnapshot,
  type StageSetupId,
  type VenueId,
} from '../types/wiber';
import { VenueDressing } from './VenueDressing';
import {
  CdjScreenTexture,
  SetTimerTexture,
  StageVisualWallTexture,
  createBrickWallTexture,
  createDeckFaceplateTexture,
  createMixerFaceplateTexture,
} from './ProceduralTextures';

interface SpotRig {
  pivot: THREE.Group;
  coneMat: THREE.MeshBasicMaterial;
  baseAngleX: number;
  baseAngleZ: number;
  speed: number;
  phase: number;
}

export class StageBuilder {
  public readonly root = new THREE.Group();

  private setupGroups: Record<StageSetupId, THREE.Group> = {
    dj: new THREE.Group(),
    vocal: new THREE.Group(),
    guitar: new THREE.Group(),
    piano: new THREE.Group(),
    standup: new THREE.Group(),
  };

  private activeSetup: StageSetupId = 'dj';
  private activeTheme: LightThemeId = 'neon';
  private activeVenue: VenueId = 'dayafterland';

  // Venue lights & sky dome
  private ambientLight!: THREE.AmbientLight;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private performerKeyLight!: THREE.PointLight;
  private crowdWashLight!: THREE.PointLight;
  private crowdFillLight!: THREE.PointLight;
  private strobeLight!: THREE.PointLight;
  private spotRigs: SpotRig[] = [];
  private laserGroup = new THREE.Group();
  private laserMats: THREE.MeshBasicMaterial[] = [];

  private skyCanvas!: HTMLCanvasElement;
  private skyTexture!: THREE.CanvasTexture;
  private floorMat!: THREE.MeshStandardMaterial;
  private stageMat!: THREE.MeshStandardMaterial;

  // Venue-specific groups & Stage FX
  private wallGroup = new THREE.Group();
  private clubHallGroup = new THREE.Group();
  private dayAfterGroup = new THREE.Group();
  private dayAfterMats: THREE.MeshStandardMaterial[] = [];
  private beachGroup = new THREE.Group();
  private palmTrees: THREE.Group[] = [];
  private oceanWaveMesh!: THREE.Mesh;
  private sundownerGroup = new THREE.Group();
  private boilerHaloGroup = new THREE.Group();
  private loungeGroup = new THREE.Group();
  private drumBackline = new THREE.Group();
  private subCones: THREE.Mesh[] = [];
  private blinderMats: THREE.MeshStandardMaterial[] = [];
  private kickHeadMesh!: THREE.Mesh;
  private cryoJets: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
  private cryoLevel = 0;
  private strobeLevel = 0;
  private logoCanvas!: HTMLCanvasElement;
  private logoTexture!: THREE.CanvasTexture;
  private artistName = 'FRONTROW LIVE';
  private stageLogoImg: HTMLImageElement | null = null;

  // Procedural LED & CDJ textures
  private visualWallTex = new StageVisualWallTexture();
  private cdjScreenA = new CdjScreenTexture('#00f0ff', 'DECK A');
  private cdjScreenB = new CdjScreenTexture('#ff2e93', 'DECK B');
  private setTimerTex = new SetTimerTexture();
  private visualTexClock = 0;

  // Reactive stage elements
  private stageTrimMat!: THREE.MeshStandardMaterial;
  private eqBars: THREE.Mesh[] = [];
  private eqBarMats: THREE.MeshStandardMaterial[] = [];
  private floorGridMat!: THREE.LineBasicMaterial;
  private floorGrid!: THREE.GridHelper;
  private dressing = new VenueDressing();

  // DJ reactive parts & live MIDI hardware controls
  private leftPlatter!: THREE.Group;
  private rightPlatter!: THREE.Group;
  private leftTonearm!: THREE.Group;
  private rightTonearm!: THREE.Group;
  private leftRingMat!: THREE.MeshStandardMaterial;
  private rightRingMat!: THREE.MeshStandardMaterial;
  private djVuBarsL: THREE.Mesh[] = [];
  private djVuBarsR: THREE.Mesh[] = [];
  private boothWoofers: THREE.Mesh[] = [];
  private djCrossfader!: THREE.Mesh;
  private chFaderA!: THREE.Mesh;
  private chFaderB!: THREE.Mesh;
  private chKnobsA: THREE.Group[] = [];
  private chKnobsB: THREE.Group[] = [];
  private chFilterMatA!: THREE.MeshStandardMaterial;
  private chFilterMatB!: THREE.MeshStandardMaterial;
  private tempoFaderA!: THREE.Mesh;
  private tempoFaderB!: THREE.Mesh;
  private playBtnMatA!: THREE.MeshStandardMaterial;
  private playBtnMatB!: THREE.MeshStandardMaterial;
  private cueBtnMatA!: THREE.MeshStandardMaterial;
  private cueBtnMatB!: THREE.MeshStandardMaterial;

  // Vocal reactive parts
  private micGlowMat!: THREE.MeshStandardMaterial;
  private vocalHaloMat!: THREE.MeshStandardMaterial;

  // Guitar reactive parts
  private ampSpeakers: THREE.Mesh[] = [];
  private pedalMats: THREE.MeshStandardMaterial[] = [];

  // Piano reactive parts
  private pianoGlowMat!: THREE.MeshStandardMaterial;
  private pianoKeys: THREE.Mesh[] = [];

  // Stand-Up Comedy / Poetry spotlight & mic
  private standupMicGlowMat!: THREE.MeshStandardMaterial;
  private standupSpotLight!: THREE.PointLight;
  private standupSpotConeMat!: THREE.MeshBasicMaterial;
  private standupPoolMat!: THREE.MeshBasicMaterial;

  private builtSetups = new Set<StageSetupId>();

  constructor(
    private scene: THREE.Scene,
    initial?: { setup?: StageSetupId; venue?: VenueId; theme?: LightThemeId },
  ) {
    const initSetup = initial?.setup ?? 'dj';
    const initVenue = initial?.venue ?? 'dayafterland';
    const initTheme = initial?.theme ?? 'neon';

    this.activeSetup = initSetup;
    this.activeVenue = initVenue;
    this.activeTheme = initTheme;

    this.buildLights();
    this.buildVenue();
    this.buildClubHall();
    this.ensureSetupBuilt(initSetup);

    Object.values(this.setupGroups).forEach((g) => this.root.add(g));
    this.root.add(this.dressing.root);
    this.setSetup(initSetup);
    this.setTheme(initTheme);
    this.scene.add(this.root);
  }

  private ensureSetupBuilt(setup: StageSetupId): void {
    if (this.builtSetups.has(setup)) return;
    this.builtSetups.add(setup);
    switch (setup) {
      case 'dj':
        this.buildDjSetup();
        break;
      case 'vocal':
        this.buildVocalSetup();
        break;
      case 'guitar':
        this.buildGuitarSetup();
        break;
      case 'piano':
        this.buildPianoSetup();
        break;
      case 'standup':
        this.buildStandupSetup();
        break;
    }
  }

  private buildLights(): void {
    this.ambientLight = new THREE.AmbientLight('#475569', 1.35);
    this.root.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight('#7dd3fc', '#1e293b', 1.25);
    this.root.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffffff', 1.35);
    this.sunLight.position.set(6, 12, 8);
    this.root.add(this.sunLight);

    this.performerKeyLight = new THREE.PointLight('#00f0ff', 3.6, 14, 1.3);
    this.performerKeyLight.position.set(0, 3.1, 0.4);
    this.root.add(this.performerKeyLight);

    // Crisp overhead booth work light illuminating platters, faders, knobs & DJ hands
    const boothWorkLight = new THREE.PointLight('#f8fafc', 2.2, 4.2, 1.2);
    boothWorkLight.position.set(0, 2.55, 0.72);
    this.root.add(boothWorkLight);

    this.crowdWashLight = new THREE.PointLight('#ff2e93', 6.0, 26, 1.2);
    this.crowdWashLight.position.set(0, 4.8, 6.2);
    this.root.add(this.crowdWashLight);

    // Front fill aimed at crowd faces/outfits so audience never looks muddy
    this.crowdFillLight = new THREE.PointLight('#e2e8f0', 4.8, 22, 1.2);
    this.crowdFillLight.position.set(0, 3.6, 1.8);
    this.root.add(this.crowdFillLight);

    this.strobeLight = new THREE.PointLight('#ffffff', 0, 28, 1.2);
    this.strobeLight.position.set(0, 5.1, 2.8);
    this.root.add(this.strobeLight);
  }

  private buildVenue(): void {
    // Gradient Sky Dome so background is rich & atmospheric instead of flat void
    this.skyCanvas = document.createElement('canvas');
    this.skyCanvas.width = 16;
    this.skyCanvas.height = 256;
    this.skyTexture = new THREE.CanvasTexture(this.skyCanvas);
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(44, 24, 16),
      new THREE.MeshBasicMaterial({ map: this.skyTexture, side: THREE.BackSide, fog: false }),
    );
    this.root.add(skyDome);

    // Dancefloor
    const floorGeo = new THREE.PlaneGeometry(58, 58);
    this.floorMat = new THREE.MeshStandardMaterial({
      color: '#171c30',
      roughness: 0.42,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeo, this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.root.add(floor);

    // Subtle neon floor grid
    const grid = new THREE.GridHelper(34, 34, '#3b4270', '#1e2442');
    grid.position.y = 0.01;
    this.floorGrid = grid;
    this.floorGridMat = grid.material as THREE.LineBasicMaterial;
    this.floorGridMat.transparent = true;
    this.floorGridMat.opacity = 0.4;
    this.root.add(grid);

    // Elevated stage / DJ deck platform
    const stageGeo = new THREE.BoxGeometry(6.6, 0.85, 4.2);
    this.stageMat = new THREE.MeshStandardMaterial({
      color: '#1e2438',
      roughness: 0.45,
      metalness: 0.25,
    });
    const stage = new THREE.Mesh(stageGeo, this.stageMat);
    stage.position.set(0, 0.425, 0.1);
    this.root.add(stage);

    // Stage front neon trim strip
    this.stageTrimMat = new THREE.MeshStandardMaterial({
      color: '#00f0ff',
      emissive: '#00f0ff',
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });
    const trim = new THREE.Mesh(new THREE.BoxGeometry(6.62, 0.06, 0.08), this.stageTrimMat);
    trim.position.set(0, 0.84, 2.2);
    this.root.add(trim);

    // Stage safety rail / crowd barrier posts
    const railMat = new THREE.MeshStandardMaterial({
      color: '#262b3d',
      metalness: 0.8,
      roughness: 0.25,
    });
    for (let x = -3.0; x <= 3.0; x += 1.5) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 8), railMat);
      post.position.set(x, 1.12, 2.12);
      this.root.add(post);
    }
    const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 6.1, 10), railMat);
    topRail.rotation.z = Math.PI / 2;
    topRail.position.set(0, 1.38, 2.12);
    this.root.add(topRail);

    // Stage side steps
    for (const sx of [-3.55, 3.55]) {
      for (let st = 0; st < 2; st++) {
        const step = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 0.28, 1.3),
          this.stageMat,
        );
        step.position.set(sx + (sx < 0 ? -st * 0.3 : st * 0.3), 0.14 + (1 - st) * 0.28, 0.2);
        this.root.add(step);
      }
    }

    // Real Dual-18" Subwoofer Stacks + Suspended Line-Array PA Clusters
    const cabMat = new THREE.MeshStandardMaterial({ color: '#0f131f', roughness: 0.55, metalness: 0.25 });
    const coneMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.35 });
    for (const side of [-1, 1]) {
      const subX = side * 3.95;
      // 2-high subwoofer stack
      for (let row = 0; row < 2; row++) {
        const subBox = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.85), cabMat);
        subBox.position.set(subX, 0.36 + row * 0.74, 1.85);
        subBox.rotation.y = side * -0.15;
        this.root.add(subBox);

        for (const dx of [-0.26, 0.26]) {
          const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.06, 20), coneMat);
          cone.rotation.x = Math.PI / 2;
          cone.position.set(subX + dx, 0.36 + row * 0.74, 2.28);
          this.root.add(cone);
          this.subCones.push(cone);
        }
      }

      // Suspended Curved 4-Element Line-Array Speaker Cluster
      const arrayGroup = new THREE.Group();
      arrayGroup.position.set(side * 4.25, 4.45, 2.15);
      arrayGroup.rotation.y = side * -0.2;
      for (let el = 0; el < 4; el++) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.26, 0.48), cabMat);
        box.position.set(0, -el * 0.3, el * 0.05);
        box.rotation.x = 0.08 + el * 0.11;
        arrayGroup.add(box);
      }
      this.root.add(arrayGroup);
    }

    // Real Concert Box-Truss Rig (double rails + cross bracing + 4 Audience Blinders)
    const trussMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      metalness: 0.88,
      roughness: 0.22,
    });
    for (const ty of [5.28, 5.58]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.07, 0.28), trussMat);
      rail.position.set(0, ty, 2.4);
      this.root.add(rail);
    }
    for (let x = -5.0; x <= 5.0; x += 0.8) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.05), trussMat);
      brace.position.set(x, 5.43, 2.52);
      brace.rotation.z = 0.6;
      this.root.add(brace);
    }
    for (const bx of [-2.6, -0.85, 0.85, 2.6]) {
      const blinderMat = new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#fde68a',
        emissiveIntensity: 0.3,
      });
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.12), blinderMat);
      pod.position.set(bx, 5.15, 2.54);
      pod.rotation.x = 0.28;
      this.root.add(pod);
      this.blinderMats.push(blinderMat);
    }

    for (const side of [-5.2, 5.2]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 5.6, 0.28), trussMat);
      pillar.position.set(side, 2.8, 2.4);
      this.root.add(pillar);
    }

    // 4 Sweeping Volumetric Spotlights on Truss
    const coneGeo = new THREE.ConeGeometry(1.7, 7.6, 20, 1, true);
    coneGeo.translate(0, -3.8, 0);

    const spotPositions = [-3.6, -1.3, 1.3, 3.6];
    spotPositions.forEach((x, idx) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, 5.25, 2.4);

      const housing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.14, 0.26, 10),
        trussMat,
      );
      pivot.add(housing);

      const coneMat = new THREE.MeshBasicMaterial({
        color: idx % 2 === 0 ? '#00f0ff' : '#ff2e93',
        transparent: true,
        opacity: 0.09,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      pivot.add(cone);

      // Visible beam only — real SpotLights cost every lit pixel in the scene,
      // the crowd wash/fill point lights already provide the illumination.
      this.root.add(pivot);
      this.spotRigs.push({
        pivot,
        coneMat,
        baseAngleX: 0.48,
        baseAngleZ: (idx - 1.5) * 0.18,
        speed: 0.65 + idx * 0.14,
        phase: idx * 1.4,
      });
    });

    // Laser fan beams from upper truss out over the crowd
    this.laserGroup.position.set(0, 5.28, 2.25);
    const beamGeo = new THREE.CylinderGeometry(0.012, 0.025, 16, 6);
    beamGeo.translate(0, -8, 0);
    for (let i = 0; i < 9; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#00f0ff' : '#ff2e93',
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(beamGeo, mat);
      const spread = (i - 4) * 0.15;
      beam.rotation.z = spread;
      beam.rotation.x = -0.95;
      this.laserGroup.add(beam);
      this.laserMats.push(mat);
    }
    this.root.add(this.laserGroup);

    // Hero Backdrop LED Visual Wall + 24-Bar Lower EQ + Flanking LED Pillars
    this.wallGroup.position.set(0, 1.05, -2.05);
    const screenFrame = new THREE.Mesh(
      new THREE.BoxGeometry(8.1, 3.85, 0.14),
      new THREE.MeshStandardMaterial({ color: '#05070d', roughness: 0.75, metalness: 0.3 }),
    );
    screenFrame.position.y = 2.05;
    this.wallGroup.add(screenFrame);

    const mainVisualWall = new THREE.Mesh(
      new THREE.PlaneGeometry(7.85, 3.6),
      new THREE.MeshBasicMaterial({ map: this.visualWallTex.texture, toneMapped: false }),
    );
    mainVisualWall.position.set(0, 2.05, 0.08);
    this.wallGroup.add(mainVisualWall);

    // Flanking vertical LED pillars like modern club mainstages
    for (const px of [-4.75, 4.75]) {
      const pillarFrame = new THREE.Mesh(
        new THREE.BoxGeometry(1.12, 4.35, 0.16),
        new THREE.MeshStandardMaterial({ color: '#060810', roughness: 0.7 }),
      );
      pillarFrame.position.set(px, 2.15, 0.25);
      this.wallGroup.add(pillarFrame);

      const pillarFace = new THREE.Mesh(
        new THREE.PlaneGeometry(0.98, 4.18),
        new THREE.MeshBasicMaterial({ map: this.visualWallTex.texture, toneMapped: false }),
      );
      pillarFace.position.set(px, 2.15, 0.34);
      this.wallGroup.add(pillarFace);
    }

    // Subtle 24-Bar EQ along lower base apron below main screen
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: '#00f0ff',
        emissive: '#00f0ff',
        emissiveIntensity: 1.2,
      });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.08), mat);
      bar.position.set((i - 11.5) * 0.32, 0.06, 0.12);
      this.wallGroup.add(bar);
      this.eqBars.push(bar);
      this.eqBarMats.push(mat);
    }
    this.root.add(this.wallGroup);

    // Custom Artist Name / Stage LED Banner on front stage apron (facing crowd)
    this.logoCanvas = document.createElement('canvas');
    this.logoCanvas.width = 512;
    this.logoCanvas.height = 128;
    this.logoTexture = new THREE.CanvasTexture(this.logoCanvas);
    const logoMat = new THREE.MeshBasicMaterial({
      map: this.logoTexture,
      transparent: true,
    });
    const frontBanner = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.72), logoMat);
    frontBanner.position.set(0, 0.44, 2.22);
    this.root.add(frontBanner);
    this.renderArtistBanner();

    // CO2 Cryo Jets along stage front
    const cryoGeo = new THREE.CylinderGeometry(0.12, 0.42, 4.4, 14, 1, true);
    cryoGeo.translate(0, 2.2, 0);
    for (const cx of [-2.4, -0.9, 0.9, 2.4]) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const jet = new THREE.Mesh(cryoGeo, mat);
      jet.position.set(cx, 0.85, 2.02);
      this.root.add(jet);
      this.cryoJets.push({ mesh: jet, mat });
    }

    // 1. DayAfterLand Fantasy Mainstage (grand arches, crystal wings, stepped towers)
    const archMat = new THREE.MeshStandardMaterial({
      color: '#312e81',
      emissive: '#4f46e5',
      emissiveIntensity: 0.55,
      roughness: 0.3,
      metalness: 0.6,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#fbbf24',
      emissiveIntensity: 0.9,
      metalness: 0.7,
      roughness: 0.2,
    });
    const centerArch = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.24, 12, 48, Math.PI), goldMat);
    centerArch.position.set(0, 3.0, -1.6);
    this.dayAfterGroup.add(centerArch);

    const innerArch = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.14, 10, 40, Math.PI), archMat);
    innerArch.position.set(0, 2.7, -1.45);
    this.dayAfterGroup.add(innerArch);

    // Glowing Fantasy Crest / Diamond atop Mainstage Arch
    const crestMat = new THREE.MeshStandardMaterial({
      color: '#00f0ff',
      emissive: '#00f0ff',
      emissiveIntensity: 1.6,
    });
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), crestMat);
    crest.position.set(0, 7.6, -1.6);
    this.dayAfterGroup.add(crest);
    this.dayAfterMats.push(crestMat, goldMat);

    // Stepped Fantasy Stage Wings & Side Spires
    for (const side of [-1, 1]) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(1.15, 7.8, 6), archMat);
      spire.position.set(side * 6.5, 3.9, 1.4);
      this.dayAfterGroup.add(spire);

      const ledMat = new THREE.MeshStandardMaterial({
        color: side < 0 ? '#00f0ff' : '#ff2e93',
        emissive: side < 0 ? '#00f0ff' : '#ff2e93',
        emissiveIntensity: 1.4,
      });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 6.2, 0.16), ledMat);
      strip.position.set(side * 6.5, 3.4, 2.25);
      this.dayAfterGroup.add(strip);
      this.dayAfterMats.push(ledMat);

      const wing = new THREE.Mesh(new THREE.BoxGeometry(2.8, 4.2, 0.25), archMat);
      wing.position.set(side * 4.9, 2.5, -1.5);
      wing.rotation.y = side * -0.24;
      this.dayAfterGroup.add(wing);
    }
    this.root.add(this.dayAfterGroup);

    // 2. Beach Party Scenario (Ocean, Wave Foam, Palm Trees)
    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(76, 36),
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#0369a1',
        emissiveIntensity: 0.35,
        roughness: 0.15,
        metalness: 0.55,
      }),
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(0, 0.03, 28);
    this.beachGroup.add(ocean);

    this.oceanWaveMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 1.8),
      new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.62 }),
    );
    this.oceanWaveMesh.rotation.x = -Math.PI / 2;
    this.oceanWaveMesh.position.set(0, 0.04, 11.4);
    this.beachGroup.add(this.oceanWaveMesh);

    // Build 6 swaying Tropical Palm Trees around the beach
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#784826', roughness: 0.85 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: '#16a34a',
      emissive: '#14532d',
      emissiveIntensity: 0.25,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    const palmCoords: Array<[number, number, number]> = [
      [-6.8, 1.5, 0.95],
      [6.8, 1.5, 1.05],
      [-8.4, 6.2, 1.12],
      [8.4, 6.2, 1.0],
      [-5.6, 10.6, 0.9],
      [5.6, 10.6, 0.98],
    ];
    palmCoords.forEach(([px, pz, sc]) => {
      const palm = new THREE.Group();
      palm.position.set(px, 0, pz);
      palm.scale.setScalar(sc);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 5.2, 8), trunkMat);
      trunk.position.y = 2.6;
      trunk.rotation.z = px < 0 ? -0.12 : 0.12;
      palm.add(trunk);

      const crown = new THREE.Group();
      crown.position.set(px < 0 ? 0.3 : -0.3, 5.15, 0);
      for (let f = 0; f < 7; f++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.48, 2.4, 5), leafMat);
        frond.rotation.z = Math.PI * 0.62;
        frond.rotation.y = (f / 7) * Math.PI * 2;
        frond.position.set(Math.cos((f / 7) * Math.PI * 2) * 0.9, -0.15, Math.sin((f / 7) * Math.PI * 2) * 0.9);
        crown.add(frond);
      }
      palm.add(crown);
      this.beachGroup.add(palm);
      this.palmTrees.push(palm);
    });
    // Beach Tiki Bamboo Stage Canopy + Tiki Torches
    const bambooMat = new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.7 });
    const thatchMat = new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.9 });
    for (const bx of [-3.1, 3.1]) {
      for (const bz of [-1.7, 1.9]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 3.6, 8), bambooMat);
        post.position.set(bx, 2.6, bz);
        this.beachGroup.add(post);
      }
    }
    const tikiRoof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 1.25, 4), thatchMat);
    tikiRoof.rotation.y = Math.PI / 4;
    tikiRoof.position.set(0, 4.95, 0.1);
    this.beachGroup.add(tikiRoof);

    // Concert Drum Kit Backline (shown for Vocal, Guitar, and Piano live stages)
    this.drumBackline.position.set(1.75, 0.85, -0.55);
    this.drumBackline.rotation.y = -0.35;
    const drumShellMat = new THREE.MeshStandardMaterial({ color: '#be123c', roughness: 0.28, metalness: 0.4 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.15 });
    const cymbalMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.8, roughness: 0.25 });

    const kickShell = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.46, 24), drumShellMat);
    kickShell.rotation.x = Math.PI / 2;
    kickShell.position.set(0, 0.42, 0);
    this.drumBackline.add(kickShell);

    this.kickHeadMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.39, 0.39, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 }),
    );
    this.kickHeadMesh.rotation.x = Math.PI / 2;
    this.kickHeadMesh.position.set(0, 0.42, 0.23);
    this.drumBackline.add(this.kickHeadMesh);

    // Rack Toms & Snare
    for (const [tx, ty, tz, r] of [
      [-0.22, 0.96, 0.05, 0.18],
      [0.22, 0.96, 0.05, 0.2],
      [-0.48, 0.72, 0.25, 0.2],
    ]) {
      const tom = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.22, 16), drumShellMat);
      tom.position.set(tx, ty, tz);
      tom.rotation.x = 0.22;
      this.drumBackline.add(tom);
    }

    // Cymbal Stands + Brass Cymbals
    for (const [cx, cy, cz, cr] of [
      [-0.65, 1.32, 0.1, 0.3],
      [0.68, 1.28, 0.15, 0.34],
      [-0.78, 1.02, 0.35, 0.2],
    ]) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, cy, 8), chromeMat);
      stand.position.set(cx, cy * 0.5, cz);
      this.drumBackline.add(stand);
      const cym = new THREE.Mesh(new THREE.CylinderGeometry(cr, cr, 0.014, 20), cymbalMat);
      cym.position.set(cx, cy, cz);
      cym.rotation.x = 0.15;
      this.drumBackline.add(cym);
    }
    this.drumBackline.visible = false;
    this.root.add(this.drumBackline);

    this.beachGroup.visible = false;
    this.root.add(this.beachGroup);

    // 3. Sundowner Rooftop Scenario (Setting Sun, City Skyline, Glass Railings)
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(5.6, 36),
      new THREE.MeshBasicMaterial({ color: '#fde047', fog: false }),
    );
    sunDisc.position.set(0, 6.4, 34);
    this.sundownerGroup.add(sunDisc);

    const sunHalo = new THREE.Mesh(
      new THREE.CircleGeometry(8.5, 36),
      new THREE.MeshBasicMaterial({
        color: '#fb7185',
        transparent: true,
        opacity: 0.38,
        fog: false,
      }),
    );
    sunHalo.position.set(0, 6.4, 34.2);
    this.sundownerGroup.add(sunHalo);

    const bldgMat = new THREE.MeshStandardMaterial({
      color: '#1e1b2e',
      emissive: '#312e81',
      emissiveIntensity: 0.2,
      roughness: 0.7,
    });
    const winMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });
    for (let i = 0; i < 16; i++) {
      const ang = ((i - 7.5) / 8) * 1.15;
      const dist = 24 + (i % 3) * 3.5;
      const bh = 5 + (i % 5) * 2.4;
      const bx = Math.sin(ang) * dist;
      const bz = Math.cos(ang) * dist;
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(2.6, bh, 2.6), bldgMat);
      bldg.position.set(bx, bh * 0.5, bz);
      this.sundownerGroup.add(bldg);

      const litStrip = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.25, 0.1), winMat);
      litStrip.position.set(bx, bh - 0.8, bz - 1.32);
      this.sundownerGroup.add(litStrip);
    }
    this.sundownerGroup.visible = false;
    this.root.add(this.sundownerGroup);

    // 4. 360 Boiler Room Overhead Ring Truss
    const ringTruss = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 0.14, 10, 48),
      new THREE.MeshStandardMaterial({
        color: '#ff2244',
        emissive: '#ff2244',
        emissiveIntensity: 1.5,
      }),
    );
    ringTruss.rotation.x = Math.PI / 2;
    ringTruss.position.set(0, 4.9, 0.4);
    this.boilerHaloGroup.add(ringTruss);
    this.boilerHaloGroup.visible = false;
    this.root.add(this.boilerHaloGroup);

    // 5. Intimate Lounge Warm String Bulbs
    for (let i = 0; i < 13; i++) {
      const u = i / 12 - 0.5;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 10, 10),
        new THREE.MeshStandardMaterial({
          color: '#fde68a',
          emissive: '#f59e0b',
          emissiveIntensity: 2.0,
        }),
      );
      bulb.position.set(u * 9.6, 4.45 - Math.cos(u * Math.PI) * 0.55, 2.45 + Math.abs(u) * 1.4);
      this.loungeGroup.add(bulb);
    }
    this.loungeGroup.visible = false;
    this.root.add(this.loungeGroup);
  }

  private buildClubHall(): void {
    const brickTex = createBrickWallTexture();
    const wallMat = new THREE.MeshStandardMaterial({
      map: brickTex,
      color: '#2e3446',
      roughness: 0.88,
      metalness: 0.08,
    });

    // Left & Right brick walls enclosing the club hall
    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 9.6, 30), wallMat);
      sideWall.position.set(side * 12.8, 4.8, 5.5);
      this.clubHallGroup.add(sideWall);
    }

    // Back brick wall behind the crowd & DJ backdrop brick wall
    const rearCrowdWall = new THREE.Mesh(new THREE.BoxGeometry(26, 9.6, 0.4), wallMat);
    rearCrowdWall.position.set(0, 4.8, 16.5);
    this.clubHallGroup.add(rearCrowdWall);

    const stageBackWall = new THREE.Mesh(new THREE.BoxGeometry(26, 9.6, 0.4), wallMat);
    stageBackWall.position.set(0, 4.8, -3.2);
    this.clubHallGroup.add(stageBackWall);

    // Subtle dark club ceiling trusses/rafters
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 22),
      new THREE.MeshBasicMaterial({ color: '#04060d', side: THREE.DoubleSide }),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 9.2, 6.2);
    this.clubHallGroup.add(ceiling);

    // Glowing Green EXIT door signs along side & rear emergency doors (like real clubs)
    const exitCanvas = document.createElement('canvas');
    exitCanvas.width = 128;
    exitCanvas.height = 48;
    const ectx = exitCanvas.getContext('2d');
    if (ectx) {
      ectx.fillStyle = '#052e16';
      ectx.fillRect(0, 0, 128, 48);
      ectx.strokeStyle = '#22c55e';
      ectx.lineWidth = 4;
      ectx.strokeRect(2, 2, 124, 44);
      ectx.fillStyle = '#4ade80';
      ectx.font = 'bold 28px Inter, system-ui, sans-serif';
      ectx.textAlign = 'center';
      ectx.textBaseline = 'middle';
      ectx.fillText('EXIT', 64, 25);
    }
    const exitTex = new THREE.CanvasTexture(exitCanvas);
    const exitMat = new THREE.MeshBasicMaterial({ map: exitTex });
    const doorMat = new THREE.MeshStandardMaterial({ color: '#0a0c14', roughness: 0.7 });

    const exitPlacements: Array<[number, number, number]> = [
      [-12.5, 2.5, Math.PI / 2],
      [12.5, 2.5, -Math.PI / 2],
      [-12.5, 10.2, Math.PI / 2],
      [12.5, 10.2, -Math.PI / 2],
      [-6.5, 16.2, Math.PI],
      [6.5, 16.2, Math.PI],
    ];
    for (const [ex, ez, ry] of exitPlacements) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.08), doorMat);
      door.position.set(ex, 1.1, ez);
      door.rotation.y = ry;
      this.clubHallGroup.add(door);

      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.22), exitMat);
      sign.position.set(
        ex + Math.sin(ry) * 0.06,
        2.38,
        ez + Math.cos(ry) * 0.06,
      );
      sign.rotation.y = ry;
      this.clubHallGroup.add(sign);
    }

    // Back-wall Neon BAR sign + Lounge Display visible in First-Person DJ POV
    const barCanvas = document.createElement('canvas');
    barCanvas.width = 256;
    barCanvas.height = 96;
    const bctx = barCanvas.getContext('2d');
    if (bctx) {
      bctx.fillStyle = '#070911';
      bctx.fillRect(0, 0, 256, 96);
      bctx.fillStyle = '#e2e8f0';
      bctx.shadowColor = '#38bdf8';
      bctx.shadowBlur = 18;
      bctx.font = '800 54px Inter, system-ui, sans-serif';
      bctx.textAlign = 'center';
      bctx.textBaseline = 'middle';
      bctx.fillText('BAR', 128, 46);
    }
    const barSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.78),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(barCanvas) }),
    );
    barSign.position.set(0, 3.25, 16.25);
    barSign.rotation.y = Math.PI;
    this.clubHallGroup.add(barSign);

    const barCounter = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.15, 0.9),
      new THREE.MeshStandardMaterial({ color: '#111626', roughness: 0.45 }),
    );
    barCounter.position.set(0, 0.58, 15.8);
    this.clubHallGroup.add(barCounter);

    const backVisualScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 1.8),
      new THREE.MeshBasicMaterial({ map: this.visualWallTex.texture, toneMapped: false }),
    );
    backVisualScreen.position.set(0, 5.2, 16.25);
    backVisualScreen.rotation.y = Math.PI;
    this.clubHallGroup.add(backVisualScreen);

    // Two Large Angled Side Projection Screens flanking the dancefloor (like Image 2)
    for (const side of [-1, 1]) {
      const sideScreenFrame = new THREE.Group();
      sideScreenFrame.position.set(side * 10.6, 3.6, 2.2);
      sideScreenFrame.rotation.y = side < 0 ? 0.34 : -0.34;

      const backing = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 3.3, 4.4),
        new THREE.MeshStandardMaterial({ color: '#070910', roughness: 0.7 }),
      );
      sideScreenFrame.add(backing);

      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(4.2, 3.1),
        new THREE.MeshBasicMaterial({ map: this.visualWallTex.texture, toneMapped: false }),
      );
      face.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      face.position.x = side < 0 ? 0.08 : -0.08;
      sideScreenFrame.add(face);

      this.clubHallGroup.add(sideScreenFrame);
    }

    // Hanging Overhead Circular LED Halo Ring above the crowd/dancefloor (Image 2 signature)
    const haloRing = new THREE.Mesh(
      new THREE.CylinderGeometry(5.4, 5.4, 1.25, 48, 1, true),
      new THREE.MeshBasicMaterial({
        map: this.visualWallTex.texture,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
    haloRing.position.set(0, 6.2, 5.4);
    this.clubHallGroup.add(haloRing);

    const haloTrussRim = new THREE.Mesh(
      new THREE.TorusGeometry(5.42, 0.08, 8, 48),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.8, roughness: 0.25 }),
    );
    haloTrussRim.rotation.x = Math.PI / 2;
    haloTrussRim.position.set(0, 6.84, 5.4);
    this.clubHallGroup.add(haloTrussRim);

    this.clubHallGroup.visible = false;
    this.root.add(this.clubHallGroup);
  }

  private buildDjSetup(): void {
    const g = this.setupGroups.dj;

    // Pro Club DJ Booth Table (wide enough for 4-CDJ + 4-channel club mixer setup)
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(3.46, 0.96, 0.98),
      new THREE.MeshStandardMaterial({ color: '#0d1018', roughness: 0.45, metalness: 0.4 }),
    );
    desk.position.set(0, 1.33, 0.84);
    g.add(desk);

    // Matte slate brushed top deck surface
    const topPlate = new THREE.Mesh(
      new THREE.BoxGeometry(3.52, 0.04, 1.04),
      new THREE.MeshStandardMaterial({ color: '#171b28', roughness: 0.3, metalness: 0.65 }),
    );
    topPlate.position.set(0, 1.82, 0.84);
    g.add(topPlate);

    // Subtle crisp booth rim strip separating booth & audience rail
    const railEdge = new THREE.Mesh(
      new THREE.BoxGeometry(3.56, 0.035, 0.04),
      new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.75, roughness: 0.25 }),
    );
    railEdge.position.set(0, 1.84, 1.34);
    g.add(railEdge);

    const deckTexA = createDeckFaceplateTexture('DECK A', '#00f0ff');
    const deckTexB = createDeckFaceplateTexture('DECK B', '#ff2e93');
    const mixerFaceplateTex = createMixerFaceplateTexture();

    // Build CDJ / Vinyl Deck (inner primary decks have reactive Tonearms, Platters, Tempo, Play/Cue)
    const buildDeck = (x: number, isLeft: boolean, isPrimary: boolean) => {
      const deckGroup = new THREE.Group();
      deckGroup.position.set(x, 1.86, 0.82);

      const chassis = new THREE.Mesh(
        new THREE.BoxGeometry(0.64, 0.07, 0.72),
        new THREE.MeshStandardMaterial({ color: '#0c0e16', roughness: 0.35, metalness: 0.55 }),
      );
      deckGroup.add(chassis);

      // Hardware MIDI / CDJ Silkscreen Faceplate
      const deckTop = new THREE.Mesh(
        new THREE.PlaneGeometry(0.634, 0.714),
        new THREE.MeshBasicMaterial({ map: isLeft ? deckTexA : deckTexB, toneMapped: false }),
      );
      deckTop.position.set(0, 0.036, 0);
      deckTop.rotation.set(-Math.PI / 2, Math.PI, 0);
      deckGroup.add(deckTop);

      // Spinning vinyl / jog platter (middle-front near DJ hands)
      const platter = new THREE.Group();
      platter.position.set(0, 0.045, -0.04);

      const vinyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.02, 36),
        new THREE.MeshStandardMaterial({ color: '#06070c', roughness: 0.22, metalness: 0.48 }),
      );
      platter.add(vinyl);

      // Vinyl groove rings
      for (const r of [0.14, 0.17, 0.198]) {
        const groove = new THREE.Mesh(
          new THREE.RingGeometry(r - 0.004, r, 32),
          new THREE.MeshBasicMaterial({
            color: '#1e293b',
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.55,
          }),
        );
        groove.rotation.x = -Math.PI / 2;
        groove.position.y = 0.0115;
        platter.add(groove);
      }

      // Colored Center Record Label / Jog LCD ring
      const labelMat = new THREE.MeshStandardMaterial({
        color: isLeft ? '#0891b2' : '#db2777',
        emissive: isLeft ? '#00f0ff' : '#ff2e93',
        emissiveIntensity: 0.65,
        roughness: 0.35,
      });
      const recordLabel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.074, 0.074, 0.022, 24),
        labelMat,
      );
      platter.add(recordLabel);

      // Chrome Center Spindle
      const spindle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 0.042, 10),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.15 }),
      );
      spindle.position.y = 0.018;
      platter.add(spindle);

      const ringMat = new THREE.MeshStandardMaterial({
        color: isLeft ? '#00f0ff' : '#ff2e93',
        emissive: isLeft ? '#00f0ff' : '#ff2e93',
        emissiveIntensity: 1.8,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.007, 8, 36), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.004;
      platter.add(ring);

      // Visual cue stripe across jog/vinyl
      const marker = new THREE.Mesh(
        new THREE.BoxGeometry(0.135, 0.006, 0.018),
        new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.95 }),
      );
      marker.position.set(0.105, 0.013, 0);
      platter.add(marker);

      deckGroup.add(platter);

      // Pivoting Turntable Tonearm + Headshell
      const tonearmPivot = new THREE.Group();
      tonearmPivot.position.set(isLeft ? 0.245 : -0.245, 0.068, -0.22);

      const armPost = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.028, 0.04, 12),
        new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.85, roughness: 0.2 }),
      );
      tonearmPivot.add(armPost);

      const armTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.007, 0.007, 0.24, 8),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.15 }),
      );
      armTube.rotation.x = Math.PI / 2;
      armTube.position.set(0, 0.014, 0.115);
      tonearmPivot.add(armTube);

      const headshell = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.014, 0.044),
        new THREE.MeshStandardMaterial({
          color: '#1e293b',
          emissive: isLeft ? '#00f0ff' : '#ff2e93',
          emissiveIntensity: 0.7,
        }),
      );
      headshell.position.set(0, 0.01, 0.24);
      tonearmPivot.add(headshell);

      deckGroup.add(tonearmPivot);

      // Raised Angled Pioneer-style Waveform Display at upper/far edge facing DJ
      const screenMount = new THREE.Group();
      screenMount.position.set(0, 0.09, 0.24);
      screenMount.rotation.y = Math.PI;

      const screenTilt = new THREE.Group();
      screenTilt.rotation.x = -0.52;

      const bezel = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.22, 0.025),
        new THREE.MeshStandardMaterial({ color: '#090b12', roughness: 0.4, metalness: 0.5 }),
      );
      screenTilt.add(bezel);

      const cdjScreenMat = new THREE.MeshBasicMaterial({
        map: isLeft ? this.cdjScreenA.texture : this.cdjScreenB.texture,
        toneMapped: false,
      });
      const lcdFace = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.19), cdjScreenMat);
      lcdFace.position.z = 0.014;
      screenTilt.add(lcdFace);

      screenMount.add(screenTilt);
      deckGroup.add(screenMount);

      // Physical Tempo Pitch Fader (along left side scale: +0.265 in Stage POV left)
      const tempoKnob = new THREE.Mesh(
        new THREE.BoxGeometry(0.036, 0.022, 0.028),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.55, roughness: 0.25 }),
      );
      tempoKnob.position.set(0.265, 0.044, 0.0);
      deckGroup.add(tempoKnob);

      // Backlit PLAY / PAUSE & CUE circular DJ transport buttons at front-left
      const playMat = new THREE.MeshStandardMaterial({
        color: '#166534',
        emissive: '#22c55e',
        emissiveIntensity: 0.9,
      });
      const playBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.014, 18), playMat);
      playBtn.position.set(0.245, 0.041, -0.275);
      deckGroup.add(playBtn);

      const cueMat = new THREE.MeshStandardMaterial({
        color: '#9a3412',
        emissive: '#f97316',
        emissiveIntensity: 0.5,
      });
      const cueBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.027, 0.014, 18), cueMat);
      cueBtn.position.set(0.172, 0.041, -0.275);
      deckGroup.add(cueBtn);

      // SYNC & LOOP hardware buttons upper right edge (-X in Stage POV)
      for (const [bx, bz, col] of [
        [-0.248, 0.07, '#38bdf8'],
        [-0.248, 0.145, '#f59e0b'],
      ] as const) {
        const hwBtn = new THREE.Mesh(
          new THREE.BoxGeometry(0.046, 0.012, 0.03),
          new THREE.MeshStandardMaterial({ color: '#1e293b', emissive: col, emissiveIntensity: 0.7 }),
        );
        hwBtn.position.set(bx, 0.04, bz);
        deckGroup.add(hwBtn);
      }

      // Colorful Performance Hot-Cue Pads at front edge closest to DJ
      const padColors = ['#ef4444', '#f59e0b', '#10b981', '#00f0ff'];
      for (let p = 0; p < 4; p++) {
        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(0.062, 0.012, 0.048),
          new THREE.MeshStandardMaterial({
            color: '#1e293b',
            emissive: padColors[p],
            emissiveIntensity: 0.95,
          }),
        );
        pad.position.set(0.04 - p * 0.088, 0.04, -0.295);
        deckGroup.add(pad);
      }

      if (isPrimary) {
        if (isLeft) {
          this.leftPlatter = platter;
          this.leftTonearm = tonearmPivot;
          this.leftRingMat = ringMat;
          this.tempoFaderA = tempoKnob;
          this.playBtnMatA = playMat;
          this.cueBtnMatA = cueMat;
        } else {
          this.rightPlatter = platter;
          this.rightTonearm = tonearmPivot;
          this.rightRingMat = ringMat;
          this.tempoFaderB = tempoKnob;
          this.playBtnMatB = playMat;
          this.cueBtnMatB = cueMat;
        }
      }

      g.add(deckGroup);
    };

    // 4-Deck Pro Club Layout (inner primary Deck A/B + outer CDJ 3/4)
    buildDeck(0.72, true, true);
    buildDeck(-0.72, false, true);
    buildDeck(1.38, true, false);
    buildDeck(-1.38, false, false);

    // Center 4-Channel DJ Mixer
    const mixer = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.075, 0.72),
      new THREE.MeshStandardMaterial({ color: '#0b0e16', roughness: 0.35, metalness: 0.6 }),
    );
    mixer.position.set(0, 1.86, 0.82);
    g.add(mixer);

    // Silkscreened Mixer Faceplate with channel strips, dial scales & crossfader scale
    const mixerTop = new THREE.Mesh(
      new THREE.PlaneGeometry(0.676, 0.716),
      new THREE.MeshBasicMaterial({ map: mixerFaceplateTex, toneMapped: false }),
    );
    mixerTop.position.set(0, 1.899, 0.82);
    mixerTop.rotation.set(-Math.PI / 2, Math.PI, 0);
    g.add(mixerTop);

    // Channel faders (front near DJ) & 3-Band EQ + Filter Knobs with white dial pointer notches
    for (let c = 0; c < 4; c++) {
      // c=0 (CH1 left +0.21), c=1 (CH2 Deck A +0.07), c=2 (CH3 Deck B -0.07), c=3 (CH4 right -0.21)
      const cx = 0.21 - c * 0.14;
      const isDeckA = c === 1;
      const isDeckB = c === 2;

      const fader = new THREE.Mesh(
        new THREE.BoxGeometry(0.036, 0.026, 0.044),
        new THREE.MeshStandardMaterial({
          color: isDeckA || isDeckB ? '#f8fafc' : '#64748b',
          metalness: 0.45,
          roughness: 0.3,
        }),
      );
      fader.position.set(cx, 1.912, isDeckA || isDeckB ? 0.705 : 0.61);
      g.add(fader);

      if (isDeckA) this.chFaderA = fader;
      if (isDeckB) this.chFaderB = fader;

      for (let k = 0; k < 4; k++) {
        const knobGroup = new THREE.Group();
        knobGroup.position.set(cx, 1.912, 0.8 + k * 0.08);

        const isFilter = k === 3;
        const capMat = new THREE.MeshStandardMaterial({
          color: isFilter ? '#0f172a' : '#181c26',
          emissive: isFilter ? '#0ea5e9' : '#000000',
          emissiveIntensity: isFilter ? 0.14 : 0,
          roughness: 0.42,
          metalness: 0.35,
        });
        const knobCap = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.026, 16), capMat);
        knobGroup.add(knobCap);

        // Subtle metallic trim ring on Filter pots
        if (isFilter) {
          const trimRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.019, 0.0025, 6, 16),
            new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
          );
          trimRing.rotation.x = Math.PI / 2;
          trimRing.position.y = -0.01;
          knobGroup.add(trimRing);
        }

        // Crisp white radial pointer bar on top of each knob so rotation shows clearly
        const pointer = new THREE.Mesh(
          new THREE.BoxGeometry(0.0045, 0.004, 0.015),
          new THREE.MeshBasicMaterial({ color: '#f8fafc' }),
        );
        pointer.position.set(0, 0.014, 0.005);
        knobGroup.add(pointer);

        g.add(knobGroup);

        if (isDeckA) {
          this.chKnobsA.push(knobGroup);
          if (isFilter) this.chFilterMatA = capMat;
        }
        if (isDeckB) {
          this.chKnobsB.push(knobGroup);
          if (isFilter) this.chFilterMatB = capMat;
        }
      }
    }

    // Crossfader closest to DJ chest (realistic matte metal cap + white center notch)
    this.djCrossfader = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.024, 0.028),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.5 }),
    );
    const xfStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.005, 0.004, 0.028),
      new THREE.MeshBasicMaterial({ color: '#f8fafc' }),
    );
    xfStripe.position.y = 0.013;
    this.djCrossfader.add(xfStripe);
    this.djCrossfader.position.set(0, 1.91, 0.54);
    g.add(this.djCrossfader);

    // Dual 8-Segment LED VU Meters on Mixer center
    for (let i = 0; i < 8; i++) {
      const col = i < 5 ? '#22c55e' : i < 7 ? '#eab308' : '#ef4444';
      const makeLed = (x: number) => {
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.1,
        });
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.014, 0.02), mat);
        led.position.set(x, 1.905, 0.8 + i * 0.032);
        g.add(led);
        return led;
      };
      this.djVuBarsL.push(makeLed(0.014));
      this.djVuBarsR.push(makeLed(-0.014));
    }

    // Center Raised SET TIME Monitor behind mixer (facing DJ POV, like Image 3)
    const timerMount = new THREE.Group();
    timerMount.position.set(0, 2.02, 1.24);
    timerMount.rotation.y = Math.PI;

    const timerTilt = new THREE.Group();
    timerTilt.rotation.x = -0.36;

    const timerBezel = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.34, 0.03),
      new THREE.MeshStandardMaterial({ color: '#05070c', roughness: 0.35, metalness: 0.6 }),
    );
    timerTilt.add(timerBezel);

    const timerFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.54, 0.3),
      new THREE.MeshBasicMaterial({ map: this.setTimerTex.texture, toneMapped: false }),
    );
    timerFace.position.z = 0.017;
    timerTilt.add(timerFace);
    timerMount.add(timerTilt);
    g.add(timerMount);

    // Booth Monitor Speakers flanking wider 4-CDJ booth
    for (const side of [-1.92, 1.92]) {
      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.07, 1.15, 10),
        new THREE.MeshStandardMaterial({ color: '#1b1f2c', metalness: 0.7 }),
      );
      stand.position.set(side, 1.42, 0.85);
      g.add(stand);

      const cab = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.56, 0.36),
        new THREE.MeshStandardMaterial({ color: '#10121b', roughness: 0.6 }),
      );
      cab.position.set(side, 2.02, 0.85);
      cab.rotation.y = side < 0 ? -0.45 : 0.45;
      g.add(cab);

      const woofer = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.13, 0.04, 20),
        new THREE.MeshStandardMaterial({ color: '#272c3f', roughness: 0.4, metalness: 0.3 }),
      );
      woofer.rotation.x = Math.PI / 2;
      woofer.position.set(side + (side < 0 ? 0.07 : -0.07), 1.94, 0.72);
      woofer.rotation.z = side < 0 ? 0.45 : -0.45;
      g.add(woofer);
      this.boothWoofers.push(woofer);
    }

    // Headphones resting cleanly on outer right booth corner (clear of all 4 CDJs)
    const hpBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.016, 8, 20, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3, metalness: 0.6 }),
    );
    hpBand.rotation.x = Math.PI / 2;
    hpBand.rotation.z = 0.4;
    hpBand.position.set(-1.68, 1.88, 0.56);
    g.add(hpBand);
  }

  private buildVocalSetup(): void {
    const g = this.setupGroups.vocal;

    const standMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.9,
      roughness: 0.18,
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.04, 24), standMat);
    base.position.set(0, 0.87, 0.82);
    g.add(base);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 1.38, 12), standMat);
    pole.position.set(0, 1.56, 0.82);
    g.add(pole);

    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 10), standMat);
    boom.rotation.x = 0.8;
    boom.position.set(0, 2.26, 0.7);
    g.add(boom);

    const micBody = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.028, 0.16, 16), standMat);
    micBody.position.set(0, 2.34, 0.56);
    micBody.rotation.x = 0.35;
    g.add(micBody);

    this.micGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffd166',
      emissive: '#ff6b35',
      emissiveIntensity: 1.5,
      metalness: 0.4,
      roughness: 0.25,
    });
    const capsule = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 16), this.micGlowMat);
    capsule.position.set(0, 2.43, 0.53);
    g.add(capsule);

    // Dual Floor Wedge Monitors
    for (const x of [-0.9, 0.9]) {
      const wedge = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.28, 0.42),
        new THREE.MeshStandardMaterial({ color: '#12141e', roughness: 0.6 }),
      );
      wedge.position.set(x, 0.98, 1.5);
      wedge.rotation.x = -0.35;
      wedge.rotation.y = x < 0 ? 0.28 : -0.28;
      g.add(wedge);
    }

    // Glowing Spotlight Halo Ring behind vocalist
    this.vocalHaloMat = new THREE.MeshStandardMaterial({
      color: '#ff2a85',
      emissive: '#ff2a85',
      emissiveIntensity: 1.3,
    });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.045, 12, 48), this.vocalHaloMat);
    halo.position.set(0, 2.3, -0.75);
    g.add(halo);
  }

  private buildGuitarSetup(): void {
    const g = this.setupGroups.guitar;

    // 4x12 Guitar Amp Cabinet + Tube Head
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.96, 0.48),
      new THREE.MeshStandardMaterial({ color: '#131318', roughness: 0.7 }),
    );
    cab.position.set(-1.35, 1.33, 0.35);
    cab.rotation.y = 0.35;
    g.add(cab);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.34, 0.42),
      new THREE.MeshStandardMaterial({ color: '#1b1614', roughness: 0.45, metalness: 0.3 }),
    );
    head.position.set(-1.35, 1.98, 0.35);
    head.rotation.y = 0.35;
    g.add(head);

    // Amp grill tube glow
    const tubeStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.12, 0.04),
      new THREE.MeshStandardMaterial({ color: '#ff8800', emissive: '#ff5500', emissiveIntensity: 2.0 }),
    );
    tubeStrip.position.set(-1.26, 1.98, 0.55);
    tubeStrip.rotation.y = 0.35;
    g.add(tubeStrip);

    // 4 Speaker cones on cab front
    for (const dx of [-0.2, 0.2]) {
      for (const dy of [-0.2, 0.2]) {
        const cone = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.15, 0.03, 18),
          new THREE.MeshStandardMaterial({ color: '#262833', roughness: 0.5 }),
        );
        cone.rotation.x = Math.PI / 2;
        cone.rotation.z = -0.35;
        cone.position.set(-1.35 + dx * 0.94 + 0.08, 1.33 + dy, 0.58 - dx * 0.34);
        g.add(cone);
        this.ampSpeakers.push(cone);
      }
    }

    // FX Pedalboard on floor in front of player
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.07, 0.46),
      new THREE.MeshStandardMaterial({ color: '#1b1f29', metalness: 0.6, roughness: 0.3 }),
    );
    board.position.set(0.05, 0.89, 1.15);
    board.rotation.x = 0.14;
    g.add(board);

    const pedalColors = ['#ff2244', '#00f0ff', '#22c55e', '#f59e0b', '#a855f7'];
    for (let i = 0; i < 5; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: pedalColors[i],
        emissive: pedalColors[i],
        emissiveIntensity: 1.0,
      });
      const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 0.24), mat);
      pedal.position.set(-0.38 + i * 0.21, 0.95, 1.15);
      pedal.rotation.x = 0.14;
      g.add(pedal);
      this.pedalMats.push(mat);
    }

    // Vocal mic stand slightly off-center
    const standMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.2 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 1.4, 10), standMat);
    pole.position.set(0.65, 1.55, 0.92);
    g.add(pole);
    const mic = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 12), standMat);
    mic.position.set(0.65, 2.27, 0.86);
    g.add(mic);
  }

  private buildPianoSetup(): void {
    const g = this.setupGroups.piano;

    // Sleek Stage Keyboard Body
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 0.18, 0.72),
      new THREE.MeshStandardMaterial({ color: '#121012', roughness: 0.18, metalness: 0.5 }),
    );
    body.position.set(0, 1.66, 0.78);
    g.add(body);

    // Legs
    const legMat = new THREE.MeshStandardMaterial({ color: '#1e1b18', metalness: 0.7, roughness: 0.3 });
    for (const lx of [-1.02, 1.02]) {
      for (const lz of [0.54, 1.02]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.82, 10), legMat);
        leg.position.set(lx, 1.24, lz);
        g.add(leg);
      }
    }

    // Keybed + 24 visible stylized keys
    for (let k = 0; k < 24; k++) {
      const key = new THREE.Mesh(
        new THREE.BoxGeometry(0.078, 0.035, 0.24),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2 }),
      );
      key.position.set(-0.98 + k * 0.085, 1.76, 0.62);
      g.add(key);
      this.pianoKeys.push(key);

      if (k % 7 !== 2 && k % 7 !== 6 && k < 23) {
        const blackKey = new THREE.Mesh(
          new THREE.BoxGeometry(0.046, 0.04, 0.15),
          new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3 }),
        );
        blackKey.position.set(-0.94 + k * 0.085, 1.785, 0.68);
        g.add(blackKey);
      }
    }

    // Warm reactive under-glow strip
    this.pianoGlowMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 1.2,
    });
    const glow = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.03, 0.04), this.pianoGlowMat);
    glow.position.set(0, 1.58, 1.13);
    g.add(glow);

    // Warm lounge lamps
    for (const side of [-1.65, 1.65]) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.45, 10), legMat);
      stand.position.set(side, 1.57, 0.45);
      g.add(stand);

      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.22, 0.24, 16),
        new THREE.MeshStandardMaterial({
          color: '#fde68a',
          emissive: '#f59e0b',
          emissiveIntensity: 1.4,
        }),
      );
      shade.position.set(side, 2.34, 0.45);
      g.add(shade);
    }
  }

  private buildStandupSetup(): void {
    const g = this.setupGroups.standup;

    // Classic exposed brick comedy / poetry club wall behind performer
    const brickTex = createBrickWallTexture();
    brickTex.repeat.set(3.2, 1.5);
    const brickWall = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 3.2, 0.14),
      new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.9, metalness: 0.05 }),
    );
    brickWall.position.set(0, 2.45, -0.82);
    g.add(brickWall);

    // Warm crimson velvet stage drapes framing left & right wings
    const velvetMat = new THREE.MeshStandardMaterial({
      color: '#5c0e19',
      roughness: 0.85,
      metalness: 0.04,
    });
    for (const side of [-1, 1]) {
      for (let pleat = 0; pleat < 4; pleat++) {
        const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.4, 10), velvetMat);
        fold.position.set(side * (2.35 + pleat * 0.24), 2.55, -0.68 + (pleat % 2) * 0.06);
        g.add(fold);
      }
    }

    // Glowing "LIVE STAND-UP" marquee sign on the brick wall
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 160;
    const sctx = signCanvas.getContext('2d');
    if (sctx) {
      sctx.fillStyle = '#14080b';
      sctx.fillRect(0, 0, 512, 160);
      sctx.strokeStyle = '#f59e0b';
      sctx.lineWidth = 8;
      sctx.strokeRect(10, 10, 492, 140);
      sctx.shadowColor = '#ff6b35';
      sctx.shadowBlur = 18;
      sctx.fillStyle = '#fef3c7';
      sctx.font = '900 50px Inter, system-ui, sans-serif';
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      sctx.fillText('LIVE ON STAGE', 256, 82);
    }
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.6),
      new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false }),
    );
    signBoard.position.set(0, 3.05, -0.74);
    g.add(signBoard);

    // Classic upright chrome stand-up mic stand at center stage
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      metalness: 0.92,
      roughness: 0.16,
    });
    const castMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      metalness: 0.55,
      roughness: 0.45,
    });
    const micBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.04, 24), castMat);
    micBase.position.set(0, 0.87, 0.64);
    g.add(micBase);

    const micPole = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.022, 1.36, 12), chromeMat);
    micPole.position.set(0, 1.56, 0.64);
    g.add(micPole);

    const micBody = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.02, 0.18, 14), castMat);
    micBody.position.set(0, 2.28, 0.61);
    micBody.rotation.x = 0.55;
    g.add(micBody);

    this.standupMicGlowMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#f59e0b',
      emissiveIntensity: 0.9,
      metalness: 0.65,
      roughness: 0.25,
    });
    const micCapsule = new THREE.Mesh(new THREE.SphereGeometry(0.044, 16, 16), this.standupMicGlowMat);
    micCapsule.position.set(0, 2.35, 0.56);
    g.add(micCapsule);

    // Tall Wooden Comedy Barstool + Water Glass
    const woodMat = new THREE.MeshStandardMaterial({ color: '#4a2e1b', roughness: 0.55 });
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.07, 20), woodMat);
    seat.position.set(0.86, 1.62, 0.16);
    g.add(seat);
    for (const [lx, lz] of [
      [-0.14, -0.14],
      [0.14, -0.14],
      [-0.14, 0.14],
      [0.14, 0.14],
    ]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.78, 8), woodMat);
      leg.position.set(0.86 + lx * 1.15, 1.24, 0.16 + lz * 1.15);
      leg.rotation.z = -lx * 0.14;
      leg.rotation.x = lz * 0.14;
      g.add(leg);
    }
    const footRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.014, 8, 20), chromeMat);
    footRing.rotation.x = Math.PI / 2;
    footRing.position.set(0.86, 1.12, 0.16);
    g.add(footRing);

    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.036, 0.14, 14),
      new THREE.MeshStandardMaterial({
        color: '#bae6fd',
        transparent: true,
        opacity: 0.65,
        roughness: 0.1,
      }),
    );
    glass.position.set(0.86, 1.72, 0.16);
    g.add(glass);

    // Dedicated warm stage follow-spot directly on the Stand-Up performer + glowing floor pool
    this.standupSpotLight = new THREE.PointLight('#fff4dc', 5.8, 7.5, 1.4);
    this.standupSpotLight.position.set(0, 3.6, 0.45);
    g.add(this.standupSpotLight);

    const spotBeamGeo = new THREE.ConeGeometry(1.25, 3.4, 24, 1, true);
    spotBeamGeo.translate(0, -1.7, 0);
    this.standupSpotConeMat = new THREE.MeshBasicMaterial({
      color: '#fff1c9',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const spotBeam = new THREE.Mesh(spotBeamGeo, this.standupSpotConeMat);
    spotBeam.position.set(0, 4.25, 0.24);
    spotBeam.rotation.x = -0.05;
    g.add(spotBeam);

    this.standupPoolMat = new THREE.MeshBasicMaterial({
      color: '#fef3c7',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const spotPool = new THREE.Mesh(new THREE.CircleGeometry(1.35, 32), this.standupPoolMat);
    spotPool.rotation.x = -Math.PI / 2;
    spotPool.position.set(0, 0.858, 0.28);
    g.add(spotPool);
  }

  public setVenue(venue: VenueId): void {
    this.activeVenue = venue;
    this.wallGroup.visible = venue !== 'boiler360' && venue !== 'auditorium';
    this.clubHallGroup.visible = venue === 'club' || venue === 'lounge';
    this.dayAfterGroup.visible = venue === 'dayafterland';
    this.beachGroup.visible = venue === 'beach';
    this.sundownerGroup.visible = venue === 'sundowner';
    this.boilerHaloGroup.visible = venue === 'boiler360';
    this.loungeGroup.visible = venue === 'lounge' || venue === 'beach' || venue === 'sundowner';
    this.laserGroup.visible = venue !== 'auditorium';
    this.drumBackline.visible = this.activeSetup !== 'dj' && this.activeSetup !== 'standup' && venue !== 'auditorium';

    // Update sky dome, floor, stage material, and lighting brightness per scenario
    if (venue === 'beach') {
      this.paintSky('#0284c7', '#38bdf8', '#fed7aa');
      this.floorMat.color.set('#dfb773');
      this.floorMat.roughness = 0.85;
      this.floorMat.metalness = 0.05;
      this.stageMat.color.set('#8b5a2b');
      this.floorGridMat.opacity = 0.08;
      this.sunLight.color.set('#fff3c4');
      this.sunLight.intensity = 2.1;
      this.hemiLight.color.set('#7dd3fc');
      this.hemiLight.groundColor.set('#d9a95b');
      this.hemiLight.intensity = 1.55;
      this.ambientLight.intensity = 1.4;
      this.crowdFillLight.intensity = 3.2;
      this.scene.fog = new THREE.FogExp2('#bae6fd', 0.011);
    } else if (venue === 'sundowner') {
      this.paintSky('#2e1065', '#db2777', '#fb923c');
      this.floorMat.color.set('#382623');
      this.floorMat.roughness = 0.45;
      this.floorMat.metalness = 0.2;
      this.stageMat.color.set('#4a3028');
      this.floorGridMat.opacity = 0.16;
      this.sunLight.color.set('#fdba74');
      this.sunLight.intensity = 1.95;
      this.hemiLight.color.set('#f472b6');
      this.hemiLight.groundColor.set('#431407');
      this.hemiLight.intensity = 1.45;
      this.ambientLight.intensity = 1.35;
      this.crowdFillLight.intensity = 4.2;
      this.scene.fog = new THREE.FogExp2('#7c2d12', 0.014);
    } else if (venue === 'dayafterland') {
      this.paintSky('#0f172a', '#312e81', '#6d28d9');
      this.floorMat.color.set('#1a2038');
      this.floorMat.roughness = 0.35;
      this.floorMat.metalness = 0.35;
      this.stageMat.color.set('#222845');
      this.floorGridMat.opacity = 0.34;
      this.sunLight.color.set('#e0f2fe');
      this.sunLight.intensity = 1.55;
      this.hemiLight.color.set('#818cf8');
      this.hemiLight.groundColor.set('#1e1b4b');
      this.hemiLight.intensity = 1.35;
      this.ambientLight.intensity = 1.3;
      this.crowdFillLight.intensity = 5.2;
      this.scene.fog = new THREE.FogExp2('#1e1b4b', 0.016);
    } else if (venue === 'lounge') {
      this.paintSky('#1c1410', '#451a03', '#78350f');
      this.floorMat.color.set('#3b281d');
      this.floorMat.roughness = 0.52;
      this.floorMat.metalness = 0.12;
      this.stageMat.color.set('#4a3224');
      this.floorGridMat.opacity = 0.14;
      this.sunLight.color.set('#fde68a');
      this.sunLight.intensity = 1.45;
      this.hemiLight.color.set('#fbbf24');
      this.hemiLight.groundColor.set('#291810');
      this.hemiLight.intensity = 1.35;
      this.ambientLight.intensity = 1.45;
      this.crowdFillLight.intensity = 4.6;
      this.scene.fog = new THREE.FogExp2('#271911', 0.024);
    } else if (venue === 'auditorium') {
      // Dark seated auditorium hall with spotlight focused cleanly on the stage performer
      this.paintSky('#040307', '#09060e', '#120a16');
      this.floorMat.color.set('#1f0d14');
      this.floorMat.roughness = 0.92;
      this.floorMat.metalness = 0.04;
      this.stageMat.color.set('#362116');
      this.floorGridMat.opacity = 0;
      this.sunLight.color.set('#ffe9c7');
      this.sunLight.intensity = 0.28;
      this.hemiLight.color.set('#d9b88c');
      this.hemiLight.groundColor.set('#120a0d');
      this.hemiLight.intensity = 0.34;
      this.ambientLight.intensity = 0.42;
      this.crowdFillLight.intensity = 0.95;
      this.scene.fog = new THREE.FogExp2('#06050a', 0.022);
    } else {
      // club & boiler360 — crisp, bright modern club
      this.paintSky('#0b1024', '#1e1b4b', '#312e81');
      this.floorMat.color.set('#182038');
      this.floorMat.roughness = 0.35;
      this.floorMat.metalness = 0.35;
      this.stageMat.color.set('#202842');
      this.floorGridMat.opacity = 0.4;
      this.sunLight.color.set('#bae6fd');
      this.sunLight.intensity = 1.3;
      this.hemiLight.color.set('#7dd3fc');
      this.hemiLight.groundColor.set('#1e293b');
      this.hemiLight.intensity = 1.25;
      this.ambientLight.intensity = 1.15;
      this.crowdFillLight.intensity = 5.6;
      this.scene.fog = new THREE.FogExp2('#0b1020', 0.015);
    }
    this.applyDressing();
  }

  private applyDressing(): void {
    this.dressing.setVenue(this.activeVenue, this.floorMat, this.floorGrid);
  }

  private paintSky(top: string, mid: string, horizon: string): void {
    if (!this.skyCanvas || !this.skyTexture) return;
    const ctx = this.skyCanvas.getContext('2d');
    if (!ctx) return;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, top);
    grad.addColorStop(0.45, mid);
    grad.addColorStop(0.62, horizon);
    grad.addColorStop(1, horizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 256);
    this.skyTexture.needsUpdate = true;
  }

  public setArtistName(name: string): void {
    this.artistName = name.trim() || 'FRONTROW LIVE';
    this.renderArtistBanner();
  }

  public setStageLogo(dataUrl: string | null): void {
    this.visualWallTex.setLogoImage(dataUrl);
    if (!dataUrl) {
      this.stageLogoImg = null;
      this.renderArtistBanner();
      return;
    }
    const img = new Image();
    img.onload = () => {
      this.stageLogoImg = img;
      this.renderArtistBanner();
    };
    img.src = dataUrl;
  }

  public triggerCryo(): void {
    this.cryoLevel = 1.0;
  }

  public triggerStrobe(): void {
    this.strobeLevel = 1.0;
  }

  public toggleVisualsMode(): 'visuals' | 'logo' {
    return this.visualWallTex.toggleMode();
  }

  public getVisualsMode(): 'visuals' | 'logo' {
    return this.visualWallTex.getMode();
  }

  public getDeckPlatterObjects(): { deckA: THREE.Object3D; deckB: THREE.Object3D } | null {
    if (!this.leftPlatter || !this.rightPlatter) return null;
    return { deckA: this.leftPlatter, deckB: this.rightPlatter };
  }

  private renderArtistBanner(): void {
    if (!this.logoCanvas || !this.logoTexture) return;
    const ctx = this.logoCanvas.getContext('2d');
    if (!ctx) return;

    const theme = LIGHT_THEMES[this.activeTheme];
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(7, 9, 20, 0.88)';
    ctx.fillRect(4, 4, 504, 120);
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 500, 116);

    const grad = ctx.createLinearGradient(40, 0, 472, 0);
    grad.addColorStop(0, theme.primary);
    grad.addColorStop(1, theme.secondary);
    ctx.fillStyle = grad;
    ctx.textBaseline = 'middle';

    if (this.stageLogoImg) {
      const r = 40;
      const cx = 66;
      const cy = 64;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      const iw = this.stageLogoImg.width;
      const ih = this.stageLogoImg.height;
      const side = Math.min(iw, ih);
      ctx.drawImage(
        this.stageLogoImg,
        (iw - side) * 0.5,
        (ih - side) * 0.5,
        side,
        side,
        cx - r,
        cy - r,
        r * 2,
        r * 2,
      );
      ctx.restore();
      ctx.strokeStyle = theme.primary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 1, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = '800 42px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(this.artistName.toUpperCase().slice(0, 14), 124, 66);
    } else {
      ctx.font = '800 50px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.artistName.toUpperCase().slice(0, 16), 256, 66);
    }
    this.logoTexture.needsUpdate = true;
  }

  public setSetup(setup: StageSetupId): void {
    this.ensureSetupBuilt(setup);
    this.activeSetup = setup;
    (Object.keys(this.setupGroups) as StageSetupId[]).forEach((key) => {
      this.setupGroups[key].visible = key === setup;
    });
    this.drumBackline.visible = setup !== 'dj' && setup !== 'standup' && this.activeVenue !== 'auditorium';
  }

  public setTheme(theme: LightThemeId): void {
    this.activeTheme = theme;
    const t = LIGHT_THEMES[theme];
    const primary = new THREE.Color(t.primary);
    const secondary = new THREE.Color(t.secondary);
    const accent = new THREE.Color(t.accent);

    this.ambientLight.color.set(t.ambient);
    this.performerKeyLight.color.copy(primary);
    this.crowdWashLight.color.copy(secondary);

    this.stageTrimMat.color.copy(primary);
    this.stageTrimMat.emissive.copy(primary);

    this.spotRigs.forEach((rig, idx) => {
      const c = idx % 2 === 0 ? primary : secondary;
      rig.coneMat.color.copy(c);
    });

    this.laserMats.forEach((mat, idx) => {
      mat.color.copy(idx % 2 === 0 ? primary : accent);
    });

    this.eqBarMats.forEach((mat, idx) => {
      const mix = primary.clone().lerp(secondary, idx / 23);
      mat.color.copy(mix);
      mat.emissive.copy(mix);
    });

    this.dayAfterMats.forEach((m, i) => {
      const col = i % 2 === 0 ? primary : secondary;
      m.color.copy(col);
      m.emissive.copy(col);
    });
    this.setVenue(this.activeVenue);
    this.renderArtistBanner();
  }

  public update(
    frame: AudioFrame,
    elapsed: number,
    dt: number,
    mixer: MixerSnapshot | null = null,
    isDecksMode = false,
  ): void {
    const theme = LIGHT_THEMES[this.activeTheme];
    const hypeNorm = frame.hype / 100;

    this.dressing.update(frame, elapsed);

    // Stage lighting pulse + FX (in Auditorium keep house dark & spotlight focused on stage performer)
    if (this.activeVenue === 'auditorium') {
      this.stageTrimMat.emissiveIntensity = 0.25 + frame.rms * 0.4;
      this.performerKeyLight.color.set('#fff3d6');
      this.performerKeyLight.intensity = 5.4 + frame.rms * 2.4;
      this.crowdWashLight.intensity = 0.45 + hypeNorm * 0.85;
    } else {
      this.stageTrimMat.emissiveIntensity = 1.0 + frame.bass * 2.2 + frame.dropPulse * 2.0;
      this.performerKeyLight.color.set(theme.primary);
      this.performerKeyLight.intensity = 2.6 + frame.mid * 3.5 + frame.beatImpulse * 1.5;
      this.crowdWashLight.intensity = 3.8 + hypeNorm * 5.0 + frame.dropPulse * 5.0;
    }

    if (frame.isDrop && this.activeVenue === 'dayafterland') {
      this.cryoLevel = Math.max(this.cryoLevel, 0.9);
    }

    if (this.activeVenue === 'beach') {
      this.oceanWaveMesh.position.z = 11.4 + Math.sin(elapsed * 1.6) * 0.45;
      this.palmTrees.forEach((p, idx) => {
        p.rotation.z = Math.sin(elapsed * 1.1 + idx) * 0.035;
      });
    }

    this.dayAfterMats.forEach((m) => {
      m.emissiveIntensity = 1.0 + frame.bass * 2.0 + frame.dropPulse * 1.8;
    });

    // PA Subwoofers & Drum Backline thump with bass
    const subPulse = 1 + frame.bass * 0.22 + frame.beatImpulse * 0.14;
    this.subCones.forEach((c) => c.scale.set(subPulse, 1, subPulse));
    if (this.drumBackline.visible) {
      this.kickHeadMesh.scale.set(subPulse, 1, subPulse);
    }

    // Audience blinder pods flash on beat drops / build-ups
    const blinderGlow = frame.dropPulse > 0.2 || this.strobeLevel > 0.1
      ? 2.6 + frame.dropPulse * 2.0
      : 0.25 + frame.beatImpulse * 0.95;
    this.blinderMats.forEach((m) => {
      m.emissiveIntensity = blinderGlow;
    });

    if (this.cryoLevel > 0.01) {
      this.cryoLevel = Math.max(0, this.cryoLevel - dt * 0.72);
      const scaleY = 0.35 + (1 - Math.abs(this.cryoLevel - 0.5) * 2) * 0.95;
      this.cryoJets.forEach((j, idx) => {
        j.mesh.scale.set(1, scaleY + Math.sin(elapsed * 18 + idx) * 0.08, 1);
        j.mat.opacity = this.cryoLevel * 0.38;
      });
    } else {
      this.cryoJets.forEach((j) => {
        j.mat.opacity = 0;
      });
    }

    if (this.strobeLevel > 0.01) {
      this.strobeLevel = Math.max(0, this.strobeLevel - dt * 0.85);
      const flash = Math.sin(elapsed * 55) > 0 ? 1 : 0;
      this.strobeLight.intensity = flash * this.strobeLevel * 24;
    } else {
      this.strobeLight.intensity = 0;
    }

    // Sweeping spotlights synced to beatPhase & energy (or focused onto stand-up performer in Auditorium)
    const inAudi = this.activeVenue === 'auditorium';
    this.spotRigs.forEach((rig, idx) => {
      if (inAudi) {
        rig.pivot.rotation.z = rig.baseAngleZ * 0.35 + Math.sin(elapsed * 0.35 + idx) * 0.02;
        rig.pivot.rotation.x = -0.52;
        rig.coneMat.opacity = 0.12 + frame.rms * 0.08;
        rig.coneMat.color.set('#fff1c9');
        return;
      }

      const sweep = Math.sin(elapsed * rig.speed + rig.phase) * (0.25 + hypeNorm * 0.42);
      const nod = Math.cos(frame.beatPhase * 0.5 + rig.phase) * (0.12 + frame.energy * 0.22);
      rig.pivot.rotation.z = rig.baseAngleZ + sweep;
      rig.pivot.rotation.x = rig.baseAngleX + nod;

      const intensity = 0.05 + frame.energy * 0.11 + frame.beatImpulse * 0.07 + frame.dropPulse * 0.1;
      rig.coneMat.opacity = Math.min(0.32, intensity);

      // Subtle color shift on drop
      if (frame.dropPulse > 0.25 && idx % 2 === 1) {
        rig.coneMat.color.set(theme.accent);
      } else {
        rig.coneMat.color.set(idx % 2 === 0 ? theme.primary : theme.secondary);
      }
    });

    // Lasers activate as hype & highs climb or on drops
    const laserStrength = Math.max(0, (hypeNorm - 0.35) * 0.7 + frame.high * 0.45 + frame.dropPulse * 0.85);
    this.laserGroup.rotation.z = Math.sin(elapsed * 1.4) * 0.22;
    this.laserGroup.rotation.x = Math.sin(elapsed * 0.9) * 0.14;
    this.laserMats.forEach((mat, i) => {
      const flicker = 0.75 + 0.25 * Math.sin(elapsed * 14 + i * 2.1);
      mat.opacity = Math.min(0.65, laserStrength * 0.5 * flicker);
    });

    // Backdrop 24-band EQ wall along lower stage edge
    for (let i = 0; i < this.eqBars.length; i++) {
      const bar = this.eqBars[i];
      const val = frame.bars[i] ?? 0;
      const h = 0.2 + val * 1.9 + frame.dropPulse * 0.35;
      bar.scale.y = h;
      bar.position.y = 0.08 + h * 0.21;
      this.eqBarMats[i].emissiveIntensity = 0.65 + val * 2.2;
    }

    // Update animated CanvasTextures (~20fps when active, ~5fps when idle to save GPU texture uploads)
    const anyDeckPlaying = Boolean(isDecksMode && mixer && (mixer.deckA.playing || mixer.deckB.playing));
    const texInterval = frame.active || anyDeckPlaying ? 0.05 : 0.2;
    this.visualTexClock += dt;
    if (this.visualTexClock >= texInterval) {
      this.visualTexClock = 0;
      this.visualWallTex.update(frame, elapsed, this.activeTheme, this.artistName);
      if (this.activeSetup === 'dj') {
        const playA = isDecksMode && mixer ? mixer.deckA.playing : frame.active;
        const playB = isDecksMode && mixer ? mixer.deckB.playing : frame.active;
        const titleA = isDecksMode && mixer ? mixer.deckA.trackName : 'FRONTROW LIVE DECK A';
        const titleB = isDecksMode && mixer ? mixer.deckB.trackName : 'FRONTROW LIVE DECK B';
        const bpmA = isDecksMode && mixer ? Math.round(mixer.deckA.rate * frame.bpm) : frame.bpm;
        const bpmB = isDecksMode && mixer ? Math.round(mixer.deckB.rate * frame.bpm) : frame.bpm;
        this.cdjScreenA.update(frame.bass * 0.7 + frame.energy * 0.3, bpmA, playA, titleA);
        this.cdjScreenB.update(frame.high * 0.6 + frame.energy * 0.4, bpmB, playB, titleB);
        this.setTimerTex.update(elapsed, frame.bpm);
      }
    }

    // Setup-specific animations
    if (this.activeSetup === 'dj') {
      if (isDecksMode && mixer) {
        this.leftPlatter.rotation.y = -mixer.deckA.vinylAngle;
        this.rightPlatter.rotation.y = -mixer.deckB.vinylAngle;

        const armAOn = mixer.deckA.playing || mixer.deckA.scratching;
        const armBOn = mixer.deckB.playing || mixer.deckB.scratching;
        // Swing tonearms inward over the vinyl grooves when engaged
        this.leftTonearm.rotation.y += ((armAOn ? -0.38 : 0.08) - this.leftTonearm.rotation.y) * 0.14;
        this.rightTonearm.rotation.y += ((armBOn ? 0.38 : -0.08) - this.rightTonearm.rotation.y) * 0.14;

        this.leftRingMat.emissiveIntensity = mixer.deckA.scratching
          ? 3.4
          : armAOn
            ? 1.5 + frame.bass * 2.2 + frame.beatImpulse * 1.4
            : 0.35;
        this.leftRingMat.emissive.set(mixer.deckA.scratching ? '#ffffff' : '#00f0ff');

        this.rightRingMat.emissiveIntensity = mixer.deckB.scratching
          ? 3.4
          : armBOn
            ? 1.5 + frame.high * 2.2 + frame.beatImpulse * 1.4
            : 0.35;
        this.rightRingMat.emissive.set(mixer.deckB.scratching ? '#ffffff' : '#ff2e93');

        // Crossfader & Hardware Channel Faders, EQ/Filter Knobs, Tempo Sliders, Play/Cue LEDs
        this.djCrossfader.position.x = -mixer.crossfader * 0.14;
        this.chFaderA.position.z = 0.6 + mixer.deckA.volume * 0.123;
        this.chFaderB.position.z = 0.6 + mixer.deckB.volume * 0.123;

        const valsA = [mixer.deckA.eqLow, mixer.deckA.eqMid, mixer.deckA.eqHigh, mixer.deckA.filter];
        const valsB = [mixer.deckB.eqLow, mixer.deckB.eqMid, mixer.deckB.eqHigh, mixer.deckB.filter];
        for (let k = 0; k < 4; k++) {
          if (this.chKnobsA[k]) this.chKnobsA[k].rotation.y = -valsA[k] * 2.35;
          if (this.chKnobsB[k]) this.chKnobsB[k].rotation.y = -valsB[k] * 2.35;
        }
        this.chFilterMatA.emissiveIntensity = Math.abs(mixer.deckA.filter) > 0.04 ? 2.0 : 0.25;
        this.chFilterMatB.emissiveIntensity = Math.abs(mixer.deckB.filter) > 0.04 ? 2.0 : 0.25;

        const rateNormA = Math.max(-1, Math.min(1, (mixer.deckA.rate - 1) / 0.15));
        const rateNormB = Math.max(-1, Math.min(1, (mixer.deckB.rate - 1) / 0.15));
        this.tempoFaderA.position.z = -rateNormA * 0.105;
        this.tempoFaderB.position.z = -rateNormB * 0.105;

        this.playBtnMatA.emissiveIntensity = mixer.deckA.playing ? 2.4 : 0.3;
        this.playBtnMatB.emissiveIntensity = mixer.deckB.playing ? 2.4 : 0.3;
        this.cueBtnMatA.emissiveIntensity = mixer.deckA.scratching ? 2.4 : !mixer.deckA.playing ? 1.3 : 0.25;
        this.cueBtnMatB.emissiveIntensity = mixer.deckB.scratching ? 2.4 : !mixer.deckB.playing ? 1.3 : 0.25;
      } else {
        const spinSpeed = frame.active ? (frame.bpm / 120) * 2.4 : 0.35;
        this.leftPlatter.rotation.y -= dt * spinSpeed;
        this.rightPlatter.rotation.y -= dt * spinSpeed * 1.02;
        this.leftTonearm.rotation.y += ((frame.active ? -0.38 : 0.08) - this.leftTonearm.rotation.y) * 0.1;
        this.rightTonearm.rotation.y += ((frame.active ? 0.38 : -0.08) - this.rightTonearm.rotation.y) * 0.1;

        this.leftRingMat.emissive.set('#00f0ff');
        this.rightRingMat.emissive.set('#ff2e93');
        this.leftRingMat.emissiveIntensity = 1.2 + frame.bass * 2.2 + frame.beatImpulse * 1.5;
        this.rightRingMat.emissiveIntensity = 1.2 + frame.high * 2.2 + frame.beatImpulse * 1.5;

        // Subtle live mixer groove
        this.djCrossfader.position.x = Math.sin(elapsed * 0.9) * 0.08 * frame.energy;
        this.chFaderA.position.z = 0.7;
        this.chFaderB.position.z = 0.7;
        this.playBtnMatA.emissiveIntensity = frame.active ? 2.0 : 0.35;
        this.playBtnMatB.emissiveIntensity = frame.active ? 2.0 : 0.35;
      }

      // VU meters
      const levelL = Math.min(1, frame.bass * 0.65 + frame.mid * 0.45 + frame.beatImpulse * 0.25);
      const levelR = Math.min(1, frame.lowMid * 0.5 + frame.high * 0.6 + frame.beatImpulse * 0.25);
      for (let i = 0; i < 8; i++) {
        const thresh = (i + 0.5) / 8;
        const matL = this.djVuBarsL[i].material as THREE.MeshStandardMaterial;
        const matR = this.djVuBarsR[i].material as THREE.MeshStandardMaterial;
        matL.emissiveIntensity = levelL >= thresh ? 2.1 : 0.08;
        matR.emissiveIntensity = levelR >= thresh ? 2.1 : 0.08;
      }

      // Booth monitor woofers punch on bass
      const thump = 1 + frame.bass * 0.2 + frame.beatImpulse * 0.12;
      this.boothWoofers.forEach((w) => w.scale.set(thump, 1, thump));
    } else if (this.activeSetup === 'vocal') {
      this.micGlowMat.emissiveIntensity = 0.8 + frame.mid * 3.0 + frame.rms * 2.0;
      this.vocalHaloMat.emissiveIntensity = 0.9 + frame.energy * 2.5 + frame.dropPulse * 2.0;
    } else if (this.activeSetup === 'guitar') {
      const speakerPulse = 1 + frame.lowMid * 0.18 + frame.beatImpulse * 0.1;
      this.ampSpeakers.forEach((s) => s.scale.set(speakerPulse, 1, speakerPulse));
      this.pedalMats.forEach((mat, idx) => {
        const val = frame.bars[(idx * 4) % 24] ?? 0;
        mat.emissiveIntensity = 0.6 + val * 2.6 + frame.beatImpulse * 0.8;
      });
    } else if (this.activeSetup === 'piano') {
      this.pianoGlowMat.emissiveIntensity = 0.7 + frame.lowMid * 2.4 + frame.mid * 1.4;
      this.pianoKeys.forEach((key, idx) => {
        const val = frame.bars[idx] ?? 0;
        key.position.y = 1.76 - (val > 0.42 ? 0.012 : 0);
      });
    } else if (this.activeSetup === 'standup') {
      this.standupMicGlowMat.emissiveIntensity = 0.7 + frame.rms * 2.4 + frame.mid * 1.6;
      this.standupSpotLight.intensity = 5.6 + frame.rms * 2.4 + frame.dropPulse * 1.2;
      this.standupSpotConeMat.opacity = 0.14 + frame.rms * 0.08;
      this.standupPoolMat.opacity = 0.24 + frame.rms * 0.1;
    }
  }
}
