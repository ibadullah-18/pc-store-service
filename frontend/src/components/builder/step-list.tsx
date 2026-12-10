"use client";

import type { PcPart, PcPartKind } from "@/lib/api/types";
import { formatPrice } from "@/lib/format";
import { conflictFor, noteFor, specChips, steps, type Selection } from "@/lib/pc-builder/steps";

export type StepState = "empty" | "ok" | "problem";

export function stockLabel(stock: number) {
  if (stock <= 0) return { text: "Stokda yoxdur", tone: "out" as const };
  if (stock <= 3) return { text: `Son ${stock} ədəd`, tone: "low" as const };
  return { text: "Stokda var", tone: "ok" as const };
}

export function StepList({ partsByKind, selection, active, stepStates, onActivate, onPick }: {
  partsByKind: Map<PcPartKind, PcPart[]>;
  selection: Selection;
  active: PcPartKind;
  stepStates: Record<PcPartKind, StepState>;
  onActivate: (kind: PcPartKind) => void;
  onPick: (part: PcPart) => void;
}) {
  return (
    <ol className="steps">
      {steps.map((step, index) => {
        const chosen = selection[step.kind];
        const open = step.kind === active;
        const options = partsByKind.get(step.kind) ?? [];
        const state = stepStates[step.kind];
        return (
          <li key={step.kind} className="step" data-open={open} data-state={state}>
            <button type="button" className="step__head" aria-expanded={open} aria-controls={`step-${step.kind}`}
              onClick={() => onActivate(step.kind)}>
              <span className="step__index counter-type" aria-hidden="true">{index + 1}</span>
              <span className="step__title">
                <span className="step__label">{step.label}</span>
                <span className="step__chosen">{chosen ? chosen.name : "Seçilməyib"}</span>
              </span>
              <span className="step__mark" aria-hidden="true" />
              <span className="visually-hidden">
                {state === "ok" ? "Uyğundur" : state === "problem" ? "Uyğunsuzluq var" : "Seçilməyib"}
              </span>
            </button>
            {open && (
              <div id={`step-${step.kind}`} className="step__body">
                <p className="step__hint">{step.hint}</p>
                {options.length === 0
                  ? <p className="step__empty">Bu kateqoriyada hələ hissə yoxdur.</p>
                  : (
                    <ul className="part-list" aria-label={`${step.label} seçimləri`}>
                      {options.map((part) => (
                        <li key={part.id}>
                          <PartCard part={part} selection={selection} selected={chosen?.id === part.id} onPick={onPick} />
                        </li>
                      ))}
                    </ul>
                  )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function PartCard({ part, selection, selected, onPick }: {
  part: PcPart; selection: Selection; selected: boolean; onPick: (part: PcPart) => void;
}) {
  const stock = stockLabel(part.stock);
  const others = { ...selection, [part.specification?.kind ?? "case"]: undefined };
  const conflict = conflictFor(part, others);
  const note = conflict ? null : noteFor(part, others);
  const soldOut = part.stock <= 0;

  return (
    <button type="button" className="part-card" aria-pressed={selected} disabled={soldOut}
      data-fit={conflict ? "conflict" : note ? "note" : "ok"} onClick={() => onPick(part)}>
      <span className="part-card__top">
        <span className="part-card__name">{part.name}</span>
        <span className="part-card__price price">{formatPrice(part.priceMinor)}</span>
      </span>
      <span className="part-card__chips">
        {specChips(part).map((chip) => <span key={chip} className="spec">{chip}</span>)}
      </span>
      <span className="part-card__foot">
        <span className={`stock stock--${stock.tone}`}>{stock.text}</span>
        <span className="part-card__fit">{conflict ?? note ?? "Uyğundur"}</span>
      </span>
    </button>
  );
}
