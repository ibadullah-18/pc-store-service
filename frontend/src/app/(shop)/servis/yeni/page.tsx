import type { Metadata } from "next";
import { RepairRequestForm } from "@/components/service/request-form";

export const metadata: Metadata = { title: "Təmirə müraciət", robots: { index: false } };

export default function NewRepairPage() {
  return (
    <div className="shell servis-page">
      <header className="page-head">
        <h1>Təmirə müraciət</h1>
        <p className="page-head__lede">Kompüterini seç və problemi təsvir et. Müraciət hesabında açılacaq.</p>
      </header>
      <RepairRequestForm />
    </div>
  );
}
