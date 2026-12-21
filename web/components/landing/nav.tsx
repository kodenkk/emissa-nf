"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations, useLocale } from "next-intl";
import { cn } from "@/lib/utils";
import { NotaPFWordmark } from "@/components/ui/notapf-logo";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { REPO_URL } from "@/lib/repo";

const navLinks: { key: string; href: string; locale?: string }[] = [
  { key: "product", href: "#pessoa-fisica" },
  { key: "companies", href: "/empresas#empresas" },
  { key: "api", href: "/empresas#sdks" },
  { key: "pricing", href: "/empresas#pricing" },
  { key: "integrations", href: "/integrations" },
  { key: "docs", href: "/docs" },
  // The blog exists in Portuguese only, so it always opens /pt/blog.
  { key: "blog", href: "/blog", locale: "pt" },
];

export function Nav() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const t = useTranslations("Nav");
  const locale = useLocale();

  return (
    <nav
      className={cn(
        "sticky top-0 z-50 border-b border-border-soft",
        "bg-bg/90 backdrop-blur-md"
      )}
    >
      <div className="mx-auto flex max-w-[1200px] items-center justify-between px-6 py-4 sm:px-10">
        <div className="flex items-center gap-8">
          <Link href={`/${locale}`}>
            <NotaPFWordmark />
          </Link>

          {/* Desktop nav links */}
          <div className="hidden lg:flex items-center gap-4 xl:gap-6">
            {navLinks.map((link) => (
              <a
                key={link.key}
                href={`/${link.locale ?? locale}${link.href}`}
                className="text-[14px] text-accent transition-colors hover:text-info"
              >
                {t(link.key)}
              </a>
            ))}
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[14px] text-accent transition-colors hover:text-info"
            >
              {t("github")}
            </a>
          </div>
        </div>

        {/* Right */}
        <div className="hidden lg:flex items-center gap-5">
          <LocaleSwitcher />
          <Link
            href="/login?mode=login"
            className="text-[14px] text-accent transition-colors hover:text-info"
          >
            {t("signIn")}
          </Link>
          <Link
            href="/login?mode=signup&next=%2Fapp%2Fcompanies%3Fnew%3D1"
            className="inline-flex items-center justify-center bg-accent text-white px-4 py-2 rounded-[7px] font-medium text-[14px] transition-[color,background-color,border-color,opacity,transform,box-shadow] hover:opacity-90 hover:scale-[1.02] active:scale-[0.98]"
          >
            {t("startFree")}
          </Link>
        </div>

        {/* Mobile toggle */}
        <button
          className="lg:hidden flex flex-col justify-center items-center -mr-2 size-11 gap-1.5"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-expanded={mobileOpen}
          aria-label={t("menu")}
        >
          <span
            className={cn(
              "w-4 h-[1.5px] bg-text-2 transition-[transform,opacity] duration-200",
              mobileOpen && "rotate-45 translate-y-[3.25px]"
            )}
          />
          <span
            className={cn(
              "w-4 h-[1.5px] bg-text-2 transition-[transform,opacity] duration-200",
              mobileOpen && "-rotate-45 -translate-y-[3.25px]"
            )}
          />
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="absolute top-full left-0 right-0 max-h-[calc(100dvh-76px)] overflow-auto bg-bg border-b border-border-soft lg:hidden">
          <div className="flex flex-col px-6 sm:px-10 py-4 gap-3">
            {navLinks.map((link) => (
              <a
                key={link.key}
                href={`/${link.locale ?? locale}${link.href}`}
                className="text-[14px] text-text-2 hover:text-text py-2"
                onClick={() => setMobileOpen(false)}
              >
                {t(link.key)}
              </a>
            ))}
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[14px] text-text-2 hover:text-text py-2"
              onClick={() => setMobileOpen(false)}
            >
              {t("github")}
            </a>
            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-border-soft mt-1">
              <LocaleSwitcher />
              <Link
                href="/login?mode=login"
                className="text-[14px] text-text-2"
                onClick={() => setMobileOpen(false)}
              >
                {t("signIn")}
              </Link>
              <Link
                href="/login?mode=signup&next=%2Fapp%2Fcompanies%3Fnew%3D1"
                className="inline-flex items-center justify-center bg-accent text-white px-4 py-2 rounded-[7px] font-medium text-[14px]"
                onClick={() => setMobileOpen(false)}
              >
                {t("startFree")}
              </Link>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
