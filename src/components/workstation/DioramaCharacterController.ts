import * as THREE from "three";

export type CharacterPhase = "walking" | "turning" | "sitting" | "working";

interface FadeEntry {
  mat: THREE.Material;
  baseOpacity: number;
  baseTransparent: boolean;
  baseDepthWrite: boolean;
}

function collectFadeMaterials(
  root: THREE.Object3D,
  cloneShared = false
): FadeEntry[] {
  const seen = new Set<THREE.Material>();
  const clonedMap = new Map<THREE.Material, THREE.Material>();
  const entries: FadeEntry[] = [];

  const registerMat = (mat: THREE.Material) => {
    if (seen.has(mat)) return;
    seen.add(mat);
    entries.push({
      mat,
      baseOpacity: mat.opacity,
      baseTransparent: mat.transparent,
      baseDepthWrite: mat.depthWrite,
    });
  };

  const cloneOrReuse = (mat: THREE.Material): THREE.Material => {
    const existing = clonedMap.get(mat);
    if (existing) return existing;
    const cloned = mat.clone();
    clonedMap.set(mat, cloned);
    registerMat(cloned);
    return cloned;
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (cloneShared) {
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => (m ? cloneOrReuse(m) : m));
      } else if (obj.material) {
        obj.material = cloneOrReuse(obj.material);
      }
      return;
    }

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat) registerMat(mat);
    }
  });
  return entries;
}

function restoreFadeMaterials(entries: FadeEntry[]) {
  for (const e of entries) {
    if (e.mat.opacity !== e.baseOpacity) e.mat.opacity = e.baseOpacity;
    if (e.mat.transparent !== e.baseTransparent) {
      e.mat.transparent = e.baseTransparent;
      e.mat.needsUpdate = true;
    }
    if (e.mat.depthWrite !== e.baseDepthWrite) {
      e.mat.depthWrite = e.baseDepthWrite;
    }
  }
}

function applyFade(
  root: THREE.Object3D,
  entries: FadeEntry[],
  visibilityAmount: number
) {
  const clamped = Math.max(0, Math.min(1, visibilityAmount));
  if (clamped <= 0.02) {
    if (root.visible) {
      root.visible = false;
      restoreFadeMaterials(entries);
    }
    return;
  }
  root.visible = true;
  const isFading = clamped < 0.99;
  for (const e of entries) {
    const targetOpacity = e.baseOpacity * clamped;
    if (Math.abs(e.mat.opacity - targetOpacity) > 0.004) {
      e.mat.opacity = targetOpacity;
    }
    const wantTransparent = isFading || e.baseTransparent;
    if (e.mat.transparent !== wantTransparent) {
      e.mat.transparent = wantTransparent;
      e.mat.needsUpdate = true;
    }
    const wantDepthWrite = isFading ? false : e.baseDepthWrite;
    if (e.mat.depthWrite !== wantDepthWrite) {
      e.mat.depthWrite = wantDepthWrite;
    }
  }
}

