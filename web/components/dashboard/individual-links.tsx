"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { Company } from "@/lib/types";

export function IndividualLinks({ profiles }: { profiles: Company[] }) {
  const t = useTranslations("Individual");
  if (!profiles.length) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {profiles.map((person) => (
        <Link
          key={person.id}
          href={"/app/companies/" + person.id + "#emitir"}
          className="rounded-xl border border-border bg-surface p-5 hover:border-accent"
        >
          <span className="eyebrow">{t(person.issuerKind!)}</span>
          <p className="my-2 break-words font-medium">{person.legalName}</p>
          <span className="text-sm text-accent">
            {t("issue")} · {person.issuerKind === "prpf" ? "NF-e" : "NFS-e"} →
          </span>
        </Link>
      ))}
    </div>
  );
}
