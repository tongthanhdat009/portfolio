export type InteractivePropId =
  | "desk-lamp"
  | "coffee"
  | "keyboard"
  | "rotary-dial"
  | "pc-tower"
  | "notebook"
  | "window"
  | "headphones"
  | "gamepad"
  | "poster-left"
  | "poster-right"
  | "dot-matrix"
  | "polyhedron"
  | "trophy"
  | "plant";

export type RoomMood = "warm" | "lab" | "focus";
export type WindowWeather = "clear" | "rain" | "twilight";
export type DotMatrixMode = "clock" | "alpha" | "equalizer" | "coder";

export interface PropInspectCamera {
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  fov: number;
}

export interface InteractivePropMeta {
  id: InteractivePropId;
  label: string;
  actionHint: string;
  accent: "emerald" | "cyan" | "amber";
  inspectable?: boolean;
  inspectCamera?: PropInspectCamera;
  cardSide?: "left" | "right";
  inspectEyebrow?: string;
  inspectTitle?: string;
  inspectSubtitle?: string;
  inspectBullets?: string[];
  inspectLinkUrl?: string;
  inspectLinkLabel?: string;
  inspectSecondaryUrl?: string;
  inspectSecondaryLabel?: string;
  jumpChapterIndex?: number;
  jumpChapterLabel?: string;
  jumpProjectId?: string;
}

