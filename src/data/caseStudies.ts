import type { Project } from "./projects";

type Art = NonNullable<Project["featured"]>["art"];

type CaseMedia =
  | { kind: "diagram"; steps: readonly string[] }
  | {
      kind: "gallery";
      width: number;
      height: number;
      images: readonly { src: string; alt: string }[];
    };

export const CASE_MEDIA: Record<Art, CaseMedia> = {
  research: {
    kind: "diagram",
    steps: ["Generate expressions", "Check for duplicates", "Queue for simulation"],
  },
  booking: {
    kind: "diagram",
    steps: ["Book a visit", "Log the request", "Review feedback"],
  },
  stylist: {
    kind: "gallery",
    width: 904,
    height: 1217,
    images: [
      { src: "stylist-red", alt: "Red áo dài with a pink lotus on stone steps" },
      { src: "stylist-cream", alt: "Embroidered cream áo dài from the boutique’s collection" },
    ],
  },
  market: {
    kind: "gallery",
    width: 1440,
    height: 900,
    images: [
      { src: "market-chat", alt: "Nova Mart chat with a panel for the assistant’s context" },
      { src: "market-monitor", alt: "Admin dashboard showing agents and their tasks" },
    ],
  },
  library: {
    kind: "gallery",
    width: 1484,
    height: 731,
    images: [
      {
        src: "phobert",
        alt: "Macro and weighted F1 scores by feedback topic, covering lecturers, curriculum, facilities and other comments",
      },
    ],
  },
};
