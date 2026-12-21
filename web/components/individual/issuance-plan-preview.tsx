import { ReceiptText } from "lucide-react";
import { Card } from "@/components/ui/card";
import { issuanceOffer } from "@/lib/issuance-offer";
import { useAsaasOffer } from "@/components/billing/asaas-offer";
import Link from "next/link";

export function DashboardIssuancePlan() {
  const { offer } = useAsaasOffer();
  return <IssuancePlanPreview available={offer?.enabled} />;
}

export function IssuancePlanPreview({ available = false }: { available?: boolean }) {
  return (
    <Card
      variant="accent"
      role="region"
      aria-label={issuanceOffer.title}
      className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center md:justify-between md:gap-6"
    >
      <div className="flex items-center gap-4">
        <ReceiptText size={26} strokeWidth={1.6} aria-hidden="true" className="hidden shrink-0 text-accent sm:block" />
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="text-base font-semibold tracking-tight">{issuanceOffer.title}</h2>
            <span className="rounded-full border border-accent/30 px-2 py-0.5 text-xs font-medium text-accent">
              {available ? "20 notas por mês" : "Em breve"}
            </span>
          </div>
          <p className="mt-1.5 text-pretty text-sm font-medium text-text">{issuanceOffer.guidance}</p>
          {available ? <Link className="mt-2 inline-flex text-sm font-semibold text-accent hover:underline" href={issuanceOffer.checkout}>Ver assinatura no Asaas</Link> :
            <p className="mt-1 text-pretty text-sm text-text-3">Este plano ainda não está disponível para contratação e não gera cobranças.</p>}
        </div>
      </div>
      <p className="flex shrink-0 items-baseline gap-1.5">
        <strong className="text-2xl font-semibold tracking-tight text-accent">{issuanceOffer.price}</strong>{" "}
        <span className="text-sm text-text-3">{issuanceOffer.period}</span>
      </p>
    </Card>
  );
}
