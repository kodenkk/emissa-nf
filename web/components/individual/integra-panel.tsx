"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowUpRight, FileKey2, KeyRound, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { ApiError } from "@/lib/api";
import { displayDate, today } from "@/lib/individual-book";
import { integraApi, readPfx, type IntegraConfig } from "@/lib/integra-contador";
import { cleanTaxId, isValidCnpj, isValidCpf, maskCnpj, maskTaxId, onlyDigits } from "@/lib/masks";
import type { Person } from "./profile-context";

const portal = "https://www.gov.br/pt-br/servicos/cadastrar-ou-cancelar-procuracao-para-acesso-ao-e-cac";
const heading = "mb-3 flex items-center gap-2 text-base font-medium tracking-tight";
const hint = "text-sm leading-relaxed text-text-3";

export function IntegraPanel({ person, environment }: { person?: Person; environment?: "test" | "live" }) {
  const t = useTranslations("Integra");
  const live = (person?.environment ?? environment) === "live";
  const [state, setState] = useState<IntegraConfig | undefined>(person ? undefined : { state: "empty" });
  const [reload, retry] = useState(0);
  const [editing, edit] = useState(false);
  const [confirmRemove, confirm] = useState(false);
  const [busy, work] = useState(false);
  const [error, fail] = useState("");
  const [notice, notify] = useState("");
  const [cpf, setCpf] = useState("");
  const [cnpj, setCnpj] = useState("");
  const saved = state?.state === "saved" ? state : null;
  useEffect(() => {
    if (!person) return;
    const abort = new AbortController();
    integraApi
      .get(person.id, abort.signal)
      .then((value) => {
        if (!abort.signal.aborted) setState(value);
      })
      .catch(() => {
        if (!abort.signal.aborted) fail("loadError");
      });
    return () => abort.abort();
  }, [person?.id, reload]);
  function reset() {
    edit(false);
    setCpf("");
    setCnpj("");
    fail("");
    notify("");
    confirm(false);
  }
  function refresh() {
    reset();
    setState(undefined);
    retry((n) => n + 1);
  }
  async function perform(action: () => Promise<IntegraConfig>, message: string) {
    if (busy) return;
    fail("");
    notify("");
    work(true);
    try {
      const response = await action();
      setState(response);
      reset();
      notify(message);
    } catch (err) {
      const code = err instanceof ApiError ? err.status : 0;
      fail(
        code === 409
          ? "conflict"
          : code === 422
            ? "invalidCert"
            : code === 502
              ? "loginError"
              : code === 403
                ? "denied"
                : code === 400
                  ? "invalid"
                  : "failure",
      );
      confirm(false);
    } finally {
      work(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!person) return;
    const data = new FormData(event.currentTarget);
    const file = data.get("pfx");
    if (!isValidCpf(onlyDigits(cpf))) return fail("cpfError");
    if (!isValidCnpj(cleanTaxId(cnpj))) return fail("cnpjError");
    if (!(file instanceof File) || !/\.(pfx|p12)$/i.test(file.name) || !file.size || file.size > 262144)
      return fail("fileError");
    void perform(
      async () =>
        integraApi.save(person.id, {
          cpf: onlyDigits(cpf),
          contractor: cleanTaxId(cnpj),
          consumerKey: String(data.get("consumerKey")).trim(),
          consumerSecret: String(data.get("consumerSecret")).trim(),
          passphrase: String(data.get("passphrase")),
          pfx: await readPfx(file),
          revision: saved?.revision ?? "new",
          confirmLive: data.has("confirmLive"),
        }),
      live ? "saved" : "savedTest",
    );
  }
  const feedback = error ? (
    <div role="alert" className="space-y-2 text-sm text-danger">
      <p>{t(error)}</p>
      {["conflict", "loadError", "failure"].includes(error) && (
        <Button variant="secondary" size="sm" onClick={refresh}>
          {t("reload")}
        </Button>
      )}
    </div>
  ) : notice ? (
    <p role="status" className="text-sm text-accent">
      {t(notice)}
    </p>
  ) : null;
  if (!state)
    return (
      feedback ?? (
        <p role="status" className={hint}>
          {t("loading")}
        </p>
      )
    );
  const grant = !live
    ? "local"
    : !saved
      ? "pending"
      : !saved.grantChecked
        ? "unknown"
        : !saved.dctfUntil
          ? "missing"
          : saved.dctfUntil < today()
            ? "expired"
            : "granted";
  return (
    <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px]">
      <Card className="min-w-0 divide-y divide-border">
        <div className="flex items-start justify-between gap-3 p-5">
          <div className="space-y-1">
            <h2 className="font-semibold">
              {t(saved && !editing ? "connection" : editing ? "replace" : "start")}
            </h2>
            <p className={hint}>{t(live ? "liveHint" : "testHint")}</p>
          </div>
          <span
            className={
              "shrink-0 rounded-md border border-border px-2 py-1 text-xs font-medium " +
              (live ? "text-accent" : "text-warn")
            }
          >
            {t(live ? "live" : "test")}
          </span>
        </div>
        {state.state === "managed" ? (
          <div className="space-y-3 p-5">
            <p>{t("managed")}</p>
            {!state.mine && <p className={hint}>{t("other")}</p>}
          </div>
        ) : person && saved && !editing ? (
          <div className="space-y-5 p-5">
            {feedback}
            {!saved.mine && <p className="text-sm text-warn">{t("other")}</p>}
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {[
                [t("cpf"), "***.***.*" + saved.cpfEnd.slice(0, 2) + "-" + saved.cpfEnd.slice(2)],
                [t("cnpj"), maskCnpj(saved.contractor)],
                [t("validity"), displayDate(saved.certificateUntil.slice(0, 10))],
                [t("checked"), saved.checkedAt ? displayDate(saved.checkedAt.slice(0, 10)) : t("local")],
                ["Sicalc", !live ? t("local") : t(saved.expired || !saved.mine ? "blocked" : "available")],
                ["DCTFWeb", t(saved.dctfEnabled ? "available" : "blocked")],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-text-3">{label}</dt>
                  <dd className="mt-1 font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            {saved.expired && <p className="text-sm text-danger">{t("invalidCert")}</p>}
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
              {live && saved.mine && !saved.expired && (
                <Button
                  size="sm"
                  loading={busy}
                  onClick={() => perform(() => integraApi.check(person.id, saved.revision), "checkedNow")}
                >
                  {t("check")}
                </Button>
              )}
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  reset();
                  edit(true);
                }}
              >
                {t("replace")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-danger"
                disabled={busy}
                onClick={() => confirm(true)}
              >
                {t("remove")}
              </Button>
            </div>
            {live && saved.mine && !saved.expired && <p className="text-xs text-text-3">{t("cost")}</p>}
            {confirmRemove && (
              <Modal
                open
                title={t("remove")}
                onClose={() => {
                  if (!busy) confirm(false);
                }}
              >
                <p className="break-words text-sm">
                  {person.legalName} · {person.taxId}
                </p>
                <p className={hint}>{t("removeHint")}</p>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <Button variant="secondary" disabled={busy} onClick={() => confirm(false)}>
                    {t("cancel")}
                  </Button>
                  <Button
                    variant="danger"
                    loading={busy}
                    onClick={() => perform(() => integraApi.remove(person.id, saved.revision), "removed")}
                  >
                    {t("confirmRemove")}
                  </Button>
                </div>
              </Modal>
            )}
          </div>
        ) : (
          <form onSubmit={submit} autoComplete="off" className="ph-no-capture ph-mask" data-sentry-block>
            <fieldset disabled={busy || !person} className="min-w-0 divide-y divide-border">
              <div className="space-y-3 p-5">
                {editing && <p className="text-sm text-warn">{t("replaceHint")}</p>}
                <h3 className={heading}>
                  <UserRound size={17} />
                  {t("parties")}
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t("cpf")} hint={t("cpfHint")}>
                    {(props) => (
                      <Input
                        {...props}
                        inputMode="numeric"
                        required
                        placeholder="000.000.000-00"
                        value={cpf}
                        onChange={(e) => setCpf(maskTaxId(onlyDigits(e.target.value).slice(0, 11)))}
                      />
                    )}
                  </Field>
                  <Field label={t("cnpj")} hint={t("cnpjHint")}>
                    {(props) => (
                      <Input
                        {...props}
                        autoCapitalize="characters"
                        required
                        placeholder="00.000.000/0000-00"
                        value={cnpj}
                        onChange={(e) => setCnpj(maskCnpj(e.target.value))}
                      />
                    )}
                  </Field>
                </div>
              </div>
              <div className="p-5">
                <h3 className={heading}>
                  <KeyRound size={17} />
                  {t("credentials")}
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Consumer Key">
                    {(props) => (
                      <Input
                        {...props}
                        required
                        type="password"
                        autoComplete="new-password"
                        name="consumerKey"
                        maxLength={512}
                      />
                    )}
                  </Field>
                  <Field label="Consumer Secret">
                    {(props) => (
                      <Input
                        {...props}
                        required
                        type="password"
                        autoComplete="new-password"
                        name="consumerSecret"
                        maxLength={1024}
                      />
                    )}
                  </Field>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-text-3">{t("keyHint")}</p>
              </div>
              <div className="p-5">
                <h3 className={heading}>
                  <FileKey2 size={18} />
                  {t("a1")}
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t("file")} hint=".pfx / .p12 · 256 KB">
                    {(props) => (
                      <input
                        {...props}
                        required
                        type="file"
                        name="pfx"
                        accept=".pfx,.p12"
                        className="field block w-full min-w-0 truncate py-2 text-xs file:mr-2 file:cursor-pointer file:font-medium file:text-accent"
                      />
                    )}
                  </Field>
                  <Field label={t("passphrase")}>
                    {(props) => (
                      <Input
                        {...props}
                        type="password"
                        name="passphrase"
                        maxLength={512}
                        autoComplete="new-password"
                        required
                      />
                    )}
                  </Field>
                </div>
              </div>
              <div className="space-y-4 p-5">
                {live && (
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1 shrink-0" name="confirmLive" required />
                    {t("consent")}
                  </label>
                )}
                {feedback}
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <p className="flex max-w-xs items-start gap-2 text-xs leading-relaxed text-text-3">
                    <LockKeyhole size={15} className="shrink-0" />
                    {t("security")}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {editing && (
                      <Button variant="ghost" onClick={reset}>
                        {t("cancel")}
                      </Button>
                    )}
                    <Button type="submit" variant="accent" loading={busy}>
                      {t(live ? "save" : "saveTest")}
                    </Button>
                  </div>
                </div>
              </div>
            </fieldset>
          </form>
        )}
      </Card>
      <aside className="space-y-4">
        <Card className="space-y-4 p-5">
          <h2 className={heading}>
            <ShieldCheck className="text-accent" size={19} />
            {t("grant")}
          </h2>
          {state.state !== "managed" && (
            <div className="space-y-1 border-b border-border pb-4">
              <p className={"text-sm font-medium " + (grant === "granted" ? "text-accent" : "text-text-2")}>
                {t(grant)}
              </p>
              {saved?.dctfUntil && (
                <p className={hint}>
                  {t("until")} {displayDate(saved.dctfUntil)}
                </p>
              )}
            </div>
          )}
          <ol className="list-decimal space-y-3 pl-4 text-sm leading-relaxed text-text-2 marker:text-text-3">
            <li>{t("step1")}</li>
            <li>{t("step2")}</li>
            <li>{t("step3")}</li>
          </ol>
          <a
            href={portal}
            className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"
            target="_blank"
            rel="noreferrer"
          >
            {t("portal")}
            <ArrowUpRight size={15} />
          </a>
        </Card>
        <p className="px-1 text-xs leading-relaxed text-text-3">{t("sicalc")}</p>
        <Link
          href="/app/pessoa/irpf"
          className="inline-flex px-1 text-sm font-medium text-accent hover:underline"
        >
          {t("taxes")} →
        </Link>
      </aside>
    </div>
  );
}
