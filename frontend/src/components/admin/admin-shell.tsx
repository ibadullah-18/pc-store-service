"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ACCOUNT_EVENT, type AccountProfile } from "@/lib/account";
import { ADMIN_ACCESS_EVENT, type AdminAccess, type Permission } from "@/lib/admin";
import { ApiRequestError, apiFetch } from "@/lib/api/client";
import { DesktopIcon, DocumentIcon, FilterIcon, GridIcon, HistoryIcon, ImageIcon, LogoutIcon, PackageIcon, PercentIcon, ReceiptIcon, SettingsIcon, TagIcon, UsersIcon, WrenchIcon } from "../icons";

type Access =
  | { kind: "loading" }
  | { kind: "ready"; access: AdminAccess; profile: AccountProfile | null }
  | { kind: "forbidden" }
  | { kind: "error" };

const AccessContext = createContext<Access>({ kind: "loading" });
export const useAdminAccess = () => useContext(AccessContext);

/** A module permission, or "admin" for the pages only the administrator role may open. */
export type Gate = Permission | "admin";

const holds = (access: AdminAccess, gate: Gate) =>
  gate === "admin" ? access.administrator : access.permissions.includes(gate);

export const can = (access: Access, gate: Gate) => access.kind === "ready" && holds(access.access, gate);

export const sections: { href: string; label: string; permission: Gate; icon: typeof GridIcon }[] = [
  { href: "/admin", label: "Panel", permission: "dashboard", icon: GridIcon },
  { href: "/admin/sifarisler", label: "Sifarişlər", permission: "orders", icon: ReceiptIcon },
  { href: "/admin/servis", label: "Servis", permission: "repairs", icon: WrenchIcon },
  { href: "/admin/mehsullar", label: "Məhsullar", permission: "catalog", icon: PackageIcon },
  { href: "/admin/markalar", label: "Markalar", permission: "catalog", icon: TagIcon },
  { href: "/admin/filtrler", label: "Filtrlər", permission: "catalog", icon: FilterIcon },
  { href: "/admin/pc-yigimi", label: "PC yığımı", permission: "catalog", icon: DesktopIcon },
  { href: "/admin/kampaniyalar", label: "Kampaniyalar", permission: "marketing", icon: PercentIcon },
  { href: "/admin/bannerler", label: "Bannerlər", permission: "marketing", icon: ImageIcon },
  { href: "/admin/ayarlar", label: "Sayt ayarları", permission: "site-content", icon: SettingsIcon },
  { href: "/admin/sehifeler", label: "Səhifələr", permission: "site-content", icon: DocumentIcon },
  { href: "/admin/isciler", label: "İşçilər", permission: "admin", icon: UsersIcon },
  { href: "/admin/audit", label: "Audit", permission: "admin", icon: HistoryIcon },
];

