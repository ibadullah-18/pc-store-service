"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { REPAIR_CHAT_LIMIT, type RepairDetail, type RepairMessage } from "@/lib/account-data";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { formatBakuDateTime } from "@/lib/format";
import { WrenchIcon } from "../../icons";

const TEXT_MAX = 1500;
const consentKey = (id: string) => `fps-store:repair-ai:${id}`;

/** The model sometimes answers in Markdown; the bubble shows plain text, so drop the emphasis marks. */
const plain = (text: string) => text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#{1,6}\s+/gm, "");

type Problem = { kind: "ai-down" } | { kind: "error"; message: string } | null;

export function RepairChat({ repair, onChanged }: {
  repair: RepairDetail;
  onChanged: (notice?: string) => Promise<void>;
}) {
  const [messages, setMessages] = useState<RepairMessage[]>(repair.messages);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [consent, setConsent] = useState(repair.messages.length > 0);
  const [problem, setProblem] = useState<Problem>(null);
  const [confirming, setConfirming] = useState(false);
  const [handingOff, setHandingOff] = useState(false);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Consent given earlier in this browser for this request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (localStorage.getItem(consentKey(repair.id)) === "1") setConsent(true);
  }, [repair.id]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, pending]);

  const handedOff = repair.handedOffUtc !== null;
  const open = !handedOff && repair.status === "submitted";
  const full = messages.length >= REPAIR_CHAT_LIMIT;
  const exchangesLeft = Math.max(0, Math.floor((REPAIR_CHAT_LIMIT - messages.length) / 2));

  function giveConsent(value: boolean) {
    setConsent(value);
    if (value) localStorage.setItem(consentKey(repair.id), "1");
    else localStorage.removeItem(consentKey(repair.id));
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const text = draft.trim();
    if (!text || pending || !consent || full) return;
    if (text.length > TEXT_MAX) return setProblem({ kind: "error", message: `Mesaj ən çox ${TEXT_MAX} simvol ola bilər.` });

    setPending(text);
    setProblem(null);
    setDraft("");
    try {
      const answer = await apiFetch<RepairMessage>(`/api/repairs/${repair.id}/messages`, {
        method: "POST",
        body: JSON.stringify({ text, allowAiProcessing: true }),
      });
      setMessages((list) => [...list, { role: "user", text, createdUtc: new Date().toISOString() }, answer]);
    } catch (error) {
      // The server stores nothing when it cannot answer, so the text goes back into the box.
      setDraft(text);
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      if (status === 503) setProblem({ kind: "ai-down" });
      else if (status === 409) await onChanged("Müraciət bu arada dəyişib, son vəziyyəti göstəririk.");
      else if (status === 429) setProblem({ kind: "error", message: "Çox tez-tez yazırsan. Bir dəqiqə gözləyib yenidən göndər." });
      else setProblem({ kind: "error", message: describeError(error) });
    } finally {
      setPending(null);
    }
  }

  async function handoff() {
    setHandingOff(true);
    setProblem(null);
    try {
      await apiFetch(`/api/repairs/${repair.id}/handoff`, {
        method: "POST",
        body: JSON.stringify({ allowAiProcessing: consent && messages.length > 0 }),
      });
      await onChanged();
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      if (status === 409) await onChanged("Müraciətin statusu dəyişib, son vəziyyəti göstəririk.");
      else setProblem({ kind: "error", message: describeError(error) });
    } finally {
      setHandingOff(false);
      setConfirming(false);
    }
  }

  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  }

  return (
    <section className="acct-card chat" aria-labelledby="repair-chat">
      <div className="chat__head">
        <h2 id="repair-chat" className="acct-card__title">Köməkçi ilə söhbət</h2>
        <span className="chat__badge">AI</span>
      </div>

      <div className="chat__log" ref={log} role="log" aria-live="polite" aria-busy={pending ? true : undefined}>
        <div className="chat__msg chat__msg--assistant chat__msg--intro">
          <p>
            Problemi bir az da dəqiqləşdirək. Köməkçi təhlükəsiz ilkin yoxlamalar təklif edir, dəqiq diaqnozu isə usta qoyur.
            İstənilən vaxt “Ustaya yönləndir” düyməsini basa bilərsən.
          </p>
        </div>
        {messages.map((message, index) => (
          <div key={`${message.createdUtc}-${index}`} className={`chat__msg chat__msg--${message.role}`}>
            <span className="chat__who">{message.role === "user" ? "Sən" : "Köməkçi"}</span>
            <p>{message.role === "assistant" ? plain(message.text) : message.text}</p>
            <time dateTime={message.createdUtc}>{formatBakuDateTime(message.createdUtc)}</time>
          </div>
        ))}
        {pending && (
          <>
            <div className="chat__msg chat__msg--user chat__msg--pending">
              <span className="chat__who">Sən</span>
              <p>{pending}</p>
            </div>
            <div className="chat__typing" aria-label="Köməkçi cavab yazır"><span /><span /><span /></div>
          </>
        )}
        {handedOff && (
          <div className="chat__event">
            <WrenchIcon />
            <span>{formatBakuDateTime(repair.handedOffUtc!)} müraciət ustaya ötürüldü. Söhbət bağlandı, usta səninlə özü əlaqə saxlayacaq.</span>
          </div>
        )}
      </div>

      {problem?.kind === "ai-down" && (
        <div className="acct-note acct-note--wait chat__problem" role="alert">
          <p>Köməkçi hazırda cavab vermir. Mesajın göndərilmədi, mətn qutuda qalıb. Müraciəti ustaya yönləndir, usta problemi özü öyrənəcək.</p>
        </div>
      )}
      {problem?.kind === "error" && <p className="acct-note acct-note--stop chat__problem" role="alert">{problem.message}</p>}

      {open && (
        <>
          {!consent ? (
            <label className="chat__consent">
              <input type="checkbox" checked={consent} onChange={(event) => giveConsent(event.target.checked)} />
              <span>
                Mesajlarımın, problem təsvirinin və cihaz məlumatımın cavab hazırlamaq üçün AI xidmətinə (OpenAI) göndərilməsinə razıyam.
                Söhbətdə parol, kart və ya şəxsi məlumat yazmıram.
              </span>
            </label>
          ) : full ? (
            <p className="acct-note acct-note--live">Bu müraciətdə söhbət limiti doldu. Davam etmək üçün müraciəti ustaya yönləndir.</p>
          ) : (
            <form className="chat__composer" onSubmit={send}>
              <label htmlFor="chat-input" className="visually-hidden">Mesajın</label>
              <textarea
                id="chat-input"
                rows={2}
                maxLength={TEXT_MAX}
                placeholder="Məsələn: kompüter sönəndə ekranda heç nə yazılmır."
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={onKey}
                disabled={pending !== null}
              />
              <button type="submit" className="button button--navy" disabled={!draft.trim() || pending !== null}>
                {pending ? "Gözlə…" : "Göndər"}
              </button>
              <p className="chat__meta">
                Enter göndərir, Shift+Enter yeni sətir. {exchangesLeft <= 3 && `${exchangesLeft} sual haqqın qalıb.`}
              </p>
            </form>
          )}

          <div className="chat__handoff">
            {confirming ? (
              <div className="chat__confirm" role="group" aria-label="Ustaya yönləndirməni təsdiqlə">
                <span>Söhbət bağlanacaq və müraciət servis komandasına ötürüləcək.{consent && messages.length > 0 ? " Usta üçün söhbətin qısa xülasəsi hazırlanacaq." : ""}</span>
                <button type="button" className="button button--signal" onClick={handoff} disabled={handingOff}>
                  {handingOff ? "Ötürülür…" : "Bəli, yönləndir"}
                </button>
                <button type="button" className="button button--ghost acct-cancel" onClick={() => setConfirming(false)} disabled={handingOff} autoFocus>
                  Söhbətə qayıt
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={`button ${problem?.kind === "ai-down" || full ? "button--signal" : "button--ghost acct-cancel"}`}
                onClick={() => setConfirming(true)}
              >
                <WrenchIcon /> Ustaya yönləndir
              </button>
            )}
          </div>
        </>
      )}

      {!open && !handedOff && (
        <p className="acct-card__meta">Müraciət artıq servis komandasındadır, söhbət bağlıdır.</p>
      )}
    </section>
  );
}
