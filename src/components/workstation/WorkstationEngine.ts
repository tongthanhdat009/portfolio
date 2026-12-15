import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import type { ProjectFilterTab } from "@/data/portfolio";
import {
  PROJECT_SCREEN_META,
  WORKSTATION_CHAPTERS,
  mapScrollToSplineProgress,
} from "@/data/workstationConfig";
import {
  DOT_MATRIX_MODE_LABELS,
  INTERACTIVE_PROPS,
  MESH_TO_PROP_ID,
  ROOM_MOOD_LABELS,
  WINDOW_WEATHER_LABELS,
  type DotMatrixMode,
  type InteractivePropId,
  type RoomMood,
  type WindowWeather,
} from "@/data/workstationProps";
import { createWorkstationEnvironment } from "./WorkstationEnvironment";
import { WorkstationRenderBudget } from "./WorkstationRenderBudget";
import {
  WorkstationScreenTextures,
  type CenterScreenMode,
} from "./ScreenTextures";
import { WallPropTextures } from "./WallPropTextures";
import { WorkstationAudio } from "./WorkstationAudio";
import {
  DioramaCharacterController,
  type CharacterPhase,
} from "./DioramaCharacterController";
import {
  loadStudioAssetBuffer,
  preloadStudioAssets,
  subscribeStudioAssetProgress,
  type StudioAssetKey,
} from "./assetPreloader";

export type TimeOfDay = "day" | "night";
export type { CharacterPhase };

export interface StudioLoadProgress {
  percent: number;
  stage: "fetching" | "decoding" | "shaders" | "ready";
  label: string;
  loadedBytes: number;
  totalBytes: number;
}

export interface WorkstationRoomState {
  mood: RoomMood;
  weather: WindowWeather;
  dotMatrixMode: DotMatrixMode;
  timeOfDay: TimeOfDay;
  roomOverview: boolean;
  hasRoom: boolean;
  hasCharacter: boolean;
  characterPhase: CharacterPhase;
  pcOverclocked: boolean;
  ambientAudio: boolean;
  freeLookActive: boolean;
  inspectedPropId: InteractivePropId | null;
  discoveredIds: InteractivePropId[];
}

export interface WorkstationEngineOptions {
  container: HTMLElement;
  reducedMotion?: boolean;
  compactViewport?: boolean;
  startInRoomOverview?: boolean;
  initialRoomState?: Partial<WorkstationRoomState>;
  onReady?: () => void;
  onLoadProgress?: (progress: StudioLoadProgress) => void;
  onError?: (reason: string) => void;
  onContextRestored?: () => void;
  onHoverPropChange?: (propId: InteractivePropId | null) => void;
  onHoverCoordsMove?: (x: number, y: number) => void;
  onRoomStateChange?: (state: WorkstationRoomState) => void;
  onPropFeedback?: (propId: InteractivePropId, message: string) => void;
  onRotaryStep?: (delta: 1 | -1) => void;
}

interface DustSeed {
  x: number;
  y: number;
  z: number;
  speedY: number;
  phase: number;
  ampX: number;
  ampZ: number;
}

interface VaporSeed {
  angle: number;
  radius: number;
  offset: number;
  speed: number;
  swirlPhase: number;
}

interface TwinkleSeed {
  baseR: number;
  baseG: number;
  baseB: number;
  phase: number;
  freq: number;
}

interface RainSeed {
  x: number;
  y: number;
  z: number;
  yMin: number;
  yMax: number;
  slantX: number;
  slantZ: number;
  speed: number;
  length: number;
  brightness: number;
}

const ROOM_MOOD_ORDER: RoomMood[] = ["warm", "lab", "focus"];
const WEATHER_ORDER: WindowWeather[] = ["clear", "rain", "twilight"];
const DOT_MATRIX_ORDER: DotMatrixMode[] = [
  "clock",
  "alpha",
  "equalizer",
  "coder",
];
const POLY_CORE_COLORS = [0x10b981, 0x38bdf8, 0xf59e0b, 0xa855f7] as const;
const POLY_CORE_NAMES = ["Emerald", "Cyan", "Amber", "Ultraviolet"] as const;

const SUPERSEDED_WORKSTATION_MESHES = new Set([
  "Wall_Back",
  "Wall_Left_Pillar",
  "Wall_Far_Left",
  "Window_Frame_Right",
  "Window_Frame_MidV",
  "Window_Frame_MidH1",
  "Window_Frame_MidH2",
  "City_Night_Backdrop",
]);

// 45° architectural cutaway isometric camera ray & look target
const ROOM_ISO_TARGET = new THREE.Vector3(-0.48, 0.06, 1.16);
const ROOM_ISO_DIR = new THREE.Vector3(7.57, 6.2, 7.57).normalize();
const ROOM_ISO_FOV = 32;

function isObjectChainVisible(obj: THREE.Object3D | null): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function disposeMaterialWithTextures(
  mat: THREE.Material,
  skipTextures: Set<THREE.Texture>,
  disposedTextures?: Set<THREE.Texture>
) {
  const record = mat as unknown as Record<string, unknown>;
  const mapKeys = [
    "map",
    "normalMap",
    "roughnessMap",
    "metalnessMap",
    "emissiveMap",
    "aoMap",
    "alphaMap",
    "bumpMap",
  ];
  for (const key of mapKeys) {
    const tex = record[key];
    if (
      tex instanceof THREE.Texture &&
      !skipTextures.has(tex) &&
      (!disposedTextures || !disposedTextures.has(tex))
    ) {
      tex.dispose();
      disposedTextures?.add(tex);
    }
  }
  mat.dispose();
}

function disposeObject3D(
  root: THREE.Object3D,
  skipTextures: Set<THREE.Texture>
) {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTex = new Set<THREE.Texture>();
  const disposedSkeletons = new Set<THREE.Skeleton>();

  root.traverse((obj) => {
    if (obj instanceof THREE.SkinnedMesh && obj.skeleton) {
      if (!disposedSkeletons.has(obj.skeleton)) {
        obj.skeleton.dispose();
        disposedSkeletons.add(obj.skeleton);
      }
    }
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.Points ||
      obj instanceof THREE.LineSegments
    ) {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        obj.geometry.dispose();
        disposedGeos.add(obj.geometry);
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (m && !disposedMats.has(m)) {
          disposedMats.add(m);
          disposeMaterialWithTextures(m, skipTextures, disposedTex);
        }
      });
    }
  });
}

function createSoftGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.5,
      0,
      size * 0.5,
      size * 0.5,
      size * 0.5
    );
    grad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
    grad.addColorStop(0.32, "rgba(255, 255, 255, 0.55)");
    grad.addColorStop(0.7, "rgba(255, 255, 255, 0.12)");
    grad.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Downgrades subtle-clearcoat / sheen-only glTF MeshPhysicalMaterials into shared
 * MeshStandardMaterials so ANGLE/D3D11 compiles ~3x fewer heavy PBR shader variants
 * while preserving exact color, maps, roughness, metalness, and emissive styling.
 */
function convertPhysicalToFastStandard(
  mat: THREE.MeshPhysicalMaterial
): THREE.MeshStandardMaterial {
  const std = new THREE.MeshStandardMaterial({
    name: mat.name,
    color: mat.color.clone(),
    map: mat.map,
    normalMap: mat.normalMap,
    normalScale: mat.normalScale.clone(),
    roughnessMap: mat.roughnessMap,
    metalnessMap: mat.metalnessMap,
    emissive: mat.emissive.clone(),
    emissiveMap: mat.emissiveMap,
    emissiveIntensity: mat.emissiveIntensity,
    aoMap: mat.aoMap,
    aoMapIntensity: mat.aoMapIntensity,
    roughness: Math.max(0.06, mat.roughness - mat.clearcoat * 0.08),
    metalness: mat.metalness,
    transparent: mat.transparent,
    opacity: mat.opacity,
    alphaTest: mat.alphaTest,
    side: mat.side,
    depthWrite: mat.transparent && mat.opacity < 0.72 ? false : mat.depthWrite,
    envMapIntensity: mat.envMapIntensity,
    vertexColors: mat.vertexColors,
  });
  return std;
}

/** Deterministic PRNG (Mulberry32) so ambient particles look identical across reloads. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Interactive Scroll-3D Three.js Engine for the Quant Command Desk portfolio.
 *
 * Unites the 6-beat scroll camera choreography with Package B tactile prop interactivity:
 * full-scene occluded raycasting on 15 desk/shelf/wall props, smooth inspect-to-inspect
 * camera glides, live cached Saigon LED Dot-Matrix widget, 3 studio lighting moods,
 * gradient Saigon night rain, Beat 01 Free-Look orbit, and autoplay-safe Web Audio foley.
 */
export class WorkstationEngine {
  private readonly container: HTMLElement;
  private readonly options: WorkstationEngineOptions;
  private readonly renderer: THREE.WebGLRenderer | null = null;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private studioEnv: { texture: THREE.Texture; dispose: () => void } | null = null;
  private readonly screens: WorkstationScreenTextures | null = null;
  private readonly wallTextures: WallPropTextures | null = null;
  private readonly audio: WorkstationAudio;
  private readonly sharedTextures = new Set<THREE.Texture>();
  private readonly resizeObserver: ResizeObserver | null = null;

  private readonly posCurve: THREE.CatmullRomCurve3;
  private readonly targetCurve: THREE.CatmullRomCurve3;
  private readonly mobilePosCurve: THREE.CatmullRomCurve3;
  private readonly mobileTargetCurve: THREE.CatmullRomCurve3;

  private gltfRoot: THREE.Object3D | null = null;
  private roomRoot: THREE.Object3D | null = null;
  private chairNode: THREE.Object3D | null = null;
  private homelabNode: THREE.Object3D | null = null;
  private arcLampNode: THREE.Object3D | null = null;
  private character: DioramaCharacterController | null = null;

  // Named diorama room materials & sky textures for smooth Day/Night switching
  private roomWallMat: THREE.MeshStandardMaterial | null = null;
  private roomFloorMat: THREE.MeshStandardMaterial | null = null;
  private balconySkyMat: THREE.MeshStandardMaterial | null = null;
  private backWindowSkyMat: THREE.MeshStandardMaterial | null = null;
  private roomWarmEmitMat: THREE.MeshStandardMaterial | null = null;
  private roomEmeraldEmitMat: THREE.MeshStandardMaterial | null = null;
  private dayBalconyTex: THREE.Texture | null = null;
  private dayBackWindowTex: THREE.Texture | null = null;
  private nightSkyTex: THREE.Texture | null = null;
  private appliedSkyMode: TimeOfDay | null = null;

  // Dynamic monitor & wall display materials
  private leftScreenMat: THREE.MeshStandardMaterial | null = null;
  private centerScreenMat: THREE.MeshStandardMaterial | null = null;
  private rightScreenMat: THREE.MeshStandardMaterial | null = null;
  private dotMatrixScreenMat: THREE.MeshStandardMaterial | null = null;
  private posterLeftMat: THREE.MeshStandardMaterial | null = null;
  private posterRightMat: THREE.MeshStandardMaterial | null = null;
  private trophyFaceMat: THREE.MeshStandardMaterial | null = null;
  private cityBackdropMat: THREE.MeshStandardMaterial | null = null;

  // Dynamic LED & accent strip materials
  private deskLampLedMat: THREE.MeshBasicMaterial | null = null;
  private shelfLedMat: THREE.MeshBasicMaterial | null = null;
  private pegboardLedMat: THREE.MeshBasicMaterial | null = null;
  private picLightLedMats: THREE.MeshBasicMaterial[] = [];
  private trophyAccentMat: THREE.MeshBasicMaterial | null = null;
  private polyCoreMat: THREE.MeshBasicMaterial | null = null;
  private polyRingMat: THREE.MeshBasicMaterial | null = null;
  private headphonesLedMat: THREE.MeshBasicMaterial | null = null;
  private gamepadLedMat: THREE.MeshBasicMaterial | null = null;
  private gamepadEmeraldLedMat: THREE.MeshBasicMaterial | null = null;

  // Live lighting references
  private roomHemiLight: THREE.HemisphereLight | null = null;
  private roomSunLight: THREE.DirectionalLight | null = null;
  private roomArcLampLight: THREE.PointLight | null = null;
  private roomBedLampLight: THREE.PointLight | null = null;
  private roomCharBounceLight: THREE.PointLight | null = null;
  private roomBookshelfGlow: THREE.PointLight | null = null;
  private windowRimLight: THREE.DirectionalLight | null = null;
  private shelfRectLight: THREE.PointLight | null = null;
  private galleryPicLight: THREE.PointLight | null = null;
  private pegboardLight: THREE.PointLight | null = null;
  private lampSpot: THREE.SpotLight | null = null;
  private pcInteriorFill: THREE.PointLight | null = null;
  private pcEmeraldGlow: THREE.PointLight | null = null;
  private polyCoreLight: THREE.PointLight | null = null;
  private shelfAccentFill: THREE.PointLight | null = null;

  // Live PC running meshes & materials
  private pcCpuFan: THREE.Object3D | null = null;
  private pcRearFan: THREE.Object3D | null = null;
  private pcTopFan0: THREE.Object3D | null = null;
  private pcTopFan1: THREE.Object3D | null = null;
  private pcGpuLedMat: THREE.MeshBasicMaterial | null = null;
  private pcPowerLedMat: THREE.MeshBasicMaterial | null = null;
  private pcGpuDot0Mat: THREE.MeshBasicMaterial | null = null;
  private pcGpuDot1Mat: THREE.MeshBasicMaterial | null = null;

  // Interactive & animated desk, shelf, and wall props
  private shelfPolyhedron: THREE.Object3D | null = null;
  private shelfPolyCore: THREE.Object3D | null = null;
  private shelfPolyBasePos = new THREE.Vector3();
  private shelfPolyBaseRot = new THREE.Euler();
  private shelfPlantRoot: THREE.Object3D | null = null;
  private headphonesRoot: THREE.Object3D | null = null;
  private gamepadRoot: THREE.Object3D | null = null;
  private gamepadBaseRot = new THREE.Euler();
  private notebookPen: THREE.Object3D | null = null;
  private notebookPenBasePos = new THREE.Vector3();
  private notebookPenBaseRot = new THREE.Euler();
  private coffeeIce: THREE.Object3D | null = null;
  private coffeeIceBasePos = new THREE.Vector3();
  private rotaryDial: THREE.Object3D | null = null;
  private rotaryDialBaseRotY = 0;
  private keyboardDarkKeys: THREE.Object3D | null = null;
  private keyboardEmeraldKeys: THREE.Object3D | null = null;
  private keyboardDarkBaseY = 0;
  private keyboardEmeraldBaseY = 0;
  private emeraldKeysMat: THREE.MeshStandardMaterial | null = null;

  // Lightweight procedural ambient particle systems (single draw call each)
  private particleSpriteTex: THREE.CanvasTexture | null = null;
  private dustPoints: THREE.Points | null = null;
  private dustSeeds: DustSeed[] = [];
  private coffeeVaporPoints: THREE.Points | null = null;
  private coffeeVaporMat: THREE.PointsMaterial | null = null;
  private vaporSeeds: VaporSeed[] = [];
  private cityTwinklePoints: THREE.Points | null = null;
  private twinkleSeeds: TwinkleSeed[] = [];
  private rainLines: THREE.LineSegments | null = null;
  private rainMat: THREE.LineBasicMaterial | null = null;
  private rainSeeds: RainSeed[] = [];
  private progressUnsub: (() => void) | null = null;
  private shadowFrameTick = 0;

  // Raycasting & pointer interaction state
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private canvasRect = { left: 0, top: 0, width: 1, height: 1 };
  private hoveredPropId: InteractivePropId | null = null;
  private hoverAnchorScroll = 0;
  private lastRaycastTime = 0;

  private activePointerId: number | null = null;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastClientX = 0;
  private lastClientY = 0;
  private pointerDownPropId: InteractivePropId | null = null;
  private pointerMoved = false;
  private dragIntent: "none" | "freelook" | "dial" = "none";
  private dragActive: "none" | "freelook" | "dial" = "none";
  private dialDragAccumX = 0;
  private freeLookTargetYaw = 0;
  private freeLookTargetPitch = 0;
  private freeLookYaw = 0;
  private freeLookPitch = 0;
  private freeLookActiveFlag = false;

  // Interactive Room & Prop States
  private roomMood: RoomMood = "warm";
  private windowWeather: WindowWeather = "clear";
  private dotMatrixMode: DotMatrixMode = "clock";
  private timeOfDay: TimeOfDay = "day";
  private roomOverview = true;
  private roomOverviewBlend = 1;
  private hasRoom = false;
  private hasCharacter = false;
  private shadowMapPaused = false;
  private characterPhase: CharacterPhase = "walking";
  private pcOverclocked = false;
  private pcOverclockMix = 0;
  private polyColorIndex = 0;
  private inspectedPropId: InteractivePropId | null = null;
  private inspectAnchorScroll = 0;
  private inspectBlend = 0;
  private hasInspectPose = false;
  private readonly currentInspectPos = new THREE.Vector3();
  private readonly currentInspectTarget = new THREE.Vector3();
  private currentInspectFov = 34;
  private readonly discoveredSet = new Set<InteractivePropId>();
  private lastEmittedStateKey = "";

  // Smooth mood & Day/Night color/intensity interpolation state
  private readonly bgColor = new THREE.Color(0x16120f);
  private readonly targetBgColor = new THREE.Color(0x16120f);
  private readonly targetRoomWallColor = new THREE.Color(0xdcccb6);
  private readonly targetRoomFloorColor = new THREE.Color(0xd8d2c8);
  private readonly targetHemiSkyColor = new THREE.Color(0xfff3de);
  private readonly targetHemiGroundColor = new THREE.Color(0x3c2f24);
  private readonly targetSunColor = new THREE.Color(0xffe0b2);
  private readonly targetSkyEmissiveColor = new THREE.Color(0xffffff);
  private readonly targetSkyBaseColor = new THREE.Color(0xffffff);
  private targetHemiIntensity = 1.12;
  private targetSunIntensity = 2.25;
  private targetArcLampIntensity = 0.42;
  private targetBedLampIntensity = 0.25;
  private targetCharBounceIntensity = 0.14;
  private targetBookshelfGlowIntensity = 0.2;
  private targetWarmEmitIntensity = 1.05;
  private targetEmeraldEmitIntensity = 1.6;
  private targetSkyEmissiveIntensity = 1.35;
  private targetEnvIntensity = 1.06;
  private targetExposure = 1.06;

  private readonly targetLampColor = new THREE.Color(0xffb56b);
  private readonly targetShelfColor = new THREE.Color(0xffbd75);
  private readonly targetGalleryColor = new THREE.Color(0xffbe78);
  private readonly targetPegboardColor = new THREE.Color(0xffcb8c);
  private readonly targetWindowRimColor = new THREE.Color(0x84b0e4);
  private readonly targetPolyColor = new THREE.Color(POLY_CORE_COLORS[0]);
  private readonly currentPolyColor = new THREE.Color(POLY_CORE_COLORS[0]);
  private readonly targetCityTint = new THREE.Color(0xffffff);
  private targetLampIntensity = 1.42;
  private targetShelfIntensity = 0.5;
  private targetGalleryIntensity = 0.42;
  private targetPegboardIntensity = 0.36;
  private targetWindowRimIntensity = 0.64;

  // Scratch vectors for 45° isometric camera blending
  private readonly tmpIsoPos = new THREE.Vector3();

