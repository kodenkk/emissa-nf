import { request, unwrap } from "./api";

export type Debt = {
  kind: "carne" | "inss" | "quota" | "rural";
  code: string;
  principal: number;
  due: string | null;
  confirmed: boolean;
  issue: "empty" | "settings" | "review" | "minimum" | "open" | "date" | "forecast" | "rate" | null;
  fingerprint: string;
  review: boolean;
  result: {
    days: number;
    fineRate: number;
    fine: number;
    interest: number | null;
    interestRate: number | null;
    total: number | null;
    series: { month: string; rate: number | null }[];
  } | null;
};
export type Settlement = {
  test: boolean;
  dctfEnabled: boolean;
  cpfEnd: string | null;
  filing: { receipt: string | null; started_at: string } | null;
  items: Debt[];
};
type Files = {
  pdf?: string;
  total?: number;
  receipt?: string;
  xml?: string;
  fingerprint?: string;
  summary?: string;
  confirmedAt?: string;
};
const base = (id: string) => "/companies/" + encodeURIComponent(id) + "/individual-book/";
export const settlementApi = {
  preview: async (id: string, period: string, date: string, signal: AbortSignal) =>
    unwrap(
      await request<{ data: Settlement }>(base(id) + "settlement?" + new URLSearchParams({ period, date }), {
        signal,
        cache: "no-store",
      }),
    ),
  perform: async (id: string, action: "guide" | "filing", payload: object) =>
    unwrap(
      await request<{ data: Files }>(base(id) + action, { method: "POST", body: JSON.stringify(payload) }),
    ),
};
export function downloadPdf(name: string, pdf: string) {
  const bytes = Uint8Array.from(atob(pdf), (c) => c.charCodeAt(0));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  link.download = name + ".pdf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
