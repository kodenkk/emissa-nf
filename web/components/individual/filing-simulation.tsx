"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { settlementApi } from "@/lib/settlement";
import { saveBlob } from "@/lib/download";
import type { Person } from "./profile-context";

type Form = "DIRPF" | "DCTFWeb";
type Preview = { form: Form; summary: string; fingerprint: string; receipt?: string; confirmedAt?: string };

export function FilingSimulation({ person, period }: { person: Person; period: string }) {
  const t = useTranslations("Settlement");
  const [review, setReview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const reference = (form: Form) => (form === "DIRPF" ? period.slice(0, 4) : period);
  async function simulate(form: Form, prior?: Preview) {
    if (busy || person.environment !== "test") return;
    setError(false);
    setBusy(true);
    try {
      const result = await settlementApi.perform(person.id, "filing", {
        period,
        form,
        ...(prior
          ? {
              action: "simulate-send",
              fingerprint: prior.fingerprint,
              confirmation: "SIMULAR " + form + " " + reference(form),
            }
          : { action: "simulate-review" }),
      });
      if (!result.summary || !result.fingerprint || (prior && !result.receipt)) throw Error();
      setReview({
        form,
        summary: result.summary,
        fingerprint: result.fingerprint,
        receipt: result.receipt,
        confirmedAt: result.confirmedAt,
      });
    } catch {
      setReview(undefined);
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-2">
      <p className="text-xs text-warn">{t("localOnly")}</p>
      <div className="flex flex-wrap gap-2">
        {(["DIRPF", "DCTFWeb"] as const).map((form) => (
          <Button key={form} size="sm" disabled={busy} onClick={() => simulate(form)}>
            {t("simulateForm", { form })} · {reference(form)}
          </Button>
        ))}
      </div>
      {error && (
        <p className="text-sm text-danger" role="alert">
          {t("simulationError")}
        </p>
      )}
      {review && (
        <Modal
          open
          title={t("simulateForm", { form: review.form })}
          onClose={() => {
            if (!busy) setReview(undefined);
          }}
        >
          <div className="space-y-3">
            <p className="font-medium">{person.legalName}</p>
            <pre className="whitespace-pre-wrap break-words rounded-lg border border-border p-3 text-xs leading-relaxed">
              {review.summary}
            </pre>
            {review.receipt ? (
              <>
                <p role="status" className="text-sm">
                  {t("testReceipt")} · {review.receipt}
                </p>
                <Button
                  size="sm"
                  onClick={() => {
                    const content = [
                      review.summary,
                      person.legalName,
                      t("testReceipt") + " " + review.receipt,
                      review.confirmedAt,
                      review.fingerprint,
                    ].join("\n");
                    saveBlob(
                      new Blob([content], { type: "text/plain;charset=utf-8" }),
                      review.form + "-" + review.receipt + ".txt",
                    );
                  }}
                >
                  {t("downloadSimulation")}
                </Button>
              </>
            ) : (
              <Button variant="accent" loading={busy} onClick={() => simulate(review.form, review)}>
                {t("confirmSimulation")}
              </Button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
