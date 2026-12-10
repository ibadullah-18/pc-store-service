/**
 * Mutable state shared between the DOM scroll/pointer handlers and the
 * WebGL frame loop. Kept outside React so scrolling never re-renders.
 */
export const stage = {
  /** 0 → 1 across the pinned hero section. */
  progress: 0,
  /** Smoothed 0 → 1 explode amount the model reads each frame. */
  explode: 0,
  /** Pointer position in -1…1, used for parallax. */
  pointerX: 0,
  pointerY: 0,
  /** Seconds since the scene mounted; drives the boot-up sequence. */
  boot: 0,
  reducedMotion: false,
};

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function smoothstep(edge0: number, edge1: number, value: number) {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Parts fly apart in the middle of the section and return for the final call to action. */
export function explodeTarget(progress: number) {
  return smoothstep(0.16, 0.42, progress) * (1 - smoothstep(0.72, 0.9, progress));
}

/** 0 → 1 power for a component that switches on `delay` seconds into the boot. */
export function powerAt(delay: number) {
  if (stage.reducedMotion) return 1;
  const t = clamp01((stage.boot - delay) / 0.9);
  return 1 - Math.pow(1 - t, 3);
}

/**
 * DOM label elements by part name. The hero renders them as plain HTML over
 * the canvas; each part projects its anchor point and moves its label every
 * frame. Cheaper than a React root per label and safe under Strict Mode.
 */
export const partTags = new Map<string, HTMLElement>();
