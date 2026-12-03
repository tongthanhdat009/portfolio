import { preload } from "react-dom";
import { STUDIO_ASSET_URLS } from "@/components/workstation/assetPreloader";
import WorkstationPortfolioPage from "@/components/workstation/WorkstationPortfolioPage";

export default function HomePage() {
  preload(STUDIO_ASSET_URLS.workstation, {
    as: "fetch",
    crossOrigin: "anonymous",
  });
  preload(STUDIO_ASSET_URLS.room, {
    as: "fetch",
    crossOrigin: "anonymous",
  });
  preload(STUDIO_ASSET_URLS.character, {
    as: "fetch",
    crossOrigin: "anonymous",
  });
  preload("/draco/draco_wasm_wrapper.js", {
    as: "fetch",
    crossOrigin: "anonymous",
  });
  preload("/draco/draco_decoder.wasm", {
    as: "fetch",
    crossOrigin: "anonymous",
  });

  return <WorkstationPortfolioPage />;
}
