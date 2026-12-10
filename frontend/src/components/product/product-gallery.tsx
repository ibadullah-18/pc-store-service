"use client";

import { useState } from "react";
import type { ProductMedia } from "@/lib/api/types";
import type { ProductKind } from "@/lib/catalog";
import { PlayIcon } from "../icons";
import { ProductVisual } from "../product-visual";

type Props = { media: ProductMedia[]; kind: ProductKind; productName: string };

/**
 * Photo and video gallery. Videos never autoplay: the player only mounts
 * after the shopper picks the video, and it starts when they press play.
 */
export function ProductGallery({ media, kind, productName }: Props) {
  const items = media.filter((item) => item.url.startsWith("https://"));
  const [active, setActive] = useState(0);
  const current = items[active];

  if (!current) {
    return (
      <div className="product-gallery">
        <div className="product-stage product-stage--empty">
          <ProductVisual kind={kind} />
          <p>Bu məhsulun fotosu hələ əlavə olunmayıb.</p>
        </div>
      </div>
    );
  }

  const label = (item: ProductMedia, index: number) =>
    item.alt || `${productName}, ${item.type === "video" ? "video" : "foto"} ${index + 1}`;

  return (
    <div className="product-gallery">
      <div className="product-stage" aria-live="polite">
        {current.type === "video" ? (
          <video key={current.url} src={current.url} controls preload="metadata" playsInline aria-label={label(current, active)} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- admin-provided HTTPS media on any host
          <img key={current.url} src={current.url} alt={label(current, active)} />
        )}
      </div>
      {items.length > 1 && (
        <ul className="product-thumbs" aria-label="Qalereya">
          {items.map((item, index) => (
            <li key={`${item.url}-${index}`}>
              <button
                type="button"
                className="product-thumb"
                aria-current={index === active ? "true" : undefined}
                aria-label={`${label(item, index)} göstər`}
                onClick={() => setActive(index)}
              >
                {item.type === "video" ? (
                  <span className="product-thumb__video"><PlayIcon /></span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- admin-provided HTTPS media on any host
                  <img src={item.url} alt="" loading="lazy" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
