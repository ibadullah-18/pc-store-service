import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody } from "@/components/page-body";
import { getSitePage } from "@/lib/api/server";
import { formatBakuDate } from "@/lib/format";

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function generateMetadata(props: PageProps<"/sehife/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  if (!slugPattern.test(slug)) return { title: "Səhifə tapılmadı" };
  const page = await getSitePage(slug);
  return { title: page.ok ? page.data.title : "Səhifə" };
}

export default function SitePage(props: PageProps<"/sehife/[slug]">) {
  return (
    <div className="shell">
      <Suspense fallback={<PageFallback />}>
        <PageContent params={props.params} />
      </Suspense>
    </div>
  );
}

function PageFallback() {
  return (
    <article className="site-page" aria-busy="true">
      <div className="skeleton" style={{ height: 44, width: "60%" }} />
      <div className="skeleton" style={{ height: 220, marginTop: 24 }} />
    </article>
  );
}

async function PageContent({ params }: { params: PageProps<"/sehife/[slug]">["params"] }) {
  const { slug } = await params;
  if (!slugPattern.test(slug)) notFound();
  const result = await getSitePage(slug);
  if (!result.ok && (result.status === 404 || result.status === 400)) notFound();
  if (!result.ok) {
    return (
      <div className="state state--error" role="alert">
        <h1 className="state__title">Səhifə yüklənmədi</h1>
        <p>Server cavab vermədi. Səhifəni bir az sonra yeniləyin.</p>
        <Link href="/" className="button button--navy">Ana səhifəyə qayıt</Link>
      </div>
    );
  }

  const page = result.data;
  return (
    <article className="site-page">
      <h1 className="site-page__title">{page.title}</h1>
      <p className="site-page__meta">Son yenilənmə: {formatBakuDate(page.updatedUtc)}</p>
      <PageBody text={page.body} />
    </article>
  );
}
