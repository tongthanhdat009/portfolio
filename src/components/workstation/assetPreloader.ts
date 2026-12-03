/**
 * Early parallel asset preloader & in-memory ArrayBuffer cache for 3D studio GLBs.
 *
 * Benefits:
 *  - Eliminates React/WebGL-init network waterfall by starting GLB fetches immediately.
 *  - Deduplicates React Strict Mode double-mounts in development.
 *  - Makes Classic View <-> 3D Desk round-trips instant (0 network bytes).
 *  - Streams real download progress so the Studio Preloader displays accurate 0-100% telemetry.
 */

export type StudioAssetKey = "workstation" | "room" | "character";

export const STUDIO_ASSET_VERSION =
  process.env.NEXT_PUBLIC_STUDIO_ASSET_VERSION ?? "20261130";

export const STUDIO_ASSET_URLS: Record<StudioAssetKey, string> = {
  workstation: `/models/workstation.glb?v=${STUDIO_ASSET_VERSION}`,
  room: `/models/diorama_room.glb?v=${STUDIO_ASSET_VERSION}`,
  character: `/models/dev_character.glb?v=${STUDIO_ASSET_VERSION}`,
};

// Fallback uncompressed sizes used if server omits Content-Length (e.g. chunked gzip in dev)
const FALLBACK_ASSET_BYTES: Record<StudioAssetKey, number> = {
  workstation: 678636,
  room: 364004,
  character: 146076,
};

interface AssetProgressState {
  loaded: number;
  total: number;
  done: boolean;
}

const bufferCache = new Map<StudioAssetKey, ArrayBuffer>();
const inflightCache = new Map<StudioAssetKey, Promise<ArrayBuffer>>();
const progressState: Record<StudioAssetKey, AssetProgressState> = {
  workstation: { loaded: 0, total: FALLBACK_ASSET_BYTES.workstation, done: false },
  room: { loaded: 0, total: FALLBACK_ASSET_BYTES.room, done: false },
  character: { loaded: 0, total: FALLBACK_ASSET_BYTES.character, done: false },
};

type ProgressListener = (fraction: number, loadedBytes: number, totalBytes: number) => void;
const listeners = new Set<ProgressListener>();

function notifyProgress(keys: StudioAssetKey[] = ["workstation", "room", "character"]) {
  let loaded = 0;
  let total = 0;
  for (const key of keys) {
    const st = progressState[key];
    loaded += st.done ? st.total : Math.min(st.loaded, st.total);
    total += st.total;
  }
  const fraction = total > 0 ? Math.max(0, Math.min(1, loaded / total)) : 0;
  listeners.forEach((fn) => fn(fraction, loaded, total));
}

export function subscribeStudioAssetProgress(
  listener: ProgressListener,
  keys: StudioAssetKey[] = ["workstation", "room", "character"]
): () => void {
  const wrapped: ProgressListener = () => {
    let loaded = 0;
    let total = 0;
    for (const key of keys) {
      const st = progressState[key];
      loaded += st.done ? st.total : Math.min(st.loaded, st.total);
      total += st.total;
    }
    const fraction = total > 0 ? Math.max(0, Math.min(1, loaded / total)) : 0;
    listener(fraction, loaded, total);
  };
  listeners.add(wrapped);
  wrapped(0, 0, 0);
  return () => {
    listeners.delete(wrapped);
  };
}

export function loadStudioAssetBuffer(key: StudioAssetKey): Promise<ArrayBuffer> {
  const cached = bufferCache.get(key);
  if (cached) {
    progressState[key] = { loaded: cached.byteLength, total: cached.byteLength, done: true };
    return Promise.resolve(cached);
  }

  const existing = inflightCache.get(key);
  if (existing) return existing;

  const url = STUDIO_ASSET_URLS[key];
  const promise = (async () => {
    try {
      const res = await fetch(url, {
        credentials: "same-origin",
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} loading ${url}`);
      }

      const contentLenHeader = res.headers.get("content-length");
      const contentEncoding = res.headers.get("content-encoding");
      // When content-encoding is gzip/br, response stream delivers decompressed bytes
      // while Content-Length is compressed bytes; use known uncompressed size as denominator.
      const parsedLen = contentLenHeader ? Number(contentLenHeader) : 0;
      const expectedTotal =
        !contentEncoding && Number.isFinite(parsedLen) && parsedLen > 0
          ? parsedLen
          : FALLBACK_ASSET_BYTES[key];

      progressState[key] = { loaded: 0, total: expectedTotal, done: false };
      notifyProgress();

      let buffer: ArrayBuffer;
      if (res.body && typeof res.body.getReader === "function") {
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            progressState[key].loaded = received;
            if (received > progressState[key].total) {
              progressState[key].total = received;
            }
            notifyProgress();
          }
        }

        const merged = new Uint8Array(received);
        let offset = 0;
        for (const chunk of chunks) {
          merged.set(chunk, offset);
          offset += chunk.byteLength;
        }
        buffer = merged.buffer;
      } else {
        buffer = await res.arrayBuffer();
      }

      bufferCache.set(key, buffer);
      progressState[key] = {
        loaded: buffer.byteLength,
        total: buffer.byteLength,
        done: true,
      };
      notifyProgress();
      return buffer;
    } catch (err) {
      inflightCache.delete(key);
      throw err;
    }
  })();

  inflightCache.set(key, promise);
  return promise;
}

/**
 * Kicks off parallel downloads for all 3 studio GLB files at the earliest possible moment.
 * Safe to call repeatedly — deduplicated by `inflightCache` & `bufferCache`.
 */
export function preloadStudioAssets(includeCharacter = true) {
  if (typeof window === "undefined") return;
  void loadStudioAssetBuffer("workstation").catch(() => {});
  void loadStudioAssetBuffer("room").catch(() => {});
  if (includeCharacter) {
    void loadStudioAssetBuffer("character").catch(() => {});
  }
}

export function areCoreStudioAssetsCached(): boolean {
  return bufferCache.has("workstation") && bufferCache.has("room");
}
