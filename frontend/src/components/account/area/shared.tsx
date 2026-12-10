"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { apiFetch, describeError } from "@/lib/api/client";
import type { Tone } from "@/lib/account-data";

export type Resource<T> =
  | { kind: "loading" }
  | { kind: "ready"; data: T }
  | { kind: "error"; message: string };

/** Loads one account endpoint on mount; `reload` fetches it again after a change. */
export function useResource<T>(path: string) {
  const [state, setState] = useState<Resource<T>>({ kind: "loading" });

  const reload = useCallback(async () => {
    try {
      setState({ kind: "ready", data: await apiFetch<T>(path) });
    } catch (error) {
      setState({ kind: "error", message: describeError(error) });
    }
  }, [path]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  return [state, reload, setState] as const;
}

export function StatusPill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`pill pill--${tone}`}>{children}</span>;
}

/** Section heading inside the account area, with an optional action on the right. */
export function SectionHead({ title, lede, action, level = 2 }: {
  title: string;
  lede?: ReactNode;
  action?: ReactNode;
  level?: 1 | 2;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className="acct-head">
      <div className="acct-head__text">
        <Heading className="acct-head__title">{title}</Heading>
        {lede && <p className="acct-head__lede">{lede}</p>}
      </div>
      {action}
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="state state--error" role="alert">
      <p>{message}</p>
      <button type="button" className="button button--navy" onClick={onRetry}>Yenidən yoxla</button>
    </div>
  );
}

export function ListSkeleton({ rows = 3, height = 76 }: { rows?: number; height?: number }) {
  return (
    <div className="acct-stack" aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="skeleton" style={{ height }} />
      ))}
    </div>
  );
}
