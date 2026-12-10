import Link from "next/link";

/** FPS Store wordmark: the counter chip plus the store name. */
export function Logo({ size = "md", onNavigate }: { size?: "md" | "xl"; onNavigate?: () => void }) {
  return (
    <Link href="/" className={`logo logo--${size}`} aria-label="FPS Store, ana səhifə" onClick={onNavigate}>
      <span className="logo__chip" aria-hidden="true">FPS</span>
      <span className="logo__word" aria-hidden="true">Store</span>
    </Link>
  );
}
