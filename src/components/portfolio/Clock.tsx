"use client";

import Image from "next/image";
import { memo, useEffect, useState } from "react";
import type { Project } from "@/data/projects";
import "./postcard-clock.css";

type ClockProps = {
  art: NonNullable<Project["featured"]>["art"];
  playing: boolean;
};

const formatTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh",
  hour: "2-digit",
  minute: "2-digit",
});

const Dial = memo(function Dial() {
  return (
    <svg viewBox="0 0 400 400" aria-hidden="true" className="clock-dial" stroke="currentColor">
      <g className="clock-waves" fill="none">
        {[294, 318, 342].map((y) => (
          <path key={y} d={`M 288 ${y} q 35 -14 70 0 t 70 0 t 70 0`} />
        ))}
      </g>
      <circle cx="200" cy="200" r="199" fill="var(--paper)" />
      {Array.from({ length: 60 }, (_, second) => (
        <line
          key={second}
          transform={`rotate(${second * 6} 200 200)`}
          x1="200"
          x2="200"
          y1="11"
          y2={second % 5 === 0 ? 24 : 18}
        />
      ))}
    </svg>
  );
});

export default function Clock({ art, playing }: ClockProps) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const interval = playing ? 1_000 : 60_000;
    let timer: number;

    function update() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const current = new Date();
      setNow(current);
      timer = window.setTimeout(update, interval - (current.getTime() % interval));
    }

    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [playing]);

  const time = now ? formatTime.format(now) : "--:--";
  const second = playing && now ? now.getSeconds() : 0;
  return (
    <div className="clock" data-art={art}>
      <Dial />
      {playing && (
        <Image
          key={art}
          className="clock-art clock-animation"
          src={`/dials/${art}.gif`}
          width={400}
          height={400}
          alt=""
          loading="eager"
          unoptimized
          draggable={false}
          onLoad={(event) => event.currentTarget.classList.add("ready")}
        />
      )}
      <Image
        className="clock-art"
        src={`/dials/${art}.webp`}
        width={400}
        height={400}
        alt=""
        unoptimized
        draggable={false}
      />
      <time dateTime={now ? time : undefined} aria-label={`Ho Chi Minh City time, ${time}`}>{time}</time>
      <svg viewBox="0 0 400 400" aria-hidden="true" className="clock-second">
        <circle
          transform={`rotate(${second * 6} 200 200)`}
          cx="200" cy="17" r="10"
          fill="var(--accent)" stroke="var(--paper)" strokeWidth="2"
        />
      </svg>
    </div>
  );
}
