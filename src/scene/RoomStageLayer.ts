import * as THREE from 'three';
import type { AudioFrame, FanReactionType, RoomEmoteType, RoomPeer, RoomState } from '../types/wiber';

interface FanRig {
  peerId: string;
  name: string;
  color: string;
  root: THREE.Group;
  upper: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  badge: THREE.Sprite;
  bannerGroup: THREE.Group;
  bannerMat: THREE.MeshBasicMaterial;
  bannerText: string | null;
  cheerTimer: number;
  clapTimer: number;
  laughTimer: number;
  phase: number;
}

function makeNameBadgeTexture(label: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = 'rgba(8, 11, 22, 0.88)';
    ctx.beginPath();
    ctx.roundRect(8, 10, 240, 44, 22);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 22px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`@${label}`.slice(0, 16), 128, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeBannerSignTexture(text: string, accent: string): THREE.CanvasTexture {
  const W = 1024, H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Bright, saturated background gradient so it reads against dark crowds
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(0.4, '#fffde0');
    bg.addColorStop(1, '#fff0b3');
    ctx.fillStyle = bg;
    // Rounded rect background
    const r = 36;
    ctx.beginPath();
    ctx.moveTo(r, 0); ctx.lineTo(W - r, 0);
    ctx.arcTo(W, 0, W, r, r); ctx.lineTo(W, H - r);
    ctx.arcTo(W, H, W - r, H, r); ctx.lineTo(r, H);
    ctx.arcTo(0, H, 0, H - r, r); ctx.lineTo(0, r);
    ctx.arcTo(0, 0, r, 0, r);
    ctx.closePath();
    ctx.fill();

    // Bold accent border (thick neon stripe along top & bottom edges)
    const borderGrad = ctx.createLinearGradient(0, 0, W, 0);
    borderGrad.addColorStop(0, accent);
    borderGrad.addColorStop(0.5, '#ff2e93');
    borderGrad.addColorStop(1, accent);
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.moveTo(r, 14); ctx.lineTo(W - r, 14);
    ctx.arcTo(W - 14, 14, W - 14, r, r - 14);
    ctx.lineTo(W - 14, H - r);
    ctx.arcTo(W - 14, H - 14, W - r, H - 14, r - 14);
    ctx.lineTo(r, H - 14);
    ctx.arcTo(14, H - 14, 14, H - r, r - 14);
    ctx.lineTo(14, r);
    ctx.arcTo(14, 14, r, 14, r - 14);
    ctx.closePath();
    ctx.stroke();

    // Text: multi-pass for strong glow effect
    const label = text.toUpperCase().slice(0, 16);
    // Auto-fit font size
    let fontSize = 180;
    ctx.font = `900 ${fontSize}px "Arial Black", Arial, sans-serif`;
    while (ctx.measureText(label).width > W - 80 && fontSize > 60) {
      fontSize -= 8;
      ctx.font = `900 ${fontSize}px "Arial Black", Arial, sans-serif`;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cx = W / 2, cy = H / 2;

    // Glow halo (accent color)
    ctx.shadowColor = accent;
    ctx.shadowBlur = 40;
    ctx.fillStyle = accent;
    ctx.fillText(label, cx, cy);

    // Second pass: white core text, no shadow
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#1a0030';
    ctx.fillText(label, cx, cy);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeEmoteTexture(emote: RoomEmoteType): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(10, 14, 28, 0.85)';
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.font = '64px Apple Color Emoji, Segoe UI Emoji, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emote, 64, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Renders live joined Audience members in the center front row with:
 * - Floating @Name badges
 * - Held-up glowing custom concert banners (toggled by audience members)
 * - Rising 3D emoji reactions & cheer jumps
 */
export class RoomStageLayer {
  public readonly root = new THREE.Group();

  private fans = new Map<string, FanRig>();
  private floatingEmotes: Array<{ sprite: THREE.Sprite; age: number; maxAge: number }> = [];

  constructor(scene: THREE.Scene) {
    scene.add(this.root);
  }

  private buildFanRig(peer: RoomPeer, slotIdx: number): FanRig {
    const root = new THREE.Group();
    const x = (slotIdx % 2 === 0 ? 1 : -1) * (0.42 + Math.floor(slotIdx / 2) * 0.68);
    const z = 2.26 + (slotIdx % 3) * 0.14;
    root.position.set(x, 0, z);
    root.rotation.y = Math.PI + Math.atan2(-x, 0.8 - z) * 0.35;

    const coatMat = new THREE.MeshStandardMaterial({
      color: peer.color,
      roughness: 0.6,
      metalness: 0.12,
    });
    const jeansMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.75 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#dfb095', roughness: 0.55 });

    for (const lx of [-0.08, 0.08]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.68, 8), jeansMat);
      leg.position.set(lx, 0.34, 0);
      root.add(leg);
    }

    const upper = new THREE.Group();
    upper.position.set(0, 0.68, 0);
    root.add(upper);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.125, 0.48, 10), coatMat);
    torso.position.y = 0.24;
    upper.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), skinMat);
    head.position.y = 0.6;
    upper.add(head);

    const leftArm = new THREE.Group();
    leftArm.position.set(0.19, 0.44, 0);
    leftArm.add(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.4, 8).translate(0, -0.2, 0), coatMat));
    upper.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(-0.19, 0.44, 0);
    rightArm.add(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.4, 8).translate(0, -0.2, 0), coatMat));
    upper.add(rightArm);

    // Holdable concert banner sign mounted to raised right hand (flipped PI around X because arm points up)
    const bannerGroup = new THREE.Group();
    bannerGroup.position.set(0, -0.36, 0.02);
    bannerGroup.rotation.x = Math.PI;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.9, 6),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.7 }),
    );
    pole.position.y = 0.45;
    bannerGroup.add(pole);

    const bannerMat = new THREE.MeshBasicMaterial({
      map: makeBannerSignTexture(peer.bannerText || 'FRONTROW!', peer.color),
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    // Larger sign (1.4 × 0.7) — 50% bigger than before — tilted slightly toward stage
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), bannerMat);
    sign.position.set(0, 1.05, 0);
    sign.rotation.x = -0.18; // tilt face toward stage/camera
    bannerGroup.add(sign);
    bannerGroup.visible = !!peer.bannerText;
    rightArm.add(bannerGroup);

    const badge = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeNameBadgeTexture(peer.name, peer.color),
        transparent: true,
        depthTest: false,
      }),
    );
    badge.scale.set(1.12, 0.28, 1);
    badge.position.set(0, 0.96, 0);
    badge.renderOrder = 10;
    upper.add(badge);

    this.root.add(root);

    return {
      peerId: peer.id,
      name: peer.name,
      color: peer.color,
      root,
      upper,
      leftArm,
      rightArm,
      badge,
      bannerGroup,
      bannerMat,
      bannerText: peer.bannerText ?? null,
      cheerTimer: 0,
      clapTimer: 0,
      laughTimer: 0,
      phase: Math.random() * Math.PI * 2,
    };
  }

  public syncRoomState(state: RoomState): void {
    const fanPeers: RoomPeer[] = state.peers.filter((p) => p.role === 'fan');
    // Also render local user's own front-row avatar when they joined as audience so they see their own badge & banner!
    if (state.connected && state.selfRole === 'fan') {
      fanPeers.unshift({
        id: state.selfId || 'self-fan',
        name: state.selfName,
        role: 'fan',
        lastSeenMs: Date.now(),
        transport: 'local',
        color: '#00f0ff',
        bannerText: state.selfBanner,
      });
    }

    const seen = new Set<string>();
    fanPeers.forEach((peer, idx) => {
      seen.add(peer.id);
      const existing = this.fans.get(peer.id);
      if (!existing) {
        this.fans.set(peer.id, this.buildFanRig(peer, idx));
      } else {
        if (existing.name !== peer.name) {
          existing.name = peer.name;
          const badgeMat = existing.badge.material as THREE.SpriteMaterial;
          badgeMat.map?.dispose();
          badgeMat.map = makeNameBadgeTexture(peer.name, existing.color);
          badgeMat.needsUpdate = true;
        }
        const nextBanner = peer.bannerText ?? null;
        if (existing.bannerText !== nextBanner) {
          existing.bannerText = nextBanner;
          existing.bannerGroup.visible = !!nextBanner;
          if (nextBanner) {
            existing.bannerMat.map?.dispose();
            existing.bannerMat.map = makeBannerSignTexture(nextBanner, existing.color);
            existing.bannerMat.needsUpdate = true;
          }
        }
      }
    });

    this.fans.forEach((rig, id) => {
      if (!seen.has(id)) {
        const badgeMat = rig.badge.material as THREE.SpriteMaterial;
        badgeMat.map?.dispose();
        badgeMat.dispose();
        rig.bannerMat.map?.dispose();
        rig.bannerMat.dispose();
        this.root.remove(rig.root);
        this.fans.delete(id);
      }
    });
  }

  public triggerCheer(senderId: string, action: FanReactionType = 'cheer'): void {
    const fan = this.fans.get(senderId);
    if (fan) {
      if (action === 'clap') {
        fan.clapTimer = 1.9;
      } else if (action === 'laugh') {
        fan.laughTimer = 2.0;
      } else {
        fan.cheerTimer = 1.8;
      }
    }
    if (action === 'laugh') {
      this.spawnEmote(senderId, '😂');
    } else if (action === 'clap') {
      this.spawnEmote(senderId, '👏');
    } else if (action === 'whistle') {
      this.spawnEmote(senderId, '🥳');
    }
  }

  public spawnEmote(senderId: string, emote: RoomEmoteType): void {
    const fan = this.fans.get(senderId);
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeEmoteTexture(emote),
        transparent: true,
        depthTest: false,
      }),
    );
    sprite.scale.set(0.45, 0.45, 1);
    if (fan) {
      sprite.position.set(fan.root.position.x, 2.05, fan.root.position.z);
    } else {
      sprite.position.set((Math.random() - 0.5) * 2.2, 2.35, 1.9 + Math.random() * 0.5);
    }
    this.root.add(sprite);
    this.floatingEmotes.push({ sprite, age: 0, maxAge: 2.2 });
  }

  public update(frame: AudioFrame, elapsed: number, dt: number): void {
    this.fans.forEach((fan) => {
      if (fan.cheerTimer > 0) fan.cheerTimer = Math.max(0, fan.cheerTimer - dt);
      if (fan.clapTimer > 0) fan.clapTimer = Math.max(0, fan.clapTimer - dt);
      if (fan.laughTimer > 0) fan.laughTimer = Math.max(0, fan.laughTimer - dt);

      const p = frame.beatPhase + fan.phase * 0.2;
      const cheerJump = fan.cheerTimer > 0 ? Math.abs(Math.sin(elapsed * 12)) * 0.22 : 0;
      const laughBounce = fan.laughTimer > 0 ? Math.abs(Math.sin(elapsed * 13 + fan.phase)) * 0.06 : 0;
      const bounce = frame.active
        ? Math.abs(Math.sin(p)) * (0.03 + frame.energy * 0.08 + frame.dropPulse * 0.14)
        : Math.sin(elapsed * 1.4 + fan.phase) * 0.015;
      fan.root.position.y = cheerJump;
      fan.upper.position.y = 0.68 + bounce + laughBounce;
      fan.upper.rotation.z =
        fan.laughTimer > 0
          ? Math.sin(elapsed * 11 + fan.phase) * 0.1
          : frame.active
            ? Math.sin(p * 0.5) * 0.08
            : 0;

      const baseArm = frame.active
        ? -0.7 - frame.energy * 1.1 - frame.dropPulse * 0.6 + Math.sin(p * 2) * 0.22
        : -0.35;
      const isClapping = fan.clapTimer > 0;
      const clapSwing = isClapping ? Math.abs(Math.sin(elapsed * 12)) * 0.28 : 0;
      const leftArmTarget =
        fan.cheerTimer > 0
          ? -2.55 + Math.sin(elapsed * 10) * 0.25
          : isClapping
            ? -1.05
            : fan.laughTimer > 0
              ? -0.65 + Math.sin(elapsed * 11) * 0.18
              : baseArm;
      const rightArmTarget = fan.bannerText
        ? -2.78 + Math.sin(elapsed * 2.5 + fan.phase) * 0.1
        : leftArmTarget;

      fan.leftArm.rotation.x += (leftArmTarget - fan.leftArm.rotation.x) * 0.22;
      fan.rightArm.rotation.x += (rightArmTarget - fan.rightArm.rotation.x) * 0.22;
      fan.leftArm.rotation.z += ((isClapping ? -0.25 + clapSwing : 0) - fan.leftArm.rotation.z) * 0.28;
      if (fan.bannerText) {
        fan.rightArm.rotation.z = Math.sin(elapsed * 2.1 + fan.phase) * 0.14;
      } else {
        fan.rightArm.rotation.z += ((isClapping ? 0.25 - clapSwing : 0) - fan.rightArm.rotation.z) * 0.28;
      }
    });

    for (let i = this.floatingEmotes.length - 1; i >= 0; i--) {
      const item = this.floatingEmotes[i];
      item.age += dt;
      item.sprite.position.y += dt * 0.72;
      const mat = item.sprite.material as THREE.SpriteMaterial;
      mat.opacity = Math.max(0, 1 - item.age / item.maxAge);
      if (item.age >= item.maxAge) {
        this.root.remove(item.sprite);
        mat.map?.dispose();
        mat.dispose();
        this.floatingEmotes.splice(i, 1);
      }
    }
  }
}
