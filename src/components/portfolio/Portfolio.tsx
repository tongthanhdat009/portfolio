"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, AudioLines, Clock3, Contrast, Play, Square, VolumeX } from "lucide-react";
import { NAVIGATION, PORTFOLIO_PROFILE as profile } from "@/data/portfolio";
import { FEATURED, PROJECTS } from "@/data/projects";
import About from "./About";
import Archive from "./Archive";
import CaseStudy from "./CaseStudy";
import Clock from "./Clock";
import { usePostcardPreview } from "./PostcardMotion";
import Work from "./Work";
import "./postcard-header.css";

const aboutAnchors = ["#experience", "#skills", "#credentials", "#contact"];

function toggleColors() {
  const dark = document.documentElement.classList.toggle("inverted");
  try {
    localStorage.setItem("folio-color", dark ? "dark" : "light");
  } catch {
    // Keep the current session usable when storage is blocked.
  }
}

function useProjectSound() {
  const context = useRef<AudioContext | null>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => () => {
    void context.current?.close();
  }, []);

  const tick = useCallback(() => {
    const audio = context.current;
    if (!audio) return;
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.frequency.value = 690;
    gain.gain.setValueAtTime(0.055, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.085);
    tone.connect(gain).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + 0.09);
  }, []);

  function toggle() {
    if (enabled) {
      void context.current?.close();
      context.current = null;
    } else if (window.AudioContext) {
      context.current = new AudioContext();
      void context.current.resume();
      tick();
    }
    setEnabled(!!context.current);
  }
  return { enabled, toggle, tick };
}

export default function Portfolio() {
  const [hash, setHash] = useState("#projects");
  const [selected, setSelected] = useState(0);
  const [lastEntry, setLastEntry] = useState(PROJECTS[0]);
  const sound = useProjectSound();
  const motion = usePostcardPreview(selected);
  const archive = hash.startsWith("#archive/");
  const id = archive || hash.startsWith("#work/") ? hash.split("/")[1] : null;
  const project = PROJECTS.find((entry) => entry.id === id);
  const about = hash === "#about" || aboutAnchors.includes(hash);
  const clock = hash === "#clock";
  const section = about ? "#about" : hash === "#archive" ? "#archive" : "#projects";

  useEffect(() => {
    try {
      document.documentElement.classList.toggle("inverted", localStorage.getItem("folio-color") === "dark");
    } catch {
      // The default color scheme also works without local storage.
    }
    function navigate() {
      const target = window.location.hash;
      setHash(target);
      const index = FEATURED.findIndex((item) => target === "#work/" + item.id);
      if (index >= 0) setSelected(index);
      const entry = PROJECTS.find((item) => target === "#archive/" + item.id);
      if (entry) setLastEntry(entry);
    }
    navigate();
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);

  useEffect(() => {
    if (aboutAnchors.includes(hash)) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
    } else if (hash === "#archive") {
      document.querySelector(".archive-list [data-selected=true]")?.scrollIntoView({ block: "nearest" });
    } else {
      window.scrollTo(0, 0);
      if (hash === "#about") document.querySelector(".about-scroll")?.scrollTo(0, 0);
    }
    if (!project && !clock) return;
    function close(event: KeyboardEvent) {
      if (event.key === "Escape") window.location.hash = archive ? "#archive" : "#projects";
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [hash, project, archive, clock]);

  function onSelect(index: number) {
    motion.onSelectionChange();
    sound.tick();
    setSelected(index);
  }

  if (project) {
    const all = archive || !project.featured;
    const list = all ? PROJECTS : FEATURED;
    const index = list.findIndex((entry) => entry.id === project.id);
    return (
      <main className="folio-frame">
        <CaseStudy
          key={project.id}
          project={project}
          next={list[(index + 1) % list.length]}
          backHref={all ? "#archive" : "#projects"}
        />
      </main>
    );
  }

  const links = NAVIGATION.map(({ href, label }) => (
    <a key={href} href={href} aria-current={section === href && !clock ? "page" : undefined}>
      {label}
    </a>
  ));
  const navigation = (
    <nav className="site-nav micro" aria-label="Main">
      {links}
      <a href={"mailto:" + profile.email} className="ml-auto">
        {profile.email} <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </nav>
  );
  const colorButton = (
    <button type="button" onClick={toggleColors} aria-label="Invert color">
      <Contrast size={16} aria-hidden="true" />
      <span>Invert color</span>
    </button>
  );
  function motionButton(target: "postcard" | "clock") {
    if (!motion.available || section !== "#projects") return null;
    const subject = target === "postcard" ? "postcard and clock" : "clock";
    const label = motion.playing ? "Stop animation" : `Play ${subject} animation`;
    const action = motion.playing ? "Disable" : "Enable";
    const description = target === "postcard" ? `${action} postcard autoplay in this tab` : undefined;
    const waitingForCover = !motion.playing && target === "postcard" && !motion.coverReady;
    return (
      <button
        type="button"
        aria-label={label}
        title={description ? `${label}. ${description}` : label}
        aria-disabled={waitingForCover}
        onClick={() => {
          if (!waitingForCover) motion.toggle(target);
        }}
      >
        {motion.playing
          ? <Square size={14} fill="currentColor" aria-hidden="true" />
          : <Play size={16} fill="currentColor" aria-hidden="true" />}
      </button>
    );
  }
  const soundButton = (
    <button type="button" aria-label="Sound" aria-pressed={sound.enabled} onClick={sound.toggle}>
      {sound.enabled ? <AudioLines size={18} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />}
      <span>Sound {sound.enabled ? "on" : "off"}</span>
    </button>
  );

  return (
    <main className="folio-frame" data-page={clock ? "clock" : section.slice(1)}>
      {about ? (
        <About navigation={navigation} />
      ) : section === "#archive" ? (
        <Archive navigation={navigation} initial={lastEntry} />
      ) : (
        <>
          <header className="postcard-header">
            <div>
              <h1>{profile.name}</h1>
              <p>{profile.role}</p>
            </div>
            <nav aria-label="Main">{links}</nav>
            <div className="postcard-contact">
              <a href={profile.resumeUrl} download={profile.resumeFilename}>
                Résumé <ArrowUpRight size="1em" aria-hidden="true" />
              </a>
              <a href={"mailto:" + profile.email}>
                Email <ArrowUpRight size="1em" aria-hidden="true" />
              </a>
            </div>
          </header>
          <Work
            selected={selected}
            onSelect={onSelect}
            onCoverReadyChange={motion.setCoverReady}
            playing={motion.playingPostcard}
            onStop={motion.stop}
            clock={
              <div className="timepiece">
                <Clock art={FEATURED[selected].featured.art} playing={motion.playingClock} />
                <p className="micro">{profile.city}, VN</p>
              </div>
            }
            tools={
              <div className="postcard-tools micro">
                {motionButton("postcard")}
                {colorButton}
                {soundButton}
              </div>
            }
          />
        </>
      )}
      <nav aria-label="Menu" className="dock micro">
        {links}
        <a
          href={clock ? "#projects" : "#clock"}
          aria-label={clock ? "Back to projects" : "Clock"}
          data-active={clock}
        >
          <Clock3 size={16} aria-hidden="true" />
        </a>
        {motionButton(clock ? "clock" : "postcard")}
        {colorButton}
        {soundButton}
      </nav>
    </main>
  );
}
