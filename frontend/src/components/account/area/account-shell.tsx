"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ACCOUNT_EVENT, type AccountProfile } from "@/lib/account";
import { ApiRequestError, apiFetch } from "@/lib/api/client";
import { GridIcon, LaptopIcon, LogoutIcon, PinIcon, ReceiptIcon, WrenchIcon } from "../../icons";

const ProfileContext = createContext<AccountProfile | null>(null);

/** The signed-in customer inside the account area; null while the session is being checked. */
export function useProfile() {
  return useContext(ProfileContext);
}

const sections = [
  { href: "/hesab", label: "Ümumi", icon: GridIcon },
  { href: "/hesab/sifarisler", label: "Sifarişlər", icon: ReceiptIcon },
  { href: "/hesab/unvanlar", label: "Ünvanlar", icon: PinIcon },
  { href: "/hesab/komputerler", label: "Kompüterlərim", icon: LaptopIcon },
  { href: "/hesab/servis", label: "Servis", icon: WrenchIcon },
];

type State = { kind: "loading" } | { kind: "ready"; profile: AccountProfile } | { kind: "error" };

/**
 * Frame for every /hesab page: checks the session, sends guests to sign in
 * and back, and lays out the identity band and section navigation.
 */
export function AccountShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  // Logging out also fires the account event; this keeps that 401 from sending the customer to sign in.
  const signingOut = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const profile = await apiFetch<AccountProfile>("/api/accounts/me");
        if (!cancelled) setState({ kind: "ready", profile });
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiRequestError && error.detail.status === 401) {
          if (signingOut.current) return;
          router.replace(`/giris?next=${encodeURIComponent(location.pathname)}`);
          return;
        }
        setState({ kind: "error" });
      }
    };
    void load();
    window.addEventListener(ACCOUNT_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(ACCOUNT_EVENT, load);
    };
    // The router is stable, so the session is checked once per visit to the area.
  }, [router]);

  async function logout() {
    signingOut.current = true;
    try {
      await apiFetch("/api/accounts/logout", { method: "POST" });
    } catch {
      // A 401 means the session had already ended; either way the customer is signed out.
    }
    window.dispatchEvent(new Event(ACCOUNT_EVENT));
    router.replace("/");
  }

  if (state.kind === "error") {
    return (
      <div className="shell acct-fallback">
        <div className="state state--error" role="alert">
          <h2>Hesab məlumatı yüklənmədi</h2>
          <p>Serverə qoşulmaq alınmadı. Bir az sonra yenidən yoxla.</p>
          <button type="button" className="button button--navy" onClick={() => location.reload()}>Yenidən yoxla</button>
        </div>
      </div>
    );
  }

  const profile = state.kind === "ready" ? state.profile : null;
  const initials = profile
    ? `${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toLocaleUpperCase("az")
    : "";

  return (
    <div className="acct">
      <header className="acct-band">
        <div className="shell acct-band__inner">
          <span className="acct-band__avatar" aria-hidden="true">{initials}</span>
          <div className="acct-band__who">
            {profile ? (
              <>
                <h1 className="acct-band__name">{profile.firstName} {profile.lastName}</h1>
                <p className="acct-band__contact">
                  <span>{profile.email}</span>
                  {profile.phoneNumber && <span>{profile.phoneNumber}</span>}
                </p>
              </>
            ) : (
              <>
                <h1 className="visually-hidden">Hesabım</h1>
                <span className="skeleton acct-band__ghost" aria-hidden="true" />
                <span className="skeleton acct-band__ghost acct-band__ghost--short" aria-hidden="true" />
              </>
            )}
          </div>
        </div>
      </header>

      <div className="shell acct-layout">
        {/* The current-section marker reads the URL, so it streams in after the static frame. */}
        <Suspense fallback={<AccountNav current={null} onLogout={logout} />}>
          <LiveAccountNav onLogout={logout} />
        </Suspense>

        {/* Pages render at once and load their own data next to the session check; a guest is sent to sign in either way. */}
        <div className="acct-main">
          <ProfileContext.Provider value={profile}>{children}</ProfileContext.Provider>
        </div>
      </div>
    </div>
  );
}

function LiveAccountNav({ onLogout }: { onLogout: () => void }) {
  const current = usePathname();
  useEffect(() => {
    // On phones the sections are a scrolling strip; keep the open one in view.
    const strip = document.querySelector<HTMLElement>(".acct-nav");
    const link = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (strip && link && strip.scrollWidth > strip.clientWidth) {
      const offset = link.getBoundingClientRect().left - strip.getBoundingClientRect().left;
      strip.scrollTo({ left: strip.scrollLeft + offset - (strip.clientWidth - link.offsetWidth) / 2 });
    }
  }, [current]);
  return <AccountNav current={current} onLogout={onLogout} />;
}

function AccountNav({ current, onLogout }: { current: string | null; onLogout: () => void }) {
  return (
    <nav className="acct-nav" aria-label="Hesab bölmələri">
      <ul>
        {sections.map(({ href, label, icon: Icon }) => {
          const active = current !== null && (href === "/hesab" ? current === href : current.startsWith(href));
          return (
            <li key={href}>
              <Link href={href} className="acct-nav__link" aria-current={active ? "page" : undefined}>
                <Icon /> {label}
              </Link>
            </li>
          );
        })}
        <li className="acct-nav__end">
          <button type="button" className="acct-nav__link" onClick={onLogout}>
            <LogoutIcon /> Çıxış
          </button>
        </li>
      </ul>
    </nav>
  );
}
