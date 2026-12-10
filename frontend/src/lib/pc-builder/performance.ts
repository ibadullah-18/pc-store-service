import { capacityGb, type Selection } from "./steps";

/*
 * Estimated frame rates. These are not measurements of this build: they scale
 * typical published averages for each game by relative GPU and CPU indices.
 * The interface always labels them as estimates and shows measured results
 * from the store separately when the backend has them.
 */

/** Relative raster performance, RTX 4060 = 100. Longer, more specific patterns first. */
const gpuTable: [RegExp, number][] = [
  [/rtx\s*5090/i, 380], [/rtx\s*5080/i, 262], [/rtx\s*5070\s*ti/i, 228], [/rtx\s*5070/i, 182],
  [/rtx\s*5060\s*ti/i, 136], [/rtx\s*5060/i, 116],
  [/rtx\s*4090/i, 322], [/rtx\s*4080\s*super/i, 246], [/rtx\s*4080/i, 240], [/rtx\s*4070\s*ti\s*super/i, 212],
  [/rtx\s*4070\s*ti/i, 196], [/rtx\s*4070\s*super/i, 176], [/rtx\s*4070/i, 154], [/rtx\s*4060\s*ti/i, 120],
  [/rtx\s*4060/i, 100], [/rtx\s*3080/i, 175], [/rtx\s*3070\s*ti/i, 135], [/rtx\s*3070/i, 124],
  [/rtx\s*3060\s*ti/i, 104], [/rtx\s*3060/i, 80], [/rtx\s*3050/i, 56], [/gtx\s*1660/i, 52],
  [/rx\s*9070\s*xt/i, 232], [/rx\s*9070/i, 206], [/rx\s*7900\s*xtx/i, 246], [/rx\s*7900\s*xt/i, 216],
  [/rx\s*7900\s*gre/i, 182], [/rx\s*7800\s*xt/i, 166], [/rx\s*7700\s*xt/i, 145], [/rx\s*7600\s*xt/i, 104],
  [/rx\s*7600/i, 98], [/rx\s*6750\s*xt/i, 126], [/rx\s*6700\s*xt/i, 120], [/rx\s*6650\s*xt/i, 95],
  [/rx\s*6600/i, 86], [/arc\s*b580/i, 108], [/arc\s*a770/i, 92], [/arc\s*a750/i, 84],
];

/** Relative gaming CPU performance, Ryzen 5 7600 = 100. */
const cpuTable: [RegExp, number][] = [
  [/9800x3d/i, 146], [/9950x3d/i, 142], [/7800x3d/i, 130], [/7950x3d/i, 128], [/5800x3d/i, 104], [/5700x3d/i, 100],
  [/9700x/i, 112], [/9600x/i, 110], [/7950x/i, 110], [/7900x/i, 108], [/7700x/i, 106], [/7600x/i, 103], [/ryzen\s*5\s*7600/i, 100],
  [/5600x/i, 80], [/ryzen\s*5\s*5600/i, 78],
  [/14900k/i, 121], [/14700k/i, 116], [/14600k/i, 108], [/14400f?/i, 90], [/13900k/i, 119], [/13700k/i, 113],
  [/13600k/i, 104], [/13400f?/i, 88], [/12900k/i, 104], [/12700k/i, 100], [/12600k/i, 95], [/12400f?/i, 85],
  [/ultra\s*9\s*285k/i, 114], [/ultra\s*7\s*265k/i, 110], [/ultra\s*5\s*245k/i, 104],
];

export type Resolution = "1080p" | "1440p" | "4K";
export const resolutions: Resolution[] = ["1080p", "1440p", "4K"];
const resolutionScale: Record<Resolution, number> = { "1080p": 1, "1440p": 0.72, "4K": 0.42 };

export type Game = {
  id: string;
  name: string;
  genre: string;
  /** Short mark for the generated cover. */
  code: string;
  /** Typical average at 1080p, high preset, with an RTX 4060 (index 100). */
  gpuBase: number;
  /** Frames a Ryzen 5 7600 (index 100) can prepare in this game. */
  cpuBase: number;
  /** Engine frame cap, if the game has one. */
  cap?: number;
  /** Two colours for the generated cover; no publisher art is used. */
  tint: [string, string];
};

