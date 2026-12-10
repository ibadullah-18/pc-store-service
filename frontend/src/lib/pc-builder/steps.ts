import type { PcIssue, PcPart, PcPartKind } from "@/lib/api/types";

/** Steps in assembly order: the same order a technician fits the parts. */
export const steps: { kind: PcPartKind; label: string; hint: string }[] = [
  { kind: "case", label: "Kasa", hint: "Ana plata ölçüsünü və videokartın maksimal uzunluğunu kasa müəyyən edir." },
  { kind: "motherboard", label: "Ana plata", hint: "Soket prosessoru, RAM standartı isə yaddaşı müəyyən edir." },
  { kind: "cpu", label: "Prosessor", hint: "Soketi ana plata ilə eyni olmalıdır." },
  { kind: "cooler", label: "Soyuducu", hint: "Montaj dəsti prosessorun soketinə uyğun olmalıdır." },
  { kind: "memory", label: "RAM", hint: "Ana platanın dəstəklədiyi standart: DDR4 və ya DDR5." },
  { kind: "storage", label: "Yaddaş", hint: "NVMe SSD ana platanın M.2 yuvasına taxılır." },
  { kind: "gpu", label: "Videokart", hint: "Uzunluğu kasaya sığmalı, gücü qida blokuna yük verir." },
  { kind: "psu", label: "Qida bloku", hint: "Prosessor və videokartın gücünə 25% ehtiyat lazımdır." },
];

export const stepLabel = (kind: PcPartKind) => steps.find((step) => step.kind === kind)?.label ?? kind;

export type Selection = Partial<Record<PcPartKind, PcPart>>;

const formFactorLabel = (value: string) => ({ MATX: "mATX", ITX: "Mini-ITX", "E-ATX": "E-ATX", ATX: "ATX" })[value] ?? value;

/** The specifications a shopper needs to judge fit, as short chips. */
export function specChips(part: PcPart): string[] {
  const spec = part.specification;
  if (!spec) return [];
  switch (spec.kind) {
    case "cpu": return [spec.socket ?? "", spec.powerWatts ? `${spec.powerWatts} W` : ""].filter(Boolean);
    case "motherboard": return [spec.socket ?? "", spec.memoryStandard ?? "", formFactorLabel(spec.formFactor ?? "")].filter(Boolean);
    case "memory": return [spec.memoryStandard ?? "", capacityGb(part.name) ? `${capacityGb(part.name)} GB` : ""].filter(Boolean);
    case "gpu": return [spec.lengthMm ? `${spec.lengthMm} mm` : "", spec.powerWatts ? `${spec.powerWatts} W` : ""].filter(Boolean);
    case "psu": return spec.powerWatts ? [`${spec.powerWatts} W`] : [];
    case "case": return [
      spec.maxGpuLengthMm ? `GPU ≤ ${spec.maxGpuLengthMm} mm` : "",
      (spec.supportedFormFactors ?? []).map(formFactorLabel).join(" / "),
    ].filter(Boolean);
    case "cooler": return [spec.socket ?? "", isLiquidCooler(part.name) ? "Maye" : "Hava"].filter(Boolean);
    case "storage": return ["NVMe M.2"];
  }
}

export const capacityGb = (name: string) => Number(/(\d+)\s*GB/i.exec(name)?.[1] ?? 0) || null;
export const isLiquidCooler = (name: string) => /liquid|freezer|aio|kraken|\b(240|280|360)\b/i.test(name);

/** Power the backend requires: (CPU + GPU + 75 W) × 1.25. */
export function requiredWatts(selection: Selection) {
  const cpu = selection.cpu?.specification?.powerWatts;
  const gpu = selection.gpu?.specification?.powerWatts;
  if (!cpu || !gpu) return null;
  return Math.ceil((cpu + gpu + 75) * 1.25);
}

/**
 * Predicts, for a candidate part, the rule it would break against the parts
 * already chosen. Only a hint for the picker: the server check is the authority.
 */
