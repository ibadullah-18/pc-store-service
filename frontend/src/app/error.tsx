"use client";

import Link from "next/link";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="shell status-page" role="alert">
      <h1>Səhifə açılmadı</h1>
      <p className="lede">Gözlənilməz xəta baş verdi. Yenidən cəhd edin; problem davam edərsə, aşağıdakı kodu dəstəyə göndərin.</p>
      {error.digest && <p className="status-page__code">Xəta kodu: {error.digest}</p>}
      <div className="status-page__actions">
        <button type="button" className="button button--signal" onClick={reset}>Yenidən cəhd et</button>
        <Link href="/" className="button button--ghost">Ana səhifə</Link>
      </div>
    </div>
  );
}
