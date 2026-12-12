"use client";

import { useCallback, useEffect, useState } from "react";
import { repairStatus, type RepairStatus } from "@/lib/account-data";
import { adminFetch } from "@/lib/admin";
import { describeError } from "@/lib/api/client";
import { formatBakuDateTime, formatPrice } from "@/lib/format";
import { LoadError, SectionHead } from "../account/area/shared";

type Period = { startUtc: string; orders: number; repairs: number; deliveredRevenueMinor: number; cashReceivedMinor: number };
type Dashboard = {
  asOfUtc: string;
  day: Period;
  week: Period;
  month: Period;
  siteStatus: "healthy" | "degraded" | "unhealthy";
  repairs: { status: RepairStatus; count: number }[];
  analytics: { status: "configured" | "not-configured" };
};
type Analytics =
  | { status: "not-configured" | "invalid-configuration" | "unavailable" }
  | {
    status: "available"; asOfUtc: string; windowDays: number; realtimeWindowMinutes: number;
    activeUsers: number; visitors: number; sessions: number; sources: { source: string | null; sessions: number }[];
  };

type Load<T> = { kind: "loading" } | { kind: "ready"; data: T } | { kind: "error"; message: string };

const periods = [
  { key: "day", label: "Bu gün" },
  { key: "week", label: "Bu həftə" },
  { key: "month", label: "Bu ay" },
] as const;

const siteLabels: Record<Dashboard["siteStatus"], { label: string; tone: "done" | "wait" | "stop"; text: string }> = {
  healthy: { label: "İşləyir", tone: "done", text: "Verilənlər bazası və əsas yoxlamalar qaydasındadır." },
  degraded: { label: "Problemlə işləyir", tone: "wait", text: "Bəzi yoxlamalar xəbərdarlıq verir. Server loglarına bax." },
  unhealthy: { label: "İşləmir", tone: "stop", text: "Hazırlıq yoxlaması uğursuzdur. Sifariş və giriş işləməyə bilər." },
};

const repairOrder: RepairStatus[] = ["submitted", "in-review", "in-progress", "resolved", "cancelled"];

