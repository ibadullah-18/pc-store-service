"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import type { SceneQuality } from "../three/pc-scene";
import { clamp01, partTags, stage } from "../three/stage-store";

const PcScene = dynamic(() => import("../three/pc-scene"), { ssr: false, loading: () => null });

const parts = ["Kasa", "Ana plata", "Prosessor", "RAM", "SSD", "Videokart", "Qida bloku", "Soyuducu"];

/**
 * Pinned hero. Scrolling through it drives the 3D build: assembled →
 * exploded into parts → assembled again with the builder call to action.
 */
export function HeroStage() {
  const section = useRef<HTMLElement>(null);
  const fps = useRef<HTMLSpanElement>(null);
  const frameMs = useRef<HTMLSpanElement>(null);
  const [scene, setScene] = useState<{ quality: SceneQuality; compact: boolean } | null>(null);
  const [running, setRunning] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    stage.reducedMotion = reduced.matches;
    stage.boot = 0;

    const canRender = (() => {
      try {
        return !!document.createElement("canvas").getContext("webgl2");
      } catch {
        return false;
      }
    })();
    // The scene is client-only; frame it for phones or desktop and follow resizes.
    const narrow = window.matchMedia("(max-width: 899px)");
    const pickScene = () => setScene({ quality: narrow.matches ? "low" : "high", compact: narrow.matches });
    // WebGL support and viewport are only known in the browser, after mount.
    if (canRender) {
      pickScene();
      narrow.addEventListener("change", pickScene);
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFailed(true);
    }

    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = element.getBoundingClientRect();
      const travel = rect.height - window.innerHeight;
      stage.progress = travel > 0 ? clamp01(-rect.top / travel) : 0;
      const phase = stage.progress < 0.17 ? "intro" : stage.progress < 0.7 ? "parts" : "build";
      if (element.dataset.phase !== phase) element.dataset.phase = phase;
      element.style.setProperty("--stage-progress", stage.progress.toFixed(4));
    };
    const onScroll = () => { frame ||= requestAnimationFrame(update); };
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      stage.pointerX = (event.clientX / window.innerWidth) * 2 - 1;
      stage.pointerY = (event.clientY / window.innerHeight) * 2 - 1;
    };
    const visibility = new IntersectionObserver(([entry]) => setRunning(entry.isIntersecting), { rootMargin: "100px" });

    update();
    visibility.observe(element);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("pointermove", onPointer, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      visibility.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("pointermove", onPointer);
      narrow.removeEventListener("change", pickScene);
    };
  }, []);

  const report = (value: number, ms: number) => {
    if (fps.current) fps.current.textContent = String(value);
    if (frameMs.current) frameMs.current.textContent = ms.toFixed(1);
  };

  return (
    <section ref={section} className="stage" data-phase="intro" aria-labelledby="stage-title">
      <div className="stage__sticky">
        <div className="stage__canvas" role="img" aria-label="Şüşə panelli oyun kompüterinin 3D modeli. Səhifəni sürüşdürdükcə hissələrinə ayrılır.">
          {scene && !failed && (
            <SceneBoundary onError={() => setFailed(true)}>
              <PcScene quality={scene.quality} compact={scene.compact} running={running} onFrameStats={report} />
            </SceneBoundary>
          )}
          {failed && <div className="stage__fallback" />}
        </div>
        <div className="stage__shade" aria-hidden="true" />
        {scene && !failed && (
          <div className="stage__tags" aria-hidden="true">
            {parts.map((part) => (
              <span
                key={part}
                className="part-tag"
                ref={(node) => {
                  if (!node) return;
                  partTags.set(part, node);
                  return () => { partTags.delete(part); };
                }}
              >
                {part}
              </span>
            ))}
          </div>
        )}

        {!failed && (
          <div className="osd" aria-hidden="true">
            <p className="osd__row"><span className="osd__key">FPS</span><span ref={fps} className="osd__value counter-type">--</span></p>
            <p className="osd__row osd__row--small"><span className="osd__key">kadr</span><span ref={frameMs} className="counter-type">--</span>&nbsp;ms</p>
            <p className="osd__note">Bu səhnənin brauzerinizdəki real kadr sayı</p>
          </div>
        )}

        <div className="shell stage__copy">
          <div className="stage-copy stage-copy--intro">
            <h1 id="stage-title" className="stage-copy__title">Kadrlar burada başlayır.</h1>
            <p className="stage-copy__text">
              Oyun kompüterləri, ehtiyat hissələri və aksesuarlar. Uyğunluğu yoxlanmış yığım, öz servisimiz,
              ödəniş təhvildə nağd.
            </p>
            <div className="stage-copy__actions">
              <Link href="/mehsullar" className="button button--signal">Məhsullara bax</Link>
              <Link href="/pc-yig" className="button button--glass">PC yığ</Link>
            </div>
          </div>

          <div className="stage-copy stage-copy--parts">
            <h2 className="stage-copy__title stage-copy__title--sm">Səkkiz hissə. Bir yığım.</h2>
            <p className="stage-copy__text">
              Prosessordan qida blokuna qədər hər hissəni özün seçirsən. Soket, RAM standartı, videokartın
              uzunluğu və güc ehtiyatı hər seçimdə yoxlanılır.
            </p>
            <ol className="stage-copy__parts">
              {parts.map((part) => <li key={part}>{part}</li>)}
            </ol>
          </div>

          <div className="stage-copy stage-copy--build">
            <h2 className="stage-copy__title stage-copy__title--sm">Öz kompüterini yığ.</h2>
            <p className="stage-copy__text">Hissələri seç, uyğunluğu gör, yığımı bir sifarişlə təhvil al.</p>
            <div className="stage-copy__actions">
              <Link href="/pc-yig" className="button button--signal">Yığmağa başla</Link>
              <Link href="/mehsullar?kateqoriya=computer" className="button button--glass">Hazır kompüterlər</Link>
            </div>
          </div>
        </div>

        <div className="stage__progress" aria-hidden="true"><span /></div>
        <p className="stage__hint" aria-hidden="true">Sürüşdür — kompüter açılır</p>
      </div>
    </section>
  );
}

/** Falls back to the static backdrop if WebGL fails mid-session. */
class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}
