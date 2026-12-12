import Link from "next/link";

export type Brand = { name: string; logoUrl: string | null };

/**
 * Store wordmark. An uploaded logo replaces it; otherwise the first word of the
 * store name sits in the counter chip and the rest follows ("FPS" + "Store").
 */
export function Logo({ brand, size = "md", onNavigate }: { brand: Brand; size?: "md" | "xl"; onNavigate?: () => void }) {
  const [chip, ...rest] = brand.name.split(/\s+/).filter(Boolean);
  return (
    <Link href="/" className={`logo logo--${size}`} aria-label={`${brand.name}, ana səhifə`} onClick={onNavigate}>
      {brand.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- admin-provided HTTPS logo on any host
        <img src={brand.logoUrl} alt="" className="logo__image" referrerPolicy="no-referrer" />
      ) : (
        <>
          <span className="logo__chip" aria-hidden="true">{chip}</span>
          {rest.length > 0 && <span className="logo__word" aria-hidden="true">{rest.join(" ")}</span>}
        </>
      )}
    </Link>
  );
}
