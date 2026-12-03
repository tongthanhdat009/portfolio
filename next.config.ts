import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

function computeStudioAssetVersion(): string {
  const hash = createHash("sha256");
  const modelFiles = [
    "public/models/workstation.glb",
    "public/models/diorama_room.glb",
    "public/models/dev_character.glb",
  ];
  for (const rel of modelFiles) {
    const abs = path.join(process.cwd(), rel);
    try {
      hash.update(rel);
      hash.update(readFileSync(abs));
    } catch {
      hash.update(`${rel}:missing`);
    }
  }
  return hash.digest("hex").slice(0, 10);
}

const nextConfig: NextConfig = {
  output: "export",
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_STUDIO_ASSET_VERSION: computeStudioAssetVersion(),
  },
};

export default nextConfig;
