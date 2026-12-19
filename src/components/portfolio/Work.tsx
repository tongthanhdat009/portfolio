import Image from "next/image";
import { useCallback, useEffect, useEffectEvent, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { FEATURED } from "@/data/projects";
import PostcardMotion, { widePostcard } from "./PostcardMotion";
import "./work.css";

type WorkProps = {
  selected: number;
  onSelect: (index: number) => void;
  onCoverReadyChange: (ready: boolean) => void;
  playing: boolean;
  onStop: () => void;
  clock: ReactNode;
  tools: ReactNode;
};

const count = FEATURED.length;
const wrap = (index: number) => (index + count) % count;

export default function Work({ selected, onSelect, onCoverReadyChange, playing, onStop, clock, tools }: WorkProps) {
  const [previous, setPrevious] = useState(selected);
  const [failedCover, setFailedCover] = useState<number | null>(null);
  const covers = previous === selected || failedCover === selected ? [selected] : [previous, selected];
  const selectedCover = useRef<HTMLImageElement>(null);
  const attachCover = useCallback((image: HTMLImageElement | null) => {
    if (!image) return;
    selectedCover.current = image;
    const wide = window.matchMedia(widePostcard);
    const updateCover = () => {
      const ready = image.complete && image.naturalWidth > 0;
      if (ready) image.classList.add("ready");
      onCoverReadyChange(ready);
    };
    updateCover();
    image.addEventListener("load", updateCover);
    wide.addEventListener("change", updateCover);
    return () => {
      image.removeEventListener("load", updateCover);
      wide.removeEventListener("change", updateCover);
      selectedCover.current = null;
      onCoverReadyChange(false);
    };
  }, [onCoverReadyChange]);
  const print = useRef<HTMLAnchorElement>(null);
  const stamps = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const dragged = useRef(false);
  const active = FEATURED[selected];
  const href = "#work/" + active.id;

  function select(index: number) {
    if (index === selected) return;
    if (index === failedCover) setFailedCover(null);
    if (selected === failedCover || selectedCover.current?.classList.contains("ready")) setPrevious(selected);
    onSelect(index);
  }

  const step = useEffectEvent((delta: number) => select(wrap(selected + delta)));
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.repeat && event.key === "Enter") {
      event.preventDefault();
      return;
    }
    if (!print.current?.offsetHeight) return;
    const steps: Record<string, number> = {
      ArrowDown: 1, ArrowRight: 1, PageDown: 1,
      ArrowUp: -1, ArrowLeft: -1, PageUp: -1,
      Home: -selected, End: count - 1 - selected,
    };
    if (Object.hasOwn(steps, event.key)) {
      event.preventDefault();
      if (event.repeat) return;
      const index = wrap(selected + steps[event.key]);
      select(index);
      if (stamps.current?.contains(document.activeElement)) {
        stamps.current.querySelectorAll("button")[index]?.focus({ preventScroll: true });
      }
    } else if (event.key === "Enter" && event.target === document.body) {
      window.location.hash = href;
    }
  });

  useEffect(() => {
    const gallery = print.current;
    // A native fling can consume the next tap on a stamp. Only cancel one-finger drags on the print.
    function handleTouchMove(event: TouchEvent) {
      const start = drag.current;
      if (!start || event.touches.length !== 1 || !event.cancelable) return;
      const point = event.touches[0];
      if (Math.hypot(start.x - point.clientX, start.y - point.clientY) > 12) {
        event.preventDefault();
      }
    }

    let lastWheel = 0;
    let distance = 0;
    let locked = false;
    function handleWheel(event: WheelEvent) {
      if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      if (!gallery?.offsetHeight) return;
      if (event.timeStamp - lastWheel > 180) {
        distance = 0;
        locked = false;
      }
      lastWheel = event.timeStamp;
      if (locked) return;
      distance += event.deltaY * (event.deltaMode === 0 ? 1 : 40);
      if (Math.abs(distance) >= 28) {
        locked = true;
        step(Math.sign(distance));
      }
    }

    gallery?.addEventListener("touchmove", handleTouchMove, { passive: false });
    window.addEventListener("wheel", handleWheel, { passive: true });
    window.addEventListener("keydown", handleKey);
    return () => {
      gallery?.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("keydown", handleKey);
    };
  }, []);

  function startDrag(event: PointerEvent<HTMLAnchorElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    dragged.current = false;
    drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function finishDrag(event: PointerEvent<HTMLAnchorElement>) {
    if (drag.current?.id !== event.pointerId) return;
    const dx = drag.current.x - event.clientX;
    const dy = drag.current.y - event.clientY;
    const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    drag.current = null;
    dragged.current = Math.abs(delta) > 12;
    if (Math.abs(delta) > 36) select(wrap(selected + Math.sign(delta)));
  }

  return (
    <section
      aria-label="Selected projects"
      aria-roledescription="carousel"
      className="work"
      data-art={active.featured.art}
    >
      <a
        ref={print}
        className="work-print"
        href={href}
        aria-label={"View " + active.title}
        tabIndex={-1}
        draggable={false}
        onPointerDown={startDrag}
        onPointerUp={finishDrag}
        onPointerCancel={() => { drag.current = null; }}
        onClick={(event) => {
          if (dragged.current && event.detail) event.preventDefault();
        }}
      >
        {covers.map((index) => {
          const { art, workCover } = FEATURED[index].featured;
          if (index === failedCover) {
            return (
              <picture key={art}>
                <Image
                  src={`/stamps/${art}.webp`}
                  alt=""
                  width={160}
                  height={160}
                  loading="eager"
                  className="work-cover"
                  data-art={art}
                  draggable={false}
                />
              </picture>
            );
          }
          return (
            <picture key={art}>
              <source media={widePostcard} srcSet={`/postcards/${art}.webp`} />
              <Image
                ref={index === selected ? attachCover : null}
                src={workCover ?? "/covers/" + art + ".webp"}
                alt=""
                width={1254}
                height={1254}
                loading="eager"
                fetchPriority={index === selected ? "high" : "low"}
                className="work-cover"
                data-art={art}
                draggable={false}
                onError={(event) => {
                  if (selectedCover.current !== event.currentTarget) return;
                  setFailedCover(index);
                  if (playing) onStop();
                }}
              />
            </picture>
          );
        })}
        {playing && <PostcardMotion key={active.id} art={active.featured.art} onStop={onStop} />}
      </a>

      <div className="work-caption" aria-live="polite" aria-atomic="true">
        <p className="micro">{active.featured.tabLabel} <span>/</span> {active.year}</p>
        <h2>
          <a href={href}>
            {active.title}
            <ArrowUpRight size="0.88em" strokeWidth={1.6} aria-hidden="true" />
          </a>
        </h2>
      </div>
      <div className="work-selector" role="group" aria-label="Choose a project">
        <button type="button" aria-label="Previous project" onClick={() => select(wrap(selected - 1))}>
          <ArrowLeft aria-hidden="true" />
        </button>
        <div className="work-stamps" ref={stamps}>
          {FEATURED.map(({ id, title, featured }, index) => (
            <button
              type="button"
              key={id}
              aria-label={"Select " + title}
              title={title}
              aria-pressed={index === selected}
              onClick={() => select(index)}
            >
              <Image src={"/stamps/" + featured.art + ".webp"} width={160} height={160} alt="" draggable={false} />
            </button>
          ))}
        </div>
        <button type="button" aria-label="Next project" onClick={() => select(wrap(selected + 1))}>
          <ArrowRight aria-hidden="true" />
        </button>
      </div>
      <div className="work-postmark">
        {clock}
        <a href="#clock" aria-label="Enlarge clock" />
        {tools}
      </div>
    </section>
  );
}
