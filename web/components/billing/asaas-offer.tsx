"use client";

import { useEffect, useRef, useState } from "react";
import { CreditCard, ReceiptText } from "lucide-react";
import { billing, type AsaasOffer } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useBillingEnabled } from "@/lib/deployment-config-context";
import { issuanceOffer } from "@/lib/issuance-offer";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function useAsaasOffer(onChange?: () => void) {
  const { tenantId, can } = useAuth();
  const enabled = useBillingEnabled() && can("billing.view");
  const [offer, setOffer] = useState<AsaasOffer | null>(null);
  const [revision, setRevision] = useState(0);
  const callback = useRef(onChange);
  useEffect(() => { callback.current = onChange; }, [onChange]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    const fetchStatus = async () => {
      try {
        const value = await billing.asaas(controller.signal);
        if (controller.signal.aborted) return;
        setOffer(value);
        if (value.enabled && value.status === "pending" && attempts++ < 12 && callback.current) {
          timer = setTimeout(fetchStatus, 4000);
        } else if (value.enabled && value.status === "active" && attempts > 0) {
          callback.current?.();
        }
      } catch {
        if (!controller.signal.aborted) setOffer(null);
      }
    };
    void fetchStatus();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [enabled, tenantId, revision]);
  return { offer, refresh: () => setRevision(n => n + 1) };
}

type Props = {
  offer: Extract<AsaasOffer, { enabled: true }>;
  onRefresh: () => void;
  redirect: (url: string) => void;
};

export function AsaasOfferCard({ offer, onRefresh, redirect }: Props) {
  const { can, fiscalEnvironment } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef("");
  const active = offer.status === "active";
  const pending = offer.status === "pending";
  const available = offer.status === "available";
  const canManage = can("billing.manage") && (offer.sandbox || fiscalEnvironment === "live");
  const matches = offer.amount === issuanceOffer.monthlyCents && offer.notes === issuanceOffer.monthlyNotes;

  async function submit() {
    if (!canManage || busy || !matches) return;
    setBusy(true);
    setError("");
    try {
      if (active) {
        await billing.cancelAsaas();
        setConfirming(false);
        onRefresh();
      } else {
        key.current ||= crypto.randomUUID();
        const { url } = await billing.subscribeAsaas(key.current);
        const expected = offer.sandbox ? "https://sandbox.asaas.com" : "https://asaas.com";
        const target = new URL(url);
        if (target.origin !== expected || target.pathname !== "/checkoutSession/show" || !target.searchParams.get("id")) throw new Error();
        redirect(url);
      }
    } catch {
      setError(active ? "Não foi possível confirmar o cancelamento. Atualize o status antes de tentar de novo." :
        "Não foi possível abrir o checkout. Atualize o status para conferir se há um pagamento em andamento.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card variant="accent" role="region" aria-label={issuanceOffer.title} className="flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ReceiptText size={24} className="shrink-0 text-accent" aria-hidden />
          <h2 className="text-base font-semibold">{issuanceOffer.title}</h2>
        </div>
        <p className="flex items-baseline gap-1.5 text-sm text-text-2">
          <strong className="text-2xl font-semibold tracking-tight text-accent">{issuanceOffer.price}</strong>{" "}por mês
        </p>
      </div>
      <div className="space-y-1 text-sm text-text-2">
        <p><strong>{issuanceOffer.monthlyNotes} notas por mês</strong> para a conta. {issuanceOffer.guidance}</p>
        <p>Renovação mensal no cartão de crédito pelo Asaas. Cancele a renovação quando quiser.</p>
        {offer.sandbox && <p className="font-medium text-warn">Ambiente de teste do Asaas. Use apenas dados de teste.</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p role="status" className="text-sm font-medium">
          {!matches ? "Oferta desatualizada. Atualize a página." : active ? "Assinatura ativa no Asaas" :
            pending ? "Aguardando confirmação do Asaas" : available ? "Você confirma a assinatura no Asaas." :
            "Esta conta já tem um plano ou pagamento em andamento."}
        </p>
        {canManage && matches && (available || pending) && (
          <Button variant="accent" loading={busy} onClick={() => void submit()}>
            <CreditCard size={17} aria-hidden />{pending ? "Retomar checkout" : "Assinar pelo Asaas"}
          </Button>
        )}
        {canManage && active && !confirming && (
          <Button variant="secondary" onClick={() => setConfirming(true)}>Cancelar renovação</Button>
        )}
      </div>
      {confirming && active && (
        <div className="space-y-3 text-sm">
          <p>Quer encerrar as próximas cobranças? Seu acesso continua até o fim do período pago.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>Manter assinatura</Button>
            <Button variant="accent" loading={busy} onClick={() => void submit()}>Confirmar cancelamento</Button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {(pending || error) && <button className="self-start text-sm text-accent underline" onClick={onRefresh}>Atualizar status</button>}
    </Card>
  );
}