export function AdminDashboard() {
  const [data, setData] = useState<Load<Dashboard>>({ kind: "loading" });
  const [analytics, setAnalytics] = useState<Load<Analytics>>({ kind: "loading" });
  const [period, setPeriod] = useState<(typeof periods)[number]["key"]>("day");

  const load = useCallback(async () => {
    try {
      const dashboard = await adminFetch<Dashboard>("/api/admin/dashboard");
      setData({ kind: "ready", data: dashboard });
      if (dashboard.analytics.status === "not-configured") {
        setAnalytics({ kind: "ready", data: { status: "not-configured" } });
        return;
      }
      try {
        setAnalytics({ kind: "ready", data: await adminFetch<Analytics>("/api/admin/dashboard/analytics") });
      } catch (error) {
        setAnalytics({ kind: "error", message: describeError(error) });
      }
    } catch (error) {
      setData({ kind: "error", message: describeError(error) });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (data.kind === "loading") {
    return (
      <div className="acct-sections" aria-busy="true">
        <SectionHead title="Panel" level={1} />
        <div className="admin-tiles">{[0, 1, 2, 3].map((index) => <div key={index} className="skeleton" style={{ height: 112 }} />)}</div>
      </div>
    );
  }
  if (data.kind === "error") {
    return <div className="acct-sections"><SectionHead title="Panel" level={1} /><LoadError message={data.message} onRetry={load} /></div>;
  }

  const dashboard = data.data;
  const current = dashboard[period];
  const site = siteLabels[dashboard.siteStatus] ?? siteLabels.unhealthy;
  const counts = new Map(dashboard.repairs.map((entry) => [entry.status, entry.count]));
  const repairRows = repairOrder.map((status) => ({ label: repairStatus[status].label, value: counts.get(status) ?? 0 }));

  return (
    <div className="acct-sections">
      <SectionHead
        title="Panel"
        level={1}
        lede={`${formatBakuDateTime(dashboard.asOfUtc)} vəziyyəti, Bakı vaxtı ilə`}
        action={(
          <div className="segmented" role="group" aria-label="Dövr">
            {periods.map((item) => (
              <button key={item.key} type="button" aria-pressed={period === item.key} onClick={() => setPeriod(item.key)}>
                {item.label}
              </button>
            ))}
          </div>
        )}
      />

      <section className="admin-tiles" aria-label={`${periods.find((item) => item.key === period)!.label} göstəriciləri`}>
        <Tile label="Sifariş" value={String(current.orders)} note="verilən sifarişlər" />
        <Tile label="Təmir müraciəti" value={String(current.repairs)} note="açılan müraciətlər" />
        <Tile label="Çatdırılmış sifarişlər" value={formatPrice(current.deliveredRevenueMinor)} note="təhvil verilənlərin məbləği" />
        <Tile label="Alınmış nağd" value={formatPrice(current.cashReceivedMinor)} note="kassaya qeyd olunan" accent />
      </section>

      <div className="admin-grid">
        <section className="acct-card" aria-labelledby="repair-status-chart">
          <h2 id="repair-status-chart" className="acct-card__title">Servis statusları</h2>
          <p className="acct-card__meta">Bütün müraciətlər, indiki statusa görə</p>
          <BarList rows={repairRows} unit="müraciət" />
        </section>

        <div className="acct-stack">
          <section className="acct-card" aria-labelledby="backend-status">
            <div className="admin-card__head">
              <h2 id="backend-status" className="acct-card__title">Backend</h2>
              <span className={`pill pill--${site.tone}`}>{site.label}</span>
            </div>
            <p className="acct-card__meta">{site.text}</p>
          </section>

          <AnalyticsCard state={analytics} onRetry={load} />
        </div>
      </div>
    </div>
  );
}

function Tile({ label, value, note, accent }: { label: string; value: string; note: string; accent?: boolean }) {
  return (
    <div className={`admin-tile${accent ? " admin-tile--accent" : ""}`}>
      <span className="admin-tile__label">{label}</span>
      <strong className="admin-tile__value">{value}</strong>
      <span className="admin-tile__note">{note}</span>
    </div>
  );
}

/** Ranked horizontal bars, one hue, value at the tip; hover or focus shows the share. */
function BarList({ rows, unit }: { rows: { label: string; value: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  if (total === 0) return <p className="admin-empty">Hələ məlumat yoxdur.</p>;
  return (
    <ul className="bar-list">
      {rows.map((row) => {
        const share = Math.round((row.value / total) * 100);
        return (
          <li key={row.label} className="bar-list__row" tabIndex={0} aria-label={`${row.label}: ${row.value} ${unit}, ${share}%`}>
            <span className="bar-list__label">{row.label}</span>
            <span className="bar-list__track" aria-hidden="true">
              {row.value > 0 && <span className="bar-list__bar" style={{ width: `${(row.value / max) * 100}%` }} />}
              <span className="bar-list__value">{row.value}</span>
            </span>
            <span className="bar-list__tip" aria-hidden="true">{row.value} {unit} · {share}%</span>
          </li>
        );
      })}
    </ul>
  );
}

function AnalyticsCard({ state, onRetry }: { state: Load<Analytics>; onRetry: () => void }) {
  let body;
  if (state.kind === "loading") body = <div className="skeleton" style={{ height: 96 }} />;
  else if (state.kind === "error") body = <LoadError message={state.message} onRetry={onRetry} />;
  else if (state.data.status === "not-configured") {
    body = <p className="acct-card__meta">GA4 qoşulmayıb: backend-də <code>Analytics:PropertyId</code> təyin edilməyib. Qoşulandan sonra ziyarətçi və sessiya sayı burada görünəcək.</p>;
  } else if (state.data.status === "invalid-configuration") {
    body = <p className="acct-card__meta">GA4 ayarı səhvdir: <code>Analytics:PropertyId</code> yalnız rəqəmlərdən ibarət property ID olmalıdır.</p>;
  } else if (state.data.status === "unavailable") {
    body = <p className="acct-card__meta">GA4-dən məlumat alınmadı. Xidmət hesabının icazəsini və şəbəkəni yoxla. Rəqəmlər bilinmədiyi üçün göstərilmir.</p>;
  } else if (state.data.status === "available") {
    const ga = state.data;
    body = (
      <>
        <dl className="admin-ga">
          <div><dt>Aktiv istifadəçi</dt><dd>{ga.activeUsers}</dd><span>son {ga.realtimeWindowMinutes} dəqiqə</span></div>
          <div><dt>Ziyarətçi</dt><dd>{ga.visitors}</dd><span>son {ga.windowDays} gün</span></div>
          <div><dt>Sessiya</dt><dd>{ga.sessions}</dd><span>son {ga.windowDays} gün</span></div>
        </dl>
        {ga.sources.length > 0 && (
          <>
            <h3 className="admin-subtitle">Trafik mənbələri, son {ga.windowDays} gün</h3>
            <BarList rows={ga.sources.map((source) => ({ label: source.source ?? "Naməlum", value: source.sessions }))} unit="sessiya" />
          </>
        )}
      </>
    );
  }
  return (
    <section className="acct-card" aria-labelledby="ga4">
      <h2 id="ga4" className="acct-card__title">Google Analytics 4</h2>
      {body}
    </section>
  );
}
