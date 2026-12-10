import Link from "next/link";

export default function NotFound() {
  return (
    <div className="shell status-page">
      <h1>Səhifə tapılmadı</h1>
      <p className="lede">Keçid köhnəlib və ya bu bölmə hələ hazırlanır. Axtarışdan və ya kataloqdan davam edin.</p>
      <div className="status-page__actions">
        <Link href="/mehsullar" className="button button--signal">Kataloqa keç</Link>
        <Link href="/" className="button button--ghost">Ana səhifə</Link>
      </div>
    </div>
  );
}
