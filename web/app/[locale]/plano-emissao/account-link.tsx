"use client";

import { ArrowRight } from "lucide-react";
import { issuanceOffer } from "@/lib/issuance-offer";
import { rememberLocale } from "@/components/locale-switcher";

export function AccountLink({ mode }: { mode: "login" | "signup" }) {
  const signup = mode === "signup";
  return (
    <a href={`/login?mode=${mode}&next=${encodeURIComponent(issuanceOffer.checkout)}`} onClick={() => rememberLocale("pt")}
      className={signup
        ? "mt-6 flex min-h-13 w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-3 font-semibold text-white hover:bg-info"
        : "rounded-lg border border-accent px-4 py-2.5 text-accent text-sm font-medium hover:bg-hover"}>
      {signup ? <>Criar conta <ArrowRight size={17} /></> : "Entrar"}
    </a>
  );
}
