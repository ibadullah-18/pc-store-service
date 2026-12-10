"use client";

import type { PcCheck, PcPart, PcPartKind } from "@/lib/api/types";
import { formatPrice } from "@/lib/format";
import { explainIssue, requiredWatts, steps, type Selection } from "@/lib/pc-builder/steps";

export type CheckState =
  | { status: "idle" }
  | { status: "loading"; previous: PcCheck | null }
  | { status: "ready"; data: PcCheck }
  | { status: "error"; message: string };

export function Summary({ selection, check, partsBySku, onEdit, onRemove, onOrder, onReset }: {
  selection: Selection;
  check: CheckState;
  partsBySku: Map<string, PcPart>;
  onEdit: (kind: PcPartKind) => void;
  onRemove: (kind: PcPartKind) => void;
  onOrder: () => void;
  onReset: () => void;
}) {
  const chosen = steps.filter((step) => selection[step.kind]);
  const localTotal = chosen.reduce((sum, step) => sum + (selection[step.kind]?.priceMinor ?? 0), 0);
  const data = check.status === "ready" ? check.data : check.status === "loading" ? check.previous : null;
  const issues = (data?.issues ?? []).filter((issue) => issue.code !== "missing-parts");
  const canOrder = check.status === "ready" && check.data.canOrder;
  const need = requiredWatts(selection);
  const have = selection.psu?.specification?.powerWatts ?? null;

  return (
    <div className="summary">
      <div className="summary__total">
        <span className="summary__label">Yekun qiymət</span>
        <span className="summary__price price" aria-live="polite">{formatPrice(data?.totalMinor ?? localTotal)}</span>
        <span className="summary__count">{chosen.length} / {steps.length} hissə</span>
        <span className="summary__progress" aria-hidden="true"><span style={{ width: `${(chosen.length / steps.length) * 100}%` }} /></span>
      </div>

      <ul className="summary__parts">
        {steps.map((step) => {
          const part = selection[step.kind];
          return (
            <li key={step.kind} className="summary__row" data-filled={!!part}>
              <button type="button" className="summary__edit" onClick={() => onEdit(step.kind)}>
                <span className="summary__kind">{step.label}</span>
                <span className="summary__name">{part?.name ?? "Seçilməyib"}</span>
              </button>
              {part && (
                <>
                  <span className="summary__row-price price">{formatPrice(part.priceMinor)}</span>
                  <button type="button" className="summary__remove" aria-label={`${step.label}: ${part.name} yığımdan çıxar`} onClick={() => onRemove(step.kind)}>×</button>
                </>
              )}
            </li>
          );
        })}
      </ul>

      {need !== null && (
        <div className="power">
          <div className="power__head">
            <span>Güc ehtiyacı</span>
            <span className="price">{have ? `${need} / ${have} W` : `${need} W lazımdır`}</span>
          </div>
          <span className="power__bar" data-short={have !== null && have < need} aria-hidden="true">
            <span style={{ width: `${Math.min(100, (need / Math.max(have ?? need, need)) * 100)}%` }} />
          </span>
          <p className="power__note">Prosessor + videokart + 75 W, üstəgəl 25% ehtiyat.</p>
        </div>
      )}

      <div className="checks" aria-live="polite">
        <h2 className="checks__title">Uyğunluq</h2>
        {check.status === "error" && <p className="checks__item checks__item--bad">{check.message}</p>}
        {chosen.length === 0 && <p className="checks__muted">Hissə seçdikcə soket, RAM standartı, ölçü və güc burada yoxlanılır.</p>}
        {issues.length > 0 && (
          <ul className="checks__list">
            {issues.map((issue, index) => {
              const { text, step } = explainIssue(issue, partsBySku);
              return (
                <li key={`${issue.code}-${index}`} className="checks__item checks__item--bad">
                  <span>{text}</span>
                  {step && <button type="button" className="text-link" onClick={() => onEdit(step)}>Dəyiş</button>}
                </li>
              );
            })}
          </ul>
        )}
        {chosen.length > 0 && issues.length === 0 && check.status !== "error" && (
          <p className="checks__item checks__item--good">
            {canOrder ? "Bütün hissələr bir-birinə uyğundur. Yığım hazırdır." : "Seçilmiş hissələr bir-birinə uyğundur."}
          </p>
        )}
      </div>

      <button type="button" className="button button--signal button--block summary__order" disabled={!canOrder} onClick={onOrder}>
        Bu yığımı sifariş et
      </button>
      {!canOrder && chosen.length < steps.length && (
        <p className="summary__hint">Sifariş üçün səkkiz hissənin hamısını seçin.</p>
      )}
      {chosen.length > 0 && (
        <button type="button" className="text-link summary__reset" onClick={onReset}>Yığımı təmizlə</button>
      )}
    </div>
  );
}