function shortestAngleDelta(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Controls the rigged 3D developer character (`dev_character.glb`) and coordinated
 * `Room_ErgoChair` motion inside the 45° isometric diorama room:
 *   1. Walks smoothly from the left doorway across the room floor (`Walk` clip)
 *   2. Turns to face the workstation & sits down (`SitDown` clip) as the chair swivels in
 *   3. Loops seated typing & 3-monitor head glances (`SitTyping` clip)
 *   4. Smoothly glides the chair aside and fades both character + chair during close Desk POV
 *      so beats 01-05 remain 100% unobstructed.
 */
export class DioramaCharacterController {
  readonly root: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly clips: {
    idle: THREE.AnimationAction | null;
    walk: THREE.AnimationAction | null;
    sitDown: THREE.AnimationAction | null;
    sitTyping: THREE.AnimationAction | null;
  };

  private chairNode: THREE.Object3D | null = null;
  private chairFadeEntries: FadeEntry[] = [];
  private readonly charFadeEntries: FadeEntry[];

  private readonly walkCurve: THREE.CatmullRomCurve3;
  private readonly tmpWalkPos = new THREE.Vector3();
  private readonly tmpWalkTan = new THREE.Vector3();

  // Floor plane matching Desk_Pedestal bottom in workstation.glb / diorama_room.glb
  private readonly floorY = -0.724;
  // Seated desk coordinates (character local +Z faces -Z monitors at rotY = Math.PI)
  private readonly seatCharX = 0.0;
  private readonly seatCharZ = 0.74;
  private readonly chairRestX = 0.0;
  private readonly chairRestZ = 0.78;
  private readonly chairWaitZ = 0.88;
  private readonly chairWaitYaw = 0.42; // Welcoming ~24 deg angle before sitting
  private readonly chairParkX = -0.44;
  private readonly chairParkZ = 1.48;

  private phase: CharacterPhase = "walking";
  private phaseTime = 0;
  private readonly walkDuration = 1.9;
  private readonly turnDuration = 0.34;
  private readonly sitDuration = 0.84;

  private currentYaw = 0;
  private chairSwivelYaw = 0.42;
  private chairZ = 0.88;
  private povHideCurrent = 0;
  private povHideTarget = 0;
  private pendingSeatOnHide = false;
  private monitorWakeMix = 0.32;
  private activeAction: THREE.AnimationAction | null = null;
  private reducedMotion = false;
  private onPhaseChange?: (phase: CharacterPhase) => void;

  constructor(
    characterScene: THREE.Object3D,
    animations: THREE.AnimationClip[],
    opts?: {
      reducedMotion?: boolean;
      startSeated?: boolean;
      onPhaseChange?: (phase: CharacterPhase) => void;
    }
  ) {
    this.root = characterScene;
    this.reducedMotion = Boolean(opts?.reducedMotion);
    this.onPhaseChange = opts?.onPhaseChange;

    // Ensure skinned meshes remain visible when root moves across the room; lift dark hoodie value slightly for Night readability
    this.root.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh || obj instanceof THREE.Mesh) {
        obj.frustumCulled = false;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const hasAlpha = mats.some((m) => m && (m.transparent || m.opacity < 0.9));
        obj.castShadow = !hasAlpha;
        obj.receiveShadow = true;
        for (const m of mats) {
          if (
            m instanceof THREE.MeshStandardMaterial &&
            m.name.toLowerCase().includes("hoodie")
          ) {
            m.color.setHex(0x2d3a4b);
          }
        }
      }
    });

    this.charFadeEntries = collectFadeMaterials(this.root, false);

    this.walkCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-2.34, this.floorY, 2.54), // Entry doorway mat
        new THREE.Vector3(-1.26, this.floorY, 2.18), // Clear aisle past coffee bar & bed
        new THREE.Vector3(-0.34, this.floorY, 1.42), // Approaching desk rug
        new THREE.Vector3(this.seatCharX, this.floorY, this.seatCharZ), // Seated desk position
      ],
      false,
      "centripetal",
      0.5
    );

    this.mixer = new THREE.AnimationMixer(this.root);

    const findClip = (name: string) =>
      animations.find((c) => c.name.toLowerCase() === name.toLowerCase()) ??
      null;

    const idleClip = findClip("Idle");
    const walkClip = findClip("Walk");
    const sitDownClip = findClip("SitDown");
    const sitTypingClip = findClip("SitTyping");

    this.clips = {
      idle: idleClip ? this.mixer.clipAction(idleClip) : null,
      walk: walkClip ? this.mixer.clipAction(walkClip) : null,
      sitDown: sitDownClip ? this.mixer.clipAction(sitDownClip) : null,
      sitTyping: sitTypingClip ? this.mixer.clipAction(sitTypingClip) : null,
    };

    if (this.clips.sitDown) {
      this.clips.sitDown.setLoop(THREE.LoopOnce, 1);
      this.clips.sitDown.clampWhenFinished = true;
    }

    if (opts?.startSeated || this.reducedMotion) {
      this.skipToSeated();
    } else {
      this.replayEntrance();
    }
  }

  attachChair(chairNode: THREE.Object3D | null) {
    this.chairNode = chairNode;
    // Clone chair materials so chair fade never mutates shared diorama_room.glb materials
    this.chairFadeEntries = chairNode
      ? collectFadeMaterials(chairNode, true)
      : [];
    this.applyChairTransform();
  }

  setReducedMotion(reduced: boolean) {
    this.reducedMotion = reduced;
    if (reduced && this.phase !== "working") {
      this.skipToSeated();
    }
  }

  setPovHideTarget(hideAmount: number) {
    this.povHideTarget = Math.max(0, Math.min(1, hideAmount));
    if (this.povHideTarget < 0.5) {
      this.pendingSeatOnHide = false;
    }
    if (this.reducedMotion) {
      this.povHideCurrent = this.povHideTarget;
      if (this.pendingSeatOnHide && this.povHideCurrent >= 0.96) {
        this.pendingSeatOnHide = false;
        this.skipToSeated();
      }
      this.applyVisibilityAndChair();
    }
  }

  /** Defers snapping to seated pose until fade-out finishes so exiting mid-walk never teleport-pops. */
  requestSeatedOnHide() {
    if (this.phase === "working") return;
    if (this.reducedMotion || this.povHideCurrent >= 0.95) {
      this.skipToSeated();
    } else {
      this.pendingSeatOnHide = true;
    }
  }

  isFullyHidden(): boolean {
    return this.povHideCurrent >= 0.98 && this.povHideTarget >= 0.98;
  }

  getPhase(): CharacterPhase {
    return this.phase;
  }

  /** Returns 0.34..1.0 monitor boot-up multiplier (ramps to 1.0 as character sits down). */
  getMonitorWakeMix(): number {
    return this.monitorWakeMix;
  }

  private playAction(
    action: THREE.AnimationAction | null,
    fadeSec = 0.2,
    timeScale = 1
  ) {
    if (!action || action === this.activeAction) return;
    action.reset();
    action.timeScale = timeScale;
    action.enabled = true;
    action.play();
    if (this.activeAction) {
      this.activeAction.crossFadeTo(action, fadeSec, false);
    }
    this.activeAction = action;
  }

  private setPhase(next: CharacterPhase) {
    if (this.phase === next) return;
    this.phase = next;
    this.phaseTime = 0;
    this.onPhaseChange?.(next);
  }

  replayEntrance() {
    this.pendingSeatOnHide = false;
    if (this.reducedMotion) {
      this.skipToSeated();
      return;
    }
    this.phase = "walking";
    this.phaseTime = 0;
    this.monitorWakeMix = 0.34;
    this.chairSwivelYaw = this.chairWaitYaw;
    this.chairZ = this.chairWaitZ;
    this.walkCurve.getPoint(0, this.tmpWalkPos);
    this.walkCurve.getTangent(0, this.tmpWalkTan);
    this.root.position.copy(this.tmpWalkPos);
    this.currentYaw = Math.atan2(this.tmpWalkTan.x, this.tmpWalkTan.z);
    this.root.rotation.set(0, this.currentYaw, 0);

    this.mixer.stopAllAction();
    this.activeAction = null;
    this.playAction(this.clips.walk, 0.05, 1.32);
    this.mixer.update(0.001);
    this.applyVisibilityAndChair();
    this.onPhaseChange?.("walking");
  }

  skipToSeated() {
    this.pendingSeatOnHide = false;
    const changed = this.phase !== "working";
    this.phase = "working";
    this.phaseTime = 0;
    this.monitorWakeMix = 1.0;
    this.chairSwivelYaw = 0;
    this.chairZ = this.chairRestZ;
    this.currentYaw = Math.PI;
    this.root.position.set(this.seatCharX, this.floorY, this.seatCharZ);
    this.root.rotation.set(0, Math.PI, 0);

    if (this.activeAction !== this.clips.sitTyping) {
      this.mixer.stopAllAction();
      this.activeAction = null;
      this.playAction(this.clips.sitTyping, 0.05, 1.0);
    }
    this.mixer.update(0.016);
    this.applyVisibilityAndChair();
    if (changed) {
      this.onPhaseChange?.("working");
    }
  }

  update(dt: number) {
    // Smoothly fade character & glide chair aside BEFORE Desk POV zoom reaches the seat
    const hideRate = this.povHideTarget > this.povHideCurrent ? 13.5 : 8.5;
    const hideLerp = this.reducedMotion ? 1 : 1 - Math.exp(-hideRate * dt);
    this.povHideCurrent += (this.povHideTarget - this.povHideCurrent) * hideLerp;
    if (Math.abs(this.povHideTarget - this.povHideCurrent) < 0.002) {
      this.povHideCurrent = this.povHideTarget;
    }

    if (this.pendingSeatOnHide && this.povHideCurrent >= 0.96) {
      this.skipToSeated();
      return;
    }

    if (this.reducedMotion) {
      this.applyVisibilityAndChair();
      return;
    }

    this.phaseTime += dt;

    if (this.phase === "walking") {
      const u = Math.min(1, this.phaseTime / this.walkDuration);
      // Gentle ease-in/out stride progress along the floor path
      const easedU =
        u < 0.14
          ? 0.14 * (u / 0.14) * (u / 0.14)
          : u > 0.86
            ? 1 - 0.14 * ((1 - u) / 0.14) * ((1 - u) / 0.14)
            : u;
      this.walkCurve.getPoint(easedU, this.tmpWalkPos);
      this.walkCurve.getTangent(easedU, this.tmpWalkTan);
      this.root.position.copy(this.tmpWalkPos);

      const targetYaw = Math.atan2(this.tmpWalkTan.x, this.tmpWalkTan.z);
      this.currentYaw +=
        shortestAngleDelta(this.currentYaw, targetYaw) *
        (1 - Math.exp(-10 * dt));
      this.root.rotation.y = this.currentYaw;
      this.monitorWakeMix = 0.34 + 0.14 * u;

      if (u >= 1) {
        this.root.position.set(this.seatCharX, this.floorY, this.seatCharZ);
        this.playAction(this.clips.idle, 0.14, 1.0);
        this.setPhase("turning");
      }
    } else if (this.phase === "turning") {
      const u = Math.min(1, this.phaseTime / this.turnDuration);
      this.currentYaw +=
        shortestAngleDelta(this.currentYaw, Math.PI) * (1 - Math.exp(-12 * dt));
      this.root.rotation.y = this.currentYaw;
      this.chairSwivelYaw = this.chairWaitYaw * (1 - u * 0.45);
      this.monitorWakeMix = 0.48 + 0.14 * u;

      if (u >= 1) {
        this.currentYaw = Math.PI;
        this.root.rotation.y = Math.PI;
        this.playAction(this.clips.sitDown, 0.12, 1.0);
        this.setPhase("sitting");
      }
    } else if (this.phase === "sitting") {
      const u = Math.min(1, this.phaseTime / this.sitDuration);
      const smooth = u * u * (3 - 2 * u);
      this.root.position.set(this.seatCharX, this.floorY, this.seatCharZ);
      this.root.rotation.y = Math.PI;
      this.chairSwivelYaw = this.chairWaitYaw * 0.55 * (1 - smooth);
      this.chairZ = this.chairWaitZ + (this.chairRestZ - this.chairWaitZ) * smooth;
      this.monitorWakeMix = 0.62 + 0.38 * smooth;

      if (u >= 1) {
        this.chairSwivelYaw = 0;
        this.chairZ = this.chairRestZ;
        this.monitorWakeMix = 1.0;
        this.playAction(this.clips.sitTyping, 0.16, 1.0);
        this.setPhase("working");
      }
    } else {
      this.monitorWakeMix = 1.0;
      this.chairSwivelYaw = 0;
      this.chairZ = this.chairRestZ;
    }

    // Only advance skeletal mixer while character is actually visible
    if (this.povHideCurrent < 0.96) {
      this.mixer.update(dt);
    }

    this.applyVisibilityAndChair();
  }

  private applyChairTransform() {
    if (!this.chairNode) return;
    const parkEased =
      this.povHideCurrent * this.povHideCurrent * (3 - 2 * this.povHideCurrent);
    const x =
      this.chairRestX + (this.chairParkX - this.chairRestX) * parkEased;
    const z = this.chairZ + (this.chairParkZ - this.chairZ) * parkEased;
    this.chairNode.position.set(x, this.floorY, z);
    this.chairNode.rotation.y = this.chairSwivelYaw + parkEased * 0.52;
  }

  private applyVisibilityAndChair() {
    const visibleAmt = 1 - this.povHideCurrent;
    const charAlpha = Math.max(0, 1 - this.povHideCurrent * 1.55);
    applyFade(this.root, this.charFadeEntries, charAlpha <= 0.06 ? 0 : charAlpha);
    if (this.chairNode) {
      this.applyChairTransform();
      applyFade(
        this.chairNode,
        this.chairFadeEntries,
        visibleAmt <= 0.05 ? 0 : visibleAmt
      );
    }
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.chairNode = null;
    this.chairFadeEntries = [];
  }
}