  // Transient tactile prop animation timers
  private coffeeStirTimer = 0;
  private keyboardRippleTimer = 0;
  private polySpinBoost = 0;
  private plantSwayTimer = 0;
  private headphoneSwayTimer = 0;
  private gamepadBounceTimer = 0;
  private penRollTimer = 0;
  private rotaryManualOffset = 0;
  private rotaryManualTarget = 0;
  private lastDotMatrixDraw = -1;

  private readonly gpuBaseColor = new THREE.Color(0x10b981);
  private readonly gpuHotColor = new THREE.Color(0xf59e0b);
  private readonly cyanBaseColor = new THREE.Color(0x38bdf8);
  private readonly tmpColor = new THREE.Color();

  private rawScrollTarget = 0;
  private smoothedScroll = 0;
  private activeProjectIndex = 0;
  private projectFilter: ProjectFilterTab = "Featured";
  private reducedMotion: boolean;
  private compactViewport: boolean;
  private pointerX = 0;
  private pointerY = 0;
  private smoothPointerX = 0;
  private smoothPointerY = 0;
  private currentAspect = 16 / 9;

  private elapsedTime = 0;
  private projectSwitchPulse = 0;
  private sceneLoaded = false;
  private contextLost = false;

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpTarget = new THREE.Vector3();
  private readonly tmpInspectTargetPos = new THREE.Vector3();
  private readonly tmpInspectTargetLook = new THREE.Vector3();
  private readonly tmpOrbitOffset = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly tmpForward = new THREE.Vector3();
  private readonly chapterValsScratch = {
    fov: 35,
    emissiveLeft: 0.9,
    emissiveCenter: 0.98,
    emissiveRight: 0.88,
  };

  private rafId: number | null = null;
  private readonly renderBudget = new WorkstationRenderBudget(navigator.hardwareConcurrency);
  private activeUntil = 0;
  private lastFrameTime = 0;
  private lastScrollEventAt = 0;
  private raycastMeshes: THREE.Mesh[] = [];
  private triggerDeferredCharacterMount: (() => void) | null = null;
  private paused = false;
  private dirty = true;
  private disposed = false;

