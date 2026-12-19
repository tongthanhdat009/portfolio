import { useCallback, useEffect, useRef, useState } from "react";
import type { Project } from "@/data/projects";

export const widePostcard = "(min-aspect-ratio: 11/10)";
type Art = NonNullable<Project["featured"]>["art"];
type ManualPreview = "postcard" | "clock";
type Preview = "pending" | "automatic" | ManualPreview | null;
type Browser = Navigator & { connection?: EventTarget & { saveData?: boolean } };
const mobile = "(max-width: 900px)";
const clockPreviewDuration = 5000;
const autoplayDelay = 300;
const autoplayKey = "folio-autoplay";

function projectsVisible() {
  const { hash } = window.location;
  return !document.hidden && (hash === "" || hash === "#projects");
}

export function usePostcardPreview(selected: number) {
  const [available, setAvailable] = useState(false);
  const [coverReady, setCoverReady] = useState(false);
  const [preview, setPreview] = useState<Preview>(null);
  const autoplay = useRef(true);
  const stop = useCallback(() => setPreview(null), []);
  const queueAutoplay = useCallback(() => {
    setPreview(autoplay.current && projectsVisible() ? "pending" : null);
  }, []);

  useEffect(() => {
    if (!document.createElement("video").canPlayType("video/mp4")) return;
    try {
      autoplay.current = sessionStorage.getItem(autoplayKey) !== "off";
    } catch {}

    const { connection }: Browser = navigator;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => {
      const allowed = !reduced.matches && !connection?.saveData;
      setAvailable(allowed);
      if (!allowed) stop();
    };
    updatePreference();
    reduced.addEventListener("change", updatePreference);
    connection?.addEventListener?.("change", updatePreference);
    return () => {
      reduced.removeEventListener("change", updatePreference);
      connection?.removeEventListener?.("change", updatePreference);
    };
  }, [stop]);

  useEffect(() => {
    if (!available) return;
    const layout = window.matchMedia(mobile);
    const wide = window.matchMedia(widePostcard);
    queueAutoplay();
    layout.addEventListener("change", queueAutoplay);
    wide.addEventListener("change", queueAutoplay);
    document.addEventListener("visibilitychange", queueAutoplay);
    window.addEventListener("hashchange", queueAutoplay);
    window.addEventListener("pageshow", queueAutoplay);
    window.addEventListener("pagehide", stop);
    return () => {
      layout.removeEventListener("change", queueAutoplay);
      wide.removeEventListener("change", queueAutoplay);
      document.removeEventListener("visibilitychange", queueAutoplay);
      window.removeEventListener("hashchange", queueAutoplay);
      window.removeEventListener("pageshow", queueAutoplay);
      window.removeEventListener("pagehide", stop);
    };
  }, [available, queueAutoplay, stop]);

  useEffect(() => {
    if (preview !== "pending" || !coverReady) return;
    const timer = window.setTimeout(() => {
      setPreview(projectsVisible() ? "automatic" : null);
    }, autoplayDelay);
    return () => window.clearTimeout(timer);
  }, [preview, coverReady, selected]);

  useEffect(() => {
    if (preview !== "clock") return;
    const timer = window.setTimeout(stop, clockPreviewDuration);
    return () => window.clearTimeout(timer);
  }, [preview, stop]);

  const playingPostcard = preview === "automatic" || preview === "postcard";
  const playingClock = preview === "postcard" || preview === "clock";
  const playing = playingPostcard || playingClock;

  function toggle(target: ManualPreview) {
    if (target === "postcard") {
      autoplay.current = !playing;
      try {
        sessionStorage.setItem(autoplayKey, autoplay.current ? "on" : "off");
      } catch {}
    }
    setPreview(playing ? null : target);
  }

  return {
    available, coverReady, setCoverReady, playing, playingPostcard, playingClock, toggle, stop,
    onSelectionChange: available ? queueAutoplay : stop,
  };
}

export default function PostcardMotion({ art, onStop }: { art: Art; onStop: () => void }) {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const clip = video.current;
    if (!clip) return;

    let disposed = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting && !disposed) onStop();
    });
    observer.observe(clip);
    const wide = window.matchMedia(widePostcard).matches;
    clip.src = `/motion/${art}-${wide ? "wide" : "square"}.mp4`;
    void clip.play().catch(() => {
      if (!disposed) onStop();
    });
    return () => {
      disposed = true;
      observer.disconnect();
      clip.pause();
      clip.removeAttribute("src");
      clip.load();
    };
  }, [art, onStop]);

  return (
    <video
      ref={video}
      className="work-cover work-motion"
      data-art={art}
      aria-hidden="true"
      muted
      loop
      playsInline
      disablePictureInPicture
      draggable={false}
      onPlaying={(event) => event.currentTarget.classList.add("playing")}
      onPause={onStop}
      onEnded={onStop}
      onError={onStop}
    />
  );
}
