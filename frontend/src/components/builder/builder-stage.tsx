"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import type { PcPartKind } from "@/lib/api/types";
import { stepLabel, type Selection } from "@/lib/pc-builder/steps";

const BuilderScene = dynamic(() => import("../three/builder/builder-scene"), { ssr: false, loading: () => null });

type Env = { quality: "high" | "low"; compact: boolean; reducedMotion: boolean };

/** The open case. Client-only WebGL with a plain fallback when it is unavailable. */
export function BuilderStage({ selection, focus, exploded, powered, onExplode }: {
  selection: Selection; focus: PcPartKind | null; exploded: boolean; powered: boolean; onExplode: (value: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [env, setEnv] = useState<Env | null>(null);
  const [failed, setFailed] = useState(false);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 899px)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const canRender = (() => {
      try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
    })();
    const update = () => setEnv({ quality: narrow.matches ? "low" : "high", compact: narrow.matches, reducedMotion: reduced.matches });
    // WebGL support, viewport and motion preference are only known in the browser.
    if (canRender) {
       
      update();
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFailed(true);
    }
    narrow.addEventListener("change", update);
    reduced.addEventListener("change", update);
    const visibility = new IntersectionObserver(([entry]) => setRunning(entry.isIntersecting));
    if (box.current) visibility.observe(box.current);
    return () => {
      narrow.removeEventListener("change", update);
      reduced.removeEventListener("change", update);
      visibility.disconnect();
    };
  }, []);

  const count = Object.values(selection).filter(Boolean).length;

  return (
    <div ref={box} className="stage3d" data-powered={powered}>
      <div className="stage3d__canvas" role="img"
        aria-label={count ? `Yığılan kompüterin 3D görünüşü, ${count} hissə quraşdırılıb.` : "Boş kompüter kasasının 3D görünüşü."}>
        {env && !failed && (
          <Boundary onError={() => setFailed(true)}>
            <BuilderScene selection={selection} focus={focus} exploded={exploded} powered={powered} running={running} {...env} />
          </Boundary>
        )}
        {failed && <p className="stage3d__fallback">3D görünüş bu brauzerdə açılmadı. Hissə seçimi və uyğunluq yoxlaması tam işləyir.</p>}
      </div>
      <div className="stage3d__top">
        <span className="stage3d__badge">{focus ? `Montaj: ${stepLabel(focus)}` : "Yığım"}</span>
        {powered && <span className="stage3d__power">Yığım işə düşdü</span>}
      </div>
      <div className="stage3d__bottom">
        <button type="button" className="stage3d__toggle" aria-pressed={exploded} onClick={() => onExplode(!exploded)}>
          {exploded ? "Yığılmış görünüş" : "Hissələrə bax"}
        </button>
        <span className="stage3d__hint">Fırlatmaq üçün sürüşdür</span>
      </div>
    </div>
  );
}

class Boundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}
