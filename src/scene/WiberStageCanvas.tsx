import { memo, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { AudioEngine } from '../audio/AudioEngine';
import type { PoseTracker } from '../motion/PoseTracker';
import {
  LIGHT_THEMES,
  type AudioFrame,
  type CameraPresetId,
  type FanReactionType,
  type LightThemeId,
  type MixerSnapshot,
  type PerformerPose,
  type RoomEmoteType,
  type RoomState,
  type StageFxType,
  type StageSetupId,
  type VenueId,
} from '../types/wiber';
import { CrowdSystem } from './CrowdSystem';
import { PerformerAvatar } from './PerformerAvatar';
import { PyroSystem } from './PyroSystem';
import { RoomStageLayer } from './RoomStageLayer';
import { StageBuilder } from './StageBuilder';

interface WiberStageCanvasProps {
  audioEngine: AudioEngine;
  poseTracker: PoseTracker;
  setup: StageSetupId;
  venue: VenueId;
  cameraPreset: CameraPresetId;
  lightTheme: LightThemeId;
  crowdCount: number;
  dynamicGrowth: boolean;
  lighterMode: boolean;
  artistName: string;
  stageLogo: string | null;
  facePhoto: string | null;
  visualsMode?: 'visuals' | 'logo';
  fxEvent: { type: StageFxType; seq: number } | null;
  roomState?: RoomState;
  roomEmote?: { senderId: string; emote: RoomEmoteType; seq: number } | null;
  roomCheer?: { senderId: string; action?: FanReactionType; seq: number } | null;
  reelsMode?: boolean;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  onFrame: (
    frame: AudioFrame,
    pose: PerformerPose,
    mixer: MixerSnapshot | null,
    visibleCrowd: number,
  ) => void;
}

const CAMERA_PRESETS: Record<
  Exclude<CameraPresetId, 'orbit' | 'drone'>,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  performer: {
    pos: [0, 2.48, -0.22],
    target: [0, 1.54, 3.25],
  },
  crowd: {
    pos: [0, 2.15, 10.6],
    target: [0, 2.35, 0.5],
  },
  side: {
    pos: [5.4, 2.85, 3.6],
    target: [0, 1.65, 2.2],
  },
};

