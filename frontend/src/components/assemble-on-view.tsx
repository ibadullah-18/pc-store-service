"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Marks the element `is-assembled` once it is half visible; CSS owns the
 * motion. Until then the element carries `is-waiting`, which is only set
 * after hydration so the art is never hidden when scripts fail.
 */
export function AssembleOnView({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || !("IntersectionObserver" in window)) return;
    const rect = element.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.6 && rect.bottom > 0) return; // already in view: show as-is

    element.classList.add("is-waiting");
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      element.classList.replace("is-waiting", "is-assembled");
      observer.disconnect();
    }, { threshold: 0.5 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return <div ref={ref} className={className}>{children}</div>;
}
