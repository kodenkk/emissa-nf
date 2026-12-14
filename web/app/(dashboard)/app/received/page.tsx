"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, Download, Inbox } from "lucide-react";
import { collectAll, companies as companiesApi } from "@/lib/api";
import { saveBlob } from "@/lib/download";
import { maskTaxId } from "@/lib/masks";
import { isoDay, periodBounds, receivedNfse, type ReceivedNfse } from "@/lib/received-nfse";
import type { Company } from "@/lib/types";
import { useCursorPagination } from "@/lib/use-cursor-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, DataTableSkeleton, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";

const PAGE_SIZE = 50;

/** NFS-e other companies issued to one of yours, read from the national portal feed. */
export default function ReceivedNfsePage() {
  const t = useTranslations("ReceivedNfse");
  const locale = useLocale() === "pt" ? "pt-BR" : "en-US";
  const [companyList, setCompanyList] = useState<Company[] | null>(null);
  const [companiesFailed, setCompaniesFailed] = useState(false);
  const [companyId, setCompanyId] = useState("");
  const [from, setFrom] = useState(() => { const now = new Date(); return isoDay(new Date(now.getFullYear(), now.getMonth(), 1)); });
  const [to, setTo] = useState(() => isoDay(new Date()));
  const [downloadFailed, setDownloadFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    collectAll((cursor) => companiesApi.list({ cursor, limit: 100 }, abort.signal))
      .then((rows) => { if (abort.signal.aborted) return; setCompanyList(rows); setCompanyId((current) => current || rows[0]?.id || ""); })
      .catch(() => { if (!abort.signal.aborted) setCompaniesFailed(true); });
    return () => abort.abort();
  }, []);

  const { items, loading, loadingMore, hasMore, error, loadMore } = useCursorPagination<ReceivedNfse>(
    (cursor, signal) => (companyId ? receivedNfse.list(companyId, { ...periodBounds(from, to), limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) }, signal) : Promise.resolve({ items: [], hasMore: false, nextCursor: null })),
    [companyId, from, to],
  );

  const money = (value: number | null) => (value === null ? "—" : value.toLocaleString(locale, { style: "currency", currency: "BRL" }));
  const day = (value: string | null) => (value ? new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString(locale) : "—");

  const download = async (note: ReceivedNfse, kind: "xml" | "pdf") => {
    setDownloadFailed(false);
    try {
      const blob = await receivedNfse.file(companyId, note.id, kind);
      saveBlob(blob, `nfse-recebida-${note.number ?? note.accessKey}.${kind}`);
    } catch {
      setDownloadFailed(true);
    }
  };

  const columns: Column<ReceivedNfse>[] = [
    {
      id: "issuer",
      header: t("columns.issuer"),
      primary: true,
      cell: (note) => (
        <div className="min-w-0">
          <p className="truncate">{note.issuer.name ?? "—"}</p>
          <p className="font-mono text-[12px] text-text-3">{note.issuer.taxId ? maskTaxId(note.issuer.taxId) : "—"}</p>
        </div>
      ),
    },
    { id: "number", header: t("columns.number"), cell: (note) => <span className="font-mono">{note.number ?? "—"}</span> },
    { id: "issuedAt", header: t("columns.issuedAt"), cell: (note) => day(note.issuedAt ?? note.generatedAt) },
    { id: "competence", header: t("columns.competence"), cell: (note) => day(note.competenceDate) },
    { id: "amount", header: t("columns.amount"), align: "right", cell: (note) => <span className="font-mono">{money(note.amount)}</span> },
    {
      id: "status",
      header: t("columns.status"),
      cell: (note) => (
        <div className="flex flex-wrap gap-1.5">
          {note.cancelled && <Badge variant="danger">{t("cancelled")}</Badge>}
          <Badge variant="gray" dot={false}>{t(`role.${note.role}`)}</Badge>
        </div>
      ),
    },
    {
      id: "actions",
      header: t("columns.actions"),
      action: true,
      cell: (note) => (
        <div className="flex gap-1.5">
          <Button variant="ghost" size="sm" onClick={() => void download(note, "pdf")} aria-label={`${t("pdf")} ${note.number ?? note.accessKey}`}><Download size={14} aria-hidden /> {t("pdf")}</Button>
          <Button variant="ghost" size="sm" onClick={() => void download(note, "xml")} aria-label={`${t("xml")} ${note.number ?? note.accessKey}`}><Download size={14} aria-hidden /> {t("xml")}</Button>
        </div>
      ),
    },
  ];

  const notes = items ?? [];
  const noCompanies = companyList !== null && companyList.length === 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      <div className="dash-in flex flex-wrap gap-4">
        <label className="flex flex-col gap-1.5 text-[12.5px] text-text-3">
          {t("company")}
          <Select value={companyId} onChange={(event) => setCompanyId(event.target.value)} disabled={!companyList?.length}>
            {(companyList ?? []).map((company) => (
              <option key={company.id} value={company.id}>{company.tradeName || company.legalName} · {maskTaxId(company.taxId)}</option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5 text-[12.5px] text-text-3">
          {t("from")}
          <Input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5 text-[12.5px] text-text-3">
          {t("to")}
          <Input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
        </label>
      </div>

      {downloadFailed && (
        <div role="alert" className="banner banner-danger">
          <AlertTriangle size={16} aria-hidden className="mt-0.5 flex-none" />
          <span className="text-[13.5px]">{t("downloadFailed")}</span>
        </div>
      )}

      <Card className="dash-in dash-in-1 overflow-hidden" aria-live="polite">
        {companiesFailed || (error !== null && notes.length === 0) ? (
          <EmptyState icon={AlertTriangle} tone="danger" title={t("error")} />
        ) : noCompanies ? (
          <EmptyState icon={Inbox} title={t("noCompanies")} />
        ) : companyList === null || loading ? (
          <DataTableSkeleton label={t("loading")} />
        ) : notes.length === 0 ? (
          <EmptyState icon={Inbox} title={t("empty")} description={t("emptyHint")} />
        ) : (
          <DataTable columns={columns} rows={notes} rowKey={(note) => note.id} caption={t("caption")} />
        )}
      </Card>

      {error !== null && notes.length > 0 && (
        <div role="alert" className="banner banner-danger">
          <AlertTriangle size={16} aria-hidden className="mt-0.5 flex-none" />
          <span className="text-[13.5px]">{t("error")}</span>
        </div>
      )}

      {hasMore && (
        <Button variant="ghost" className="self-center" onClick={() => void loadMore()} disabled={loadingMore}>
          {t("loadMore")}
        </Button>
      )}
    </div>
  );
}