export const WiberStageCanvas = memo(function WiberStageCanvas({
  audioEngine,
  poseTracker,
  setup,
  venue,
  cameraPreset,
  lightTheme,
  crowdCount,
  dynamicGrowth,
  lighterMode,
  artistName,
  stageLogo,
  facePhoto,
  visualsMode = 'visuals',
  fxEvent,
  roomState,
  roomEmote,
  roomCheer,
  reelsMode = false,
  onCanvasReady,
  onFrame,
}: WiberStageCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<StageBuilder | null>(null);
  const crowdRef = useRef<CrowdSystem | null>(null);
  const avatarRef = useRef<PerformerAvatar | null>(null);
  const pyroRef = useRef<PyroSystem | null>(null);
  const roomLayerRef = useRef<RoomStageLayer | null>(null);
  const confettiBoostRef = useRef(0);
  const presetRef = useRef<CameraPresetId>(cameraPreset);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;
  const onCanvasReadyRef = useRef(onCanvasReady);
  onCanvasReadyRef.current = onCanvasReady;

  const pointerRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      68,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      100,
    );
    camera.position.set(...CAMERA_PRESETS.performer.pos);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    // Adaptive resolution: cap at 1.35x for fast fill-rate on HiDPI screens, step down if FPS drops
    const maxPixelRatio = Math.min(window.devicePixelRatio, 1.35);
    let pixelRatio = maxPixelRatio;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);
    onCanvasReadyRef.current?.(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 1.6;
    controls.maxDistance = 19;
    controls.target.set(...CAMERA_PRESETS.performer.target);
    controls.enabled = cameraPreset === 'orbit';
    controlsRef.current = controls;

    const stage = new StageBuilder(scene, { setup, venue, theme: lightTheme });
    const crowd = new CrowdSystem(scene);
    const avatar = new PerformerAvatar(scene);
    const pyro = new PyroSystem(scene);
    const roomLayer = new RoomStageLayer(scene);
    avatar.setFacePhoto(facePhoto);
    stageRef.current = stage;
    crowdRef.current = crowd;
    avatarRef.current = avatar;
    pyroRef.current = pyro;
    roomLayerRef.current = roomLayer;

    // Atmospheric club haze dust + drop confetti particles
    const particleCount = 180;
    const pPositions = new Float32Array(particleCount * 3);
    const pVelocities = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 14;
      pPositions[i * 3 + 1] = 0.5 + Math.random() * 5.2;
      pPositions[i * 3 + 2] = 1.0 + Math.random() * 10;
      pVelocities[i * 3] = (Math.random() - 0.5) * 0.25;
      pVelocities[i * 3 + 1] = 0.1 + Math.random() * 0.35;
      pVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.25;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: '#00f0ff',
      size: 0.075,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    const raycaster = new THREE.Raycaster();
    const rayPointer = new THREE.Vector2();
    let scratchDrag: { deckId: 'A' | 'B'; lastX: number; lastY: number } | null = null;

    const isChildOf = (obj: THREE.Object3D | null, parent: THREE.Object3D): boolean => {
      let cur = obj;
      while (cur) {
        if (cur === parent) return true;
        cur = cur.parent;
      }
      return false;
    };

    const handleCanvasPointerDown = (e: PointerEvent) => {
      if (presetRef.current === 'orbit' || audioEngine.getMode() !== 'decks') return;
      const rect = renderer.domElement.getBoundingClientRect();
      rayPointer.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      rayPointer.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(rayPointer, camera);

      const platters = stage.getDeckPlatterObjects();
      if (!platters) return;
      const hits = raycaster.intersectObjects([platters.deckA, platters.deckB], true);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const deckId = isChildOf(hitObj, platters.deckA) ? 'A' : 'B';
        scratchDrag = { deckId, lastX: e.clientX, lastY: e.clientY };
        audioEngine.beginDeckScratch(deckId);
        renderer.domElement.style.cursor = 'grabbing';
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (scratchDrag) {
        const dy = e.clientY - scratchDrag.lastY;
        const dx = e.clientX - scratchDrag.lastX;
        scratchDrag.lastX = e.clientX;
        scratchDrag.lastY = e.clientY;
        audioEngine.moveDeckScratch(scratchDrag.deckId, dy * 0.045 + dx * 0.03);
        return;
      }
      const rect = container.getBoundingClientRect();
      pointerRef.current.x = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      pointerRef.current.y = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    };

    const handlePointerUp = () => {
      if (scratchDrag) {
        audioEngine.endDeckScratch(scratchDrag.deckId);
        scratchDrag = null;
        renderer.domElement.style.cursor = '';
      }
    };

    renderer.domElement.addEventListener('pointerdown', handleCanvasPointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const resizeObs =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => handleResize()) : null;
    resizeObs?.observe(container);

    const clock = new THREE.Clock();
    let rafId = 0;
    let lastUiUpdate = 0;
    let perfFrames = 0;
    let perfWindowStart = performance.now();
    let lastRatioChange = 0;
    let dronePhase = 0;
    const desiredPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;

      const frame = audioEngine.sample();
      const pose = poseTracker.sample();
      const mixer = audioEngine.getMixerSnapshot();
      const isDecks = audioEngine.getMode() === 'decks' || audioEngine.isExternalMidiMirror();
      stage.update(frame, elapsed, dt, mixer, isDecks);
      crowd.update(frame, elapsed, dt);
      avatar.update(pose, frame, elapsed, mixer, isDecks);
      pyro.update(frame, elapsed, dt);
      roomLayer.update(frame, elapsed, dt);

      // Particle drift + drop/confetti burst
      if (frame.isDrop) confettiBoostRef.current = Math.max(confettiBoostRef.current, 1.0);
      confettiBoostRef.current = Math.max(0, confettiBoostRef.current - dt * 0.55);

      const posAttr = particleGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const speedBoost = 1 + frame.energy * 1.8 + frame.dropPulse * 4.5 + confettiBoostRef.current * 5.0;
      for (let i = 0; i < particleCount; i++) {
        arr[i * 3] += pVelocities[i * 3] * dt * speedBoost;
        arr[i * 3 + 1] += pVelocities[i * 3 + 1] * dt * speedBoost;
        arr[i * 3 + 2] += pVelocities[i * 3 + 2] * dt * speedBoost;
        if (arr[i * 3 + 1] > 6.2) {
          arr[i * 3 + 1] = 0.35;
          arr[i * 3] = (Math.random() - 0.5) * 14;
          arr[i * 3 + 2] = 1.0 + Math.random() * 10;
        }
      }
      posAttr.needsUpdate = true;
      particleMat.opacity = Math.min(1, 0.28 + frame.energy * 0.4 + frame.dropPulse * 0.35 + confettiBoostRef.current * 0.45);
      particleMat.size = 0.065 + frame.dropPulse * 0.06 + confettiBoostRef.current * 0.09;

      // Camera handling
      const preset = presetRef.current;
      if (preset === 'drone') {
        dronePhase += dt * (0.22 + frame.energy * 0.09);
        desiredPos.set(
          Math.sin(dronePhase) * 8.4,
          6.9 + Math.sin(dronePhase * 1.7) * 1.1,
          8.4 + Math.cos(dronePhase) * 4.8,
        );
        desiredTarget.set(
          Math.sin(dronePhase * 0.5) * 0.85,
          1.85,
          2.2 + Math.cos(dronePhase * 0.7) * 1.1,
        );
        camera.position.lerp(desiredPos, 1 - Math.exp(-3.2 * dt));
        controls.target.lerp(desiredTarget, 1 - Math.exp(-4.0 * dt));
        camera.lookAt(controls.target);
      } else if (preset !== 'orbit') {
        const cfg = CAMERA_PRESETS[preset];
        const lookX = preset === 'performer' ? pointerRef.current.x * 0.55 : 0;
        const lookY = preset === 'performer' ? -pointerRef.current.y * 0.25 : 0;
        const grooveSway =
          preset === 'performer' && frame.active
            ? Math.sin(frame.beatPhase * 0.5) * 0.03 * frame.energy
            : 0;
        const beatBump =
          preset === 'performer' && frame.active
            ? frame.beatImpulse * 0.028 * frame.bass
            : 0;

        const poseOffsetX =
          preset === 'performer' && pose.active && pose.detected ? pose.torsoX * 0.26 : 0;
        const poseOffsetY =
          preset === 'performer' && pose.active && pose.detected ? pose.torsoY * 0.09 : 0;

        desiredPos.set(
          cfg.pos[0] + grooveSway + poseOffsetX,
          cfg.pos[1] - beatBump + poseOffsetY,
          cfg.pos[2],
        );
        desiredTarget.set(
          cfg.target[0] + lookX + poseOffsetX * 0.6,
          cfg.target[1] + lookY,
          cfg.target[2],
        );

        camera.position.lerp(desiredPos, 1 - Math.exp(-5.5 * dt));
        controls.target.lerp(desiredTarget, 1 - Math.exp(-6.5 * dt));
        camera.lookAt(controls.target);
      } else {
        controls.update();
      }

      const portraitBoost = camera.aspect < 0.85 ? 14 : 0;
      const desiredFov = (preset === 'performer' ? 68 : 62) + portraitBoost;
      if (Math.abs(camera.fov - desiredFov) > 0.05) {
        camera.fov += (desiredFov - camera.fov) * (1 - Math.exp(-7 * dt));
        camera.updateProjectionMatrix();
      }

      renderer.render(scene, camera);

      // Adaptive pixel ratio (checked every 1.5s, 4s cooldown between changes)
      perfFrames++;
      const perfNow = performance.now();
      if (perfNow - perfWindowStart > 1500) {
        const fps = (perfFrames * 1000) / (perfNow - perfWindowStart);
        perfFrames = 0;
        perfWindowStart = perfNow;
        if (perfNow - lastRatioChange > 4000) {
          let next = pixelRatio;
          if (fps < 48 && pixelRatio > 0.75) next = Math.max(0.75, pixelRatio - 0.25);
          else if (fps > 58 && pixelRatio < maxPixelRatio) next = Math.min(maxPixelRatio, pixelRatio + 0.25);
          if (next !== pixelRatio) {
            pixelRatio = next;
            renderer.setPixelRatio(pixelRatio);
            lastRatioChange = perfNow;
          }
        }
      }

      // Throttle React HUD state callback (~25fps when active/pose, ~4fps when idle)
      const now = performance.now();
      const uiInterval = frame.active || pose.active || isDecks ? 40 : 250;
      if (now - lastUiUpdate > uiInterval) {
        lastUiUpdate = now;
        onFrameRef.current(frame, pose, mixer, crowd.getVisibleCount());
      }
    };

    // Pause render loop automatically when browser tab is hidden to save GPU/battery
    const handleVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!rafId) {
        clock.getDelta();
        animate();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', handleResize);
      resizeObs?.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handleCanvasPointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      controls.dispose();
      renderer.dispose();
      onCanvasReadyRef.current?.(null);
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [audioEngine, poseTracker]);

  useEffect(() => {
    stageRef.current?.setSetup(setup);
    avatarRef.current?.setSetup(setup);
  }, [setup]);

  useEffect(() => {
    stageRef.current?.setTheme(lightTheme);
    crowdRef.current?.setTheme(lightTheme);
    avatarRef.current?.setTheme(lightTheme);
  }, [lightTheme]);

  useEffect(() => {
    crowdRef.current?.setCrowdCount(crowdCount);
  }, [crowdCount]);

  useEffect(() => {
    crowdRef.current?.setDynamicGrowth(dynamicGrowth);
  }, [dynamicGrowth]);

  useEffect(() => {
    stageRef.current?.setVenue(venue);
    crowdRef.current?.setVenue(venue);
  }, [venue]);

  useEffect(() => {
    crowdRef.current?.setLighterMode(lighterMode);
  }, [lighterMode]);

  useEffect(() => {
    stageRef.current?.setArtistName(artistName);
  }, [artistName]);

  useEffect(() => {
    stageRef.current?.setStageLogo(stageLogo);
  }, [stageLogo]);

  useEffect(() => {
    avatarRef.current?.setFacePhoto(facePhoto);
  }, [facePhoto]);

  useEffect(() => {
    const st = stageRef.current;
    if (st && st.getVisualsMode() !== visualsMode) {
      st.toggleVisualsMode();
    }
  }, [visualsMode]);

  useEffect(() => {
    if (!fxEvent) return;
    if (fxEvent.type === 'cryo') stageRef.current?.triggerCryo();
    if (fxEvent.type === 'strobe') stageRef.current?.triggerStrobe();
    if (fxEvent.type === 'fire') pyroRef.current?.triggerFire(1.2);
    if (fxEvent.type === 'confetti') {
      confettiBoostRef.current = 1.0;
      pyroRef.current?.triggerConfetti();
    }
  }, [fxEvent]);

  useEffect(() => {
    if (roomState) {
      roomLayerRef.current?.syncRoomState(roomState);
    }
  }, [roomState]);

  useEffect(() => {
    if (roomEmote) {
      roomLayerRef.current?.spawnEmote(roomEmote.senderId, roomEmote.emote);
    }
  }, [roomEmote]);

  useEffect(() => {
    if (roomCheer) {
      roomLayerRef.current?.triggerCheer(roomCheer.senderId, roomCheer.action ?? 'cheer');
    }
  }, [roomCheer]);

  useEffect(() => {
    presetRef.current = cameraPreset;
    avatarRef.current?.setCameraPreset(cameraPreset);
    if (controlsRef.current) {
      controlsRef.current.enabled = cameraPreset === 'orbit';
      if (cameraPreset === 'orbit' && cameraRef.current) {
        const t = LIGHT_THEMES[lightTheme];
        void t;
      }
    }
  }, [cameraPreset, lightTheme]);

  return (
    <div
      ref={containerRef}
      className={reelsMode ? 'wiber-canvas-root is-reels' : 'wiber-canvas-root'}
      data-ratio={reelsMode ? 'REEL' : undefined}
    />
  );
});
