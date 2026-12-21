"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { toCents, type Details, type Row } from "@/lib/individual-book";
import type { IndividualKind } from "@/lib/issuer-kind";
import { useProfiles, type Person } from "./profile-context";

function Money({ name, d }: { name: keyof Details; d: Details }) {
  const t = useTranslations("Fiscal");
  const value = d[name];
  return (
    <label>
      <span className="field-label">{t(name)} (R$)</span>
      <input
        type="number"
        className="field w-full"
        name={name}
        min="0.01"
        max={name === "carry" ? 9.99 : 999999999999.99}
        step="0.01"
        placeholder="0,00"
        defaultValue={typeof value === "number" ? (value / 100).toFixed(2) : ""}
      />
    </label>
  );
}
function Choice({ name, d, options }: { name: keyof Details; d: Details; options: string[] }) {
  const t = useTranslations("Fiscal");
  return (
    <label>
      <span className="field-label">{t(name)}</span>
      <select name={name} className="field w-full" defaultValue={String(d[name] ?? options[0])}>
        {options.map((option) => (
          <option key={option} value={option}>
            {t(option || "infer")}
          </option>
        ))}
      </select>
    </label>
  );
}
export function PaymentFields({ details: d, profile }: { details: Details; profile: IndividualKind }) {
  const t = useTranslations("Fiscal");
  if (d.kind === "expense")
    return profile === "pfae_rental" ? (
      <p className="text-xs text-text-3 sm:col-span-2">{t("rentHint")}</p>
    ) : (
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="deductible" defaultChecked={d.deductible} />
        {t(profile === "prpf" ? "ruralExpense" : "bookExpense")}
      </label>
    );
  return (
    <div className="space-y-3 border-t border-border pt-4 sm:col-span-2">
      <h3 className="text-sm font-medium">{t("classification")}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <Choice d={d} name="payer" options={["", "pf", "pj", "foreign", "excluded"]} />
        {profile !== "pfae_rental" && (
          <label>
            <span className="field-label">{t(profile === "prpf" ? "saleDate" : "serviceDate")}</span>
            <input
              className="field w-full"
              name="operationOn"
              type="date"
              min="2000-01-01"
              max="2099-12-31"
              defaultValue={d.operationOn}
            />
          </label>
        )}
        {profile === "prpf" && <Choice d={d} name="collector" options={["", "own", "buyer"]} />}
        <Money name="gross" d={d} />
        <Money name="irrf" d={d} />
        {profile === "pfae_services" && <Money name="retained" d={d} />}
        {profile === "pfae_rental" && <Money name="rentExclusion" d={d} />}
      </div>
      <p className="text-xs leading-relaxed text-text-3">
        {t("grossHint")} {t("hint_" + profile)}
      </p>
    </div>
  );
}

type Props = {
  rows: Row[];
  person: Person;
  row: Row;
  save: (row: Row) => void;
  busy: boolean;
  error: string;
  close: () => void;
};
export function TaxEditor({ person, rows, row, save, busy, error, close }: Props) {
  const profiles = useProfiles();
  const t = useTranslations("Fiscal");
  const d = row.details,
    annual = d.kind === "tax";
  const [linked, setLinked] = useState<string[]>(
    d.links ??
      rows.find((r) => r.details.kind === "tax" && r.details.period === d.period?.slice(0, 4))?.details
        .links ??
      [],
  );
  const others = (profiles?.people ?? []).filter((p) => p.id !== person.id);
  const includes = (kind: string) =>
    person.issuerKind === kind || others.some((p) => linked.includes(p.id) && p.issuerKind === kind);
  const rural = includes("prpf");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const details: Details = { name: d.kind, kind: d.kind, period: d.period };
    if (annual) details.links = linked.filter((id) => others.some((p) => p.id === id));
    new FormData(event.currentTarget).forEach((raw, key) => {
      const value = String(raw);
      if (!value) return;
      Object.assign(details, {
        [key]: ["plan", "method", "regime"].includes(key)
          ? value
          : key === "dependents"
            ? Number(value)
            : toCents(value),
      });
    });
    save({ ...row, details });
  }
  return (
    <Modal
      open
      wide
      title={t(d.kind) + " · " + d.period}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <p className="text-sm leading-relaxed text-text-3 sm:col-span-2">
            {t(annual ? "annualHint" : "monthHint")}
          </p>
          {annual ? (
            <>
              {!!others.length && (
                <div className="space-y-2 rounded-lg border border-border p-3 sm:col-span-2">
                  <p className="text-sm font-medium">{t("sameCpf")}</p>
                  <p className="text-xs text-text-3">{t("linkedHint")}</p>
                  {others.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={linked.includes(p.id)}
                        onChange={(e) =>
                          setLinked(e.target.checked ? [...linked, p.id] : linked.filter((x) => x !== p.id))
                        }
                      />
                      {p.legalName} · {p.taxId}
                    </label>
                  ))}
                </div>
              )}
              <label>
                <span className="field-label">{t("dependents")}</span>
                <input
                  className="field w-full"
                  name="dependents"
                  type="number"
                  min={0}
                  max={100}
                  defaultValue={d.dependents ?? 0}
                />
              </label>
              {includes("pfae_services") && <Choice d={d} name="plan" options={["standard", "simple"]} />}
              {rural && (
                <>
                  <Choice d={d} name="regime" options={["general", "special", "payroll"]} />
                  <Choice d={d} name="method" options={["actual", "limit"]} />
                  <Money d={d} name="loss" />
                  <p className="text-xs leading-relaxed text-warn sm:col-span-2">{t("ruralHint")}</p>
                </>
              )}
              <Money d={d} name="otherIncome" />
              <Money d={d} name="otherTax" />
              <Money d={d} name="annualPaid" />
              <Money d={d} name="deductions" />
              <Money d={d} name="carry" />
            </>
          ) : (
            <>
              <Money d={d} name="pension" />
              <Money d={d} name="alimony" />
              <Money d={d} name="carnePaid" />
              {(rural || includes("pfae_services") || !!d.inssPaid) && <Money d={d} name="inssPaid" />}
              {(rural || !!d.ruralPaid) && <Money d={d} name="ruralPaid" />}
              {(rural || includes("pfae_services") || !!d.otherBase) && <Money d={d} name="otherBase" />}
              {(rural || !!d.ruralBase) && <Money d={d} name="ruralBase" />}
            </>
          )}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button variant="ghost" onClick={close}>
              {t("cancel")}
            </Button>
            <Button type="submit" variant="accent" loading={busy}>
              {t("save")}
            </Button>
          </div>
        </fieldset>
        {!!error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