export const INTERACTIVE_PROPS: Record<InteractivePropId, InteractivePropMeta> = {
  "desk-lamp": {
    id: "desk-lamp",
    label: "T-Bar Desk Lamp",
    actionHint: "Click · Cycle Studio Lighting",
    accent: "amber",
  },
  coffee: {
    id: "coffee",
    label: "Cà Phê Sữa Đá",
    actionHint: "Click · Stir Ice & Boost Focus",
    accent: "amber",
  },
  keyboard: {
    id: "keyboard",
    label: "75% Mechanical Keyboard",
    actionHint: "Click · Tactile Typing Wave",
    accent: "emerald",
  },
  "rotary-dial": {
    id: "rotary-dial",
    label: "Machined Rotary Dial",
    actionHint: "Click or Drag · Step Sections / Projects",
    accent: "cyan",
  },
  "pc-tower": {
    id: "pc-tower",
    label: "Stealth Compute Rig",
    actionHint: "Click · Toggle AI Overclock Mode",
    accent: "emerald",
  },
  notebook: {
    id: "notebook",
    label: "Field Engineering Notebook",
    actionHint: "Click · Read Quick Brief & Notes",
    accent: "amber",
    inspectable: true,
    cardSide: "right",
    inspectCamera: {
      cameraPos: [-0.46, 0.39, 0.78],
      cameraTarget: [-0.62, 0.05, 0.2],
      fov: 34,
    },
    inspectEyebrow: "FIELD NOTES // 2026–2027",
    inspectTitle: "Engineering Principles & Goals",
    inspectSubtitle: "Tống Thành Đạt · Saigon University IT (Expected 2027)",
    inspectBullets: [
      "Build grounded AI agent workflows with strict tool schemas, audit logs, and measurable evaluation loops.",
      "Ship production full-stack systems across React/TypeScript, ASP.NET Core, Go (Gin), Python, and PostgreSQL.",
      "Currently researching typed-grammar quantitative alpha automation as a WorldQuant BRAIN Consultant.",
    ],
    inspectLinkUrl: "/resume.pdf",
    inspectLinkLabel: "Open Resume PDF",
    jumpChapterIndex: 1,
    jumpChapterLabel: "View Work Experience",
  },
  window: {
    id: "window",
    label: "Ho Chi Minh City Window",
    actionHint: "Click · Switch Night Weather",
    accent: "cyan",
  },
  headphones: {
    id: "headphones",
    label: "Studio Headphones",
    actionHint: "Click · Toggle Midnight Studio Audio",
    accent: "emerald",
  },
  gamepad: {
    id: "gamepad",
    label: "Esports Controller",
    actionHint: "Click · Inspect SGU Esports Club",
    accent: "cyan",
    inspectable: true,
    cardSide: "right",
    inspectCamera: {
      cameraPos: [-0.54, 0.87, 0.14],
      cameraTarget: [-0.62, 0.86, -0.46],
      fov: 34,
    },
    inspectEyebrow: "EXTRACURRICULAR // 2022–2025",
    inspectTitle: "Saigon University Esports Club",
    inspectSubtitle: "Tournament Logistics & 5-Member Operations Team",
    inspectBullets: [
      "Managed brackets, scheduling, match-day logistics, and live broadcast coordination for campus tournaments.",
      "Collaborated inside a 5-member core operations crew under tight live event deadlines.",
      "Built the teamwork habits now applied to Agile product sprints and cross-functional startup delivery.",
    ],
    jumpChapterIndex: 3,
    jumpChapterLabel: "See Edu & Awards",
  },
  "poster-left": {
    id: "poster-left",
    label: "AI & NLP Blueprint Frame",
    actionHint: "Click · Zoom Into Blueprint",
    accent: "cyan",
    inspectable: true,
    cardSide: "left",
    inspectCamera: {
      cameraPos: [0.58, 0.855, 0.23],
      cameraTarget: [0.64, 0.855, -0.49],
      fov: 34,
    },
    inspectEyebrow: "WALL BLUEPRINT // AI & VIETNAMESE NLP",
    inspectTitle: "Grounded Agent & PhoBERT Pipeline",
    inspectSubtitle: "Presented at AIIA Conference 2026",
    inspectBullets: [
      "Combines multi-tool SSE agent execution (7 bounded tools + audit redaction) with source-grounded Vertex AI prompts.",
      "Benchmarked fine-tuned PyTorch PhoBERT sentiment models against TF-IDF and SentiWordNet baselines.",
      "Deployed Flask & ASP.NET Core inference APIs with reproducible error analysis.",
    ],
    inspectLinkUrl: "https://aiia.ntt.edu.vn/",
    inspectLinkLabel: "AIIA Conference",
    inspectSecondaryUrl:
      "https://drive.google.com/drive/folders/1C_Yt4tux01mSHYoEwAikdKFQt_yADqRz",
    inspectSecondaryLabel: "Presentation Slides",
    jumpChapterIndex: 2,
    jumpChapterLabel: "Explore AI Projects",
    jumpProjectId: "phobert-sentiment",
  },
  "poster-right": {
    id: "poster-right",
    label: "VHE 2026 & Quant Print",
    actionHint: "Click · Zoom Into Award Print",
    accent: "amber",
    inspectable: true,
    cardSide: "left",
    inspectCamera: {
      cameraPos: [0.89, 0.855, 0.23],
      cameraTarget: [0.95, 0.855, -0.49],
      fov: 34,
    },
    inspectEyebrow: "RECOGNITION // STARTUP & QUANT",
    inspectTitle: "Top 25 VHE 2026 · WorldQuant BRAIN",
    inspectSubtitle: "Ho Chi Minh City · 10.7769° N, 106.7009° E",
    inspectBullets: [
      "Top 25 Team (Project Development Stage) at VHE Startup Challenge 2026 with Áo Dài Nhã Uyên Vertex AI.",
      "WorldQuant BRAIN Consultant automating typed-grammar alpha generation, simulation queues, and Go + React RBAC ops.",
      "TOEIC 695 / 990 certified for technical documentation and remote collaboration.",
    ],
    inspectLinkUrl: "https://aodainhauyen.io.vn",
    inspectLinkLabel: "Live VHE Product",
    jumpChapterIndex: 3,
    jumpChapterLabel: "Open Credentials",
  },
  "dot-matrix": {
    id: "dot-matrix",
    label: "Saigon LED Dot-Matrix",
    actionHint: "Click · Switch Live Matrix Widget",
    accent: "emerald",
  },
  polyhedron: {
    id: "polyhedron",
    label: "Levitating Core Sculpture",
    actionHint: "Click · Spin & Cycle Core Color",
    accent: "emerald",
  },
  trophy: {
    id: "trophy",
    label: "Top 25 VHE Award Prism",
    actionHint: "Click · Inspect Startup Award",
    accent: "amber",
    inspectable: true,
    cardSide: "left",
    inspectCamera: {
      cameraPos: [0.105, 0.96, -0.05],
      cameraTarget: [0.155, 0.945, -0.42],
      fov: 32,
    },
    inspectEyebrow: "AWARD PRISM // VHE STARTUP CHALLENGE",
    inspectTitle: "Top 25 Team — VHE 2026",
    inspectSubtitle: "Áo Dài Nhã Uyên · Vertex AI Stylist & Commerce",
    inspectBullets: [
      "Engineered grounded Vertex AI consultation and business-analysis flows backed by ASP.NET Core + PostgreSQL.",
      "Iterated prompt accuracy directly against live catalog data across a 5-member startup team.",
      "Launched live in production at aodainhauyen.io.vn.",
    ],
    inspectLinkUrl: "https://aodainhauyen.io.vn",
    inspectLinkLabel: "Visit Live Site",
    jumpChapterIndex: 2,
    jumpChapterLabel: "View Project PRJ-02",
    jumpProjectId: "aodai-nhauyen-ai",
  },
  plant: {
    id: "plant",
    label: "Trailing Pothos Planter",
    actionHint: "Click · Rustle Botanical Vines",
    accent: "emerald",
  },
};

