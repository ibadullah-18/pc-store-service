import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PcBuilder } from "@/components/builder/pc-builder";
import { listPcParts } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "PC yığ",
  description: "Kompüterini hissə-hissə yığ: stokda olan hissələr, uyğunluq yoxlaması və seçdiyin oyunlarda təxmini FPS.",
};

export default function BuildPage() {
  return (
    <Suspense fallback={<BuilderFallback />}>
      <Builder />
    </Suspense>
  );
}

async function Builder() {
  const parts = await listPcParts();
  if (!parts.ok) {
    return (
      <div className="shell status-page">
        <h1>Hissələr yüklənmədi.</h1>
        <p className="lede">Hissələrin siyahısını indi ala bilmədik. Bir az sonra yenidən yoxlayın.</p>
        <div className="status-page__actions">
          <Link href="/pc-yig" className="button button--signal">Yenidən yoxla</Link>
          <Link href="/mehsullar" className="button button--ghost">Məhsullara bax</Link>
        </div>
      </div>
    );
  }
  return <PcBuilder parts={parts.data.filter((part) => part.specification?.kind)} />;
}

function BuilderFallback() {
  return (
    <div className="builder" aria-busy="true">
      <div className="builder__head shell">
        <h1 className="builder__title">Öz kompüterini yığ.</h1>
      </div>
      <div className="builder__grid shell">
        <div className="builder__steps" aria-hidden="true" />
        <div className="builder__stage"><div className="stage3d" /></div>
        <p className="visually-hidden">Hissələr yüklənir</p>
      </div>
    </div>
  );
}
