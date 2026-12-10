import type { PcPartKind } from "@/lib/api/types";
import type { Selection } from "@/lib/pc-builder/steps";

/*
 * Scene units are decimetres (1 = 100 mm), so real dimensions map directly:
 * an ATX board is 2.44 × 3.05, a 267 mm card is 2.67 long.
 * Case axes: x front (−) → rear (+), y up, z motherboard tray (−) → side glass (+).
 */

export type CaseVariant = "mid" | "compact" | "dual";
export type Vec3 = [number, number, number];

export type Layout = {
  variant: CaseVariant;
  depth: number;
  height: number;
  width: number;
  trayZ: number;
  board: { width: number; height: number; atx: boolean; rearX: number; topY: number; z: number };
  /** Board-local (u from rear edge, v from top edge, dz off the surface) → case coordinates. */
  onBoard: (u: number, v: number, dz?: number) => Vec3;
  socket: Vec3;
  pcieY: number;
  gpu: { rearX: number; length: number; fans: number; tooLong: boolean };
  psu: Vec3;
  shroudTop: number;
};

export function caseVariant(name: string | undefined, formFactors: string[] | null | undefined): CaseVariant {
  if (name && /o11|dynamic|dual/i.test(name)) return "dual";
  if (formFactors && !formFactors.includes("ATX")) return "compact";
  return "mid";
}

export function computeLayout(selection: Selection): Layout {
  const chassis = selection.case?.specification;
  const variant = caseVariant(selection.case?.name, chassis?.supportedFormFactors);
  const [depth, height, width] = variant === "compact" ? [3.9, 3.95, 2.3] : variant === "dual" ? [4.65, 4.6, 2.85] : [4.4, 4.7, 2.3];
  const trayZ = -width / 2 + 0.25;
  const atx = (selection.motherboard?.specification?.formFactor ?? "ATX") !== "MATX";
  const board = {
    width: 2.44, height: atx ? 3.05 : 2.44, atx,
    rearX: depth / 2 - 0.32, topY: height / 2 - 0.28, z: trayZ + 0.07,
  };
  const onBoard = (u: number, v: number, dz = 0): Vec3 => [board.rearX - u, board.topY - v, board.z + dz];

  const gpuSpec = selection.gpu?.specification;
  const length = (gpuSpec?.lengthMm ?? 267) / 100;
  const fans = length < 2.3 || /\b2x\b|dual|ventus 2/i.test(selection.gpu?.name ?? "") && length < 2.75 ? 2 : 3;
  const tooLong = !!(gpuSpec?.lengthMm && chassis?.maxGpuLengthMm && gpuSpec.lengthMm > chassis.maxGpuLengthMm);

  return {
    variant, depth, height, width, trayZ, board, onBoard,
    socket: onBoard(1.0, 0.95),
    pcieY: board.topY - 1.62,
    gpu: { rearX: board.rearX + 0.22, length, fans, tooLong },
    psu: [depth / 2 - 0.92, -height / 2 + 0.5, trayZ + 0.95],
    shroudTop: -height / 2 + 0.98,
  };
}

/** Where each part flies in from, relative to its seat, matching real assembly. */
export const entryOffsets: Record<PcPartKind, Vec3> = {
  case: [0, -0.6, 0],
  motherboard: [0, 0.4, 3.2],
  cpu: [0, 0, 2.2],
  cooler: [0, 0, 3],
  memory: [0, 0, 2],
  storage: [-1.2, 0, 0.6],
  gpu: [0, 0, 3.4],
  psu: [3.2, 0, 0],
};

/** Offsets for the "Hissələrə bax" exploded view. */
export const explodeOffsets: Record<PcPartKind, Vec3> = {
  case: [0, 0, 0],
  motherboard: [0, 0, 0.6],
  cpu: [0, 0.2, 2.1],
  cooler: [0, 0.4, 3.6],
  memory: [-0.6, 0.2, 2.4],
  storage: [-0.4, -0.3, 1.9],
  gpu: [-0.3, -0.7, 3.2],
  psu: [0.4, -0.7, 2.6],
};

/** Camera target per step, so choosing a part brings its seat into view. */
export function focusFor(kind: PcPartKind | null, layout: Layout): { target: Vec3; distance: number } {
  switch (kind) {
    case "cpu":
    case "cooler": return { target: layout.socket, distance: 5.2 };
    case "memory": return { target: layout.onBoard(1.67, 0.86), distance: 5.4 };
    case "storage": return { target: layout.onBoard(1.0, 1.95), distance: 5 };
    case "gpu": return { target: [layout.gpu.rearX - layout.gpu.length / 2, layout.pcieY - 0.2, layout.board.z + 0.6], distance: 6.6 };
    case "psu": return { target: [layout.psu[0], layout.psu[1], layout.psu[2]], distance: 6 };
    case "motherboard": return { target: layout.onBoard(1.22, layout.board.height / 2), distance: 7.4 };
    default: return { target: [0, 0, 0], distance: 10.5 };
  }
}
