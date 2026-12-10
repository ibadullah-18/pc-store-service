import type { ProductKind } from "@/lib/catalog";

/**
 * Neutral line drawings shown when a product has no photo. One drawing per
 * hardware kind so a card still tells the shopper what the item is.
 */
export function ProductVisual({ kind, className }: { kind: ProductKind; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 160 110" role="presentation" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
        {drawings[kind]}
      </g>
    </svg>
  );
}

const accent = { stroke: "var(--signal-ink)", fill: "var(--signal)" } as const;

const drawings: Record<ProductKind, React.ReactNode> = {
  desktop: (
    <>
      <rect x="54" y="12" width="52" height="88" rx="4" fill="var(--visual-fill)" />
      <line x1="54" y1="24" x2="106" y2="24" />
      <circle cx="80" cy="48" r="11" />
      <circle cx="80" cy="76" r="11" />
      <circle cx="80" cy="48" r="3" />
      <circle cx="80" cy="76" r="3" />
      <circle cx="98" cy="18" r="2.4" {...accent} />
    </>
  ),
  laptop: (
    <>
      <path d="M40 22h80a3 3 0 0 1 3 3v52H37V25a3 3 0 0 1 3-3z" fill="var(--visual-fill)" />
      <rect x="45" y="29" width="70" height="42" rx="1.5" />
      <path d="M26 77h108l-6 10H32z" fill="var(--visual-fill)" />
      <line x1="72" y1="82" x2="88" y2="82" {...accent} />
    </>
  ),
  cpu: (
    <>
      {[44, 56, 68, 80, 92, 104, 116].map((x) => (
        <g key={x}><line x1={x} y1="14" x2={x} y2="22" /><line x1={x} y1="88" x2={x} y2="96" /></g>
      ))}
      <rect x="38" y="22" width="84" height="66" rx="5" fill="var(--visual-fill)" />
      <rect x="58" y="36" width="44" height="38" rx="3" />
      <path d="M44 82l6-6" {...accent} />
    </>
  ),
  gpu: (
    <>
      <rect x="16" y="26" width="128" height="50" rx="5" fill="var(--visual-fill)" />
      <circle cx="54" cy="51" r="17" />
      <circle cx="106" cy="51" r="17" />
      <path d="M54 34v34M37 51h34M106 34v34M89 51h34" strokeWidth="1.4" />
      <path d="M30 76v8h62v-8" />
      <line x1="22" y1="32" x2="34" y2="32" {...accent} />
    </>
  ),
  ram: (
    <>
      <rect x="14" y="34" width="132" height="34" rx="3" fill="var(--visual-fill)" />
      {[26, 46, 66, 92, 112].map((x) => <rect key={x} x={x} y="41" width="14" height="14" rx="1" />)}
      <path d="M14 68v8h66v-4h6v4h60v-8" />
      <line x1="20" y1="40" x2="20" y2="62" {...accent} />
    </>
  ),
  storage: (
    <>
      <rect x="18" y="38" width="124" height="34" rx="3" fill="var(--visual-fill)" />
      <rect x="32" y="45" width="22" height="20" rx="1.5" />
      <rect x="62" y="45" width="22" height="20" rx="1.5" />
      <rect x="92" y="45" width="30" height="20" rx="1.5" />
      <path d="M142 46h6v18h-6" />
      <circle cx="26" cy="55" r="3" {...accent} />
    </>
  ),
  motherboard: (
    <>
      <rect x="30" y="10" width="100" height="90" rx="3" fill="var(--visual-fill)" />
      <rect x="44" y="22" width="30" height="30" rx="2" />
      <line x1="88" y1="20" x2="88" y2="56" /><line x1="96" y1="20" x2="96" y2="56" />
      <line x1="44" y1="70" x2="116" y2="70" /><line x1="44" y1="84" x2="116" y2="84" />
      <rect x="52" y="30" width="14" height="14" {...accent} />
    </>
  ),
  psu: (
    <>
      <rect x="28" y="24" width="104" height="62" rx="4" fill="var(--visual-fill)" />
      <circle cx="70" cy="55" r="22" />
      <circle cx="70" cy="55" r="12" strokeWidth="1.4" />
      <rect x="104" y="38" width="16" height="12" rx="1.5" />
      <line x1="104" y1="70" x2="120" y2="70" {...accent} />
    </>
  ),
  cooler: (
    <>
      <rect x="46" y="14" width="68" height="72" rx="4" fill="var(--visual-fill)" />
      {[24, 32, 40, 48, 56, 64, 72, 80].map((y) => <line key={y} x1="46" y1={y} x2="114" y2={y} strokeWidth="1.3" />)}
      <rect x="62" y="86" width="36" height="12" rx="2" />
      <line x1="66" y1="92" x2="94" y2="92" {...accent} />
    </>
  ),
  case: (
    <>
      <rect x="48" y="10" width="64" height="92" rx="4" fill="var(--visual-fill)" />
      <rect x="56" y="20" width="40" height="72" rx="2" />
      <line x1="104" y1="22" x2="104" y2="90" />
      <circle cx="104" cy="16" r="2.4" {...accent} />
    </>
  ),
  mouse: (
    <>
      <path d="M80 14c-19 0-30 14-30 36v18c0 18 12 30 30 30s30-12 30-30V50c0-22-11-36-30-36z" fill="var(--visual-fill)" />
      <line x1="80" y1="14" x2="80" y2="46" />
      <path d="M50 46h60" />
      <rect x="77" y="24" width="6" height="12" rx="3" {...accent} />
    </>
  ),
  keyboard: (
    <>
      <rect x="12" y="32" width="136" height="48" rx="5" fill="var(--visual-fill)" />
      {[0, 1, 2].map((row) =>
        Array.from({ length: 10 }, (_, col) => (
          <rect key={`${row}-${col}`} x={21 + col * 12.2} y={39 + row * 11} width="8" height="7" rx="1" strokeWidth="1.4" />
        )))}
      <line x1="48" y1="73" x2="112" y2="73" {...accent} />
    </>
  ),
  headset: (
    <>
      <path d="M44 70V56a36 36 0 0 1 72 0v14" />
      <rect x="34" y="62" width="20" height="32" rx="7" fill="var(--visual-fill)" />
      <rect x="106" y="62" width="20" height="32" rx="7" fill="var(--visual-fill)" />
      <path d="M44 94c0 6 8 8 16 8" {...accent} fill="none" />
    </>
  ),
  monitor: (
    <>
      <rect x="20" y="12" width="120" height="70" rx="4" fill="var(--visual-fill)" />
      <rect x="28" y="19" width="104" height="56" rx="1.5" />
      <path d="M72 82l-4 16h24l-4-16" />
      <line x1="58" y1="98" x2="102" y2="98" />
      <circle cx="128" cy="78" r="1.6" {...accent} />
    </>
  ),
  component: (
    <>
      <rect x="34" y="24" width="92" height="62" rx="4" fill="var(--visual-fill)" />
      <rect x="54" y="38" width="52" height="34" rx="2" />
      <path d="M34 44h-8M34 66h-8M126 44h8M126 66h8" />
      <line x1="60" y1="44" x2="72" y2="44" {...accent} />
    </>
  ),
  accessory: (
    <>
      <rect x="22" y="40" width="80" height="40" rx="5" fill="var(--visual-fill)" />
      <path d="M118 36c-10 0-16 7-16 18v10c0 10 7 16 16 16s16-6 16-16V54c0-11-6-18-16-18z" fill="var(--visual-fill)" />
      <line x1="34" y1="52" x2="90" y2="52" /><line x1="34" y1="64" x2="90" y2="64" />
      <line x1="118" y1="38" x2="118" y2="54" {...accent} />
    </>
  ),
};
