import Link from "next/link";
import type { StoreBanner } from "@/lib/api/types";

/** Admin banners, honouring stored size, fit, focal point and button settings. */
export function BannerStage({ banners }: { banners: StoreBanner[] }) {
  return (
    <section className="banner-stage" aria-label="Kampaniyalar">
      <div className="banner-track" tabIndex={banners.length > 1 ? 0 : undefined} aria-label={banners.length > 1 ? "Kampaniya bannerləri, yana sürüşdürün" : undefined}>
        {banners.map((banner, index) => <Banner key={banner.id} banner={banner} priority={index === 0} />)}
      </div>
    </section>
  );
}

function Banner({ banner, priority }: { banner: StoreBanner; priority: boolean }) {
  const ratio = banner.width && banner.height ? `${banner.width} / ${banner.height}` : "3 / 1";
  const target = banner.buttonLinkUrl ?? banner.linkUrl;
  return (
    <figure className="banner" style={{ aspectRatio: ratio }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- admin-provided HTTPS banner on any host */}
      <img
        src={banner.imageUrl}
        alt={banner.title}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        style={{ objectFit: banner.imageFit === "contain" ? "contain" : "cover", objectPosition: `${banner.focalX}% ${banner.focalY}%` }}
      />
      {banner.buttonLabel && target ? (
        <figcaption className="banner__action">
          <BannerLink href={target} className="button button--signal">{banner.buttonLabel}</BannerLink>
        </figcaption>
      ) : null}
      {!banner.buttonLabel && banner.linkUrl ? (
        <BannerLink href={banner.linkUrl} className="banner__cover-link"><span className="visually-hidden">{banner.title}</span></BannerLink>
      ) : null}
    </figure>
  );
}

function BannerLink({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  if (href.startsWith("/") && !href.startsWith("//")) return <Link href={href} className={className}>{children}</Link>;
  if (!href.startsWith("https://")) return null;
  return <a href={href} className={className} target="_blank" rel="noopener noreferrer">{children}</a>;
}
