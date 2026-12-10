"use client";

import { useEffect, useRef, useState } from "react";
import type { PcBenchmark } from "@/lib/api/types";
import { formatBakuDate } from "@/lib/format";
import { estimate, games, resolutions, tierFor, type Game, type Resolution } from "@/lib/pc-builder/performance";
import type { Selection } from "@/lib/pc-builder/steps";

const limiterText = { gpu: "Videokart məhdudlaşdırır", cpu: "Prosessor məhdudlaşdırır", engine: "Oyunun öz kadr limiti" } as const;
const SCALE_MAX = 300;

export function FpsPanel({ selection, chosen, onToggle, resolution, onResolution, benchmarks, complete }: {
  selection: Selection;
  chosen: string[];
  onToggle: (id: string) => void;
  resolution: Resolution;
  onResolution: (value: Resolution) => void;
  benchmarks: PcBenchmark[];
  complete: boolean;
}) {
  const picked = games.filter((game) => chosen.includes(game.id));

  return (
    <section className="fps" aria-labelledby="fps-title">
      <div className="fps__head">
        <div>
          <h2 id="fps-title" className="fps__title">Oyunlarda neçə kadr?</h2>
          <p className="fps__lede">Oyunları seç. Hissələri dəyişdikcə təxmini FPS dərhal yenilənir.</p>
        </div>
        <div className="segmented" role="radiogroup" aria-label="Çözünürlük">
          {resolutions.map((value) => (
            <button key={value} type="button" role="radio" aria-checked={value === resolution} onClick={() => onResolution(value)}>
              {value}
            </button>
          ))}
        </div>
      </div>

      <ul className="game-picker" aria-label="Oyunlar">
        {games.map((game) => (
          <li key={game.id}>
            <button type="button" className="game-chip" aria-pressed={chosen.includes(game.id)} onClick={() => onToggle(game.id)}>
              <Cover game={game} small />
              <span>{game.name}</span>
            </button>
          </li>
        ))}
      </ul>

      {picked.length === 0
        ? <p className="fps__empty">Ən azı bir oyun seç.</p>
        : (
          <ul className="fps__list">
            {picked.map((game) => <GameRow key={game.id} game={game} selection={selection} resolution={resolution} />)}
          </ul>
        )}

      <p className="fps__disclaimer">
        Təxmini dəyərlər, yüksək qrafik ayarında, kadr artırma texnologiyaları olmadan. Hesablama videokart və prosessorun
        ümumi test nəticələrinə əsaslanır, bu yığımda ölçülməyib. Real nəticə oyunun versiyasından, drayverdən və səhnədən asılıdır.
      </p>

      <div className="measured">
        <h3 className="measured__title">Ölçülmüş nəticələr</h3>
        {benchmarks.length > 0
          ? (
            <ul className="measured__list">
              {benchmarks.map((item) => (
                <li key={item.id}>
                  <span className="measured__game">{item.title}</span>
                  <span className="measured__meta">{item.resolution} · {item.preset}</span>
                  <span className="measured__fps counter-type">{item.averageFps} FPS</span>
                  <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-link">Mənbə, {formatBakuDate(item.recordedUtc)}</a>
                </li>
              ))}
            </ul>
          )
          : <p className="measured__empty">{complete ? "Bu yığım üçün ölçülmüş nəticə hələ yoxdur." : "Səkkiz hissə seçiləndə mağazanın bu yığımda ölçdüyü nəticələr burada görünəcək."}</p>}
      </div>
    </section>
  );
}

function GameRow({ game, selection, resolution }: { game: Game; selection: Selection; resolution: Resolution }) {
  const result = estimate(game, selection, resolution);
  return (
    <li className="game-row" data-status={result.status}>
      <Cover game={game} />
      <div className="game-row__info">
        <span className="game-row__name">{game.name}</span>
        <span className="game-row__genre">{game.genre}{game.cap ? ` · limit ${game.cap} FPS` : ""}</span>
      </div>
      {result.status === "ok"
        ? (
          <>
            <div className="game-row__meter" aria-hidden="true">
              <span className={`game-row__fill tone-${tierFor(result.fps).tone}`} style={{ width: `${Math.min(100, (result.fps / SCALE_MAX) * 100)}%` }} />
              {[60, 144].map((mark) => <span key={mark} className="game-row__mark" style={{ left: `${(mark / SCALE_MAX) * 100}%` }}>{mark}</span>)}
            </div>
            <div className="game-row__result">
              <span className="game-row__fps counter-type"><Count value={result.fps} /></span>
              <span className="game-row__unit">FPS</span>
              <span className={`game-row__tier tone-${tierFor(result.fps).tone}`}>{tierFor(result.fps).label}</span>
              <span className="game-row__limiter">{limiterText[result.limiter]}</span>
            </div>
          </>
        )
        : (
          <p className="game-row__wait">
            {result.status === "missing"
              ? `Təxmin üçün ${result.needs.map((need) => (need === "gpu" ? "videokart" : "prosessor")).join(" və ")} seç.`
              : `Bu ${result.part === "gpu" ? "videokart" : "prosessor"} üçün təxmin cədvəlimizdə məlumat yoxdur.`}
          </p>
        )}
    </li>
  );
}

/** Generated cover: the game's short mark on two tints. No publisher artwork. */
function Cover({ game, small = false }: { game: Game; small?: boolean }) {
  return (
    <span className={small ? "cover cover--small" : "cover"} aria-hidden="true"
      style={{ background: `linear-gradient(140deg, ${game.tint[0]} 0%, ${game.tint[1]} 85%)` }}>
      {game.code}
    </span>
  );
}

/** Counts from the previous value to the new one, like an overlay ticking over. */
function Count({ value }: { value: number }) {
  const node = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);

  useEffect(() => {
    const element = node.current;
    if (!element) return;
    const from = shown.current;
    if (from === value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      shown.current = value;
      element.textContent = String(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 600);
      const eased = 1 - Math.pow(1 - t, 3);
      shown.current = Math.round(from + (value - from) * eased);
      element.textContent = String(shown.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  // React renders the first value only; later values are written by the animation above.
  const [initial] = useState(value);
  return <span ref={node}>{initial}</span>;
}