export const games: Game[] = [
  { id: "cs2", code: "CS2", name: "Counter-Strike 2", genre: "Taktiki atıcı", gpuBase: 265, cpuBase: 330, tint: ["#f2a541", "#3a2a12"] },
  { id: "valorant", code: "VAL", name: "Valorant", genre: "Taktiki atıcı", gpuBase: 430, cpuBase: 520, tint: ["#ff4655", "#2b0f16"] },
  { id: "fortnite", code: "FN", name: "Fortnite", genre: "Battle royale", gpuBase: 112, cpuBase: 230, tint: ["#7b5cff", "#1a1240"] },
  { id: "warzone", code: "WZ", name: "Call of Duty: Warzone", genre: "Battle royale", gpuBase: 108, cpuBase: 190, tint: ["#9fbf5a", "#1d2410"] },
  { id: "apex", code: "APX", name: "Apex Legends", genre: "Battle royale", gpuBase: 160, cpuBase: 290, cap: 300, tint: ["#d9452b", "#2a0e09"] },
  { id: "pubg", code: "PUBG", name: "PUBG: Battlegrounds", genre: "Battle royale", gpuBase: 138, cpuBase: 220, tint: ["#e8b64c", "#2a210c"] },
  { id: "cyberpunk", code: "CP77", name: "Cyberpunk 2077", genre: "Açıq dünya RPG", gpuBase: 70, cpuBase: 150, tint: ["#fcee0a", "#26240a"] },
  { id: "rdr2", code: "RDR2", name: "Red Dead Redemption 2", genre: "Açıq dünya", gpuBase: 68, cpuBase: 140, tint: ["#c8312c", "#260a08"] },
  { id: "gta5", code: "GTA", name: "Grand Theft Auto V", genre: "Açıq dünya", gpuBase: 150, cpuBase: 175, cap: 188, tint: ["#5fb26b", "#0f2413"] },
  { id: "bg3", code: "BG3", name: "Baldur's Gate 3", genre: "RPG", gpuBase: 84, cpuBase: 125, tint: ["#c9a25c", "#241b0c"] },
  { id: "eldenring", code: "ER", name: "Elden Ring", genre: "Aksiyon RPG", gpuBase: 78, cpuBase: 140, cap: 60, tint: ["#d6c08a", "#221d10"] },
  { id: "fc25", code: "FC25", name: "EA Sports FC 25", genre: "Futbol", gpuBase: 165, cpuBase: 240, tint: ["#4fd1a5", "#0b2620"] },
];

export const defaultGames = ["cs2", "fortnite", "cyberpunk", "warzone"];

const lookup = (table: [RegExp, number][], name: string | undefined) =>
  name ? table.find(([pattern]) => pattern.test(name))?.[1] ?? null : null;

export type Limiter = "gpu" | "cpu" | "engine";
export type Estimate =
  | { status: "ok"; fps: number; limiter: Limiter }
  | { status: "missing"; needs: ("gpu" | "cpu")[] }
  | { status: "unknown"; part: "gpu" | "cpu" };

export function estimate(game: Game, selection: Selection, resolution: Resolution): Estimate {
  const needs: ("gpu" | "cpu")[] = [];
  if (!selection.gpu) needs.push("gpu");
  if (!selection.cpu) needs.push("cpu");
  if (needs.length) return { status: "missing", needs };

  const gpuIndex = lookup(gpuTable, selection.gpu?.name);
  if (gpuIndex === null) return { status: "unknown", part: "gpu" };
  const cpuIndex = lookup(cpuTable, selection.cpu?.name);
  if (cpuIndex === null) return { status: "unknown", part: "cpu" };

  // Faster GPUs keep more of their lead as the pixel count grows.
  const scale = resolutionScale[resolution] * (resolution === "1080p" ? 1 : 1 + (gpuIndex - 100) / 1400);
  const gpuFps = game.gpuBase * (gpuIndex / 100) * scale;
  // Too little or older memory mostly costs CPU-side frame time.
  const ram = selection.memory;
  const ramFactor = !ram ? 0.94 : (capacityGb(ram.name) ?? 16) < 16 ? 0.85 : ram.specification?.memoryStandard === "DDR4" ? 0.95 : 1;
  const cpuFps = game.cpuBase * (cpuIndex / 100) * ramFactor;

  let fps = Math.min(gpuFps, cpuFps);
  let limiter: Limiter = gpuFps <= cpuFps ? "gpu" : "cpu";
  if (game.cap && fps >= game.cap) {
    fps = game.cap;
    limiter = "engine";
  }
  return { status: "ok", fps: Math.max(1, Math.round(fps)), limiter };
}

export type Tier = { label: string; tone: "low" | "ok" | "smooth" | "pro" };
export function tierFor(fps: number): Tier {
  if (fps < 30) return { label: "Çətin oynanır", tone: "low" };
  if (fps < 60) return { label: "Oynanılır", tone: "ok" };
  if (fps < 144) return { label: "Hamar", tone: "smooth" };
  return { label: "Rəqabət səviyyəsi", tone: "pro" };
}
