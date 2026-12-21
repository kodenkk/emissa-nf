"use client";

import { notFound, useParams } from "next/navigation";
import { IndividualDashboard } from "@/components/individual/dashboard";

export default function PersonalPage() {
  const { section } = useParams<{ section: string }>();
  if (!["atividade", "notas", "financeiro", "agenda", "irpf", "contatos", "integra-contador"].includes(section)) notFound();
  return <IndividualDashboard section={section} />;
}
