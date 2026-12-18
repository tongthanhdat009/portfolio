"use client";

import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { PROJECTS, type ProjectItem } from "@/data/portfolio";
import { ProjectDetailModal } from "@/components/stations/ProjectDetailModal";
import { ClassicView } from "@/components/spatial/ClassicView";

function subscribeReducedMotion(callback: () => void) {
  const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  mediaQuery.addEventListener("change", callback);
  return () => mediaQuery.removeEventListener("change", callback);
}

function getReducedMotionSnapshot() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "true");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) throw new Error("Clipboard copy failed");
}

export default function ClassicPortfolioPage() {
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );
  const [selectedProject, setSelectedProject] =
    useState<ProjectItem | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  const handleSelectProject = useCallback((project: ProjectItem) => {
    setSelectedProject(project);
  }, []);

  const handleCloseProject = useCallback(() => {
    setSelectedProject(null);
  }, []);

  const handleCopyEmail = useCallback(async (email: string) => {
    try {
      await copyText(email);
      setCopiedEmail(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedEmail(false);
      }, 2200);
    } catch {
      setCopiedEmail(false);
    }
  }, []);

  const selectedProjectIndex = selectedProject
    ? PROJECTS.findIndex((project) => project.id === selectedProject.id)
    : -1;

  const handlePreviousProject = useCallback(() => {
    if (selectedProjectIndex < 0) return;
    const previousIndex =
      (selectedProjectIndex - 1 + PROJECTS.length) % PROJECTS.length;
    setSelectedProject(PROJECTS[previousIndex]);
  }, [selectedProjectIndex]);

  const handleNextProject = useCallback(() => {
    if (selectedProjectIndex < 0) return;
    const nextIndex = (selectedProjectIndex + 1) % PROJECTS.length;
    setSelectedProject(PROJECTS[nextIndex]);
  }, [selectedProjectIndex]);

  return (
    <>
      <ClassicView
        reducedMotion={reducedMotion}
        onSelectProject={handleSelectProject}
        onCopyEmail={handleCopyEmail}
        copiedEmail={copiedEmail}
      />
      <ProjectDetailModal
        project={selectedProject}
        reducedMotion={reducedMotion}
        onClose={handleCloseProject}
        onPrev={handlePreviousProject}
        onNext={handleNextProject}
        positionLabel={
          selectedProjectIndex >= 0
            ? `${selectedProjectIndex + 1} / ${PROJECTS.length}`
            : undefined
        }
      />
    </>
  );
}
