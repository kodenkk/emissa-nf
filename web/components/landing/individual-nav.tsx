"use client";

import { useState, useRef, useEffect } from "react";
import { Menu, X, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { NotaPFWordmark } from "@/components/ui/notapf-logo";

const links = [
  ["Para quem é", "#pessoa-fisica"],
  ["Como funciona", "#como-funciona"],
  ["Simulação", "#simulacao"],
  ["Guias", "#guias"],
  ["Plano", "#plano"],
  ["Dúvidas", "#faq"],
];

export function IndividualNav() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("");
  const nav = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const sections = links.map(([, href]) => document.querySelector(href));
    function updateLocation() {
      const marker = Math.max(100, window.innerHeight * 0.35);
      const index = sections.findLastIndex(section => section && section.getBoundingClientRect().top <= marker);
      setActive(links[index]?.[1] ?? "");
    }
    updateLocation();
    window.addEventListener("scroll", updateLocation, { passive: true });
    window.addEventListener("resize", updateLocation);
    return () => {
      window.removeEventListener("scroll", updateLocation);
      window.removeEventListener("resize", updateLocation);
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    function closeOutside(event: Event) {
      if (!nav.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [open]);
  return (
    <nav ref={nav} className="relative mx-auto flex h-17 max-w-[1248px] items-center justify-between gap-3 px-5 sm:px-10 lg:h-20"
      onKeyDown={e => {
        if (e.key === "Escape" && open) {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
      onClick={e => { if ((e.target as Element).closest("a")) setOpen(false); }}>
      <a href="#inicio" className="mr-auto w-24 sm:w-29"><NotaPFWordmark /></a>
      <button type="button" ref={trigger} aria-label={open ? "Fechar menu" : "Abrir menu"} aria-expanded={open} aria-controls="menu-principal"
        onClick={() => setOpen(!open)} className="order-last -mr-2 grid size-11 shrink-0 place-items-center text-info lg:hidden">
        {open ? <X /> : <Menu />}
      </button>
      <div id="menu-principal" className={(open ? "flex" : "hidden") + " absolute inset-x-0 top-full flex-col border-b border-border bg-white px-5 pb-4 text-[15px] font-medium shadow-lg sm:px-10 lg:static lg:mr-auto lg:flex lg:flex-row lg:gap-7 lg:border-none lg:p-0 lg:shadow-none xl:gap-9"}>
        {links.map(([label, href]) => (
          <a key={href} href={href} aria-current={active === href ? "location" : undefined}
            className="flex min-h-11 items-center underline-offset-8 hover:text-accent aria-[current=location]:text-accent aria-[current=location]:underline">
            {label}
          </a>
        ))}
        <Link href="/login?mode=signup" className="flex min-h-11 items-center font-semibold text-accent sm:hidden">Criar conta grátis</Link>
      </div>
      <Link href="/login?mode=login" className="inline-flex min-h-11 items-center px-2 text-[15px] font-semibold text-accent hover:underline sm:mr-3">Entrar</Link>
      <Link href="/login?mode=signup" className="hidden min-h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-semibold text-white transition-colors hover:bg-info sm:inline-flex">
        Criar conta <ArrowUpRight size={17} />
      </Link>
    </nav>
  );
}
