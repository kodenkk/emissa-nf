import { idPath, query, request, toPage, type Page } from "./api";

/** How the company appears on a note someone else issued. */
export type ReceivedNfseRole = "taker" | "intermediary" | "other";

/** An NFS-e someone else issued to the company, as the national portal feed brought it. */
export interface ReceivedNfse {
  id: string;
  accessKey: string;
  nsu: number;
  generatedAt: string;
  role: ReceivedNfseRole;
  cancelled: boolean;
  number: string | null;
  issuedAt: string | null;
  competenceDate: string | null;
  issuer: { taxId: string | null; name: string | null };
  amount: number | null;
  netAmount: number | null;
  serviceCode: string | null;
  description: string | null;
}

type ListBody<T> = { data: T[]; pagination?: { limit?: number; hasMore?: boolean; nextCursor?: string | null } };

export interface ReceivedNfseQuery { from?: string; to?: string; cursor?: string; limit?: number }

export const receivedNfse = {
  list: async (companyId: string, params: ReceivedNfseQuery = {}, signal?: AbortSignal): Promise<Page<ReceivedNfse>> =>
    toPage(await request<ListBody<ReceivedNfse>>(`/companies/${idPath(companyId)}/received-nfse${query(params)}`, { signal })),
  file: (companyId: string, id: string, kind: "xml" | "pdf") =>
    request<Blob>(`/companies/${idPath(companyId)}/received-nfse/${idPath(id)}/${kind}`, {}, true),
};

/** First and last instant of a day range typed as YYYY-MM-DD, in the browser's time zone. */
export function periodBounds(from: string, to: string): { from?: string; to?: string } {
  const start = from ? new Date(`${from}T00:00:00`) : null;
  const end = to ? new Date(`${to}T23:59:59.999`) : null;
  return {
    ...(start && !Number.isNaN(start.getTime()) ? { from: start.toISOString() } : {}),
    ...(end && !Number.isNaN(end.getTime()) ? { to: end.toISOString() } : {}),
  };
}

/** YYYY-MM-DD of a local date. */
export function isoDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
