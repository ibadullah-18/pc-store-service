"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { EyeIcon, EyeOffIcon } from "../icons";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: ReactNode;
  error?: string;
  /** Adds a show/hide toggle for password inputs. */
  reveal?: boolean;
  aside?: ReactNode;
};

/** Labelled input with hint and inline error, wired for screen readers. */
export function Field({ label, hint, error, reveal, aside, type = "text", ...input }: FieldProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className="field" data-invalid={error ? true : undefined}>
      <div className="field__top">
        <label htmlFor={id} className="field__label">{label}</label>
        {aside}
      </div>
      <div className="field__control">
        <input
          id={id}
          type={reveal && shown ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...input}
        />
        {reveal && (
          <button
            type="button"
            className="field__reveal"
            aria-label={shown ? "Parolu gizlət" : "Parolu göstər"}
            aria-pressed={shown}
            onClick={() => setShown((value) => !value)}
          >
            {shown ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        )}
      </div>
      {hint && <p id={`${id}-hint`} className="field__hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="field__error">{error}</p>}
    </div>
  );
}

type TextAreaFieldProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: ReactNode; error?: string };

/** Multi-line sibling of Field, with the same label, hint and error wiring. */
export function TextAreaField({ label, hint, error, rows = 3, ...textarea }: TextAreaFieldProps) {
  const id = useId();
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className="field" data-invalid={error ? true : undefined}>
      <div className="field__top">
        <label htmlFor={id} className="field__label">{label}</label>
      </div>
      <div className="field__control">
        <textarea id={id} rows={rows} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...textarea} />
      </div>
      {hint && <p id={`${id}-hint`} className="field__hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="field__error">{error}</p>}
    </div>
  );
}
