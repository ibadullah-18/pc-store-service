"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ACCOUNT_EVENT, isAuthPath, type AccountProfile } from "@/lib/account";
import { apiFetch } from "@/lib/api/client";
import { LogoutIcon } from "../icons";

/**
 * Login button for guests, avatar menu for signed-in customers. The session
 * cookie is HttpOnly, so the only way to know is asking the API.
 */
export function AccountMenu({ pathname }: { pathname: string | null }) {
  const router = useRouter();
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    try {
      setAccount(await apiFetch<AccountProfile>("/api/accounts/me"));
    } catch {
      setAccount(null);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    window.addEventListener(ACCOUNT_EVENT, refresh);
    return () => window.removeEventListener(ACCOUNT_EVENT, refresh);
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function logout() {
    setOpen(false);
    try {
      await apiFetch("/api/accounts/logout", { method: "POST" });
    } catch {
      // A 401 means the session had already ended; either way the customer is signed out.
    }
    setAccount(null);
    window.dispatchEvent(new Event(ACCOUNT_EVENT));
    router.refresh();
  }

  if (!account) {
    const next = pathname && pathname !== "/" && !isAuthPath(pathname) ? `?next=${encodeURIComponent(pathname)}` : "";
    return <Link href={`/giris${next}`} className="button button--signal nav__login">Giriş</Link>;
  }

  const initials = `${account.firstName.charAt(0)}${account.lastName.charAt(0)}`.toLocaleUpperCase("az");

  return (
    <div ref={root} className="account">
      <button
        type="button"
        className="account__button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Hesab: ${account.firstName} ${account.lastName}`}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="account__avatar" aria-hidden="true">{initials}</span>
        <span className="account__name" aria-hidden="true">{account.firstName}</span>
      </button>
      {open && (
        <div className="account__menu" role="menu">
          <div className="account__who">
            <strong>{account.firstName} {account.lastName}</strong>
            <span>{account.email}</span>
          </div>
          <button type="button" role="menuitem" className="account__item" onClick={logout}>
            <LogoutIcon /> Çıxış
          </button>
        </div>
      )}
    </div>
  );
}
