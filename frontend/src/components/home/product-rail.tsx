"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronIcon } from "../icons";

/** Horizontal, snap-scrolling shelf with previous/next buttons. */
export function ProductRail({ label, children }: { label: string; children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const update = () => setEdges({
      start: element.scrollLeft < 8,
      end: element.scrollLeft + element.clientWidth >= element.scrollWidth - 8,
    });
    update();
    element.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      element.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const scroll = (direction: 1 | -1) => {
    const element = track.current;
    if (!element) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollBy({ left: direction * element.clientWidth * 0.85, behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <div className="rail">
      <div className="rail__controls" hidden={edges.start && edges.end}>
        <button type="button" className="rail__button" aria-label="Əvvəlki məhsullar" disabled={edges.start} onClick={() => scroll(-1)}>
          <ChevronIcon style={{ transform: "rotate(180deg)" }} />
        </button>
        <button type="button" className="rail__button" aria-label="Növbəti məhsullar" disabled={edges.end} onClick={() => scroll(1)}>
          <ChevronIcon />
        </button>
      </div>
      <div ref={track} className="rail__track" role="region" aria-label={label} tabIndex={0}>
        {children}
      </div>
    </div>
  );
}
