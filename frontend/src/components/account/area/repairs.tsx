"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import {
  deviceSpecs, deviceTitle, orderNumber, repairStatus, type RepairDetail, type RepairSummary,
} from "@/lib/account-data";
import type { StoreSettings } from "@/lib/api/types";
import { formatBakuDate, formatBakuDateTime, whatsAppLink } from "@/lib/format";
import { ChevronIcon, DesktopIcon, LaptopIcon, PlusIcon, WhatsAppIcon, WrenchIcon } from "../../icons";
import { RepairChat } from "./repair-chat";
import { ListSkeleton, LoadError, SectionHead, StatusPill, useResource } from "./shared";

export function RepairList() {
  const [repairs, reload] = useResource<RepairSummary[]>("/api/repairs");

  return (
    <div className="acct-sections">
      <SectionHead
        title="Servis"
        lede="Təmir müraciətlərin, statusları və usta ilə yazışma."
        action={<Link href="/servis/yeni" className="button button--navy"><PlusIcon /> Yeni müraciət</Link>}
      />
      {repairs.kind === "loading" && <ListSkeleton rows={3} height={72} />}
      {repairs.kind === "error" && <LoadError message={repairs.message} onRetry={reload} />}
      {repairs.kind === "ready" && (repairs.data.length === 0 ? (
        <div className="acct-card acct-empty">
          <p>Hələ servis müraciətin yoxdur. Kompüterində problem varsa, müraciət aç: köməkçi ilkin sualları verir, sonra usta əlaqə saxlayır.</p>
          <Link href="/servis/yeni" className="button button--navy">Təmirə müraciət et</Link>
        </div>
      ) : (
        <ul className="acct-card acct-rows">
          {repairs.data.map((repair) => (
            <li key={repair.id}>
              <Link href={`/hesab/servis/${repair.id}`} className="acct-row">
                <span className="acct-row__main">
                  <strong>Müraciət #{orderNumber(repair.id)}</strong>
                  <span>{formatBakuDate(repair.createdUtc)} göndərilib</span>
                </span>
                <StatusPill tone={repairStatus[repair.status].tone}>{repairStatus[repair.status].label}</StatusPill>
                <ChevronIcon className="acct-row__chevron" />
              </Link>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

export function RepairView() {
  const { id } = useParams<{ id: string }>();
  const [repair, reload] = useResource<RepairDetail>(`/api/repairs/${encodeURIComponent(id)}`);
  const [settings] = useResource<StoreSettings>("/api/store/settings");
  const [notice, setNotice] = useState<string | null>(null);

  const back = <Link href="/hesab/servis" className="acct-back"><ChevronIcon /> Servis</Link>;

  if (repair.kind === "loading") {
    return <div className="acct-sections">{back}<ListSkeleton rows={2} height={180} /></div>;
  }
  if (repair.kind === "error") {
    return <div className="acct-sections">{back}<LoadError message={repair.message} onRetry={reload} /></div>;
  }

  const data = repair.data;
  const handedOff = data.handedOffUtc !== null;
  const status = repairStatus[data.status];
  const number = orderNumber(data.id);
  const specs = deviceSpecs(data.device);
  const whatsapp = whatsAppLink(
    settings.kind === "ready" ? settings.data.whatsAppNumber : null,
    `Salam, #${number} nömrəli servis müraciətim barədə yazıram.`,
  );
  const hint = data.status === "submitted" && handedOff
    ? "Müraciət ustaya ötürülüb. Usta yazışmanı oxuyub səninlə əlaqə saxlayacaq."
    : status.hint;

  async function changed(message?: string) {
    setNotice(message ?? null);
    await reload();
  }

  return (
    <div className="acct-sections">
      {back}
      <SectionHead
        title={`Müraciət #${number}`}
        lede={`${formatBakuDateTime(data.createdUtc)} göndərilib`}
        action={(
          <span className="repair-pills">
            {handedOff && <StatusPill tone="live">Ustadadır</StatusPill>}
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
          </span>
        )}
      />

      {notice && <p className="acct-note acct-note--wait" role="status">{notice}</p>}
      <p className={`acct-note acct-note--${handedOff && data.status === "submitted" ? "live" : status.tone}`}>{hint}</p>

      <div className="acct-split">
        {/* Keyed by the transcript version so a reload after a conflict starts the chat from the server copy. */}
        <RepairChat key={`${data.messages.length}-${data.handedOffUtc}-${data.status}`} repair={data} onChanged={changed} />

        <div className="acct-stack">
          <section className="acct-card" aria-labelledby="repair-problem">
            <h2 id="repair-problem" className="acct-card__title">Problem</h2>
            <p className="acct-card__text repair-problem">{data.problem}</p>
          </section>

          <section className="acct-card" aria-labelledby="repair-device">
            <h2 id="repair-device" className="acct-card__title">Cihaz</h2>
            <p className="repair-device">
              {data.device.type === "laptop" ? <LaptopIcon /> : <DesktopIcon />}
              <span>
                <strong>{deviceTitle(data.device)}</strong>
                <span>{data.device.type === "laptop" ? "Noutbuk" : "Masaüstü"}</span>
              </span>
            </p>
            {specs.length > 0 && (
              <dl className="acct-specs">
                {specs.map(([label, value]) => (
                  <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            )}
            <p className="acct-card__meta">Müraciət göndəriləndə saxlanmış məlumat. Kompüterlərim-dəki sonrakı dəyişikliklər buraya təsir etmir.</p>
          </section>

          {handedOff && (
            <section className="acct-card" aria-labelledby="repair-handoff">
              <h2 id="repair-handoff" className="acct-card__title"><WrenchIcon className="repair-title-icon" /> Ustaya ötürülüb</h2>
              <p className="acct-card__text">{formatBakuDateTime(data.handedOffUtc!)}</p>
            </section>
          )}

          {whatsapp && (
            <a href={whatsapp} className="button button--whatsapp button--block" target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon /> Müraciət barədə WhatsApp-da yaz
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
