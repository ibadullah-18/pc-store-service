import Link from "next/link";
import { AssembleOnView } from "./assemble-on-view";

const slots = [
  { id: "case", label: "Kasa" },
  { id: "board", label: "Ana plata" },
  { id: "cpu", label: "CPU" },
  { id: "ram", label: "RAM" },
  { id: "ssd", label: "Yaddaş" },
  { id: "gpu", label: "Videokart" },
  { id: "psu", label: "PSU" },
  { id: "cooler", label: "Soyuducu" },
];

/**
 * The home page's one signature moment: an open case that assembles itself
 * once, previewing the builder at /pc-yig.
 */
export function BuildTeaser() {
  return (
    <section className="build-teaser" aria-labelledby="build-title">
      <div className="build-teaser__copy">
        <h2 id="build-title" className="build-teaser__title">Kompüterini özün yığ</h2>
        <p>
          Hissələri bir-bir seç, kasanın içində yerinə oturduğunu gör. Sayt prosessor soketini, RAM standartını,
          videokartın kasaya sığmasını və qida blokunun gücünü hər seçimdə yoxlayır.
        </p>
        <ol className="build-teaser__steps" aria-label="Yığım ardıcıllığı">
          {slots.map((slot) => <li key={slot.id}>{slot.label}</li>)}
        </ol>
        <Link href="/pc-yig" className="button button--signal">Yığmağa başla</Link>
      </div>
      <AssembleOnView className="build-teaser__art">
        <svg viewBox="0 0 360 400" role="img" aria-label="İçində ana plata, prosessor, yaddaş, videokart və qida bloku olan açıq kompüter kasası">
          <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
            <g className="part part--case">
              <rect x="20" y="14" width="320" height="372" rx="10" />
              <rect x="34" y="28" width="292" height="344" rx="6" strokeOpacity=".45" />
              <circle cx="306" cy="48" r="5" fill="var(--signal)" stroke="none" />
            </g>
            <g className="part part--board">
              <rect x="58" y="48" width="200" height="236" rx="4" fill="rgb(255 255 255 / .04)" />
              <path d="M74 236h168M74 256h168" strokeOpacity=".6" />
            </g>
            <g className="part part--cpu">
              <rect x="104" y="80" width="64" height="64" rx="3" />
              <rect x="120" y="96" width="32" height="32" rx="2" fill="var(--signal)" stroke="var(--signal)" />
            </g>
            <g className="part part--ram">
              <rect x="196" y="70" width="10" height="96" rx="2" fill="rgb(255 255 255 / .08)" />
              <rect x="214" y="70" width="10" height="96" rx="2" fill="rgb(255 255 255 / .08)" />
            </g>
            <g className="part part--ssd">
              <rect x="86" y="176" width="70" height="16" rx="2" fill="rgb(255 255 255 / .08)" />
            </g>
            <g className="part part--gpu">
              <rect x="64" y="208" width="232" height="44" rx="4" fill="#1a3156" />
              <circle cx="128" cy="230" r="15" /><circle cx="226" cy="230" r="15" />
            </g>
            <g className="part part--psu">
              <rect x="44" y="310" width="140" height="56" rx="4" fill="rgb(255 255 255 / .06)" />
              <circle cx="96" cy="338" r="18" />
            </g>
            <g className="part part--cooler">
              <rect x="96" y="72" width="80" height="80" rx="40" strokeDasharray="5 5" />
            </g>
          </g>
        </svg>
      </AssembleOnView>
    </section>
  );
}
