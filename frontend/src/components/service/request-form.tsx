"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { deviceSpecs, deviceTitle, type CustomerDevice, type RepairDetail } from "@/lib/account-data";
import { ApiRequestError, apiFetch, describeError } from "@/lib/api/client";
import { DesktopIcon, LaptopIcon, PlusIcon } from "../icons";
import { TextAreaField } from "../account/field";
import {
  DeviceFields, devicePayload, emptyDeviceDraft, validateDevice, type DeviceDraft, type DeviceErrors,
} from "../account/area/device-fields";

const OTHER = "other";
const PROBLEM_MAX = 4000;

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; devices: CustomerDevice[] };

export function RepairRequestForm() {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [choice, setChoice] = useState<string | null>(null);
  const [draft, setDraft] = useState<DeviceDraft>(emptyDeviceDraft);
  const [deviceErrors, setDeviceErrors] = useState<DeviceErrors>({});
  const [problem, setProblem] = useState("");
  const [problemError, setProblemError] = useState<string | null>(null);
  const [choiceError, setChoiceError] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (notice?: string) => {
    try {
      const devices = await apiFetch<CustomerDevice[]>("/api/accounts/devices");
      setState({ kind: "ready", devices });
      // One saved computer is the obvious pick; with several the customer chooses.
      setChoice((current) => {
        if (current && (current === OTHER || devices.some((device) => device.id === current))) return current;
        if (devices.length === 0) return OTHER;
        return devices.length === 1 ? devices[0].id : null;
      });
      setAlert(notice ?? null);
    } catch (error) {
      if (error instanceof ApiRequestError && error.detail.status === 401) {
        router.replace("/giris?next=%2Fservis%2Fyeni");
        return;
      }
      setState({ kind: "error", message: describeError(error) });
    }
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const changeDevice = (key: keyof DeviceDraft, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setDeviceErrors((current) => ({ ...current, [key]: undefined }));
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;

    const text = problem.trim();
    const foundProblem = !text ? "Problemi bir neçə cümlə ilə təsvir et."
      : text.length > PROBLEM_MAX ? `Ən çox ${PROBLEM_MAX} simvol ola bilər.` : null;
    const foundChoice = choice ? null : "Hansı kompüter üçün müraciət etdiyini seç.";
    const foundDevice = choice === OTHER ? validateDevice(draft) : {};
    setProblemError(foundProblem);
    setChoiceError(foundChoice);
    setDeviceErrors(foundDevice);
    if (foundProblem || foundChoice || Object.keys(foundDevice).length > 0) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>(".service-form [aria-invalid], .service-form [data-invalid-group] input")?.focus());
      return;
    }

    setBusy(true);
    setAlert(null);
    try {
      const body = choice === OTHER ? { device: devicePayload(draft), problem: text } : { deviceId: choice, problem: text };
      const repair = await apiFetch<RepairDetail>("/api/repairs", { method: "POST", body: JSON.stringify(body) });
      router.push(`/hesab/servis/${repair.id}`);
    } catch (error) {
      const status = error instanceof ApiRequestError ? error.detail.status : null;
      if (status === 401) return router.replace("/giris?next=%2Fservis%2Fyeni");
      if (status === 404) await load("Seçdiyin kompüter silinib. Başqa birini seç və ya məlumatı əl ilə yaz.");
      else setAlert(status === 400 ? "Məlumatı yoxla: bəzi sahələr boşdur və ya çox uzundur." : describeError(error));
      setBusy(false);
    }
  }

  if (state.kind === "loading") {
    return (
      <div className="service-layout" aria-busy="true">
        <div className="skeleton" style={{ height: 420 }} />
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="state state--error" role="alert">
        <h2>Forma yüklənmədi</h2>
        <p>{state.message}</p>
        <button type="button" className="button button--navy" onClick={() => load()}>Yenidən yoxla</button>
      </div>
    );
  }

  const { devices } = state;

  return (
    <form className="service-layout service-form" onSubmit={submit} noValidate>
      <div className="service-form__steps">
        {alert && <p className="acct-note acct-note--stop" role="alert">{alert}</p>}

        <fieldset className="checkout-card" data-invalid-group={choiceError ? true : undefined}
          aria-describedby={choiceError ? "device-choice-error" : undefined}>
          <legend className="checkout-card__title">Hansı kompüter?</legend>
          <div className="option-cards">
            {devices.map((device) => {
              const specs = deviceSpecs(device.details).slice(0, 2).map(([, value]) => value).join(", ");
              return (
                <label key={device.id} className="option-card">
                  <input type="radio" name="device" value={device.id} checked={choice === device.id}
                    onChange={() => { setChoice(device.id); setChoiceError(null); }} />
                  <span className="option-card__body">
                    <span className="option-card__label">
                      {device.details.type === "laptop" ? <LaptopIcon /> : <DesktopIcon />} {deviceTitle(device.details)}
                    </span>
                    <span>{device.details.type === "laptop" ? "Noutbuk" : "Masaüstü"}</span>
                    {specs && <span className="option-card__meta">{specs}</span>}
                  </span>
                </label>
              );
            })}
            <label className="option-card option-card--new">
              <input type="radio" name="device" value={OTHER} checked={choice === OTHER}
                onChange={() => { setChoice(OTHER); setChoiceError(null); }} />
              <span className="option-card__body">
                <span className="option-card__label"><PlusIcon /> {devices.length ? "Başqa cihaz" : "Cihazın məlumatı"}</span>
                <span>Model və bildiyin hissələri yaz.</span>
              </span>
            </label>
          </div>
          {choiceError && <p id="device-choice-error" className="field__error">{choiceError}</p>}

          {choice === OTHER && (
            <div className="checkout-fields">
              <DeviceFields draft={draft} errors={deviceErrors} onChange={changeDevice} name="repair-device-type" />
              <p className="checkout-card__hint">
                Tez-tez müraciət edəcəksənsə, cihazı <Link href="/hesab/komputerler" className="text-link">Kompüterlərim</Link> bölməsində saxla.
              </p>
            </div>
          )}
        </fieldset>

        <fieldset className="checkout-card">
          <legend className="checkout-card__title">Problem nədir?</legend>
          <TextAreaField
            label="Təsvir"
            rows={6}
            maxLength={PROBLEM_MAX}
            placeholder="Məsələn: oyunda 10–15 dəqiqədən sonra kompüter özü sönür, ventilyator çox səs salır. Problem keçən həftə başlayıb."
            hint="Nə vaxt başladığını, nə edəndə baş verdiyini və ekranda çıxan xətanı yaz."
            value={problem}
            error={problemError ?? undefined}
            onChange={(event) => { setProblem(event.target.value); setProblemError(null); }}
          />
          <p className="service-form__count" aria-live="polite">{problem.length} / {PROBLEM_MAX}</p>
        </fieldset>
      </div>

      <aside className="basket-summary service-form__aside" aria-label="Müraciətdən sonra">
        <h2 className="basket-summary__title">Göndərəndən sonra</h2>
        <ol className="service-next">
          <li>Müraciət hesabında açılır, statusunu orada izləyirsən.</li>
          <li>İstəsən AI köməkçi ilə problemi dəqiqləşdirirsən. Bu məcburi deyil.</li>
          <li>“Ustaya yönləndir” düyməsi ilə müraciəti servis komandasına ötürürsən, usta səninlə əlaqə saxlayır.</li>
        </ol>
        <button type="submit" className="button button--signal button--block" disabled={busy}>
          {busy ? "Göndərilir…" : "Müraciəti göndər"}
        </button>
        <p className="basket-summary__hint">Usta diaqnostikadan sonra qiyməti və müddəti bildirir.</p>
      </aside>
    </form>
  );
}