export function conflictFor(part: PcPart, selection: Selection): string | null {
  const spec = part.specification;
  if (!spec) return "Texniki məlumatı daxil edilməyib";
  const board = selection.motherboard?.specification;
  const cpu = selection.cpu?.specification;
  const chassis = selection.case?.specification;
  const gpu = selection.gpu?.specification;
  switch (spec.kind) {
    case "case":
      if (board?.formFactor && !spec.supportedFormFactors?.includes(board.formFactor)) return `${formFactorLabel(board.formFactor)} ana plata sığmır`;
      if (gpu?.lengthMm && spec.maxGpuLengthMm && gpu.lengthMm > spec.maxGpuLengthMm) return `Videokart ${gpu.lengthMm} mm, kasa ${spec.maxGpuLengthMm} mm-ə qədər`;
      return null;
    case "motherboard":
      if (cpu?.socket && spec.socket !== cpu.socket) return `${cpu.socket} soketli prosessor seçilib`;
      if (selection.memory?.specification?.memoryStandard && spec.memoryStandard !== selection.memory.specification.memoryStandard)
        return `${selection.memory.specification.memoryStandard} RAM seçilib`;
      if (chassis && spec.formFactor && !chassis.supportedFormFactors?.includes(spec.formFactor)) return `${formFactorLabel(spec.formFactor)} seçilmiş kasaya sığmır`;
      return null;
    case "cpu":
      if (board?.socket && spec.socket !== board.socket) return `Ana plata ${board.socket} soketlidir`;
      if (selection.cooler?.specification?.socket && spec.socket !== selection.cooler.specification.socket) return `Soyuducu ${selection.cooler.specification.socket} üçündür`;
      return null;
    case "cooler":
      if (cpu?.socket && spec.socket !== cpu.socket) return `Prosessor ${cpu.socket} soketlidir`;
      if (!cpu?.socket && board?.socket && spec.socket !== board.socket) return `Ana plata ${board.socket} soketlidir`;
      return null;
    case "memory":
      if (board?.memoryStandard && spec.memoryStandard !== board.memoryStandard) return `Ana plata ${board.memoryStandard} dəstəkləyir`;
      return null;
    case "gpu":
      if (chassis?.maxGpuLengthMm && spec.lengthMm && spec.lengthMm > chassis.maxGpuLengthMm) return `Kasaya sığmır: ${spec.lengthMm} / ${chassis.maxGpuLengthMm} mm`;
      return null;
    case "psu": {
      const need = requiredWatts(selection);
      if (need && spec.powerWatts && spec.powerWatts < need) return `Ən azı ${need} W lazımdır`;
      return null;
    }
    case "storage":
      return null;
  }
}

/** A soft warning that does not block the pick, e.g. unverified CPU support. */
export function noteFor(part: PcPart, selection: Selection): string | null {
  const board = selection.motherboard;
  if (part.specification?.kind === "cpu" && board?.specification?.socket === part.specification.socket
    && !board.specification?.supportedCpuProductIds?.includes(part.id)) return "Bu ana platada dəstəyi təsdiqlənməyib";
  if (part.specification?.kind === "motherboard" && selection.cpu?.specification?.socket === part.specification.socket
    && !part.specification.supportedCpuProductIds?.includes(selection.cpu.id)) return "Seçilmiş CPU üçün dəstək təsdiqlənməyib";
  return null;
}

/** The server's compatibility issues, explained, with the step that fixes each. */
export function explainIssue(issue: PcIssue, partsBySku: Map<string, PcPart>): { text: string; step: PcPartKind | null } {
  const named = (issue.parts ?? []).map((sku) => partsBySku.get(sku)?.name ?? sku).join(", ");
  switch (issue.code) {
    case "missing-parts": return { text: `Seçilməyib: ${(issue.parts ?? []).map((kind) => stepLabel(kind as PcPartKind)).join(", ")}.`, step: (issue.parts?.[0] as PcPartKind) ?? null };
    case "out-of-stock": {
      const kind = partsBySku.get(issue.parts?.[0] ?? "")?.specification?.kind ?? null;
      return { text: `Stokda yoxdur: ${named}. Başqa model seçin.`, step: kind };
    }
    case "cpu-socket-mismatch": return { text: "Bu CPU seçilmiş ana platanın soketinə uyğun deyil.", step: "cpu" };
    case "cpu-support-unverified": return { text: "Bu CPU üçün ana plata dəstəyi təsdiqlənməyib. Başqa ana plata və ya prosessor seçin.", step: "motherboard" };
    case "memory-standard-mismatch": return { text: "RAM standartı ana plata ilə uyğun deyil (DDR4 və DDR5 bir-birinə taxılmır).", step: "memory" };
    case "motherboard-case-mismatch": return { text: "Ana plata seçilmiş kasaya sığmır.", step: "case" };
    case "gpu-too-long": return { text: "Bu videokart kasaya sığmır.", step: "gpu" };
    case "cooler-socket-mismatch": return { text: "Soyuducunun montaj dəsti prosessorun soketinə uyğun deyil.", step: "cooler" };
    case "insufficient-power-headroom": return { text: "Qida blokunun gücü azdır: prosessor və videokart üçün 25% ehtiyat lazımdır.", step: "psu" };
    case "missing-specification": return { text: `Texniki məlumatı tam deyil: ${named}. Başqa model seçin.`, step: partsBySku.get(issue.parts?.[0] ?? "")?.specification?.kind ?? null };
    case "duplicate-part-kind": return { text: "Eyni kateqoriyadan iki hissə seçilib.", step: (issue.parts?.[0] as PcPartKind) ?? null };
    default: return { text: "Yığımda uyğunsuzluq var.", step: null };
  }
}
