"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch, ApiRequestError, describeError } from "@/lib/api/client";
import type { PcCheck, PcPart, PcPartKind } from "@/lib/api/types";
import { formatPrice } from "@/lib/format";
import { defaultGames, type Resolution } from "@/lib/pc-builder/performance";
import { conflictFor, steps, type Selection } from "@/lib/pc-builder/steps";
import { BuilderStage } from "./builder-stage";
import { FpsPanel } from "./fps-panel";
import { OrderDialog, type OrderDialogHandle } from "./order-dialog";
import { StepList, type StepState } from "./step-list";
import { Summary, type CheckState } from "./summary";

const DRAFT_KEY = "fps-store:pc-draft";
const GAMES_KEY = "fps-store:pc-games";
type Ids = Partial<Record<PcPartKind, string>>;

export function PcBuilder({ parts }: { parts: PcPart[] }) {
  const byId = useMemo(() => new Map(parts.map((part) => [part.id, part])), [parts]);
  const bySku = useMemo(() => new Map(parts.map((part) => [part.sku, part])), [parts]);
  const byKind = useMemo(() => {
    const map = new Map<PcPartKind, PcPart[]>();
    for (const part of parts) {
      const kind = part.specification?.kind;
      if (!kind) continue;
      map.set(kind, [...(map.get(kind) ?? []), part]);
    }
    for (const list of map.values()) list.sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0) || a.priceMinor - b.priceMinor);
    return map;
  }, [parts]);

  const [ids, setIds] = useState<Ids>({});
  const [active, setActive] = useState<PcPartKind>("case");
  const [focus, setFocus] = useState<PcPartKind | null>(null);
  const [exploded, setExploded] = useState(false);
  const [check, setCheck] = useState<CheckState>({ status: "idle" });
  const [chosenGames, setChosenGames] = useState<string[]>(defaultGames);
  const [resolution, setResolution] = useState<Resolution>("1080p");
  const [restored, setRestored] = useState(false);
  const sequence = useRef(0);
  const advance = useRef(0);
  const order = useRef<OrderDialogHandle>(null);

  const selection = useMemo<Selection>(() => {
    const result: Selection = {};
    for (const [kind, id] of Object.entries(ids) as [PcPartKind, string][]) {
      const part = byId.get(id);
      if (part) result[kind] = part;
    }
    return result;
  }, [ids, byId]);

  // Restore the local draft and game choice after hydration; the server re-checks everything.
  useEffect(() => {
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{}") as Ids;
      const valid = Object.fromEntries(Object.entries(draft).filter(([kind, id]) => byId.get(id)?.specification?.kind === kind));
      const savedGames = JSON.parse(localStorage.getItem(GAMES_KEY) ?? "null") as { games: string[]; resolution: Resolution } | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIds(valid);
      if (savedGames?.games) setChosenGames(savedGames.games);
      if (savedGames?.resolution) setResolution(savedGames.resolution);
      const firstEmpty = steps.find((step) => !valid[step.kind]);
      setActive(firstEmpty?.kind ?? "psu");
    } catch { /* a broken draft is ignored */ }
    setRestored(true);
  }, [byId]);

  useEffect(() => {
    if (restored) localStorage.setItem(DRAFT_KEY, JSON.stringify(ids));
  }, [ids, restored]);

  useEffect(() => {
    if (restored) localStorage.setItem(GAMES_KEY, JSON.stringify({ games: chosenGames, resolution }));
  }, [chosenGames, resolution, restored]);

  const runCheck = useCallback(async (selected: Ids) => {
    const productIds = Object.values(selected).filter(Boolean) as string[];
    const ticket = ++sequence.current;
    if (productIds.length === 0) {
      setCheck({ status: "idle" });
      return;
    }
    setCheck((previous) => ({ status: "loading", previous: previous.status === "ready" ? previous.data : previous.status === "loading" ? previous.previous : null }));
    try {
      const data = await apiFetch<PcCheck>("/api/pc-builds/check", { method: "POST", body: JSON.stringify({ productIds }) });
      if (ticket === sequence.current) setCheck({ status: "ready", data });
    } catch (error) {
      if (ticket !== sequence.current) return;
      const missing = error instanceof ApiRequestError && error.detail.status === 404;
      setCheck({ status: "error", message: missing ? "Seçilmiş hissələrdən biri artıq satışda deyil. Səhifəni yeniləyin." : describeError(error) });
    }
  }, []);

  // Each change is checked by the server; only the latest answer is applied.
  useEffect(() => {
    if (!restored) return;
    const timer = window.setTimeout(() => void runCheck(ids), 220);
    return () => window.clearTimeout(timer);
  }, [ids, restored, runCheck]);

  useEffect(() => () => window.clearTimeout(advance.current), []);

  const pick = (part: PcPart) => {
    const kind = part.specification?.kind;
    if (!kind) return;
    setIds((current) => ({ ...current, [kind]: part.id }));
    setFocus(kind);
    setExploded(false);
    // Move on to the next empty step once the part has seated.
    window.clearTimeout(advance.current);
    advance.current = window.setTimeout(() => {
      const next = steps.find((step) => step.kind !== kind && !ids[step.kind]);
      if (next) {
        setActive(next.kind);
        setFocus(next.kind);
      }
    }, 1100);
  };

  const activate = (kind: PcPartKind) => {
    window.clearTimeout(advance.current);
    setActive(kind);
    setFocus(kind);
  };

  const remove = (kind: PcPartKind) => {
    setIds((current) => {
      const next = { ...current };
      delete next[kind];
      return next;
    });
    activate(kind);
  };

  const reset = () => {
    setIds({});
    activate("case");
  };

  const data = check.status === "ready" ? check.data : null;
  const powered = !!data?.canOrder;
  const complete = steps.every((step) => selection[step.kind]);
  const total = data?.totalMinor ?? steps.reduce((sum, step) => sum + (selection[step.kind]?.priceMinor ?? 0), 0);

  const stepStates = useMemo(() => {
    const states = {} as Record<PcPartKind, StepState>;
    for (const step of steps) {
      const part = selection[step.kind];
      states[step.kind] = !part ? "empty"
        : part.stock <= 0 || conflictFor(part, { ...selection, [step.kind]: undefined }) ? "problem" : "ok";
    }
    return states;
  }, [selection]);

  return (
    <div className="builder">
      <header className="builder__head shell">
        <div>
          <h1 className="builder__title">Öz kompüterini yığ.</h1>
          <p className="builder__lede">Səkkiz hissəni seç. Hər seçim kasada yerinə oturur, uyğunluq dərhal yoxlanılır.</p>
        </div>
      </header>

      <div className="builder__grid shell">
        <aside className="builder__steps" aria-label="Yığım addımları">
          <StepList partsByKind={byKind} selection={selection} active={active} stepStates={stepStates} onActivate={activate} onPick={pick} />
        </aside>
        <div className="builder__stage">
          <BuilderStage selection={selection} focus={focus} exploded={exploded} powered={powered} onExplode={setExploded} />
        </div>
        <aside className="builder__summary" aria-label="Yığımın xülasəsi">
          <Summary selection={selection} check={check} partsBySku={bySku} onEdit={activate} onRemove={remove}
            onOrder={() => order.current?.open()} onReset={reset} />
        </aside>
      </div>

      <div className="shell">
        <FpsPanel selection={selection} chosen={chosenGames} resolution={resolution} onResolution={setResolution}
          onToggle={(id) => setChosenGames((list) => (list.includes(id) ? list.filter((game) => game !== id) : [...list, id]))}
          benchmarks={data?.benchmarks ?? []} complete={complete} />
      </div>

      <div className="builder__bar" aria-hidden={powered ? undefined : true}>
        <span className="builder__bar-total price">{formatPrice(total)}</span>
        <button type="button" className="button button--signal" disabled={!powered} tabIndex={powered ? 0 : -1}
          onClick={() => order.current?.open()}>
          Sifariş et
        </button>
      </div>

      <OrderDialog ref={order} selection={selection} totalMinor={total}
        onOrdered={() => setIds({})} onConflict={() => void runCheck(ids)} />
    </div>
  );
}
