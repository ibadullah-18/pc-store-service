"use client";

import { useRef, type ReactNode } from "react";
import { CloseIcon, FilterIcon } from "../icons";

/** Mobile filter sheet. On wide screens the same panel sits in the sidebar. */
export function FilterDrawer({ activeCount, children }: { activeCount: number; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();

  return (
    <>
      <button type="button" className="button button--ghost filter-trigger" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <FilterIcon />
        Filtrlər{activeCount > 0 ? ` (${activeCount})` : ""}
      </button>
      <dialog
        ref={dialog}
        className="drawer drawer--bottom"
        aria-label="Filtrlər"
        onClick={(event) => {
          if (event.target === dialog.current || (event.target as HTMLElement).closest("a")) close();
        }}
      >
        <div className="drawer__panel">
          <div className="drawer__head">
            <p className="drawer__title">Filtrlər</p>
            <button type="button" className="icon-button" aria-label="Filtrləri bağla" onClick={close}><CloseIcon /></button>
          </div>
          <div className="drawer__body">{children}</div>
        </div>
      </dialog>
    </>
  );
}
