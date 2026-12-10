"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Sets data-visible once the element scrolls into view, so CSS can play a
 * one-time animation. Content is always visible without JavaScript.
 */
export function Reveal({ as: Tag = "div", className, children }: { as?: "div" | "ol"; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement & HTMLOListElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || !("IntersectionObserver" in window)) return;
    element.dataset.visible = "false";
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      element.dataset.visible = "true";
      observer.disconnect();
    }, { threshold: 0.35 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return <Tag ref={ref} className={className}>{children}</Tag>;
}