export const INTERACTIVE_PROP_COUNT = Object.keys(INTERACTIVE_PROPS).length;

/** Maps exact Blender/glTF mesh names to their parent interactive prop ID. */
export const MESH_TO_PROP_ID: Record<string, InteractivePropId> = {
  Desk_Lamp_Base: "desk-lamp",
  Desk_Lamp_Stem: "desk-lamp",
  Desk_Lamp_Head: "desk-lamp",
  Desk_Lamp_LED: "desk-lamp",

  Coffee_Glass: "coffee",
  Coffee_Liquid: "coffee",
  Coffee_Ice: "coffee",

  Keyboard_Case: "keyboard",
  Keyboard_Keys_Dark: "keyboard",
  Keyboard_Keys_Emerald: "keyboard",

  Rotary_Dial: "rotary-dial",
  Rotary_Dial_Base: "rotary-dial",

  PC_Chassis: "pc-tower",
  PC_Mesh_Front: "pc-tower",
  PC_Glass_Side: "pc-tower",
  PC_Cooler_Assembly: "pc-tower",
  PC_GPU: "pc-tower",
  PC_GPU_LED: "pc-tower",
  PC_Power_LED: "pc-tower",
  PC_Cables: "pc-tower",
  PC_CPU_Fan_Rotor: "pc-tower",
  PC_Rear_Fan_Rotor: "pc-tower",
  PC_Top_Fan_Rotor_0: "pc-tower",
  PC_Top_Fan_Rotor_1: "pc-tower",

  Notebook_Cover: "notebook",
  Notebook_Pages: "notebook",
  Notebook_Band: "notebook",
  Notebook_Pen: "notebook",

  City_Night_Backdrop: "window",
  Window_Frame_MidV: "window",
  Window_Frame_MidH1: "window",
  Window_Frame_MidH2: "window",

  Pegboard_Headphones: "headphones",
  Pegboard_Headphones_Trim: "headphones",
  Pegboard_Headphones_LED: "headphones",

  Pegboard_Gamepad: "gamepad",
  Pegboard_Gamepad_Trim: "gamepad",
  Pegboard_Gamepad_LED: "gamepad",
  Pegboard_Gamepad_LED_Emerald: "gamepad",

  Wall_Frame_Left: "poster-left",
  Wall_Mat_Left: "poster-left",
  Wall_Poster_Left: "poster-left",
  Wall_PicLight_Left: "poster-left",
  Wall_PicLight_LED_Left: "poster-left",

  Wall_Frame_Right: "poster-right",
  Wall_Mat_Right: "poster-right",
  Wall_Poster_Right: "poster-right",
  Wall_PicLight_Right: "poster-right",
  Wall_PicLight_LED_Right: "poster-right",

  Shelf_DotMatrix_Frame: "dot-matrix",
  Shelf_DotMatrix_Rim: "dot-matrix",
  Screen_DotMatrix: "dot-matrix",

  Shelf_Poly_Base: "polyhedron",
  Shelf_Poly_Ring: "polyhedron",
  Shelf_Polyhedron: "polyhedron",
  Shelf_Poly_Core: "polyhedron",

  Shelf_Trophy: "trophy",
  Shelf_Trophy_Base: "trophy",
  Shelf_Trophy_Face: "trophy",
  Shelf_Trophy_Accent: "trophy",

  Shelf_Planter: "plant",
  Shelf_Planter_Band: "plant",
  Shelf_Planter_Soil: "plant",
  Shelf_Plant_Stems: "plant",
  Shelf_Plant_Leaves_Dark: "plant",
  Shelf_Plant_Leaves_Light: "plant",
};

export const ROOM_MOOD_LABELS: Record<RoomMood, string> = {
  warm: "Warm Midnight",
  lab: "AI Lab Emerald",
  focus: "Late-Night Focus",
};

export const WINDOW_WEATHER_LABELS: Record<WindowWeather, string> = {
  clear: "Clear Night",
  rain: "Saigon Rain",
  twilight: "Neon Twilight",
};

export const DOT_MATRIX_MODE_LABELS: Record<DotMatrixMode, string> = {
  clock: "HCMC Live Clock",
  alpha: "Alpha Signal Feed",
  equalizer: "Studio Equalizer",
  coder: "Pixel Coder Bot",
};