  constructor(options: WorkstationEngineOptions) {
    this.options = options;
    this.container = options.container;
    this.reducedMotion = Boolean(options.reducedMotion);
    this.compactViewport = Boolean(options.compactViewport);
    this.audio = new WorkstationAudio();

    // Start GLB network downloads immediately in parallel with WebGL, PMREM, and Canvas2D setup
    preloadStudioAssets(true);

    // Restore persisted studio state across Classic View round-trips
    const init = options.initialRoomState;
    if (init) {
      if (init.mood) this.roomMood = init.mood;
      if (init.weather) this.windowWeather = init.weather;
      if (init.dotMatrixMode) this.dotMatrixMode = init.dotMatrixMode;
      if (init.timeOfDay) this.timeOfDay = init.timeOfDay;
      if (typeof init.pcOverclocked === "boolean") {
        this.pcOverclocked = init.pcOverclocked;
        this.pcOverclockMix = init.pcOverclocked ? 1 : 0;
      }
      if (init.discoveredIds) {
        init.discoveredIds.forEach((id) => this.discoveredSet.add(id));
      }
    }

    const startOverview =
      options.startInRoomOverview !== undefined
        ? Boolean(options.startInRoomOverview)
        : true;
    this.roomOverview = startOverview;
    this.roomOverviewBlend = startOverview ? 1 : 0;
    this.characterPhase =
      startOverview && !this.reducedMotion ? "walking" : "working";

    this.scene = new THREE.Scene();
    this.bgColor.setHex(this.timeOfDay === "day" ? 0x16120f : 0x06080c);
    this.scene.background = this.bgColor;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.currentAspect = width / height;
    this.camera = new THREE.PerspectiveCamera(35, this.currentAspect, 0.05, 60);

    const posPoints = WORKSTATION_CHAPTERS.map(
      (c) => new THREE.Vector3(...c.cameraPos)
    );
    const targetPoints = WORKSTATION_CHAPTERS.map(
      (c) => new THREE.Vector3(...c.cameraTarget)
    );
    const mobilePosPoints = WORKSTATION_CHAPTERS.map(
      (c) => new THREE.Vector3(...c.mobileCameraPos)
    );
    const mobileTargetPoints = WORKSTATION_CHAPTERS.map(
      (c) => new THREE.Vector3(...c.mobileCameraTarget)
    );
    this.posCurve = new THREE.CatmullRomCurve3(
      posPoints,
      false,
      "centripetal",
      0.5
    );
    this.targetCurve = new THREE.CatmullRomCurve3(
      targetPoints,
      false,
      "centripetal",
      0.5
    );
    this.mobilePosCurve = new THREE.CatmullRomCurve3(
      mobilePosPoints,
      false,
      "centripetal",
      0.5
    );
    this.mobileTargetCurve = new THREE.CatmullRomCurve3(
      mobileTargetPoints,
      false,
      "centripetal",
      0.5
    );

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !this.renderBudget.lightweight,
        failIfMajorPerformanceCaveat: true,
        alpha: false,
        depth: true,
        stencil: false,
        powerPreference: "high-performance",
      });
    } catch (err) {
      this.options.onError?.(
        `WEBGL_UNAVAILABLE: ${
          err instanceof Error
            ? err.message
            : "WebGL is unavailable in this browser."
        }`
      );
      return;
    }

    this.renderer = renderer;
    // Avoid synchronous gl.getProgramInfoLog() stalls during HLSL/ANGLE shader compilation
    this.renderer.debug.checkShaderErrors = false;
    this.sizeDrawingBuffer(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.touchAction = "pan-y pinch-zoom";
    this.renderer.domElement.addEventListener(
      "webglcontextlost",
      this.handleContextLost,
      false
    );
    this.renderer.domElement.addEventListener(
      "webglcontextrestored",
      this.handleContextRestored,
      false
    );
    this.container.appendChild(this.renderer.domElement);
    this.updateCanvasRect();

    this.studioEnv = createWorkstationEnvironment(this.renderer);
    this.scene.environment = this.studioEnv.texture;
    this.scene.environmentIntensity = 0.85;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const useLightTextures = this.compactViewport || this.renderBudget.lightweight;
    this.screens = new WorkstationScreenTextures(
      maxAniso,
      () => this.requestRender(),
      useLightTextures
    );
    for (const tex of this.screens.getAllTextures()) {
      this.sharedTextures.add(tex);
    }

    this.wallTextures = new WallPropTextures(
      maxAniso,
      () => this.requestRender(),
      useLightTextures
    );
    this.sharedTextures.add(this.wallTextures.posterLeftTexture);
    this.sharedTextures.add(this.wallTextures.posterRightTexture);
    this.sharedTextures.add(this.wallTextures.dotMatrixTexture);
    this.sharedTextures.add(this.wallTextures.trophyTexture);

    this.setupLighting();
    this.setupAmbientEffects();
    this.applyRoomMoodTargets();
    this.applyMoodImmediate();
    this.applyCameraAtScroll(0);
    this.loadWorkstationGlb();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    const dom = this.renderer.domElement;
    dom.addEventListener("pointerdown", this.handleCanvasPointerDown);
    dom.addEventListener("pointerleave", this.handleCanvasPointerLeave);
    dom.addEventListener("dblclick", this.handleCanvasDoubleClick);
    window.addEventListener("pointermove", this.handlePointerMove, {
      passive: true,
    });
    window.addEventListener("pointerup", this.handlePointerUp);
    window.addEventListener("pointercancel", this.handlePointerCancel);
    document.addEventListener("visibilitychange", this.handleVisibilityChange);

    this.emitRoomState(true);
  }

  private updateCanvasRect() {
    if (!this.renderer) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.canvasRect = {
      left: rect.left,
      top: rect.top,
      width: Math.max(1, rect.width),
      height: Math.max(1, rect.height),
    };
  }

  private setupLighting() {
    this.roomHemiLight = new THREE.HemisphereLight(0xfff3de, 0x3c2f24, 1.12);
    this.scene.add(this.roomHemiLight);

    // Architectural sunlit / moonlight directional key pouring diagonally through the left balcony glass
    this.roomSunLight = new THREE.DirectionalLight(0xffdba4, 2.75);
    this.roomSunLight.position.set(-6.5, 3.8, 2.6);
    this.roomSunLight.target.position.set(-0.3, -0.55, 0.9);
    this.roomSunLight.castShadow = true;
    const shadowRes = this.compactViewport || this.renderBudget.lightweight ? 512 : 1024;
    this.roomSunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.roomSunLight.shadow.camera.near = 2.0;
    this.roomSunLight.shadow.camera.far = 14.5;
    this.roomSunLight.shadow.camera.left = -3.4;
    this.roomSunLight.shadow.camera.right = 3.2;
    this.roomSunLight.shadow.camera.top = 3.6;
    this.roomSunLight.shadow.camera.bottom = -2.6;
    this.roomSunLight.shadow.bias = -0.0005;
    this.roomSunLight.shadow.normalBias = 0.024;
    this.scene.add(this.roomSunLight);
    this.scene.add(this.roomSunLight.target);

    // Warm architectural pool from the cantilevered Arc Floor Lamp (synced to Room_ArcLamp_Bulb on load)
    this.roomArcLampLight = new THREE.PointLight(0xffae58, 0.44, 4.8, 1.85);
    this.roomArcLampLight.position.set(1.4, 0.98, 0.18);
    this.scene.add(this.roomArcLampLight);

    // Cozy warm nightstand orb pool beside the platform bed
    this.roomBedLampLight = new THREE.PointLight(0xffaa52, 0.28, 3.8, 1.85);
    this.roomBedLampLight.position.set(-2.45, -0.16, 1.94);
    this.scene.add(this.roomBedLampLight);

    // Cool night-window directional key from left-front
    this.windowRimLight = new THREE.DirectionalLight(0x84b0e4, 0.68);
    this.windowRimLight.position.set(-2.4, 1.5, 1.1);
    this.scene.add(this.windowRimLight);

    // Overhead & front-right grazing fill for keyboard, shelf botanicals, & PC front mesh
    const topFill = new THREE.DirectionalLight(
      0xdce6f2,
      this.compactViewport ? 0.56 : 0.48
    );
    topFill.position.set(1.1, 2.4, 1.8);
    this.scene.add(topFill);

    // Soft localized warm wash under floating shelf (avoids heavy LTC RectAreaLight shader cost)
    this.shelfRectLight = new THREE.PointLight(
      0xffbd75,
      this.compactViewport ? 0.68 : 0.54,
      this.compactViewport ? 2.1 : 1.7,
      1.7
    );
    this.shelfRectLight.position.set(0.0, 0.84, -0.26);
    this.scene.add(this.shelfRectLight);

    // Warm 2800K T-bar desk lamp pool illuminating notebook, pen, and iced coffee
    this.lampSpot = new THREE.SpotLight(
      0xffb56b,
      1.42,
      1.28,
      Math.PI * 0.33,
      0.8,
      2.0
    );
    this.lampSpot.position.set(-0.86, 0.34, 0.01);
    this.lampSpot.target.position.set(-0.72, 0.0, 0.18);
    this.scene.add(this.lampSpot);
    this.scene.add(this.lampSpot.target);

    // Soft front-mid accent catchlight for trailing pothos leaves, ceramic flutes, & VHE trophy
    this.shelfAccentFill = new THREE.PointLight(0xdff0ea, 0.4, 1.35, 1.8);
    this.shelfAccentFill.position.set(0.34, 0.96, 0.05);
    this.scene.add(this.shelfAccentFill);

    // Each additional light adds per-fragment work across the entire room.
    if (!this.compactViewport && !this.renderBudget.lightweight) {
      this.galleryPicLight = new THREE.PointLight(0xffbe78, 0.42, 1.35, 1.75);
      this.galleryPicLight.position.set(0.926, 1.02, -0.26);
      this.scene.add(this.galleryPicLight);

      this.pegboardLight = new THREE.PointLight(0xffcb8c, 0.36, 1.25, 1.75);
      this.pegboardLight.position.set(-0.835, 1.03, -0.24);
      this.scene.add(this.pegboardLight);

      this.pcInteriorFill = new THREE.PointLight(0xc2d4e8, 0.25, 0.42, 2.1);
      this.pcInteriorFill.position.set(1.09, 0.27, -0.05);
      this.scene.add(this.pcInteriorFill);
    }
  }

  private setupAmbientEffects() {
    this.particleSpriteTex = createSoftGlowSpriteTexture();
    this.sharedTextures.add(this.particleSpriteTex);

    const rand = mulberry32(202605);

    // 1. Floating Studio Dust Motes
    const dustCount = 34;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustColors = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const x = -0.98 + rand() * 2.15;
      const y = 0.08 + rand() * 0.96;
      const z = -0.44 + rand() * 0.82;
      this.dustSeeds.push({
        x,
        y,
        z,
        speedY: 0.008 + rand() * 0.012,
        phase: rand() * Math.PI * 2,
        ampX: 0.014 + rand() * 0.022,
        ampZ: 0.01 + rand() * 0.018,
      });
      dustPositions[i * 3] = x;
      dustPositions[i * 3 + 1] = y;
      dustPositions[i * 3 + 2] = z;

      const warmBias = x < -0.55 || y > 0.52 ? 0.72 : 0.45;
      dustColors[i * 3] = 0.75 + warmBias * 0.25;
      dustColors[i * 3 + 1] = 0.78 + warmBias * 0.12;
      dustColors[i * 3 + 2] = 0.92 - warmBias * 0.28;
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
    dustGeo.setAttribute("color", new THREE.BufferAttribute(dustColors, 3));
    const dustMat = new THREE.PointsMaterial({
      size: 0.013,
      map: this.particleSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.dustPoints.renderOrder = 12;
    this.scene.add(this.dustPoints);

    // 2. Chilled Mist Wisps rising off the Vietnamese Iced Milk Coffee rim
    const vaporCount = 12;
    const vaporPositions = new Float32Array(vaporCount * 3);
    const vaporColors = new Float32Array(vaporCount * 3);
    for (let i = 0; i < vaporCount; i++) {
      const life = i / vaporCount;
      const angle = rand() * Math.PI * 2;
      const radius = 0.004 + rand() * 0.022;
      this.vaporSeeds.push({
        angle,
        radius,
        offset: life,
        speed: 0.16 + rand() * 0.1,
        swirlPhase: rand() * Math.PI * 2,
      });
      const fade = Math.sin(life * Math.PI);
      vaporPositions[i * 3] = -0.565 + Math.cos(angle) * radius;
      vaporPositions[i * 3 + 1] = 0.104 + life * 0.068;
      vaporPositions[i * 3 + 2] = 0.155 + Math.sin(angle) * radius;
      vaporColors[i * 3] = 0.92 * fade;
      vaporColors[i * 3 + 1] = 0.85 * fade;
      vaporColors[i * 3 + 2] = 0.78 * fade;
    }

    const vaporGeo = new THREE.BufferGeometry();
    vaporGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(vaporPositions, 3)
    );
    vaporGeo.setAttribute("color", new THREE.BufferAttribute(vaporColors, 3));
    this.coffeeVaporMat = new THREE.PointsMaterial({
      size: 0.036,
      map: this.particleSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.coffeeVaporPoints = new THREE.Points(vaporGeo, this.coffeeVaporMat);
    this.coffeeVaporPoints.visible = !this.reducedMotion;
    this.coffeeVaporPoints.renderOrder = 11;
    this.scene.add(this.coffeeVaporPoints);

    // 3. Living Ho Chi Minh City Night Window Twinkle Lights (BOTH Back Window & Left Balcony Door)
    const backTwinkleCount = 28;
    const balcTwinkleCount = 36;
    const twinkleCount = backTwinkleCount + balcTwinkleCount;
    const twinklePositions = new Float32Array(twinkleCount * 3);
    const twinkleColors = new Float32Array(twinkleCount * 3);
    const palette = [
      [1.0, 0.78, 0.48],
      [0.98, 0.88, 0.68],
      [0.45, 0.78, 0.98],
      [0.92, 0.6, 0.34],
    ];
    for (let i = 0; i < twinkleCount; i++) {
      let tx: number;
      let ty: number;
      let tz: number;
      if (i < backTwinkleCount) {
        // Back window aperture: x in [-2.02, -1.16], y in [-0.46, +1.45], z right in front of sky (-0.680)
        tx = -2.02 + rand() * 0.86;
        ty = -0.46 + rand() * 1.91;
        tz = -0.668;
      } else {
        // Left balcony sliding glass door: x right in front of balcony sky (-2.860), y in [-0.52, +1.28], z in [+0.35, +1.84]
        tx = -2.848;
        ty = -0.52 + rand() * 1.8;
        tz = 0.35 + rand() * 1.49;
      }
      const col = palette[Math.floor(rand() * palette.length)];
      twinklePositions[i * 3] = tx;
      twinklePositions[i * 3 + 1] = ty;
      twinklePositions[i * 3 + 2] = tz;
      twinkleColors[i * 3] = col[0];
      twinkleColors[i * 3 + 1] = col[1];
      twinkleColors[i * 3 + 2] = col[2];
      this.twinkleSeeds.push({
        baseR: col[0],
        baseG: col[1],
        baseB: col[2],
        phase: rand() * Math.PI * 2,
        freq: 0.65 + rand() * 1.45,
      });
    }

    const twinkleGeo = new THREE.BufferGeometry();
    twinkleGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(twinklePositions, 3)
    );
    twinkleGeo.setAttribute(
      "color",
      new THREE.BufferAttribute(twinkleColors, 3)
    );
    const twinkleMat = new THREE.PointsMaterial({
      size: 0.042,
      map: this.particleSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.cityTwinklePoints = new THREE.Points(twinkleGeo, twinkleMat);
    this.cityTwinklePoints.renderOrder = 1;
    this.scene.add(this.cityTwinklePoints);

    // 4. Tapered Vertex-Colored Saigon Rain Streaks across BOTH Windows
    //    - Back Window (+Y Blender / -Z Three.js): x in [-2.035, -1.145], y in [-0.57, +1.71], z in [-0.668, -0.614]
    //    - Left Balcony Door (-X wall):            x in [-2.848, -2.790], y in [-0.63, +1.47], z in [+0.31, +1.87]
    const backRainCount = 130;
    const balcRainCount = 180;
    const rainCount = backRainCount + balcRainCount;
    const rainPositions = new Float32Array(rainCount * 6);
    const rainColors = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const isBackWindow = i < backRainCount;
      const yMin = isBackWindow ? -0.57 : -0.63;
      const yMax = isBackWindow ? 1.71 : 1.47;
      const rx = isBackWindow
        ? -2.035 + rand() * 0.89
        : -2.848 + rand() * 0.056;
      const ry = yMin + rand() * (yMax - yMin);
      const rz = isBackWindow
        ? -0.668 + rand() * 0.052
        : 0.31 + rand() * 1.56;
      const slantX = isBackWindow ? -0.018 : 0;
      const slantZ = isBackWindow ? 0 : 0.018;
      const len = 0.048 + rand() * 0.058;
      const br = 0.45 + rand() * 0.55;
      this.rainSeeds.push({
        x: rx,
        y: ry,
        z: rz,
        yMin,
        yMax,
        slantX,
        slantZ,
        speed: 1.65 + rand() * 1.1,
        length: len,
        brightness: br,
      });
      const y0 = Math.min(yMax, ry);
      const y1 = Math.max(yMin, ry - len);
      const segFrac = (y0 - y1) / Math.max(1e-4, len);
      // Tail vertex (faded cool mist)
      rainPositions[i * 6] = rx;
      rainPositions[i * 6 + 1] = y0;
      rainPositions[i * 6 + 2] = rz;
      rainColors[i * 6] = 0.14 * br;
      rainColors[i * 6 + 1] = 0.22 * br;
      rainColors[i * 6 + 2] = 0.32 * br;
      // Head vertex (crisp silver-cyan raindrop streak)
      rainPositions[i * 6 + 3] = rx + slantX * segFrac;
      rainPositions[i * 6 + 4] = y1;
      rainPositions[i * 6 + 5] = rz + slantZ * segFrac;
      rainColors[i * 6 + 3] = 0.68 * br;
      rainColors[i * 6 + 4] = 0.88 * br;
      rainColors[i * 6 + 5] = 1.0 * br;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(rainPositions, 3)
    );
    rainGeo.setAttribute("color", new THREE.BufferAttribute(rainColors, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.visible = this.windowWeather === "rain";
    this.rainLines.renderOrder = 2;
    this.scene.add(this.rainLines);
  }

  private emitLoadProgress(
    percent: number,
    stage: StudioLoadProgress["stage"],
    label: string,
    loadedBytes = 0,
    totalBytes = 0
  ) {
    if (this.disposed) return;
    this.options.onLoadProgress?.({
      percent: Math.max(0, Math.min(100, Math.round(percent))),
      stage,
      label,
      loadedBytes,
      totalBytes,
    });
  }

  private downgradePhysicalMaterials(root: THREE.Object3D) {
    const converted = new Map<THREE.Material, THREE.Material>();
    const replaced: THREE.Material[] = [];

    const mapOne = (mat: THREE.Material): THREE.Material => {
      if (!(mat instanceof THREE.MeshPhysicalMaterial)) {
        if (mat.transparent && mat.opacity < 0.72) {
          mat.depthWrite = false;
        }
        return mat;
      }
      const existing = converted.get(mat);
      if (existing) return existing;
      const fast = convertPhysicalToFastStandard(mat);
      converted.set(mat, fast);
      replaced.push(mat);
      return fast;
    };

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => (m ? mapOne(m) : m));
      } else if (obj.material) {
        obj.material = mapOne(obj.material);
      }
    });

    // Dispose replaced MeshPhysicalMaterial shells without touching textures now owned by fast standard mats
    for (const oldMat of replaced) {
      oldMat.dispose();
    }
  }

  private mountCharacterGltf(charGltf: GLTF, forceSeated = false) {
    if (this.disposed || !this.hasRoom || this.character) {
      disposeObject3D(charGltf.scene, this.sharedTextures);
      return;
    }
    this.downgradePhysicalMaterials(charGltf.scene);
    const startSeated =
      forceSeated ||
      !this.roomOverview ||
      this.reducedMotion ||
      this.rawScrollTarget > 0.015;
    this.character = new DioramaCharacterController(
      charGltf.scene,
      charGltf.animations,
      {
        reducedMotion: this.reducedMotion,
        startSeated,
        onPhaseChange: (phase) => {
          this.characterPhase = phase;
          this.emitRoomState();
          this.requestRender();
        },
      }
    );
    this.character.attachChair(this.chairNode);
    this.hasCharacter = true;
    this.characterPhase = this.character.getPhase();
    this.character.setPovHideTarget(this.roomOverview ? 0 : 1);
    if (!this.roomOverview) {
      // Snap hidden immediately when deep-linking directly into Desk POV
      this.character.setReducedMotion(true);
      this.character.setPovHideTarget(1);
      this.character.setReducedMotion(this.reducedMotion);
    }
    this.scene.add(this.character.root);
    if (this.roomOverview) {
      this.wakeShadowMap();
      this.requestRender();
    }
    this.emitRoomState();
  }

  private loadWorkstationGlb() {
    const loader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath("/draco/");
    const workerLimit = Math.min(
      3,
      Math.max(1, ((typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 2) - 1)
    );
    dracoLoader.setWorkerLimit(workerLimit);
    // Boot Draco WASM workers immediately in parallel with GLB downloads
    dracoLoader.preload();
    loader.setDRACOLoader(dracoLoader);

    const needCharacterBeforeReady = this.roomOverview;
    const progressKeys: StudioAssetKey[] = needCharacterBeforeReady
      ? ["workstation", "room", "character"]
      : ["workstation", "room"];

    let fetchPhaseActive = true;
    this.progressUnsub = subscribeStudioAssetProgress(
      (fraction, loadedBytes, totalBytes) => {
        if (!fetchPhaseActive) return;
        this.emitLoadProgress(
          6 + fraction * 48,
          "fetching",
          "Loading 3D studio assets",
          loadedBytes,
          totalBytes
        );
      },
      progressKeys
    );

    const parseAsset = async (
      key: StudioAssetKey,
      targetLoader: GLTFLoader
    ): Promise<GLTF> => {
      const buf = await loadStudioAssetBuffer(key);
      return targetLoader.parseAsync(buf.slice(0), "/");
    };

    const loadAll = async () => {
      let deferDracoDispose = false;
      try {
        const wsPromise = parseAsset("workstation", loader);
        const roomPromise = parseAsset("room", loader);
        const charBufPromise = loadStudioAssetBuffer("character").catch(
          () => null
        );

        let wsRes: PromiseSettledResult<GLTF>;
        let roomRes: PromiseSettledResult<GLTF>;
        let charRes: PromiseSettledResult<GLTF> | null = null;

        if (needCharacterBeforeReady) {
          const settled = await Promise.allSettled([
            wsPromise,
            roomPromise,
            parseAsset("character", loader),
          ]);
          [wsRes, roomRes, charRes] = settled;
        } else {
          const settled = await Promise.allSettled([wsPromise, roomPromise]);
          [wsRes, roomRes] = settled;
        }

        fetchPhaseActive = false;
        this.progressUnsub?.();
        this.progressUnsub = null;

        if (this.disposed || !this.screens || !this.wallTextures) {
          if (wsRes.status === "fulfilled") {
            disposeObject3D(wsRes.value.scene, this.sharedTextures);
          }
          if (roomRes.status === "fulfilled") {
            disposeObject3D(roomRes.value.scene, this.sharedTextures);
          }
          if (charRes && charRes.status === "fulfilled") {
            disposeObject3D(charRes.value.scene, this.sharedTextures);
          }
          return;
        }

        if (wsRes.status === "rejected") {
          if (roomRes.status === "fulfilled") {
            disposeObject3D(roomRes.value.scene, this.sharedTextures);
          }
          if (charRes && charRes.status === "fulfilled") {
            disposeObject3D(charRes.value.scene, this.sharedTextures);
          }
          const err = wsRes.reason;
          this.options.onError?.(
            err instanceof Error
              ? err.message
              : "Failed to load workstation.glb"
          );
          return;
        }

        this.emitLoadProgress(64, "decoding", "Assembling workstation & room");

        const root = wsRes.value.scene;
        this.downgradePhysicalMaterials(root);
        const hasRoom = roomRes.status === "fulfilled";
        const replacedMats = new Set<THREE.Material>();

        const assignMaterial = (mesh: THREE.Mesh, nextMat: THREE.Material) => {
          const prev = Array.isArray(mesh.material)
            ? mesh.material
            : [mesh.material];
          prev.forEach((m) => {
            if (m) replacedMats.add(m);
          });
          mesh.material = nextMat;
        };

        root.traverse((obj) => {
          if (obj.name === "Shelf_Plant_Root") {
            this.shelfPlantRoot = obj;
          } else if (obj.name === "Pegboard_Headphones_Root") {
            this.headphonesRoot = obj;
          } else if (obj.name === "Pegboard_Gamepad_Root") {
            this.gamepadRoot = obj;
            this.gamepadBaseRot.copy(obj.rotation);
          }

          if (!(obj instanceof THREE.Mesh)) return;

          const mappedProp = MESH_TO_PROP_ID[obj.name];
          if (mappedProp) {
            obj.userData.propId = mappedProp;
          }

          if (obj.name === "Screen_Left") {
            this.leftScreenMat = new THREE.MeshStandardMaterial({
              color: 0x030508,
              emissive: 0xffffff,
              emissiveMap: this.screens!.leftTexture,
              emissiveIntensity: 0.9,
              roughness: 0.92,
              metalness: 0.0,
              envMapIntensity: 0.05,
              toneMapped: false,
            });
            assignMaterial(obj, this.leftScreenMat);
          } else if (obj.name === "Screen_Center") {
            this.centerScreenMat = new THREE.MeshStandardMaterial({
              color: 0x030508,
              emissive: 0xffffff,
              emissiveMap: this.screens!.centerTexture,
              emissiveIntensity: 0.98,
              roughness: 0.92,
              metalness: 0.0,
              envMapIntensity: 0.05,
              toneMapped: false,
            });
            assignMaterial(obj, this.centerScreenMat);
          } else if (obj.name === "Screen_Right") {
            this.rightScreenMat = new THREE.MeshStandardMaterial({
              color: 0x030508,
              emissive: 0xffffff,
              emissiveMap: this.screens!.rightTexture,
              emissiveIntensity: 0.88,
              roughness: 0.92,
              metalness: 0.0,
              envMapIntensity: 0.05,
              toneMapped: false,
            });
            assignMaterial(obj, this.rightScreenMat);
          } else if (obj.name === "Screen_DotMatrix") {
            this.dotMatrixScreenMat = new THREE.MeshStandardMaterial({
              color: 0x040608,
              emissive: 0xffffff,
              emissiveMap: this.wallTextures!.dotMatrixTexture,
              emissiveIntensity: 1.08,
              roughness: 0.25,
              metalness: 0.0,
              envMapIntensity: 0.12,
              toneMapped: false,
            });
            assignMaterial(obj, this.dotMatrixScreenMat);
          } else if (obj.name === "Wall_Poster_Left") {
            this.posterLeftMat = new THREE.MeshStandardMaterial({
              color: 0xffffff,
              map: this.wallTextures!.posterLeftTexture,
              emissive: 0xffffff,
              emissiveMap: this.wallTextures!.posterLeftTexture,
              emissiveIntensity: 0.34,
              roughness: 0.42,
              metalness: 0.04,
              envMapIntensity: 0.22,
            });
            assignMaterial(obj, this.posterLeftMat);
          } else if (obj.name === "Wall_Poster_Right") {
            this.posterRightMat = new THREE.MeshStandardMaterial({
              color: 0xffffff,
              map: this.wallTextures!.posterRightTexture,
              emissive: 0xffffff,
              emissiveMap: this.wallTextures!.posterRightTexture,
              emissiveIntensity: 0.34,
              roughness: 0.42,
              metalness: 0.04,
              envMapIntensity: 0.22,
            });
            assignMaterial(obj, this.posterRightMat);
          } else if (obj.name === "Shelf_Poly_Core") {
            this.shelfPolyCore = obj;
            this.polyCoreMat = new THREE.MeshBasicMaterial({
              color: POLY_CORE_COLORS[0],
              toneMapped: false,
            });
            assignMaterial(obj, this.polyCoreMat);
          } else if (obj.name === "Shelf_Poly_Ring") {
            this.polyRingMat = new THREE.MeshBasicMaterial({
              color: POLY_CORE_COLORS[0],
              toneMapped: false,
            });
            assignMaterial(obj, this.polyRingMat);
          } else if (obj.name === "Pegboard_Headphones_LED") {
            this.headphonesLedMat = new THREE.MeshBasicMaterial({
              color: 0x475569,
              toneMapped: false,
            });
            assignMaterial(obj, this.headphonesLedMat);
          } else if (obj.name === "Pegboard_Gamepad_LED") {
            this.gamepadLedMat = new THREE.MeshBasicMaterial({
              color: 0x38bdf8,
              toneMapped: false,
            });
            assignMaterial(obj, this.gamepadLedMat);
          } else if (obj.name === "Pegboard_Gamepad_LED_Emerald") {
            this.gamepadEmeraldLedMat = new THREE.MeshBasicMaterial({
              color: 0x10b981,
              toneMapped: false,
            });
            assignMaterial(obj, this.gamepadEmeraldLedMat);
          } else if (obj.name === "Desk_Lamp_LED") {
            this.deskLampLedMat = new THREE.MeshBasicMaterial({
              color: 0xffbe75,
              toneMapped: false,
            });
            assignMaterial(obj, this.deskLampLedMat);
          } else if (obj.name === "Shelf_LED_Strip") {
            this.shelfLedMat = new THREE.MeshBasicMaterial({
              color: 0xffbe75,
              toneMapped: false,
            });
            assignMaterial(obj, this.shelfLedMat);
          } else if (obj.name === "Pegboard_Top_LED") {
            this.pegboardLedMat = new THREE.MeshBasicMaterial({
              color: 0xffc98a,
              toneMapped: false,
            });
            assignMaterial(obj, this.pegboardLedMat);
          } else if (
            obj.name === "Wall_PicLight_LED_Left" ||
            obj.name === "Wall_PicLight_LED_Right"
          ) {
            const ledMat = new THREE.MeshBasicMaterial({
              color: 0xffbe75,
              toneMapped: false,
            });
            this.picLightLedMats.push(ledMat);
            assignMaterial(obj, ledMat);
          } else if (obj.name === "Shelf_Trophy_Accent") {
            this.trophyAccentMat = new THREE.MeshBasicMaterial({
              color: 0xffbe75,
              toneMapped: false,
            });
            assignMaterial(obj, this.trophyAccentMat);
          } else if (obj.name === "Shelf_Trophy") {
            assignMaterial(
              obj,
              new THREE.MeshStandardMaterial({
                color: 0x111722,
                transparent: true,
                opacity: 0.78,
                roughness: 0.06,
                metalness: 0.18,
                envMapIntensity: 1.85,
              })
            );
          } else if (obj.name === "Shelf_Trophy_Face") {
            this.trophyFaceMat = new THREE.MeshStandardMaterial({
              color: 0xffffff,
              map: this.wallTextures!.trophyTexture,
              emissive: 0xffffff,
              emissiveMap: this.wallTextures!.trophyTexture,
              emissiveIntensity: 0.48,
              roughness: 0.28,
              metalness: 0.18,
              envMapIntensity: 0.6,
            });
            assignMaterial(obj, this.trophyFaceMat);
          } else if (obj.name === "PC_CPU_Fan_Rotor") {
            this.pcCpuFan = obj;
          } else if (obj.name === "PC_Rear_Fan_Rotor") {
            this.pcRearFan = obj;
          } else if (obj.name === "PC_Top_Fan_Rotor_0") {
            this.pcTopFan0 = obj;
          } else if (obj.name === "PC_Top_Fan_Rotor_1") {
            this.pcTopFan1 = obj;
          } else if (obj.name === "PC_GPU_LED") {
            this.pcGpuLedMat = new THREE.MeshBasicMaterial({
              color: 0x10b981,
              toneMapped: false,
            });
            assignMaterial(obj, this.pcGpuLedMat);
          } else if (obj.name === "PC_Power_LED") {
            this.pcPowerLedMat = new THREE.MeshBasicMaterial({
              color: 0x10b981,
              toneMapped: false,
            });
            assignMaterial(obj, this.pcPowerLedMat);
          } else if (obj.name === "PC_GPU_Dot_0") {
            this.pcGpuDot0Mat = new THREE.MeshBasicMaterial({
              color: 0x38bdf8,
              toneMapped: false,
            });
            assignMaterial(obj, this.pcGpuDot0Mat);
          } else if (obj.name === "PC_GPU_Dot_1") {
            this.pcGpuDot1Mat = new THREE.MeshBasicMaterial({
              color: 0x38bdf8,
              toneMapped: false,
            });
            assignMaterial(obj, this.pcGpuDot1Mat);
          } else if (obj.name === "Shelf_Polyhedron") {
            this.shelfPolyhedron = obj;
            this.shelfPolyBasePos.copy(obj.position);
            this.shelfPolyBaseRot.copy(obj.rotation);
          } else if (obj.name === "Notebook_Pen") {
            this.notebookPen = obj;
            this.notebookPenBasePos.copy(obj.position);
            this.notebookPenBaseRot.copy(obj.rotation);
          } else if (obj.name === "Coffee_Ice") {
            this.coffeeIce = obj;
            this.coffeeIceBasePos.copy(obj.position);
            assignMaterial(
              obj,
              new THREE.MeshStandardMaterial({
                color: 0xe6dac8,
                transparent: true,
                opacity: 0.44,
                roughness: 0.08,
                metalness: 0.05,
                envMapIntensity: 1.4,
                depthWrite: false,
              })
            );
            obj.renderOrder = 6;
          } else if (obj.name === "Rotary_Dial") {
            this.rotaryDial = obj;
            this.rotaryDialBaseRotY = obj.rotation.y;
          } else if (obj.name === "Keyboard_Keys_Dark") {
            this.keyboardDarkKeys = obj;
            this.keyboardDarkBaseY = obj.position.y;
          } else if (obj.name === "Keyboard_Keys_Emerald") {
            this.keyboardEmeraldKeys = obj;
            this.keyboardEmeraldBaseY = obj.position.y;
            const mat = obj.material;
            if (mat instanceof THREE.MeshStandardMaterial) {
              this.emeraldKeysMat = mat;
            }
          } else if (obj.name === "PC_Glass_Side") {
            assignMaterial(
              obj,
              new THREE.MeshStandardMaterial({
                color: 0x090e14,
                transparent: true,
                opacity: 0.3,
                roughness: 0.04,
                metalness: 0.15,
                envMapIntensity: 1.9,
                depthWrite: false,
              })
            );
            obj.renderOrder = 10;
          } else if (obj.name === "Coffee_Glass") {
            assignMaterial(
              obj,
              new THREE.MeshStandardMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: 0.14,
                roughness: 0.04,
                metalness: 0.08,
                envMapIntensity: 1.7,
                depthWrite: false,
              })
            );
            obj.renderOrder = 8;
          } else if (obj.name === "City_Night_Backdrop") {
            const orig = obj.material as THREE.MeshStandardMaterial;
            if (orig.map) {
              orig.map.colorSpace = THREE.SRGBColorSpace;
              orig.emissive.setHex(0xffffff);
              orig.emissiveMap = orig.map;
              orig.emissiveIntensity = 0.58;
              orig.roughness = 1.0;
              orig.needsUpdate = true;
              this.nightSkyTex = orig.map;
              this.sharedTextures.add(orig.map);
            }
            this.cityBackdropMat = orig;
          }

          // Hide standalone workstation walls/windows cleanly when full diorama room is loaded
          const isSuperseded =
            hasRoom &&
            (SUPERSEDED_WORKSTATION_MESHES.has(obj.name) ||
              obj.name.startsWith("Window_Frame_"));
          if (isSuperseded) {
            obj.visible = false;
            obj.castShadow = false;
            obj.receiveShadow = false;
          } else {
            const mats = Array.isArray(obj.material)
              ? obj.material
              : [obj.material];
            const hasAlpha = mats.some((m) => m && m.transparent);
            const isMajorShadowSilhouette =
              obj.name.startsWith("Desk_") ||
              obj.name.startsWith("Monitor_") ||
              obj.name.startsWith("PC_Case") ||
              obj.name.startsWith("PC_Front") ||
              obj.name.startsWith("Lamp_") ||
              obj.name.startsWith("Shelf_Board") ||
              obj.name.startsWith("Shelf_Plant") ||
              obj.name.startsWith("Pegboard_Panel") ||
              obj.name.startsWith("Frame_") ||
              obj.name.startsWith("Keyboard_Body");
            obj.castShadow = !hasAlpha && isMajorShadowSilhouette;
            obj.receiveShadow = true;
          }
        });

        // Dispose only truly orphaned glTF materials (never dispose shared materials still in use!)
        const activeMats = new Set<THREE.Material>();
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const mats = Array.isArray(obj.material)
              ? obj.material
              : [obj.material];
            mats.forEach((m) => {
              if (m) activeMats.add(m);
            });
          }
        });
        const disposedTextures = new Set<THREE.Texture>();
        replacedMats.forEach((m) => {
          if (!activeMats.has(m)) {
            disposeMaterialWithTextures(m, this.sharedTextures, disposedTextures);
          }
        });

        this.gltfRoot = root;
        this.scene.add(root);

        // Mount 45° isometric cutaway room + 5 hero props
        if (roomRes.status === "fulfilled") {
          const room = roomRes.value.scene;
          this.downgradePhysicalMaterials(room);
          let arcLampBulbObj: THREE.Object3D | null = null;
          const redundantSkyTextures = new Set<THREE.Texture>();

          room.traverse((obj) => {
            if (obj.name === "Room_ErgoChair") {
              this.chairNode = obj;
            } else if (obj.name === "Room_MiniHomelab") {
              this.homelabNode = obj;
            } else if (obj.name === "Room_ArcFloorLamp") {
              this.arcLampNode = obj;
              // Tuck arc floor lamp into the far-right back corner behind MiniHomelab, arching forward-inward
              // above the PC/homelab so the pole & dome NEVER bisect the desk or monitors in 45° Room View!
              obj.position.set(1.62, -0.724, -0.34);
              obj.rotation.y = 2.04;
            } else if (obj.name === "Room_ArcLamp_Bulb") {
              arcLampBulbObj = obj;
            } else if (obj.name === "Room_CoffeeBar") {
              // Nudge coffee cart slightly forward along left floor edge to open the nightstand vignette
              obj.position.x += 0.14;
              obj.position.z += 0.2;
            }
            if (!(obj instanceof THREE.Mesh)) return;

            if (
              obj.name.startsWith("Room_BackWindow_") ||
              obj.name.startsWith("Room_Balcony_")
            ) {
              obj.userData.propId = "window";
              // Render window glass panes AFTER exterior sky, city bokeh (1), and rain streaks (2)
              if (
                obj.name === "Room_Balcony_Door" ||
                obj.name === "Room_BackWindow_Frame"
              ) {
                obj.renderOrder = 4;
              }
            }

            const mats = Array.isArray(obj.material)
              ? obj.material
              : [obj.material];
            let hasTransparentOrGlass = false;
            let isSkyOrEmit = false;

            for (const mat of mats) {
              if (!mat) continue;
              // Interior pleated curtains sit INSIDE the room (x = -2.656) in front of the
              // window frame & exterior rain; keep them solid opaque with depthWrite so window
              // bars and rain streaks never bleed in front of the drapes.
              if (mat.name === "Mat_Room_CurtainSheer") {
                mat.transparent = false;
                mat.opacity = 1.0;
                mat.depthWrite = true;
                mat.side = THREE.DoubleSide;
                mat.needsUpdate = true;
              }
              if (mat.transparent || mat.opacity < 0.92) {
                hasTransparentOrGlass = true;
              }
              if (!(mat instanceof THREE.MeshStandardMaterial)) continue;

              if (mat.name === "Mat_Room_Wall") {
                this.roomWallMat = mat;
              } else if (mat.name === "Mat_Room_Floor") {
                this.roomFloorMat = mat;
              } else if (mat.name === "Mat_Balcony_Sky") {
                this.balconySkyMat = mat;
                const tex = mat.emissiveMap ?? mat.map;
                if (mat.map && mat.map !== tex) {
                  redundantSkyTextures.add(mat.map);
                }
                // Keep sky purely emissive (color=0, map=null) so Day sunlight never clips/washes out the painted sky
                mat.color.setHex(0x000000);
                mat.map = null;
                mat.emissiveMap = tex;
                mat.roughness = 1.0;
                mat.metalness = 0.0;
                mat.envMapIntensity = 0.0;
                mat.needsUpdate = true;
                if (tex) {
                  this.dayBalconyTex = tex;
                  this.sharedTextures.add(tex);
                }
                isSkyOrEmit = true;
              } else if (mat.name === "Mat_BackWindow_Sky") {
                this.backWindowSkyMat = mat;
                const tex = mat.emissiveMap ?? mat.map;
                if (mat.map && mat.map !== tex) {
                  redundantSkyTextures.add(mat.map);
                }
                mat.color.setHex(0x000000);
                mat.map = null;
                mat.emissiveMap = tex;
                mat.roughness = 1.0;
                mat.metalness = 0.0;
                mat.envMapIntensity = 0.0;
                mat.needsUpdate = true;
                if (tex) {
                  this.dayBackWindowTex = tex;
                  this.sharedTextures.add(tex);
                }
                isSkyOrEmit = true;
              } else if (mat.name === "Mat_Room_Warm_Emit") {
                this.roomWarmEmitMat = mat;
                isSkyOrEmit = true;
              } else if (mat.name === "Mat_Room_Emerald_Emit") {
                this.roomEmeraldEmitMat = mat;
                isSkyOrEmit = true;
              }
            }

            const noShadowName =
              obj.name === "Room_Balcony_Sky" ||
              obj.name === "Room_BackWindow_Sky" ||
              obj.name === "Room_Window_Backplates" ||
              obj.name === "Room_Floor_Tiles" ||
              obj.name === "Room_Floor_Slab" ||
              obj.name === "Room_DeskRug" ||
              obj.name.includes("Glass") ||
              obj.name.includes("Curtain") ||
              obj.name.includes("Bulb");
            obj.castShadow = !noShadowName && !hasTransparentOrGlass && !isSkyOrEmit;
            obj.receiveShadow = !isSkyOrEmit;
          });

          redundantSkyTextures.forEach((tex) => {
            if (!this.sharedTextures.has(tex)) tex.dispose();
          });

          this.roomRoot = room;
          this.hasRoom = true;
          this.scene.add(room);

          // Sync arc lamp PointLight directly to the actual world position of the relocated bulb mesh
          room.updateMatrixWorld(true);
          if (arcLampBulbObj && this.roomArcLampLight) {
            const bulbPos = new THREE.Vector3();
            (arcLampBulbObj as THREE.Object3D).getWorldPosition(bulbPos);
            this.roomArcLampLight.position.set(
              bulbPos.x,
              bulbPos.y - 0.1,
              bulbPos.z
            );
          }
        } else {
          // Graceful fallback if room GLB is missing: land in Desk POV directly
          this.hasRoom = false;
          this.roomOverview = false;
          this.roomOverviewBlend = 0;
        }

        // Mount animated developer character coordinated with Room_ErgoChair
        if (charRes && charRes.status === "fulfilled" && this.hasRoom) {
          this.mountCharacterGltf(charRes.value);
        } else {
          if (charRes && charRes.status === "fulfilled") {
            disposeObject3D(charRes.value.scene, this.sharedTextures);
          }
          this.hasCharacter = false;
          this.characterPhase = "working";
          if (this.chairNode) {
            this.chairNode.visible = this.roomOverview;
          }
        }

        if (this.homelabNode) {
          this.homelabNode.visible = this.roomOverviewBlend > 0.08;
        }
        if (this.arcLampNode) {
          this.arcLampNode.visible = this.roomOverviewBlend > 0.08;
        }

        // Pre-collect flat raycast mesh array once at load (interactive props + desk occluders)
        const flatTargets: THREE.Mesh[] = [];
        const collectRaycastTargets = (node: THREE.Object3D | null) => {
          if (!node) return;
          node.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            if (obj.userData?.propId) {
              flatTargets.push(obj);
              return;
            }
            if (
              obj.name.startsWith("Desk_") ||
              obj.name.startsWith("Monitor_") ||
              obj.name.startsWith("PC_Case") ||
              obj.name.startsWith("Shelf_Board") ||
              obj.name.startsWith("Pegboard_Panel") ||
              obj.name.startsWith("Room_Wall")
            ) {
              flatTargets.push(obj);
            }
          });
        };
        collectRaycastTargets(this.gltfRoot);
        collectRaycastTargets(this.roomRoot);
        this.raycastMeshes = flatTargets;

        this.applyRoomMoodTargets();
        this.applyMoodImmediate();
        this.syncRoomSkyMaterials();
        this.wallTextures.renderDotMatrix(
          this.dotMatrixMode,
          this.elapsedTime,
          this.audio.getEnergy(this.elapsedTime),
          this.pcOverclocked,
          true
        );
        this.updateAmbientAnimations(0);
        this.applyCameraAtScroll(this.smoothedScroll);

        // Pre-compile all WebGL shaders asynchronously & pre-upload monitor textures so
        // frame 0 and scrolling across chapters 01-06 have zero shader/upload stalls.
        if (this.renderer && !this.contextLost) {
          this.emitLoadProgress(82, "shaders", "Calibrating lighting & shaders");

          // Briefly expose conditional room/weather nodes during shader compilation
          const prevRainVis = this.rainLines?.visible ?? false;
          const prevTwinkleVis = this.cityTwinklePoints?.visible ?? false;
          const prevHomelabVis = this.homelabNode?.visible ?? false;
          const prevArcLampVis = this.arcLampNode?.visible ?? false;
          if (this.rainLines) this.rainLines.visible = true;
          if (this.cityTwinklePoints) this.cityTwinklePoints.visible = true;
          if (this.homelabNode) this.homelabNode.visible = true;
          if (this.arcLampNode) this.arcLampNode.visible = true;

          try {
            await this.renderer.compileAsync(this.scene, this.camera);
          } catch {
            this.renderer.compile(this.scene, this.camera);
          }

          if (this.disposed) return;

          if (this.rainLines) this.rainLines.visible = prevRainVis;
          if (this.cityTwinklePoints) this.cityTwinklePoints.visible = prevTwinkleVis;
          if (this.homelabNode) this.homelabNode.visible = prevHomelabVis;
          if (this.arcLampNode) this.arcLampNode.visible = prevArcLampVis;

          // Pre-bake and upload all monitor textures once (fontsAlreadyLoaded guards duplicate baking)
          // so chapter 01-06 scroll transitions have zero mid-scroll Canvas2D redraw or GPU upload stalls.
          this.screens.bakeDeferredScreens();
          for (const tex of this.screens.getAllTextures()) {
            this.renderer.initTexture(tex);
          }

          this.renderer.shadowMap.needsUpdate = true;
          // Paint frame 0 synchronously before hiding the preloader (zero black flash)
          this.renderer.render(this.scene, this.camera);
        }

        if (this.disposed) return;
        this.sceneLoaded = true;
        this.emitLoadProgress(100, "ready", "Studio ready");
        this.emitRoomState(true);
        this.requestRender();
        this.options.onReady?.();

        // When landing directly on Desk POV (e.g. /#intro), defer mounting the hidden character
        // until the user explicitly opens Room 45° or scrolling has settled for >= 1.2s (zero mid-scroll spikes).
        if (!needCharacterBeforeReady && this.hasRoom && !this.disposed) {
          deferDracoDispose = true;
          let charMountStarted = false;
          const runDeferredCharMount = () => {
            if (charMountStarted) return;
            charMountStarted = true;
            this.triggerDeferredCharacterMount = null;
            if (this.disposed) {
              dracoLoader.dispose();
              return;
            }
            void charBufPromise
              .then(async (buf) => {
                if (!buf || this.disposed) return;
                const charGltf = await loader.parseAsync(buf.slice(0), "/");
                if (this.disposed) {
                  disposeObject3D(charGltf.scene, this.sharedTextures);
                  return;
                }
                this.mountCharacterGltf(charGltf, true);
              })
              .catch(() => {})
              .finally(() => {
                dracoLoader.dispose();
              });
          };
          this.triggerDeferredCharacterMount = runDeferredCharMount;
          const pollIdleForChar = () => {
            if (charMountStarted) return;
            if (this.disposed) {
              dracoLoader.dispose();
              return;
            }
            const scrollingNow =
              Math.abs(this.rawScrollTarget - this.smoothedScroll) >= 1e-4 ||
              performance.now() - this.lastScrollEventAt < 1200;
            if (scrollingNow) {
              globalThis.setTimeout(pollIdleForChar, 600);
              return;
            }
            if (typeof window.requestIdleCallback === "function") {
              window.requestIdleCallback(() => runDeferredCharMount());
            } else {
              runDeferredCharMount();
            }
          };
          globalThis.setTimeout(pollIdleForChar, 1400);
        }
      } catch (err) {
        if (this.disposed) return;
        this.options.onError?.(
          err instanceof Error ? err.message : "Failed to load 3D workstation"
        );
      } finally {
        fetchPhaseActive = false;
        this.progressUnsub?.();
        this.progressUnsub = null;
        if (!deferDracoDispose) {
          dracoLoader.dispose();
        }
      }
    };

    void loadAll();
  }

  private emitRoomState(force = false) {
    const discoveredIds = Array.from(this.discoveredSet);
    const key = [
      this.roomMood,
      this.windowWeather,
      this.dotMatrixMode,
      this.timeOfDay,
      this.roomOverview ? "1" : "0",
      this.hasRoom ? "1" : "0",
      this.hasCharacter ? "1" : "0",
      this.characterPhase,
      this.pcOverclocked ? "1" : "0",
      this.audio.isAmbientEnabled() ? "1" : "0",
      this.freeLookActiveFlag ? "1" : "0",
      this.inspectedPropId ?? "",
      discoveredIds.length,
    ].join("|");

    if (!force && key === this.lastEmittedStateKey) return;
    this.lastEmittedStateKey = key;

    this.options.onRoomStateChange?.({
      mood: this.roomMood,
      weather: this.windowWeather,
      dotMatrixMode: this.dotMatrixMode,
      timeOfDay: this.timeOfDay,
      roomOverview: this.roomOverview,
      hasRoom: this.hasRoom,
      hasCharacter: this.hasCharacter,
      characterPhase: this.characterPhase,
      pcOverclocked: this.pcOverclocked,
      ambientAudio: this.audio.isAmbientEnabled(),
      freeLookActive: this.freeLookActiveFlag,
      inspectedPropId: this.inspectedPropId,
      discoveredIds,
    });
  }

  private syncRoomSkyMaterials() {
    if (this.appliedSkyMode === this.timeOfDay) return;
    this.appliedSkyMode = this.timeOfDay;
    const isDay = this.timeOfDay === "day";

    if (this.balconySkyMat) {
      const nextMap = isDay
        ? this.dayBalconyTex
        : (this.nightSkyTex ?? this.dayBalconyTex);
      if (this.balconySkyMat.emissiveMap !== nextMap) {
        this.balconySkyMat.emissiveMap = nextMap;
        this.balconySkyMat.needsUpdate = true;
      }
    }
    if (this.backWindowSkyMat) {
      const nextMap = isDay
        ? this.dayBackWindowTex
        : (this.nightSkyTex ?? this.dayBackWindowTex);
      if (this.backWindowSkyMat.emissiveMap !== nextMap) {
        this.backWindowSkyMat.emissiveMap = nextMap;
        this.backWindowSkyMat.needsUpdate = true;
      }
    }
    if (this.cityTwinklePoints) {
      this.cityTwinklePoints.visible = !isDay;
    }
  }

  private applyRoomMoodTargets() {
    if (this.roomMood === "warm") {
      this.targetLampColor.setHex(0xffb56b);
      this.targetLampIntensity = 1.42;
      this.targetShelfColor.setHex(0xffbd75);
      this.targetShelfIntensity = 0.5;
      this.targetGalleryColor.setHex(0xffbe78);
      this.targetGalleryIntensity = 0.42;
      this.targetPegboardColor.setHex(0xffcb8c);
      this.targetPegboardIntensity = 0.36;
      this.targetWindowRimColor.setHex(0x84b0e4);
      this.targetWindowRimIntensity = 0.64;
    } else if (this.roomMood === "lab") {
      this.targetLampColor.setHex(0x2dd4bf);
      this.targetLampIntensity = 1.38;
      this.targetShelfColor.setHex(0x10b981);
      this.targetShelfIntensity = 0.48;
      this.targetGalleryColor.setHex(0x93c5fd);
      this.targetGalleryIntensity = 0.4;
      this.targetPegboardColor.setHex(0x38bdf8);
      this.targetPegboardIntensity = 0.38;
      this.targetWindowRimColor.setHex(0x38bdf8);
      this.targetWindowRimIntensity = 0.85;
    } else {
      this.targetLampColor.setHex(0xffb56b);
      this.targetLampIntensity = 0.0;
      this.targetShelfColor.setHex(0xffa95c);
      this.targetShelfIntensity = 0.2;
      this.targetGalleryColor.setHex(0xffb66c);
      this.targetGalleryIntensity = 0.24;
      this.targetPegboardColor.setHex(0x7aa2d4);
      this.targetPegboardIntensity = 0.18;
      this.targetWindowRimColor.setHex(0x6c96cc);
      this.targetWindowRimIntensity = 0.78;
    }

    if (this.windowWeather === "twilight") {
      this.targetCityTint.setHex(0xa5b4fc);
      this.targetWindowRimColor.setHex(0x818cf8);
      this.targetWindowRimIntensity = Math.max(
        this.targetWindowRimIntensity,
        0.92
      );
    } else if (this.windowWeather === "rain") {
      this.targetCityTint.setHex(0xd8ecff);
    } else {
      this.targetCityTint.setHex(0xffffff);
    }

    if (this.timeOfDay === "day") {
      this.targetBgColor.setHex(0x16120f);
      this.targetRoomWallColor.setHex(0xdac6ac);
      this.targetRoomFloorColor.setHex(0xe0dad0);
      this.targetHemiSkyColor.setHex(0xfff1dc);
      this.targetHemiGroundColor.setHex(0x3f2e21);
      // Restrained fill keeps diagonal balcony sunlight shadows crisp & sculpted
      this.targetHemiIntensity = this.windowWeather === "rain" ? 0.56 : 0.64;
      this.targetSunColor.setHex(
        this.windowWeather === "twilight"
          ? 0xffb878
          : this.windowWeather === "rain"
            ? 0xbcd4ee
            : 0xffd79b
      );
      this.targetSunIntensity =
        this.windowWeather === "rain"
          ? 1.15
          : this.windowWeather === "twilight"
            ? 2.1
            : 2.75;
      this.targetArcLampIntensity = 0.42;
      this.targetBedLampIntensity = 0.28;
      this.targetCharBounceIntensity = 0.14;
      this.targetBookshelfGlowIntensity = 0.22;
      this.targetWarmEmitIntensity = 1.05;
      this.targetEmeraldEmitIntensity = 1.75;
      // Pure emissive sky (diffuse baseColor = 0) preserves painted warm sunlit Saigon gradient without ACES clipping
      this.targetSkyBaseColor.setHex(0x000000);
      this.targetSkyEmissiveColor.setHex(
        this.windowWeather === "rain"
          ? 0xb9cfe6
          : this.windowWeather === "twilight"
            ? 0xffc896
            : 0xffe9c2
      );
      this.targetSkyEmissiveIntensity =
        this.windowWeather === "rain" ? 0.78 : 1.04;
      this.targetEnvIntensity = 0.84;
      this.targetExposure = 1.05;
    } else {
      this.targetBgColor.setHex(0x06080c);
      this.targetRoomWallColor.setHex(0x1c2433);
      this.targetRoomFloorColor.setHex(0x232c3b);
      this.targetHemiSkyColor.setHex(0x8faed4);
      this.targetHemiGroundColor.setHex(0x0c1016);
      this.targetHemiIntensity = 0.34;
      this.targetSunColor.setHex(0x5d82ba);
      this.targetSunIntensity = 0.28;
      this.targetArcLampIntensity = 2.85;
      this.targetBedLampIntensity = 1.5;
      this.targetCharBounceIntensity = 0.68;
      this.targetBookshelfGlowIntensity = 0.85;
      this.targetWarmEmitIntensity = 2.6;
      this.targetEmeraldEmitIntensity = 2.6;
      this.targetSkyBaseColor.setHex(0x000000);
      this.targetSkyEmissiveColor.copy(this.targetCityTint);
      this.targetSkyEmissiveIntensity = 0.78;
      this.targetEnvIntensity = 0.85;
      this.targetExposure = 1.08;
    }

    if (this.cityTwinklePoints) {
      this.cityTwinklePoints.visible = this.timeOfDay === "night";
    }
    if (this.rainMat) {
      const isDay = this.timeOfDay === "day";
      this.rainMat.blending = isDay
        ? THREE.NormalBlending
        : THREE.AdditiveBlending;
      this.rainMat.opacity = isDay ? 0.58 : 0.68;
      this.rainMat.color.setHex(isDay ? 0xdbeafe : 0xffffff);
    }
  }

  private wakeShadowMap() {
    if (!this.renderer) return;
    this.shadowMapPaused = false;
    this.renderer.shadowMap.autoUpdate = true;
    this.renderer.shadowMap.needsUpdate = true;
  }

  setTimeOfDay(mode: TimeOfDay, silent = false) {
    if (this.timeOfDay === mode) return;
    this.timeOfDay = mode;
    this.applyRoomMoodTargets();
    this.syncRoomSkyMaterials();
    this.wakeShadowMap();
    if (this.reducedMotion) {
      this.applyMoodImmediate();
    }
    if (!silent) {
      this.audio.playSwitch();
      this.options.onPropFeedback?.(
        "window",
        mode === "day"
          ? "Studio Lighting · Warm Saigon Daylight"
          : "Studio Lighting · Saigon Midnight Mode"
      );
    }
    this.emitRoomState();
    this.requestRender();
  }

  toggleTimeOfDay(): TimeOfDay {
    const next: TimeOfDay = this.timeOfDay === "day" ? "night" : "day";
    this.setTimeOfDay(next);
    return next;
  }

  enterDeskView() {
    if (!this.roomOverview && this.characterPhase === "working") return;
    this.roomOverview = false;
    this.freeLookTargetYaw = 0;
    this.freeLookTargetPitch = 0;
    if (this.freeLookActiveFlag) {
      this.freeLookActiveFlag = false;
    }
    this.wakeShadowMap();
    if (this.character) {
      this.character.requestSeatedOnHide();
    } else {
      this.characterPhase = "working";
    }
    if (this.reducedMotion) {
      this.roomOverviewBlend = 0;
      this.freeLookYaw = 0;
      this.freeLookPitch = 0;
      this.character?.skipToSeated();
      this.character?.setPovHideTarget(1);
      if (!this.character && this.chairNode) this.chairNode.visible = false;
      if (this.homelabNode) this.homelabNode.visible = false;
      if (this.arcLampNode) this.arcLampNode.visible = false;
      this.applyCameraAtScroll(this.smoothedScroll);
    }
    this.emitRoomState();
    this.updateCursorStyle();
    this.requestRender();
  }

  openRoomOverview(replayWalk = false) {
    if (!this.roomRoot) return;
    this.triggerDeferredCharacterMount?.();
    this.clearInspect();
    this.freeLookTargetYaw = 0;
    this.freeLookTargetPitch = 0;
    this.freeLookActiveFlag = false;
    this.roomOverview = true;
    this.wakeShadowMap();
    if (this.homelabNode) this.homelabNode.visible = true;
    if (this.arcLampNode) this.arcLampNode.visible = true;
    if (this.character) {
      if (replayWalk && !this.reducedMotion) {
        this.character.replayEntrance();
      } else {
        this.character.skipToSeated();
      }
    } else {
      this.characterPhase = "working";
      if (this.chairNode) this.chairNode.visible = true;
    }
    if (this.reducedMotion) {
      this.roomOverviewBlend = 1;
      this.freeLookYaw = 0;
      this.freeLookPitch = 0;
      this.character?.setPovHideTarget(0);
      this.applyCameraAtScroll(this.smoothedScroll);
    }
    this.emitRoomState();
    this.updateCursorStyle();
    this.requestRender();
  }

  replayCharacterEntrance() {
    this.openRoomOverview(true);
  }

  private markDiscovered(propId: InteractivePropId) {
    this.discoveredSet.add(propId);
  }

  /** Programmatic / raycast entry point for triggering any interactive 3D prop. */
  triggerProp(propId: InteractivePropId) {
    if (this.roomOverview) {
      this.enterDeskView();
    }
    this.markDiscovered(propId);
    const wasInspectingId = this.inspectedPropId;
    let feedback = "";

    switch (propId) {
      case "desk-lamp": {
        const idx = ROOM_MOOD_ORDER.indexOf(this.roomMood);
        this.roomMood = ROOM_MOOD_ORDER[(idx + 1) % ROOM_MOOD_ORDER.length];
        this.applyRoomMoodTargets();
        this.audio.playSwitch();
        feedback = `Studio Mood · ${ROOM_MOOD_LABELS[this.roomMood]}`;
        break;
      }
      case "coffee": {
        this.coffeeStirTimer = 2.4;
        this.audio.playClink();
        feedback = "Cà Phê Sữa Đá stirred · Focus +15%";
        break;
      }
      case "keyboard": {
        this.keyboardRippleTimer = 0.65;
        this.audio.playThock();
        feedback = "75% Mechanical · Tactile Wave";
        break;
      }
      case "rotary-dial": {
        this.rotaryManualTarget -= Math.PI * 0.42;
        this.audio.playDetent();
        this.options.onRotaryStep?.(1);
        feedback = "Rotary Dial · Stepped Forward";
        break;
      }
      case "pc-tower": {
        this.pcOverclocked = !this.pcOverclocked;
        this.audio.playOverclock(this.pcOverclocked);
        this.lastDotMatrixDraw = -1;
        this.wallTextures?.renderDotMatrix(
          this.dotMatrixMode,
          this.elapsedTime,
          this.audio.getEnergy(this.elapsedTime),
          this.pcOverclocked,
          true
        );
        feedback = this.pcOverclocked
          ? "Compute Rig · AI Training Overclock ON"
          : "Compute Rig · Stealth Silent Mode";
        break;
      }
      case "notebook": {
        this.penRollTimer = 1.4;
        this.inspectedPropId =
          this.inspectedPropId === "notebook" ? null : "notebook";
        this.audio.playPaper();
        break;
      }
      case "window": {
        const idx = WEATHER_ORDER.indexOf(this.windowWeather);
        this.windowWeather = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
        if (this.rainLines) {
          this.rainLines.visible = this.windowWeather === "rain";
        }
        this.audio.setRainActive(this.windowWeather === "rain");
        this.applyRoomMoodTargets();
        this.audio.playInspect();
        feedback = `Saigon Window · ${WINDOW_WEATHER_LABELS[this.windowWeather]}`;
        break;
      }
      case "headphones": {
        const next = !this.audio.isAmbientEnabled();
        this.audio.setAmbientEnabled(next);
        this.audio.setRainActive(this.windowWeather === "rain");
        this.headphoneSwayTimer = 2.2;
        if (next && this.dotMatrixMode !== "equalizer") {
          this.dotMatrixMode = "equalizer";
        }
        if (this.dotMatrixMode === "equalizer") {
          this.lastDotMatrixDraw = -1;
          this.wallTextures?.renderDotMatrix(
            this.dotMatrixMode,
            this.elapsedTime,
            this.audio.getEnergy(this.elapsedTime),
            this.pcOverclocked,
            true
          );
        }
        feedback = next
          ? "Studio Headphones · Midnight Lo-Fi ON"
          : "Studio Headphones · Ambient Audio OFF";
        break;
      }
      case "gamepad": {
        this.gamepadBounceTimer = 1.1;
        this.inspectedPropId =
          this.inspectedPropId === "gamepad" ? null : "gamepad";
        this.audio.playInspect();
        break;
      }
      case "poster-left": {
        this.inspectedPropId =
          this.inspectedPropId === "poster-left" ? null : "poster-left";
        this.audio.playInspect();
        break;
      }
      case "poster-right": {
        this.inspectedPropId =
          this.inspectedPropId === "poster-right" ? null : "poster-right";
        this.audio.playInspect();
        break;
      }
      case "dot-matrix": {
        const idx = DOT_MATRIX_ORDER.indexOf(this.dotMatrixMode);
        this.dotMatrixMode =
          DOT_MATRIX_ORDER[(idx + 1) % DOT_MATRIX_ORDER.length];
        this.lastDotMatrixDraw = -1;
        this.wallTextures?.renderDotMatrix(
          this.dotMatrixMode,
          this.elapsedTime,
          this.audio.getEnergy(this.elapsedTime),
          this.pcOverclocked,
          true
        );
        this.audio.playBeep();
        feedback = `LED Matrix · ${DOT_MATRIX_MODE_LABELS[this.dotMatrixMode]}`;
        break;
      }
      case "polyhedron": {
        this.polyColorIndex =
          (this.polyColorIndex + 1) % POLY_CORE_COLORS.length;
        this.targetPolyColor.setHex(POLY_CORE_COLORS[this.polyColorIndex]);
        this.polySpinBoost = 1.7;
        this.audio.playChime(this.polyColorIndex);
        feedback = `Levitating Core · ${POLY_CORE_NAMES[this.polyColorIndex]} Resonance`;
        break;
      }
      case "trophy": {
        this.inspectedPropId =
          this.inspectedPropId === "trophy" ? null : "trophy";
        this.audio.playChime(2);
        break;
      }
      case "plant": {
        this.plantSwayTimer = 2.6;
        this.audio.playRustle();
        feedback = "Trailing Pothos · Fresh Studio Air";
        break;
      }
    }

    if (this.inspectedPropId) {
      this.inspectAnchorScroll = this.rawScrollTarget;
      const cam = INTERACTIVE_PROPS[this.inspectedPropId]?.inspectCamera ?? null;
      if (cam && (!this.hasInspectPose || this.inspectBlend <= 0.01)) {
        // Initialize smooth inspect pose on fresh entry from idle desk view
        this.currentInspectPos.set(...cam.cameraPos);
        this.currentInspectTarget.set(...cam.cameraTarget);
        this.currentInspectFov = cam.fov;
        this.hasInspectPose = true;
      }
      this.setHoverProp(null);
    } else if (wasInspectingId !== null) {
      // Exited inspect via second click on same prop
      this.setHoverProp(null);
    }

    if (this.reducedMotion) {
      this.inspectBlend = this.inspectedPropId ? 1 : 0;
      if (this.inspectedPropId) {
        const cam = INTERACTIVE_PROPS[this.inspectedPropId]?.inspectCamera;
        if (cam) {
          this.currentInspectPos.set(...cam.cameraPos);
          this.currentInspectTarget.set(...cam.cameraTarget);
          this.currentInspectFov = cam.fov;
          this.hasInspectPose = true;
        }
      } else {
        this.hasInspectPose = false;
      }
      this.applyMoodImmediate();
    }

    this.emitRoomState();
    // Suppress redundant toasts during inspect open (the Inspect Focus Card already titles the prop)
    if (feedback) {
      this.options.onPropFeedback?.(propId, feedback);
    }
    this.requestRender();
  }

  private applyMoodImmediate() {
    this.bgColor.copy(this.targetBgColor);
    this.scene.environmentIntensity = this.targetEnvIntensity;
    if (this.renderer) {
      this.renderer.toneMappingExposure = this.targetExposure;
    }
    if (this.roomHemiLight) {
      this.roomHemiLight.color.copy(this.targetHemiSkyColor);
      this.roomHemiLight.groundColor.copy(this.targetHemiGroundColor);
      this.roomHemiLight.intensity = this.targetHemiIntensity;
    }
    if (this.roomSunLight) {
      this.roomSunLight.color.copy(this.targetSunColor);
      this.roomSunLight.intensity = this.targetSunIntensity;
    }
    if (this.roomArcLampLight) {
      this.roomArcLampLight.intensity = this.targetArcLampIntensity;
    }
    if (this.roomBedLampLight) {
      this.roomBedLampLight.intensity = this.targetBedLampIntensity;
    }
    if (this.roomCharBounceLight) {
      this.roomCharBounceLight.intensity =
        this.targetCharBounceIntensity * this.roomOverviewBlend;
    }
    if (this.roomBookshelfGlow) {
      this.roomBookshelfGlow.intensity = this.targetBookshelfGlowIntensity;
    }
    if (this.roomWallMat) {
      this.roomWallMat.color.copy(this.targetRoomWallColor);
    }
    if (this.roomFloorMat) {
      this.roomFloorMat.color.copy(this.targetRoomFloorColor);
    }
    if (this.balconySkyMat) {
      this.balconySkyMat.color.copy(this.targetSkyBaseColor);
      this.balconySkyMat.emissive.copy(this.targetSkyEmissiveColor);
      this.balconySkyMat.emissiveIntensity = this.targetSkyEmissiveIntensity;
    }
    if (this.backWindowSkyMat) {
      this.backWindowSkyMat.color.copy(this.targetSkyBaseColor);
      this.backWindowSkyMat.emissive.copy(this.targetSkyEmissiveColor);
      this.backWindowSkyMat.emissiveIntensity = this.targetSkyEmissiveIntensity;
    }
    if (this.roomWarmEmitMat) {
      this.roomWarmEmitMat.emissiveIntensity = this.targetWarmEmitIntensity;
    }
    if (this.roomEmeraldEmitMat) {
      this.roomEmeraldEmitMat.emissiveIntensity =
        this.targetEmeraldEmitIntensity;
    }

    if (this.lampSpot) {
      this.lampSpot.color.copy(this.targetLampColor);
      this.lampSpot.intensity = this.targetLampIntensity;
    }
    if (this.shelfRectLight) {
      this.shelfRectLight.color.copy(this.targetShelfColor);
      this.shelfRectLight.intensity = this.targetShelfIntensity;
    }
    if (this.galleryPicLight) {
      this.galleryPicLight.color.copy(this.targetGalleryColor);
      this.galleryPicLight.intensity = this.targetGalleryIntensity;
    }
    if (this.pegboardLight) {
      this.pegboardLight.color.copy(this.targetPegboardColor);
      this.pegboardLight.intensity = this.targetPegboardIntensity;
    }
    if (this.windowRimLight) {
      this.windowRimLight.color.copy(this.targetWindowRimColor);
      this.windowRimLight.intensity = this.targetWindowRimIntensity;
    }
    if (this.deskLampLedMat) {
      if (this.targetLampIntensity < 0.05) {
        this.deskLampLedMat.color.setHex(0x181c24);
      } else {
        this.deskLampLedMat.color.copy(this.targetLampColor);
      }
    }
    this.shelfLedMat?.color.copy(this.targetShelfColor);
    this.pegboardLedMat?.color.copy(this.targetPegboardColor);
    this.trophyAccentMat?.color.copy(this.targetGalleryColor);
    for (const pm of this.picLightLedMats) {
      pm.color.copy(this.targetGalleryColor);
    }
    this.currentPolyColor.copy(this.targetPolyColor);
    this.polyCoreMat?.color.copy(this.currentPolyColor);
    this.polyRingMat?.color.copy(this.currentPolyColor);
    if (this.polyCoreLight) {
      this.polyCoreLight.color.copy(this.currentPolyColor);
      this.polyCoreLight.intensity = 0.095;
    }
    this.cityBackdropMat?.emissive.copy(this.targetCityTint);

    // Sync headphones LED + PC Overclock static visuals cleanly for reduced-motion parity
    if (this.headphonesLedMat) {
      this.headphonesLedMat.color.setHex(
        this.audio.isAmbientEnabled() ? 0x10b981 : 0x475569
      );
    }
    this.pcOverclockMix = this.pcOverclocked ? 1 : 0;
    const gpuCol = this.pcOverclocked ? this.gpuHotColor : this.gpuBaseColor;
    this.pcGpuLedMat?.color.copy(gpuCol);
    this.pcPowerLedMat?.color.copy(gpuCol);
    if (this.pcEmeraldGlow) {
      this.pcEmeraldGlow.color.copy(gpuCol);
      this.pcEmeraldGlow.intensity = this.pcOverclocked ? 0.12 : 0.055;
    }
    if (this.pcInteriorFill) {
      this.pcInteriorFill.intensity = this.pcOverclocked ? 0.35 : 0.22;
    }
  }

  private resetTransientPropTransforms() {
    this.coffeeStirTimer = 0;
    this.keyboardRippleTimer = 0;
    this.polySpinBoost = 0;
    this.plantSwayTimer = 0;
    this.headphoneSwayTimer = 0;
    this.gamepadBounceTimer = 0;
    this.penRollTimer = 0;

    if (this.shelfPlantRoot) {
      this.shelfPlantRoot.rotation.set(0, 0, 0);
    }
    if (this.headphonesRoot) {
      this.headphonesRoot.rotation.set(0, 0, 0);
    }
    if (this.gamepadRoot) {
      this.gamepadRoot.rotation.copy(this.gamepadBaseRot);
    }
    if (this.notebookPen) {
      this.notebookPen.position.copy(this.notebookPenBasePos);
      this.notebookPen.rotation.copy(this.notebookPenBaseRot);
    }
    if (this.coffeeIce) {
      this.coffeeIce.position.copy(this.coffeeIceBasePos);
      this.coffeeIce.rotation.set(0, 0, 0);
    }
    if (this.keyboardDarkKeys) {
      this.keyboardDarkKeys.position.y = this.keyboardDarkBaseY;
    }
    if (this.keyboardEmeraldKeys) {
      this.keyboardEmeraldKeys.position.y = this.keyboardEmeraldBaseY;
    }
  }

  clearInspect() {
    if (this.inspectedPropId === null) return;
    this.inspectedPropId = null;
    if (this.reducedMotion) {
      this.inspectBlend = 0;
      this.hasInspectPose = false;
    }
    this.emitRoomState();
    this.requestRender();
  }

  resetFreeLook() {
    this.freeLookTargetYaw = 0;
    this.freeLookTargetPitch = 0;
    if (this.reducedMotion) {
      this.freeLookYaw = 0;
      this.freeLookPitch = 0;
    }
    if (this.freeLookActiveFlag) {
      this.freeLookActiveFlag = false;
      this.emitRoomState();
    }
    this.requestRender();
  }

  triggerKeyboardTap() {
    this.keyboardRippleTimer = 0.45;
    this.audio.playThock();
    this.requestRender();
  }

  /**
   * Full-scene occluded raycast against the loaded GLB root so monitors, desk, walls,
   * and pegboard physically block props behind them (zero click-through artifacts).
   */
  private raycastPropAt(
    clientX: number,
    clientY: number
  ): InteractivePropId | null {
    if (
      !this.renderer ||
      !this.sceneLoaded ||
      !this.gltfRoot ||
      this.roomOverviewBlend > 0.45
    ) {
      return null;
    }
    const { left, top, width, height } = this.canvasRect;
    if (width <= 0 || height <= 0) return null;

    this.pointerNdc.x = ((clientX - left) / width) * 2 - 1;
    this.pointerNdc.y = -((clientY - top) / height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const hits = this.raycaster.intersectObjects(this.raycastMeshes, false);
    for (let i = 0; i < hits.length; i++) {
      const obj = hits[i].object;
      if (!isObjectChainVisible(obj)) continue;
      const propId = obj.userData?.propId as InteractivePropId | undefined;
      return propId ?? null;
    }
    return null;
  }

  private updateCursorStyle() {
    if (!this.renderer) return;
    const el = this.renderer.domElement;
    if (this.dragActive === "freelook" || this.dragActive === "dial") {
      el.style.cursor = "grabbing";
    } else if (this.hoveredPropId === "rotary-dial") {
      el.style.cursor = "ew-resize";
    } else if (this.hoveredPropId) {
      el.style.cursor = "pointer";
    } else if (
      this.rawScrollTarget < 0.08 &&
      !this.inspectedPropId &&
      !this.reducedMotion
    ) {
      el.style.cursor = "grab";
    } else {
      el.style.cursor = "default";
    }
  }

  private setHoverProp(propId: InteractivePropId | null) {
    if (propId === this.hoveredPropId) return;
    this.hoveredPropId = propId;
    if (propId !== null) {
      this.hoverAnchorScroll = this.rawScrollTarget;
    }
    this.updateCursorStyle();
    this.options.onHoverPropChange?.(propId);
    this.requestRender();
  }

  private handleCanvasPointerDown = (e: PointerEvent) => {
    if (
      !e.isPrimary ||
      (e.pointerType === "mouse" && e.button !== 0) ||
      !this.sceneLoaded ||
      this.contextLost
    ) {
      return;
    }

    this.activePointerId = e.pointerId;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.lastClientX = e.clientX;
    this.lastClientY = e.clientY;
    this.pointerMoved = false;
    this.dialDragAccumX = 0;

    const hitProp = this.raycastPropAt(e.clientX, e.clientY);
    const suppressCompactReadingTap =
      this.compactViewport &&
      this.inspectedPropId === null &&
      this.rawScrollTarget >= 0.1 &&
      this.rawScrollTarget <= 0.9;
    this.pointerDownPropId = suppressCompactReadingTap ? null : hitProp;
    this.dragActive = "none";

    if (hitProp === "rotary-dial" && e.pointerType !== "touch") {
      this.dragIntent = "dial";
    } else if (
      e.pointerType !== "touch" &&
      this.rawScrollTarget < 0.08 &&
      !this.inspectedPropId &&
      !this.reducedMotion
    ) {
      this.dragIntent = "freelook";
    } else {
      this.dragIntent = "none";
    }
    this.updateCursorStyle();
  };

  private handleCanvasPointerLeave = () => {
    if (this.hoveredPropId !== null) {
      this.setHoverProp(null);
    }
  };

  private handleCanvasDoubleClick = (e: MouseEvent) => {
    // Only reset Free-Look when double-clicking open space, not an interactive prop
    if (this.raycastPropAt(e.clientX, e.clientY) !== null) return;
    if (
      Math.abs(this.freeLookTargetYaw) > 0.005 ||
      Math.abs(this.freeLookTargetPitch) > 0.005
    ) {
      this.resetFreeLook();
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.contextLost || this.paused) return;

    if (!this.reducedMotion && e.pointerType !== "touch") {
      this.pointerX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      this.pointerY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    }

    if (this.activePointerId !== null) {
      if (e.pointerId !== this.activePointerId) return;

      const deltaX = e.clientX - this.lastClientX;
      const deltaY = e.clientY - this.lastClientY;
      this.lastClientX = e.clientX;
      this.lastClientY = e.clientY;

      if (!this.pointerMoved) {
        const totalDist = Math.hypot(
          e.clientX - this.pointerDownX,
          e.clientY - this.pointerDownY
        );
        const tapSlop = e.pointerType === "touch" ? 11 : 5;
        if (totalDist >= tapSlop) {
          this.pointerMoved = true;
          this.dragActive = this.dragIntent;
          this.setHoverProp(null);
          this.updateCursorStyle();
        }
      }

      if (this.pointerMoved && this.dragActive === "dial") {
        this.dialDragAccumX += deltaX;
        this.rotaryManualTarget -= deltaX * 0.018;
        if (Math.abs(this.dialDragAccumX) >= 42) {
          const dir: 1 | -1 = this.dialDragAccumX > 0 ? 1 : -1;
          this.dialDragAccumX = 0;
          this.markDiscovered("rotary-dial");
          this.audio.playDetent();
          this.options.onRotaryStep?.(dir);
          this.emitRoomState();
        }
        this.requestRender();
        return;
      }

      if (
        this.pointerMoved &&
        this.dragActive === "freelook" &&
        this.rawScrollTarget < 0.08
      ) {
        const maxYaw = this.roomOverview ? 0.42 : 0.28;
        const maxPitch = this.roomOverview ? 0.16 : 0.14;
        const minPitch = this.roomOverview ? -0.16 : -0.13;
        this.freeLookTargetYaw = Math.max(
          -maxYaw,
          Math.min(maxYaw, this.freeLookTargetYaw - deltaX * 0.0024)
        );
        this.freeLookTargetPitch = Math.max(
          minPitch,
          Math.min(maxPitch, this.freeLookTargetPitch - deltaY * 0.0018)
        );
        const nowActive =
          Math.abs(this.freeLookTargetYaw) > 0.018 ||
          Math.abs(this.freeLookTargetPitch) > 0.018;
        if (nowActive !== this.freeLookActiveFlag) {
          this.freeLookActiveFlag = nowActive;
          this.emitRoomState();
        }
        this.requestRender();
        return;
      }
      return;
    }

    // Never show hover tooltips on touch pointers or while inspecting a prop
    if (e.pointerType === "touch" || this.inspectedPropId !== null) {
      if (this.hoveredPropId !== null) {
        this.setHoverProp(null);
      }
      if (!this.reducedMotion) this.requestRender();
      return;
    }

    // Hover raycast strictly when pointer is directly over the WebGL canvas (never through HTML overlays)
    const onCanvas = Boolean(
      this.renderer && e.target === this.renderer.domElement
    );
    if (!onCanvas) {
      if (this.hoveredPropId !== null) {
        this.setHoverProp(null);
      }
      if (!this.reducedMotion) this.requestRender();
      return;
    }

    const now = performance.now();
    if (now - this.lastRaycastTime >= 28) {
      this.lastRaycastTime = now;
      const hitProp = this.raycastPropAt(e.clientX, e.clientY);
      this.setHoverProp(hitProp);
    }

    if (this.hoveredPropId !== null) {
      // Imperative coordinate update (zero React state re-renders!)
      this.options.onHoverCoordsMove?.(e.clientX, e.clientY);
    }

    if (!this.reducedMotion) {
      this.requestRender();
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.activePointerId === null || e.pointerId !== this.activePointerId) {
      return;
    }
    const wasClick = !this.pointerMoved;
    const clickedProp = this.pointerDownPropId;

    this.activePointerId = null;
    this.pointerDownPropId = null;
    this.pointerMoved = false;
    this.dragIntent = "none";
    this.dragActive = "none";
    this.updateCursorStyle();

    if (wasClick && !this.contextLost) {
      if (clickedProp) {
        // In inspect mode, clicking a non-inspectable background prop exits inspect cleanly
        if (
          this.inspectedPropId !== null &&
          !INTERACTIVE_PROPS[clickedProp]?.inspectable
        ) {
          this.clearInspect();
        } else {
          this.triggerProp(clickedProp);
        }
      } else if (this.inspectedPropId !== null) {
        this.clearInspect();
      }
    }
  };

  /** Dedicated pointercancel handler so mobile scroll swipes NEVER fire accidental prop clicks. */
  private handlePointerCancel = (e: PointerEvent) => {
    if (this.activePointerId === null || e.pointerId !== this.activePointerId) {
      return;
    }
    this.activePointerId = null;
    this.pointerDownPropId = null;
    this.pointerMoved = false;
    this.dragIntent = "none";
    this.dragActive = "none";
    this.updateCursorStyle();
  };

  private updateAmbientAnimations(dt: number) {
    const t = this.elapsedTime;
    const lerpRate = this.reducedMotion ? 1 : 1 - Math.exp(-5.5 * dt);
    const dayNightRate = this.reducedMotion ? 1 : 1 - Math.exp(-4.2 * dt);

    // Smoothly blend Day / Night architectural environment, lighting, & room materials
    this.bgColor.lerp(this.targetBgColor, dayNightRate);
    this.scene.environmentIntensity +=
      (this.targetEnvIntensity - this.scene.environmentIntensity) * dayNightRate;
    if (this.renderer) {
      this.renderer.toneMappingExposure +=
        (this.targetExposure - this.renderer.toneMappingExposure) * dayNightRate;
    }
    if (this.roomHemiLight) {
      this.roomHemiLight.color.lerp(this.targetHemiSkyColor, dayNightRate);
      this.roomHemiLight.groundColor.lerp(
        this.targetHemiGroundColor,
        dayNightRate
      );
      this.roomHemiLight.intensity +=
        (this.targetHemiIntensity - this.roomHemiLight.intensity) * dayNightRate;
    }
    if (this.roomSunLight) {
      this.roomSunLight.color.lerp(this.targetSunColor, dayNightRate);
      this.roomSunLight.intensity +=
        (this.targetSunIntensity - this.roomSunLight.intensity) * dayNightRate;
    }
    if (this.roomArcLampLight) {
      const arcBreath =
        !this.reducedMotion && this.timeOfDay === "night"
          ? 0.06 * Math.sin(t * 0.72 + 0.8)
          : 0;
      this.roomArcLampLight.intensity +=
        (this.targetArcLampIntensity +
          arcBreath -
          this.roomArcLampLight.intensity) *
        dayNightRate;
    }
    if (this.roomBedLampLight) {
      this.roomBedLampLight.intensity +=
        (this.targetBedLampIntensity - this.roomBedLampLight.intensity) *
        dayNightRate;
    }
    if (this.roomCharBounceLight) {
      const targetBounce =
        this.targetCharBounceIntensity * this.roomOverviewBlend;
      this.roomCharBounceLight.intensity +=
        (targetBounce - this.roomCharBounceLight.intensity) * dayNightRate;
    }
    if (this.roomBookshelfGlow) {
      this.roomBookshelfGlow.intensity +=
        (this.targetBookshelfGlowIntensity - this.roomBookshelfGlow.intensity) *
        dayNightRate;
    }
    this.roomWallMat?.color.lerp(this.targetRoomWallColor, dayNightRate);
    this.roomFloorMat?.color.lerp(this.targetRoomFloorColor, dayNightRate);
    if (this.balconySkyMat) {
      this.balconySkyMat.color.lerp(this.targetSkyBaseColor, dayNightRate);
      this.balconySkyMat.emissive.lerp(
        this.targetSkyEmissiveColor,
        dayNightRate
      );
      this.balconySkyMat.emissiveIntensity +=
        (this.targetSkyEmissiveIntensity -
          this.balconySkyMat.emissiveIntensity) *
        dayNightRate;
    }
    if (this.backWindowSkyMat) {
      this.backWindowSkyMat.color.lerp(this.targetSkyBaseColor, dayNightRate);
      this.backWindowSkyMat.emissive.lerp(
        this.targetSkyEmissiveColor,
        dayNightRate
      );
      this.backWindowSkyMat.emissiveIntensity +=
        (this.targetSkyEmissiveIntensity -
          this.backWindowSkyMat.emissiveIntensity) *
        dayNightRate;
    }
    if (this.roomWarmEmitMat) {
      this.roomWarmEmitMat.emissiveIntensity +=
        (this.targetWarmEmitIntensity - this.roomWarmEmitMat.emissiveIntensity) *
        dayNightRate;
    }
    if (this.roomEmeraldEmitMat) {
      this.roomEmeraldEmitMat.emissiveIntensity +=
        (this.targetEmeraldEmitIntensity -
          this.roomEmeraldEmitMat.emissiveIntensity) *
        dayNightRate;
    }

    // Smoothly blend 45° Room Overview <-> Desk POV camera weight
    const overviewTarget = this.roomOverview ? 1 : 0;
    const overviewAlpha = this.reducedMotion ? 1 : 1 - Math.exp(-8.8 * dt);
    this.roomOverviewBlend +=
      (overviewTarget - this.roomOverviewBlend) * overviewAlpha;
    if (Math.abs(overviewTarget - this.roomOverviewBlend) < 0.001) {
      this.roomOverviewBlend = overviewTarget;
    }

    // Keep MiniHomelab & ArcFloorLamp cleanly hidden in close Desk POV / Beat 06 so partial edge geometry never crops into frame
    const wantRoomPerimeterProps = this.roomOverviewBlend > 0.08;
    if (this.homelabNode && this.homelabNode.visible !== wantRoomPerimeterProps) {
      this.homelabNode.visible = wantRoomPerimeterProps;
      this.wakeShadowMap();
    }
    if (this.arcLampNode && this.arcLampNode.visible !== wantRoomPerimeterProps) {
      this.arcLampNode.visible = wantRoomPerimeterProps;
      this.wakeShadowMap();
    }

    // Update animated developer character & coordinated chair (hides cleanly in Desk POV)
    if (this.character) {
      this.character.setPovHideTarget(this.roomOverview ? 0 : 1);
      this.character.update(dt);
    } else if (this.chairNode) {
      const wantChair = this.roomOverviewBlend > 0.08;
      if (this.chairNode.visible !== wantChair) {
        this.chairNode.visible = wantChair;
        this.wakeShadowMap();
      }
    }

    // Reuse static Desk shadows and refresh seated typing shadows every sixth frame.
    if (this.renderer && this.sceneLoaded) {
      const canPauseShadows =
        !this.roomOverview &&
        this.roomOverviewBlend === 0 &&
        (!this.character || this.character.isFullyHidden());
      const canThrottleSeatedShadows =
        this.roomOverview &&
        this.roomOverviewBlend === 1 &&
        this.characterPhase === "working";
      if (canPauseShadows) {
        if (!this.shadowMapPaused) {
          this.renderer.shadowMap.needsUpdate = true;
          this.renderer.shadowMap.autoUpdate = false;
          this.shadowMapPaused = true;
        }
      } else if (canThrottleSeatedShadows) {
        this.renderer.shadowMap.autoUpdate = false;
        this.shadowMapPaused = false;
        this.shadowFrameTick = (this.shadowFrameTick + 1) % 6;
        if (this.shadowFrameTick === 0) {
          this.renderer.shadowMap.needsUpdate = true;
        }
      } else if (this.shadowMapPaused || !this.renderer.shadowMap.autoUpdate) {
        this.wakeShadowMap();
      }
    }

    // Smoothly blend Room Mood & Weather lighting colors/intensities
    if (this.lampSpot) {
      this.lampSpot.color.lerp(this.targetLampColor, lerpRate);
      const lampBreath =
        !this.reducedMotion && this.targetLampIntensity > 0.05
          ? 0.05 * Math.sin(t * 0.68 + 1.4)
          : 0;
      this.lampSpot.intensity +=
        (this.targetLampIntensity + lampBreath - this.lampSpot.intensity) *
        lerpRate;
    }
    if (this.shelfRectLight) {
      this.shelfRectLight.color.lerp(this.targetShelfColor, lerpRate);
      const shelfBreath = !this.reducedMotion ? 0.03 * Math.sin(t * 0.82) : 0;
      this.shelfRectLight.intensity +=
        (this.targetShelfIntensity +
          shelfBreath -
          this.shelfRectLight.intensity) *
        lerpRate;
    }
    if (this.galleryPicLight) {
      this.galleryPicLight.color.lerp(this.targetGalleryColor, lerpRate);
      this.galleryPicLight.intensity +=
        (this.targetGalleryIntensity - this.galleryPicLight.intensity) *
        lerpRate;
    }
    if (this.pegboardLight) {
      this.pegboardLight.color.lerp(this.targetPegboardColor, lerpRate);
      this.pegboardLight.intensity +=
        (this.targetPegboardIntensity - this.pegboardLight.intensity) *
        lerpRate;
    }
    if (this.windowRimLight) {
      this.windowRimLight.color.lerp(this.targetWindowRimColor, lerpRate);
      this.windowRimLight.intensity +=
        (this.targetWindowRimIntensity - this.windowRimLight.intensity) *
        lerpRate;
    }

    // Sync physical LED strip colors with active Room Mood
    if (this.deskLampLedMat) {
      if (this.targetLampIntensity < 0.05) {
        this.deskLampLedMat.color.lerp(this.tmpColor.setHex(0x181c24), lerpRate);
      } else {
        this.deskLampLedMat.color.lerp(this.targetLampColor, lerpRate);
      }
    }
    this.shelfLedMat?.color.lerp(this.targetShelfColor, lerpRate);
    this.pegboardLedMat?.color.lerp(this.targetPegboardColor, lerpRate);
    this.trophyAccentMat?.color.lerp(this.targetGalleryColor, lerpRate);
    for (const pm of this.picLightLedMats) {
      pm.color.lerp(this.targetGalleryColor, lerpRate);
    }
    this.cityBackdropMat?.emissive.lerp(this.targetCityTint, lerpRate);

    // Subtle 3D hover lift on posters, dot-matrix, & trophy so props feel alive before clicking
    if (this.posterLeftMat) {
      const targetEm = this.hoveredPropId === "poster-left" ? 0.48 : 0.34;
      this.posterLeftMat.emissiveIntensity +=
        (targetEm - this.posterLeftMat.emissiveIntensity) * lerpRate;
    }
    if (this.posterRightMat) {
      const targetEm = this.hoveredPropId === "poster-right" ? 0.48 : 0.34;
      this.posterRightMat.emissiveIntensity +=
        (targetEm - this.posterRightMat.emissiveIntensity) * lerpRate;
    }
    if (this.dotMatrixScreenMat) {
      const targetEm = this.hoveredPropId === "dot-matrix" ? 1.24 : 1.08;
      this.dotMatrixScreenMat.emissiveIntensity +=
        (targetEm - this.dotMatrixScreenMat.emissiveIntensity) * lerpRate;
    }
    if (this.trophyFaceMat) {
      const targetEm = this.hoveredPropId === "trophy" ? 0.68 : 0.48;
      this.trophyFaceMat.emissiveIntensity +=
        (targetEm - this.trophyFaceMat.emissiveIntensity) * lerpRate;
    }

    // Sync headphones LED ring to ambient audio state
    if (this.headphonesLedMat) {
      const audioOn = this.audio.isAmbientEnabled();
      const targetHex = audioOn ? 0x10b981 : 0x475569;
      const pulse =
        audioOn && !this.reducedMotion ? 0.85 + 0.25 * Math.sin(t * 3.1) : 1.0;
      this.tmpColor.setHex(targetHex).multiplyScalar(pulse);
      this.headphonesLedMat.color.lerp(this.tmpColor, lerpRate);
    }

    // Smoothly blend levitating polyhedron core hue + restrained shelf glow
    this.currentPolyColor.lerp(this.targetPolyColor, lerpRate);
    const coreBreath = this.reducedMotion
      ? 1.0
      : 0.88 + 0.22 * (0.5 + 0.5 * Math.sin(t * 2.1));
    if (this.polyCoreMat) {
      this.polyCoreMat.color
        .copy(this.currentPolyColor)
        .multiplyScalar(coreBreath);
    }
    if (this.polyRingMat) {
      this.polyRingMat.color
        .copy(this.currentPolyColor)
        .multiplyScalar(0.75 + 0.25 * coreBreath);
    }
    if (this.polyCoreLight) {
      this.polyCoreLight.color.copy(this.currentPolyColor);
      this.polyCoreLight.intensity = 0.075 + 0.035 * coreBreath;
    }

    // Tactile scroll + manual rotary dial spin (runs even under reduced motion)
    this.rotaryManualOffset +=
      (this.rotaryManualTarget - this.rotaryManualOffset) *
      (this.reducedMotion ? 1 : 1 - Math.exp(-10 * dt));
    if (this.rotaryDial) {
      this.rotaryDial.rotation.y =
        this.rotaryDialBaseRotY -
        this.smoothedScroll * Math.PI * 4.0 +
        this.rotaryManualOffset;
    }

    // Smooth inspect blend & smooth inspect-to-inspect camera glide
    const inspectTargetVal = this.inspectedPropId ? 1 : 0;
    const inspectAlpha = this.reducedMotion ? 1 : 1 - Math.exp(-6.8 * dt);
    this.inspectBlend += (inspectTargetVal - this.inspectBlend) * inspectAlpha;
    if (Math.abs(inspectTargetVal - this.inspectBlend) < 0.001) {
      this.inspectBlend = inspectTargetVal;
      if (this.inspectBlend === 0 && !this.inspectedPropId) {
        this.hasInspectPose = false;
      }
    }
    if (this.inspectedPropId && this.hasInspectPose) {
      const cam = INTERACTIVE_PROPS[this.inspectedPropId]?.inspectCamera;
      if (cam) {
        this.tmpInspectTargetPos.set(...cam.cameraPos);
        this.tmpInspectTargetLook.set(...cam.cameraTarget);
        this.currentInspectPos.lerp(this.tmpInspectTargetPos, inspectAlpha);
        this.currentInspectTarget.lerp(this.tmpInspectTargetLook, inspectAlpha);
        this.currentInspectFov +=
          (cam.fov - this.currentInspectFov) * inspectAlpha;
      }
    }

    // Free-Look damping (auto-recovers to 0 whenever user scrolls past Beat 01)
    if (this.rawScrollTarget >= 0.08) {
      this.freeLookTargetYaw = 0;
      this.freeLookTargetPitch = 0;
      if (this.freeLookActiveFlag) {
        this.freeLookActiveFlag = false;
        this.emitRoomState();
      }
    }
    const lookAlpha = this.reducedMotion ? 1 : 1 - Math.exp(-7.5 * dt);
    this.freeLookYaw += (this.freeLookTargetYaw - this.freeLookYaw) * lookAlpha;
    this.freeLookPitch +=
      (this.freeLookTargetPitch - this.freeLookPitch) * lookAlpha;

    if (this.reducedMotion) return;

    // Decay transient tactile timers
    if (this.projectSwitchPulse > 0) {
      this.projectSwitchPulse = Math.max(0, this.projectSwitchPulse - dt);
    }
    if (this.coffeeStirTimer > 0) {
      this.coffeeStirTimer = Math.max(0, this.coffeeStirTimer - dt);
    }
    if (this.keyboardRippleTimer > 0) {
      this.keyboardRippleTimer = Math.max(0, this.keyboardRippleTimer - dt);
    }
    if (this.polySpinBoost > 0) {
      this.polySpinBoost = Math.max(0, this.polySpinBoost - dt);
    }
    if (this.plantSwayTimer > 0) {
      this.plantSwayTimer = Math.max(0, this.plantSwayTimer - dt);
    }
    if (this.headphoneSwayTimer > 0) {
      this.headphoneSwayTimer = Math.max(0, this.headphoneSwayTimer - dt);
    }
    if (this.gamepadBounceTimer > 0) {
      this.gamepadBounceTimer = Math.max(0, this.gamepadBounceTimer - dt);
    }
    if (this.penRollTimer > 0) {
      this.penRollTimer = Math.max(0, this.penRollTimer - dt);
    }

    // Live Saigon Dot-Matrix update strictly while shelf is close in Desk POV (skip distant Room 45° overview)
    const dotMatrixInView =
      this.roomOverviewBlend < 0.5 &&
      (this.smoothedScroll < 0.14 ||
        this.smoothedScroll > 0.88 ||
        this.inspectedPropId === "trophy");
    if (
      this.wallTextures &&
      dotMatrixInView &&
      t - this.lastDotMatrixDraw >= 0.125
    ) {
      this.lastDotMatrixDraw = t;
      this.wallTextures.renderDotMatrix(
        this.dotMatrixMode,
        t,
        this.audio.getEnergy(t),
        this.pcOverclocked
      );
    }

    // 1. Live PC Tower Cooling Fans + Overclock Speed Multiplier
    const ocTarget = this.pcOverclocked ? 1 : 0;
    this.pcOverclockMix +=
      (ocTarget - this.pcOverclockMix) * (1 - Math.exp(-3.5 * dt));
    const speedMult = 1.0 + this.pcOverclockMix * 2.4;
    const pwmWave = (1.0 + 0.14 * Math.sin(t * 0.45)) * speedMult;

    if (this.pcCpuFan) this.pcCpuFan.rotation.z -= dt * 8.6 * pwmWave;
    if (this.pcRearFan) {
      this.pcRearFan.rotation.z -=
        dt * 6.9 * speedMult * (1.0 + 0.1 * Math.sin(t * 0.37 + 1.1));
    }
    if (this.pcTopFan0) this.pcTopFan0.rotation.y += dt * 6.1 * pwmWave;
    if (this.pcTopFan1) {
      this.pcTopFan1.rotation.y +=
        dt * 6.6 * speedMult * (1.0 + 0.1 * Math.cos(t * 0.41));
    }

    // 2. Breathing Emerald / Overclock GPU Bar + Interior Glow
    const gpuFreq = 1.65 + this.pcOverclockMix * 4.5;
    const gpuBreath = 0.8 + 0.26 * (0.5 + 0.5 * Math.sin(t * gpuFreq));
    this.tmpColor
      .copy(this.gpuBaseColor)
      .lerp(
        this.gpuHotColor,
        this.pcOverclockMix * (0.5 + 0.5 * Math.sin(t * 3.8))
      );
    if (this.pcGpuLedMat) {
      this.pcGpuLedMat.color.copy(this.tmpColor).multiplyScalar(gpuBreath);
    }
    if (this.pcPowerLedMat) {
      const pwrPulse = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(t * 1.1));
      this.pcPowerLedMat.color.copy(this.tmpColor).multiplyScalar(pwrPulse);
    }
    if (this.pcEmeraldGlow) {
      this.pcEmeraldGlow.color.copy(this.tmpColor);
      this.pcEmeraldGlow.intensity =
        0.04 +
        this.pcOverclockMix * 0.08 +
        0.04 * (0.5 + 0.5 * Math.sin(t * gpuFreq));
    }
    if (this.pcInteriorFill) {
      this.pcInteriorFill.intensity =
        0.21 + this.pcOverclockMix * 0.14 + 0.025 * Math.sin(t * 0.85);
    }

    // 3. Compute Heartbeat & NVMe I/O Blink
    if (this.pcGpuDot0Mat) {
      const heartbeat =
        0.55 +
        0.45 * (0.5 + 0.5 * Math.sin(t * (2.6 + this.pcOverclockMix * 5)));
      this.pcGpuDot0Mat.color.copy(this.cyanBaseColor).multiplyScalar(heartbeat);
    }
    if (this.pcGpuDot1Mat) {
      const activitySignal =
        Math.sin(t * (14.5 + this.pcOverclockMix * 12)) *
        Math.sin(t * 6.3 + 0.7) *
        Math.cos(t * 2.9);
      const ioLevel =
        activitySignal > 0.16 ? 1.15 : activitySignal > -0.1 ? 0.45 : 0.18;
      this.pcGpuDot1Mat.color.copy(this.cyanBaseColor).multiplyScalar(ioLevel);
    }

    // 4. Floating Geometric Sculpture + Glowing Counter-Rotating Crystal Core
    const polySpinMult = 1.0 + this.polySpinBoost * 5.2;
    const hoverLevBoost = this.hoveredPropId === "polyhedron" ? 0.004 : 0;
    if (this.shelfPolyhedron) {
      const yLift =
        this.shelfPolyBasePos.y +
        0.0055 +
        hoverLevBoost +
        Math.sin(t * 1.15) * 0.004;
      this.shelfPolyhedron.position.y = yLift;
      this.shelfPolyhedron.rotation.y += dt * 0.36 * polySpinMult;
      this.shelfPolyhedron.rotation.x =
        this.shelfPolyBaseRot.x + Math.sin(t * 0.72) * 0.065;
      this.shelfPolyhedron.rotation.z =
        this.shelfPolyBaseRot.z + Math.cos(t * 0.61) * 0.055;

      if (this.shelfPolyCore) {
        this.shelfPolyCore.position.y = yLift;
        this.shelfPolyCore.rotation.y -= dt * 0.65 * polySpinMult;
        this.shelfPolyCore.rotation.x += dt * 0.42 * polySpinMult;
      }
    }

    // 5. Trailing Pothos Botanical Sway
    if (this.shelfPlantRoot) {
      const rustleAmp =
        this.plantSwayTimer > 0
          ? (this.plantSwayTimer / 2.6) * 0.095 * Math.sin(t * 14.0)
          : 0;
      const idleSway = Math.sin(t * 0.85) * 0.012;
      this.shelfPlantRoot.rotation.z = idleSway + rustleAmp;
      this.shelfPlantRoot.rotation.x =
        Math.cos(t * 0.68) * 0.008 + rustleAmp * 0.45;
    }

    // 6. Pegboard Headphones Pendulum Sway + Gamepad Bounce + Notebook Pen Roll
    if (this.headphonesRoot) {
      const sway =
        this.headphoneSwayTimer > 0
          ? (this.headphoneSwayTimer / 2.2) * 0.14 * Math.sin(t * 10.5)
          : this.hoveredPropId === "headphones"
            ? Math.sin(t * 4.5) * 0.025
            : 0;
      this.headphonesRoot.rotation.z = sway;
    }
    if (this.gamepadRoot) {
      const bounce =
        this.gamepadBounceTimer > 0
          ? (this.gamepadBounceTimer / 1.1) * 0.12 * Math.sin(t * 18.0)
          : 0;
      this.gamepadRoot.rotation.z = this.gamepadBaseRot.z + bounce;
      const gpHoverBoost = this.hoveredPropId === "gamepad" ? 1.32 : 1.0;
      const gpPulse =
        (this.gamepadBounceTimer > 0
          ? 1.5
          : 0.78 + 0.22 * (0.5 + 0.5 * Math.sin(t * 2.0))) * gpHoverBoost;
      this.gamepadLedMat?.color
        .copy(this.cyanBaseColor)
        .multiplyScalar(gpPulse);
      this.gamepadEmeraldLedMat?.color
        .copy(this.gpuBaseColor)
        .multiplyScalar(gpPulse);
    }
    if (this.notebookPen) {
      const roll =
        this.penRollTimer > 0
          ? (this.penRollTimer / 1.4) * Math.sin(t * 11.0)
          : 0;
      this.notebookPen.position.x = this.notebookPenBasePos.x + roll * 0.008;
      this.notebookPen.rotation.z = this.notebookPenBaseRot.z + roll * 0.08;
    }

    // 7. Vietnamese Iced Milk Coffee Ice Cubes + Stir Surge
    const leftPropsVisible =
      this.smoothedScroll < 0.34 ||
      this.smoothedScroll > 0.88 ||
      this.inspectedPropId === "notebook";
    const stirIntensity = this.coffeeStirTimer / 2.4;
    if (this.coffeeIce && leftPropsVisible) {
      this.coffeeIce.position.y =
        this.coffeeIceBasePos.y +
        Math.sin(t * (1.45 + stirIntensity * 9.0)) *
          (0.0008 + stirIntensity * 0.0028);
      this.coffeeIce.rotation.x =
        Math.sin(t * (0.95 + stirIntensity * 6.0)) *
        (0.028 + stirIntensity * 0.18);
      this.coffeeIce.rotation.z =
        Math.cos(t * (1.15 + stirIntensity * 6.0)) *
        (0.024 + stirIntensity * 0.18);
      this.coffeeIce.rotation.y += dt * (0.055 + stirIntensity * 7.8);
    }

    // 8. Mechanical Keyboard Tactile Key Travel Bounce & Emerald LED Ripple
    const kbWave =
      this.keyboardRippleTimer > 0
        ? Math.sin((this.keyboardRippleTimer / 0.65) * Math.PI)
        : 0;
    if (this.keyboardDarkKeys) {
      this.keyboardDarkKeys.position.y =
        this.keyboardDarkBaseY - kbWave * 0.0018;
    }
    if (this.keyboardEmeraldKeys) {
      this.keyboardEmeraldKeys.position.y =
        this.keyboardEmeraldBaseY - kbWave * 0.0026;
    }
    if (this.emeraldKeysMat) {
      this.emeraldKeysMat.emissiveIntensity =
        0.14 + 0.16 * (0.5 + 0.5 * Math.sin(t * 1.35 + 0.8)) + kbWave * 1.1;
    }

    // 9. Studio Dust Motes (skip sub-pixel vertex uploads in distant Room 45° overview)
    if (this.dustPoints && this.roomOverviewBlend < 0.5) {
      const posAttr = this.dustPoints.geometry.getAttribute(
        "position"
      ) as THREE.BufferAttribute;
      for (let i = 0; i < this.dustSeeds.length; i++) {
        const s = this.dustSeeds[i];
        const ySpan = 0.96;
        const y = 0.08 + ((s.y - 0.08 + t * s.speedY) % ySpan);
        const x = s.x + Math.sin(t * 0.42 + s.phase) * s.ampX;
        const z = s.z + Math.cos(t * 0.36 + s.phase) * s.ampZ;
        posAttr.setXYZ(i, x, y, z);
      }
      posAttr.needsUpdate = true;
    }

    // 10. Chilled Iced-Coffee Mist Wisps (skip off-screen uploads on Beats 03–05 & Room 45°)
    if (
      this.coffeeVaporPoints &&
      this.coffeeVaporMat &&
      leftPropsVisible &&
      this.roomOverviewBlend < 0.5
    ) {
      this.coffeeVaporMat.opacity = 0.13 + stirIntensity * 0.24;
      const posAttr = this.coffeeVaporPoints.geometry.getAttribute(
        "position"
      ) as THREE.BufferAttribute;
      const colAttr = this.coffeeVaporPoints.geometry.getAttribute(
        "color"
      ) as THREE.BufferAttribute;
      for (let i = 0; i < this.vaporSeeds.length; i++) {
        const s = this.vaporSeeds[i];
        const life = (s.offset + t * s.speed * (1 + stirIntensity * 1.2)) % 1.0;
        const y = 0.104 + life * (0.068 + stirIntensity * 0.045);
        const spread = s.radius * (1.0 + life * (0.85 + stirIntensity * 0.7));
        const ang =
          s.angle + life * 1.15 + Math.sin(t * 0.9 + s.swirlPhase) * 0.3;
        const x = -0.565 + Math.cos(ang) * spread;
        const z = 0.155 + Math.sin(ang) * spread;
        posAttr.setXYZ(i, x, y, z);

        const fade = Math.sin(life * Math.PI);
        colAttr.setXYZ(i, 0.94 * fade, 0.86 * fade, 0.78 * fade);
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }

    // 11. Twinkling Ho Chi Minh City Night Window Bokeh Lights (BOTH windows; skip off-screen & Day Mode)
    const windowVisible =
      this.roomOverviewBlend > 0.05 ||
      this.smoothedScroll < 0.3 ||
      this.smoothedScroll > 0.88;
    if (
      this.cityTwinklePoints &&
      this.cityTwinklePoints.visible &&
      windowVisible
    ) {
      const colAttr = this.cityTwinklePoints.geometry.getAttribute(
        "color"
      ) as THREE.BufferAttribute;
      const twinkleBoost = this.windowWeather === "twilight" ? 1.25 : 1.0;
      for (let i = 0; i < this.twinkleSeeds.length; i++) {
        const s = this.twinkleSeeds[i];
        const shimmer =
          (0.32 + 0.68 * (0.5 + 0.5 * Math.sin(t * s.freq + s.phase))) *
          twinkleBoost;
        colAttr.setXYZ(
          i,
          s.baseR * shimmer,
          s.baseG * shimmer,
          s.baseB * shimmer
        );
      }
      colAttr.needsUpdate = true;
    }

    // 12. Tapered Saigon Rain Streaks across BOTH Back Window and Left Balcony Door
    if (this.rainLines && this.rainLines.visible && windowVisible) {
      const posAttr = this.rainLines.geometry.getAttribute(
        "position"
      ) as THREE.BufferAttribute;
      for (let i = 0; i < this.rainSeeds.length; i++) {
        const s = this.rainSeeds[i];
        s.y -= dt * s.speed;
        const wrapSpan = s.yMax - s.yMin + s.length;
        if (s.y < s.yMin) {
          s.y += wrapSpan;
        }
        const y0 = Math.min(s.yMax, s.y);
        const y1 = Math.max(s.yMin, s.y - s.length);
        const topFrac = Math.max(0, (s.y - y0) / Math.max(1e-4, s.length));
        const botFrac = Math.max(0, (s.y - y1) / Math.max(1e-4, s.length));
        posAttr.setXYZ(
          i * 2,
          s.x + s.slantX * topFrac,
          y0,
          s.z + s.slantZ * topFrac
        );
        posAttr.setXYZ(
          i * 2 + 1,
          s.x + s.slantX * botFrac,
          y1,
          s.z + s.slantZ * botFrac
        );
      }
      posAttr.needsUpdate = true;
    }
  }

  snapScrollProgress(rawScroll: number) {
    const clamped = Math.max(0, Math.min(1, rawScroll));
    if (clamped > 0.015 && this.roomOverview) {
      this.roomOverview = false;
      this.roomOverviewBlend = 0;
      this.wakeShadowMap();
      if (this.homelabNode) this.homelabNode.visible = false;
      if (this.arcLampNode) this.arcLampNode.visible = false;
      if (this.character) {
        this.character.skipToSeated();
        this.character.setReducedMotion(true);
        this.character.setPovHideTarget(1);
        this.character.setReducedMotion(this.reducedMotion);
      } else {
        this.characterPhase = "working";
        if (this.chairNode) this.chairNode.visible = false;
      }
      this.emitRoomState();
    }
    if (
      this.hoveredPropId !== null &&
      Math.abs(clamped - this.hoverAnchorScroll) > 0.001
    ) {
      this.setHoverProp(null);
    }
    if (
      this.inspectedPropId !== null &&
      Math.abs(clamped - this.inspectAnchorScroll) > 0.022
    ) {
      this.clearInspect();
    }
    this.rawScrollTarget = clamped;
    this.smoothedScroll = clamped;
    this.applyCameraAtScroll(clamped);
    this.updateCursorStyle();
    this.requestRender();
  }

  setScrollProgress(rawScroll: number) {
    this.lastScrollEventAt = performance.now();
    const clamped = Math.max(0, Math.min(1, rawScroll));
    if (clamped > 0.015 && this.roomOverview) {
      this.roomOverview = false;
      this.freeLookTargetYaw = 0;
      this.freeLookTargetPitch = 0;
      this.freeLookActiveFlag = false;
      this.wakeShadowMap();
      if (this.character) {
        this.character.requestSeatedOnHide();
      } else {
        this.characterPhase = "working";
      }
      if (this.reducedMotion) {
        this.roomOverviewBlend = 0;
        this.character?.skipToSeated();
        this.character?.setPovHideTarget(1);
        if (!this.character && this.chairNode) this.chairNode.visible = false;
        if (this.homelabNode) this.homelabNode.visible = false;
        if (this.arcLampNode) this.arcLampNode.visible = false;
      }
      this.emitRoomState();
    }
    if (
      this.hoveredPropId !== null &&
      Math.abs(clamped - this.hoverAnchorScroll) > 0.001
    ) {
      this.setHoverProp(null);
    }
    if (
      this.inspectedPropId !== null &&
      Math.abs(clamped - this.inspectAnchorScroll) > 0.022
    ) {
      this.clearInspect();
    }
    this.rawScrollTarget = clamped;
    if (this.reducedMotion) {
      this.smoothedScroll = this.rawScrollTarget;
      this.applyCameraAtScroll(this.smoothedScroll);
    }
    this.updateCursorStyle();
    this.requestRender();
  }

  setActiveProjectIndex(index: number) {
    const maxIdx = Math.max(0, PROJECT_SCREEN_META.length - 1);
    const clamped = Math.max(0, Math.min(maxIdx, index));
    if (clamped === this.activeProjectIndex) return;
    this.activeProjectIndex = clamped;
    if (this.sceneLoaded && !this.reducedMotion) {
      this.projectSwitchPulse = 0.2;
    }
    this.syncScreenModes(this.smoothedScroll);
    this.requestRender();
  }

  setProjectFilter(filter: ProjectFilterTab) {
    if (filter === this.projectFilter) return;
    this.projectFilter = filter;
    this.syncScreenModes(this.smoothedScroll);
    this.requestRender();
  }

  setReducedMotion(reduced: boolean) {
    this.reducedMotion = reduced;
    this.character?.setReducedMotion(reduced);
    if (this.coffeeVaporPoints) {
      this.coffeeVaporPoints.visible = !reduced;
    }
    if (reduced) {
      this.pointerX = 0;
      this.pointerY = 0;
      this.smoothPointerX = 0;
      this.smoothPointerY = 0;
      this.freeLookYaw = 0;
      this.freeLookPitch = 0;
      this.freeLookTargetYaw = 0;
      this.freeLookTargetPitch = 0;
      if (this.freeLookActiveFlag) {
        this.freeLookActiveFlag = false;
        this.emitRoomState();
      }
      this.smoothedScroll = this.rawScrollTarget;
      this.roomOverviewBlend = this.roomOverview ? 1 : 0;
      this.character?.setPovHideTarget(this.roomOverview ? 0 : 1);
      this.inspectBlend = this.inspectedPropId ? 1 : 0;
      if (this.inspectedPropId) {
        const cam = INTERACTIVE_PROPS[this.inspectedPropId]?.inspectCamera;
        if (cam) {
          this.currentInspectPos.set(...cam.cameraPos);
          this.currentInspectTarget.set(...cam.cameraTarget);
          this.currentInspectFov = cam.fov;
          this.hasInspectPose = true;
        }
      } else {
        this.hasInspectPose = false;
      }
      this.resetTransientPropTransforms();
      this.applyMoodImmediate();
      this.applyCameraAtScroll(this.smoothedScroll);
    }
    this.updateCursorStyle();
    this.requestRender();
  }

  setCompactViewport(compact: boolean) {
    if (this.compactViewport === compact) return;
    this.compactViewport = compact;
    this.applyCameraAtScroll(this.smoothedScroll);
    this.requestRender();
  }

  private handleContextLost = (event: Event) => {
    event.preventDefault();
    this.contextLost = true;
    this.audio.setTabHidden(true);
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.options.onError?.(
      "WebGL graphics context was lost. Please reload or switch to Classic View."
    );
  };

  private handleContextRestored = () => {
    if (this.disposed || !this.renderer) return;
    this.contextLost = false;
    // Recreate PMREM environment render target & re-upload dynamic CanvasTextures after GPU restore
    this.studioEnv?.dispose();
    this.studioEnv = createWorkstationEnvironment(this.renderer);
    this.scene.environment = this.studioEnv.texture;
    if (this.screens) {
      this.screens.markAllNeedsUpdate();
    }
    if (this.wallTextures) {
      this.wallTextures.posterLeftTexture.needsUpdate = true;
      this.wallTextures.posterRightTexture.needsUpdate = true;
      this.wallTextures.trophyTexture.needsUpdate = true;
      this.wallTextures.dotMatrixTexture.needsUpdate = true;
    }
    if (this.particleSpriteTex) {
      this.particleSpriteTex.needsUpdate = true;
    }
    if (this.dayBalconyTex) this.dayBalconyTex.needsUpdate = true;
    if (this.dayBackWindowTex) this.dayBackWindowTex.needsUpdate = true;
    if (this.nightSkyTex) this.nightSkyTex.needsUpdate = true;
    this.audio.setTabHidden(document.hidden);
    this.wakeShadowMap();
    this.handleResize();
    this.options.onContextRestored?.();
    this.requestRender();
  };

  setPaused(paused: boolean) {
    if (this.paused === paused) return;
    this.paused = paused;
    this.audio.setTabHidden(paused || document.hidden);
    if (paused) {
      if (this.rafId !== null) {
        window.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    } else if (!this.disposed && !this.contextLost && !document.hidden) {
      this.handleResize();
      this.requestRender();
    }
  }

  private handleVisibilityChange = () => {
    this.audio.setTabHidden(document.hidden || this.paused);
    if (document.hidden || this.paused) {
      if (this.rafId !== null) {
        window.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    } else if (!this.contextLost) {
      this.requestRender();
    }
  };

  private sizeDrawingBuffer(width: number, height: number) {
    const ratio = this.renderBudget.pixelRatio(width, height, window.devicePixelRatio || 1);
    this.renderer?.setDrawingBufferSize(width, height, ratio);
  }

  private handleResize() {
    if (this.disposed || !this.renderer || this.contextLost || this.paused) return;
    if (this.container.clientWidth === 0 || this.container.clientHeight === 0) {
      return;
    }
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.currentAspect = width / height;
    this.camera.aspect = this.currentAspect;
    this.camera.updateProjectionMatrix();
    this.sizeDrawingBuffer(width, height);
    this.updateCanvasRect();
    this.applyCameraAtScroll(this.smoothedScroll);
    this.requestRender();
  }

  private requestRender() {
    if (
      this.disposed ||
      !this.sceneLoaded ||
      !this.renderer ||
      this.contextLost ||
      this.paused ||
      document.hidden
    ) {
      return;
    }
    this.dirty = true;
    if (this.rafId === null) {
      this.lastFrameTime = performance.now();
      this.rafId = window.requestAnimationFrame(this.tick);
    }
  }

  private syncScreenModes(rawScroll: number) {
    if (!this.screens) return;
    let centerMode: CenterScreenMode = "intro";
    if (rawScroll >= 0.89) {
      centerMode = "contact";
    } else if (rawScroll >= 0.3) {
      centerMode = "projects";
    }
    const nextCenterTex = this.screens.getCenterTexture(
      centerMode,
      this.activeProjectIndex,
      this.projectFilter
    );
    if (
      this.centerScreenMat &&
      this.centerScreenMat.emissiveMap !== nextCenterTex
    ) {
      this.centerScreenMat.emissiveMap = nextCenterTex;
    }
  }

  private interpolateChapterValues(splineT: number) {
    const chapters = WORKSTATION_CHAPTERS;
    const segCount = chapters.length - 1;
    const scaled = Math.max(0, Math.min(segCount, splineT * segCount));
    const idx = Math.min(segCount - 1, Math.floor(scaled));
    const frac = scaled - idx;
    const a = chapters[idx];
    const b = chapters[idx + 1];

    const s = this.chapterValsScratch;
    s.fov = a.fov + (b.fov - a.fov) * frac;
    s.emissiveLeft =
      a.screenEmissive.left +
      (b.screenEmissive.left - a.screenEmissive.left) * frac;
    s.emissiveCenter =
      a.screenEmissive.center +
      (b.screenEmissive.center - a.screenEmissive.center) * frac;
    s.emissiveRight =
      a.screenEmissive.right +
      (b.screenEmissive.right - a.screenEmissive.right) * frac;
    return s;
  }

  private applyCameraAtScroll(rawScroll: number) {
    const splineT = mapScrollToSplineProgress(rawScroll);
    if (this.compactViewport) {
      this.mobilePosCurve.getPoint(splineT, this.tmpPos);
      this.mobileTargetCurve.getPoint(splineT, this.tmpTarget);
    } else {
      this.posCurve.getPoint(splineT, this.tmpPos);
      this.targetCurve.getPoint(splineT, this.tmpTarget);
    }

    const chapterVals = this.interpolateChapterValues(splineT);
    let fov = chapterVals.fov;
    const { emissiveLeft, emissiveCenter, emissiveRight } = chapterVals;

    // On compact (< 1024px) layouts, pitch the camera target slightly downward across reading beats
    // (02..05) so each monitor / PC interior sits centered inside the open upper 38% showcase window.
    const clampedAspect = Math.max(0.45, this.currentAspect);
    const refAspect = 16 / 9;
    const aspectRatioGap =
      clampedAspect < refAspect ? refAspect / clampedAspect : 1.0;

    if (this.compactViewport) {
      const enterMix = Math.max(0, Math.min(1, (rawScroll - 0.06) / 0.09));
      const exitMix = Math.max(0, Math.min(1, (rawScroll - 0.87) / 0.08));
      const readingStageMix =
        enterMix * enterMix * (3 - 2 * enterMix) *
        (1 - 0.82 * exitMix * exitMix * (3 - 2 * exitMix));
      if (readingStageMix > 0.001) {
        const aspectFactor =
          clampedAspect <= 0.85
            ? 0.24
            : clampedAspect >= 1.5
              ? 0.1
              : 0.24 - ((clampedAspect - 0.85) / 0.65) * 0.14;
        const dist = this.tmpPos.distanceTo(this.tmpTarget);
        this.tmpTarget.y -= aspectFactor * dist * readingStageMix;
      }
    }

    // Smoothly blend 45° architectural cutaway isometric overview with aspect-adaptive room fit
    let overviewEased = 0;
    if (this.roomOverviewBlend > 0.001) {
      const b = this.roomOverviewBlend;
      overviewEased = b * b * (3 - 2 * b);
      const isoRespFov = Math.min(
        48,
        ROOM_ISO_FOV * (1 + (Math.min(1.5, aspectRatioGap) - 1) * 0.45)
      );
      const vHalfTan = Math.tan(THREE.MathUtils.degToRad(isoRespFov * 0.5));
      const hHalfTan = vHalfTan * clampedAspect;
      const hMargin = clampedAspect < 0.7 ? 3.35 : 3.74;
      const isoDist = Math.max(3.45 / vHalfTan, hMargin / hHalfTan, 12.2);
      this.tmpIsoPos
        .copy(ROOM_ISO_TARGET)
        .addScaledVector(ROOM_ISO_DIR, isoDist);
      this.tmpPos.lerp(this.tmpIsoPos, overviewEased);
      this.tmpTarget.lerp(ROOM_ISO_TARGET, overviewEased);
      // On narrow portrait screens (< 1024px, aspect < 0.85), nudge room slightly downward below the recruiter identity hero
      if (this.compactViewport && clampedAspect < 0.85) {
        this.tmpTarget.y += 0.24 * overviewEased;
      }
      fov = fov + (ROOM_ISO_FOV - fov) * overviewEased;
    }

    // Apply bounded Beat 01 Free-Look orbit offset cleanly around target (works in both Room 45° & Desk POV)
    if (
      Math.abs(this.freeLookYaw) > 1e-4 ||
      Math.abs(this.freeLookPitch) > 1e-4
    ) {
      this.tmpOrbitOffset.subVectors(this.tmpPos, this.tmpTarget);
      const radius = this.tmpOrbitOffset.length();
      const baseTheta = Math.atan2(this.tmpOrbitOffset.x, this.tmpOrbitOffset.z);
      const basePhi = Math.acos(
        Math.max(
          -0.99,
          Math.min(0.99, this.tmpOrbitOffset.y / Math.max(1e-4, radius))
        )
      );
      const nextTheta = baseTheta + this.freeLookYaw;
      const nextPhi = Math.max(
        0.55,
        Math.min(Math.PI * 0.62, basePhi - this.freeLookPitch)
      );
      this.tmpPos.set(
        this.tmpTarget.x + radius * Math.sin(nextPhi) * Math.sin(nextTheta),
        this.tmpTarget.y + radius * Math.cos(nextPhi),
        this.tmpTarget.z + radius * Math.sin(nextPhi) * Math.cos(nextTheta)
      );
    }

    // Smoothly blend toward damped inspect camera pose (lifting inspected prop above mobile bottom sheet)
    if (this.inspectBlend > 0.001 && this.hasInspectPose) {
      const eased =
        this.inspectBlend * this.inspectBlend * (3 - 2 * this.inspectBlend);
      this.tmpPos.lerp(this.currentInspectPos, eased);
      this.tmpTarget.lerp(this.currentInspectTarget, eased);
      fov = fov + (this.currentInspectFov - fov) * eased;
      if (this.compactViewport) {
        const inspectDist = this.tmpPos.distanceTo(this.tmpTarget);
        const inspectShift = clampedAspect <= 0.85 ? 0.16 : 0.09;
        this.tmpTarget.y -= inspectShift * inspectDist * eased;
      }
    }

    const responsiveFov = Math.min(
      48,
      fov * (1 + (Math.min(1.5, aspectRatioGap) - 1) * 0.45)
    );
    if (Math.abs(this.camera.fov - responsiveFov) > 0.02) {
      this.camera.fov = responsiveFov;
      this.camera.updateProjectionMatrix();
    }

    this.tmpForward.subVectors(this.tmpTarget, this.tmpPos).normalize();

    // Smoothly fade legacy aspect pullback on Desktop (>= 1024px) Desk POV; 45° Room computes exact fit
    if (!this.compactViewport && clampedAspect < 1.25 && overviewEased < 1) {
      const pullBackMeters = (1.25 - clampedAspect) * 0.85 * (1 - overviewEased);
      this.tmpPos.addScaledVector(this.tmpForward, -pullBackMeters);
    }

    if (!this.reducedMotion) {
      const isReadingBeat = rawScroll >= 0.12 && rawScroll <= 0.88;
      const inspectDamp = 1.0 - this.inspectBlend * 0.72;
      const overviewParallaxScale = 1 + overviewEased * 3.8;
      const parallaxX =
        (isReadingBeat ? 0.015 : 0.024) * inspectDamp * overviewParallaxScale;
      const parallaxY =
        (isReadingBeat ? 0.01 : 0.015) * inspectDamp * overviewParallaxScale;
      this.tmpRight
        .crossVectors(this.tmpForward, THREE.Object3D.DEFAULT_UP)
        .normalize();
      this.tmpUp.crossVectors(this.tmpRight, this.tmpForward).normalize();
      this.tmpPos.addScaledVector(
        this.tmpRight,
        this.smoothPointerX * parallaxX
      );
      this.tmpPos.addScaledVector(this.tmpUp, -this.smoothPointerY * parallaxY);
      this.tmpPos.y += Math.sin(this.elapsedTime * 0.75) * 0.0018;
    }

    this.camera.position.copy(this.tmpPos);
    this.camera.lookAt(this.tmpTarget);

    this.syncScreenModes(this.roomOverview ? 0 : rawScroll);
    const wakeMix =
      this.character && this.roomOverviewBlend > 0.05
        ? 1 - (1 - this.character.getMonitorWakeMix()) * this.roomOverviewBlend
        : 1.0;
    const pulseBoost =
      !this.reducedMotion &&
      this.projectSwitchPulse > 0 &&
      emissiveCenter > 0.2
        ? Math.sin((this.projectSwitchPulse / 0.2) * Math.PI) * 0.16
        : 0;
    if (this.leftScreenMat) {
      this.leftScreenMat.emissiveIntensity = emissiveLeft * wakeMix;
    }
    if (this.centerScreenMat) {
      this.centerScreenMat.emissiveIntensity =
        (emissiveCenter + pulseBoost) * wakeMix;
    }
    if (this.rightScreenMat) {
      this.rightScreenMat.emissiveIntensity = emissiveRight * wakeMix;
    }
  }

  private tick = (now: number) => {
    if (
      this.disposed ||
      !this.renderer ||
      this.contextLost ||
      this.paused ||
      document.hidden
    ) {
      this.rafId = null;
      return;
    }

    // Keep full cadence through camera damping and character entrance. A new
    // input bypasses the idle limit on the very next animation frame.
    if (this.dirty) this.activeUntil = now + 1400;
    const active = now < this.activeUntil || this.characterPhase !== "working";
    const elapsedMs = now - this.lastFrameTime;
    if (this.renderBudget.shouldReduceResolution(elapsedMs, active && !this.reducedMotion)) {
      this.sizeDrawingBuffer(this.canvasRect.width, this.canvasRect.height);
    }
    if (!active && elapsedMs < 1000 / 24 - 1) {
      this.rafId = window.requestAnimationFrame(this.tick);
      return;
    }

    const dt = Math.min(0.1, Math.max(0.001, elapsedMs / 1000));
    this.lastFrameTime = now;
    this.dirty = false;

    if (!this.reducedMotion) {
      this.elapsedTime += dt;
    }

    const scrollAlpha = this.reducedMotion ? 1 : 1 - Math.exp(-15.0 * dt);
    const ptrAlpha = this.reducedMotion ? 1 : 1 - Math.exp(-5.5 * dt);

    this.smoothedScroll +=
      (this.rawScrollTarget - this.smoothedScroll) * scrollAlpha;
    this.smoothPointerX += (this.pointerX - this.smoothPointerX) * ptrAlpha;
    this.smoothPointerY += (this.pointerY - this.smoothPointerY) * ptrAlpha;

    const scrollDelta = Math.abs(this.rawScrollTarget - this.smoothedScroll);
    const ptrDelta =
      Math.abs(this.pointerX - this.smoothPointerX) +
      Math.abs(this.pointerY - this.smoothPointerY);

    if (scrollDelta < 1e-4) this.smoothedScroll = this.rawScrollTarget;
    if (ptrDelta < 1e-4) {
      this.smoothPointerX = this.pointerX;
      this.smoothPointerY = this.pointerY;
    }

    this.updateAmbientAnimations(dt);
    this.applyCameraAtScroll(this.smoothedScroll);
    this.renderer.render(this.scene, this.camera);

    // A phase-change callback can request a render during update. Keep the
    // current RAF registered until here so there is only one successor.
    this.rafId = !this.reducedMotion || this.dirty
      ? window.requestAnimationFrame(this.tick)
      : null;
  };

  dispose() {
    this.disposed = true;
    this.progressUnsub?.();
    this.progressUnsub = null;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener("pointermove", this.handlePointerMove);
    window.removeEventListener("pointerup", this.handlePointerUp);
    window.removeEventListener("pointercancel", this.handlePointerCancel);
    document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    this.resizeObserver?.disconnect();
    this.audio.dispose();
    this.character?.dispose();
    this.character = null;
    this.roomSunLight?.dispose();
    disposeObject3D(this.scene, this.sharedTextures);
    const skyTexSet = new Set<THREE.Texture>();
    if (this.dayBalconyTex) skyTexSet.add(this.dayBalconyTex);
    if (this.dayBackWindowTex) skyTexSet.add(this.dayBackWindowTex);
    if (this.nightSkyTex) skyTexSet.add(this.nightSkyTex);
    skyTexSet.forEach((tex) => tex.dispose());
    this.particleSpriteTex?.dispose();
    this.screens?.dispose();
    this.wallTextures?.dispose();
    this.studioEnv?.dispose();
    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.removeEventListener("pointerdown", this.handleCanvasPointerDown);
      dom.removeEventListener("pointerleave", this.handleCanvasPointerLeave);
      dom.removeEventListener("dblclick", this.handleCanvasDoubleClick);
      dom.removeEventListener("webglcontextlost", this.handleContextLost);
      dom.removeEventListener(
        "webglcontextrestored",
        this.handleContextRestored
      );
      this.renderer.dispose();
      if (dom.parentNode === this.container) {
        this.container.removeChild(dom);
      }
    }
  }
}
