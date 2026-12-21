"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { companies } from "@/lib/api";
import { individualKind, type IndividualKind } from "@/lib/issuer-kind";
import type { Company } from "@/lib/types";
import { today } from "@/lib/individual-book";

export type Person = Company & { issuerKind: IndividualKind };
type Profiles = {
  people: Person[];
  current?: Person;
  business: boolean;
  loading: boolean;
  failed: boolean;
  choose: (id: string) => void;
  refresh: () => void;
  period: string;
  changePeriod: (p: string) => void;
};
const Context = createContext<Profiles | null>(null);
export const useProfiles = () => useContext(Context);

export function ProfileBoundary({ children, path = "" }: { children: ReactNode; path?: string }) {
  const outer = useProfiles();
  const { tenantId, fiscalEnvironment } = useAuth();
  return outer ? (
    <>{children}</>
  ) : (
    <ProfileLoader path={path} key={tenantId + ":" + fiscalEnvironment}>
      {children}
    </ProfileLoader>
  );
}
function ProfileLoader({ children, path }: { children: ReactNode; path: string }) {
  const { can, tenantId, fiscalEnvironment } = useAuth();
  const allowed = can("nfse.companies.view") && !!tenantId;
  const key = "emissa:profile:" + tenantId + ":" + fiscalEnvironment;
  const [list, setList] = useState<Company[] | null>(null);
  const [selected, setSelected] = useState("");
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [period, changePeriod] = useState(() => today().slice(0, 7));
  const refresh = () => setRevision((v) => v + 1);
  const choose = useCallback(
    (id: string) => {
      setSelected(id);
      try {
        sessionStorage.setItem(key, id);
      } catch {}
    },
    [key],
  );
  const onRegistration = path.startsWith("/app/companies") ? path : "";
  useEffect(() => {
    if (!allowed) return;
    const abort = new AbortController();
    async function read() {
      const rows: Company[] = [];
      let cursor: string | undefined;
      do {
        const page = await companies.list({ cursor, limit: 100 }, abort.signal);
        if (abort.signal.aborted) return;
        rows.push(...page.items);
        cursor = page.hasMore ? (page.nextCursor ?? undefined) : undefined;
      } while (cursor);
      const profile = rows.find(
        (row) => onRegistration === "/app/companies/" + row.id && individualKind(row.issuerKind),
      );
      if (profile) choose(profile.id);
      else
        try {
          setSelected(sessionStorage.getItem(key) ?? "");
        } catch {}
      setList(rows);
      setFailed(false);
    }
    void read().catch(() => {
      if (!abort.signal.aborted) setFailed(true);
    });
    return () => abort.abort();
  }, [allowed, key, revision, onRegistration, choose]);
  const people = (allowed ? (list ?? []) : []).filter(
    (item): item is Person => !!individualKind(item.issuerKind),
  );
  const current = people.find((row) => row.id === selected) ?? people[0];
  return (
    <Context.Provider
      value={{
        people,
        current,
        business: !!list?.some((item) => !individualKind(item.issuerKind)),
        loading: allowed && !list && !failed,
        failed,
        choose,
        refresh,
        period,
        changePeriod,
      }}
    >
      {children}
    </Context.Provider>
  );
}