/**
 * Frame for every /admin page. Reads the signed-in account's admin access,
 * sends guests to sign in, and re-reads access whenever a module call is
 * refused or the tab regains focus, so a revoked permission takes effect at once.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<Access>({ kind: "loading" });
  const signingOut = useRef(false);

  const load = useCallback(async () => {
    try {
      const [access, profile] = await Promise.all([
        apiFetch<AdminAccess>("/api/admin/me"),
        apiFetch<AccountProfile>("/api/accounts/me").catch(() => null),
      ]);
      setState({ kind: "ready", access, profile });
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      if (status === 401) {
        if (!signingOut.current) router.replace(`/giris?next=${encodeURIComponent(location.pathname)}`);
        return;
      }
      setState(status === 403 ? { kind: "forbidden" } : { kind: "error" });
    }
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const refresh = () => void load();
    window.addEventListener(ADMIN_ACCESS_EVENT, refresh);
    window.addEventListener(ACCOUNT_EVENT, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener(ADMIN_ACCESS_EVENT, refresh);
      window.removeEventListener(ACCOUNT_EVENT, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);

  async function logout() {
    signingOut.current = true;
    try {
      await apiFetch("/api/accounts/logout", { method: "POST" });
    } catch {
      // The session ends on the server side either way once the cookie expires.
    }
    window.dispatchEvent(new Event(ACCOUNT_EVENT));
    router.replace("/");
  }

  const allowed = state.kind === "ready" ? sections.filter((section) => holds(state.access, section.permission)) : [];
  const name = state.kind === "ready" && state.profile ? `${state.profile.firstName} ${state.profile.lastName}` : null;

  return (
    <div className="admin">
      <aside className="admin-side" aria-label="Admin menyusu">
        <Link href="/admin" className="admin-side__brand">
          <span className="logo__chip" aria-hidden="true">FPS</span>
          <span>Admin</span>
        </Link>
        <Suspense fallback={<AdminNav items={allowed} current={null} />}>
          <LiveAdminNav items={allowed} />
        </Suspense>
        <div className="admin-side__foot">
          {name && (
            <p className="admin-side__who">
              <strong>{name}</strong>
              <span>{state.kind === "ready" && state.access.administrator ? "Administrator" : "İşçi"}</span>
            </p>
          )}
          <Link href="/" className="admin-side__link">Sayta qayıt</Link>
          <button type="button" className="admin-side__link" onClick={logout}><LogoutIcon /> Çıxış</button>
        </div>
      </aside>

      <main id="esas-mezmun" className="admin-main" tabIndex={-1}>
        {state.kind === "forbidden" ? (
          <div className="state state--error" role="alert">
            <h1 className="admin-state__title">Admin panelinə icazən yoxdur</h1>
            <p>Bu hesab administrator deyil və ona heç bir bölmə üçün icazə verilməyib. İcazə lazımdırsa, mağaza administratoruna müraciət et.</p>
            <Link href="/" className="button button--navy">Sayta qayıt</Link>
          </div>
        ) : state.kind === "error" ? (
          <div className="state state--error" role="alert">
            <h1 className="admin-state__title">Panel yüklənmədi</h1>
            <p>Serverə qoşulmaq alınmadı. Bir az sonra yenidən cəhd et.</p>
            <button type="button" className="button button--navy" onClick={() => load()}>Yenidən yoxla</button>
          </div>
        ) : (
          <AccessContext.Provider value={state}>{children}</AccessContext.Provider>
        )}
      </main>
    </div>
  );
}

function LiveAdminNav({ items }: { items: typeof sections }) {
  return <AdminNav items={items} current={usePathname()} />;
}

function AdminNav({ items, current }: { items: typeof sections; current: string | null }) {
  return (
    <nav className="admin-nav">
      {items.map(({ href, label, icon: Icon }) => {
        const active = current !== null && (href === "/admin" ? current === href : current === href || current.startsWith(`${href}/`));
        return (
          <Link key={href} href={href} className="admin-nav__link" aria-current={active ? "page" : undefined}>
            <Icon /> {label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Gate for one admin module. Content mounts only while the permission is held,
 * so revoking it unmounts the page and its loaded data with it.
 */
export function AdminPage({ permission, children }: { permission: Gate; children: ReactNode }) {
  const access = useAdminAccess();
  if (access.kind !== "ready") {
    return (
      <div className="acct-stack" aria-busy="true">
        <div className="skeleton" style={{ height: 44, maxWidth: 320 }} />
        <div className="skeleton" style={{ height: 220 }} />
      </div>
    );
  }
  if (!holds(access.access, permission)) {
    const others = sections.filter((section) => holds(access.access, section.permission));
    return (
      <div className="state" role="alert">
        <h1 className="admin-state__title">Bu bölməyə icazən yoxdur</h1>
        <p>İcazə geri alınıb və ya heç verilməyib. Lazımdırsa, administratora müraciət et.</p>
        {others.length > 0 && (
          <div className="status-page__actions">
            {others.map((section) => <Link key={section.href} href={section.href} className="button button--ghost acct-cancel">{section.label}</Link>)}
          </div>
        )}
      </div>
    );
  }
  return <>{children}</>;
}
