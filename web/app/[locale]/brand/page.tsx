import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Download } from "lucide-react";
import { NotaPFWordmark } from "@/components/ui/notapf-logo";
import { pageMetadata, seoLocale } from "@/lib/seo";

const copy = {
  pt: {
    title: "Identidade visual",
    description: "Baixe o logotipo e o símbolo da NotaPF em SVG e PNG. Consulte as cores, a tipografia e as orientações para usar a marca em sites e materiais impressos.",
    download: "Baixar kit completo",
    logo: "Logotipo",
    intro: "A dobra no canto do papel azul destaca as letras PF. Use o logotipo completo sempre que houver espaço.",
    light: "Fundo claro", dark: "Fundo escuro", symbol: "Símbolo", mono: "Uma cor",
    rules: "Use o logotipo a partir de 96 px de largura. Deixe ao redor um espaço livre de pelo menos a altura da dobra do papel. Preserve as proporções e as cores.",
    small: "Em áreas menores, use o símbolo. Abaixo de 40 px, escolha o ícone compacto PF. O menor tamanho é 16 px.",
    colors: "Cores", names: ["Azul", "Petróleo", "Azul-marinho", "Branco"],
    pairs: "No logotipo principal, use petróleo para “Nota”, branco para “PF” e azul para o papel com a dobra em azul-marinho.",
    type: "Tipografia",
    letters: "O nome foi desenhado em curvas. Use o arquivo vetorial para reproduzi-lo. Na interface, use Instrument Sans para títulos e textos e JetBrains Mono para códigos e valores técnicos.",
    example: "Nota fiscal emitida",
    formats: "Use SVG na web e PNG transparente em documentos e apresentações.",
  },
  en: {
    title: "Brand guidelines",
    description: "Download the NotaPF logo and symbol in SVG and PNG. Find the brand colors, typography and guidelines for using NotaPF on the web and in print.",
    download: "Download brand kit",
    logo: "Wordmark",
    intro: "The folded corner of the blue sheet frames the letters PF. Use the full wordmark whenever space allows.",
    light: "Light background", dark: "Dark background", symbol: "Symbol", mono: "Single color",
    rules: "Use the wordmark at 96 px wide or larger. Leave at least the height of the folded corner on all sides. Keep the original proportions and colors.",
    small: "For smaller spaces, use the symbol. Below 40 px, switch to the compact PF icon. The minimum size is 16 px.",
    colors: "Colors", names: ["Blue", "Deep teal", "Navy", "White"],
    pairs: "The primary logo uses deep teal for “Nota” and white for “PF” on a blue sheet with a navy fold.",
    type: "Typography",
    letters: "The wordmark is custom lettering. Use the vector artwork to reproduce it. Set headings and body text in Instrument Sans and code and technical values in JetBrains Mono.",
    example: "Invoice issued",
    formats: "Use SVG on the web and transparent PNG in documents and presentations.",
  },
};

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const { title, description } = copy[seoLocale(locale)];
  return pageMetadata({ locale, path: "/brand", title, description });
}

const palette = ["#0C50C5", "#092122", "#08336E", "#FFFFFF"];

export default async function BrandPage({ params }: Props) {
  const { locale } = await params;
  const t = copy[seoLocale(locale)];
  const samples = [
    { file: "notapf-azul", label: t.light, bg: "bg-white" },
    { file: "notapf-branco", label: t.dark, bg: "bg-accent" },
    { file: "simbolo-azul", label: t.symbol, bg: "bg-accent-surface" },
    { file: "notapf-preto", label: t.mono, bg: "bg-surface-alt" },
  ];
  return (
    <div className="mx-auto w-full max-w-[1120px] px-5 pb-24 sm:px-10">
      <header className="flex items-center justify-between gap-3 border-b py-5">
        <Link href={`/${locale}`}><NotaPFWordmark /></Link>
        <a href="/brand/notapf.zip" download className="flex items-center gap-2 rounded-lg bg-accent px-3 py-3 text-xs font-semibold text-white hover:bg-info sm:px-5 sm:text-sm">
          <Download size={16} aria-hidden />{t.download}
        </a>
      </header>
      <main>
        <h1 className="mt-12 text-4xl font-semibold tracking-tight sm:mt-16 sm:text-6xl">{t.title}</h1>
        <p className="mt-4 max-w-xl leading-relaxed text-text-2">{t.intro}</p>
        <section className="mt-10" aria-label={t.logo}>
          <div className="grid gap-x-5 gap-y-6 sm:grid-cols-2">
            {samples.map(({ file, label, bg }) => {
              const symbol = file.startsWith("simbolo");
              return (
                <figure key={file}>
                  <div className={`flex aspect-[2/1] items-center justify-center rounded-xl border border-border ${bg}`}>
                    <Image src={`/brand/notapf/${file}.svg`} alt={`NotaPF · ${label}`}
                      width={symbol ? 100 : 384} height={symbol ? 100 : 84}
                      loading="eager"
                      className={symbol ? "h-auto w-1/4" : "h-auto w-2/3"} unoptimized />
                  </div>
                  <figcaption className="flex items-center gap-4 py-2 text-sm">
                    <span className="mr-auto">{label}</span>
                    {["svg", "png"].map((format) => (
                      <a key={format} download href={`/brand/notapf/${file}.${format}`}
                        aria-label={`${label} · ${format.toUpperCase()}`}
                        className="py-2 font-mono text-xs uppercase text-accent hover:underline">{format}</a>
                    ))}
                  </figcaption>
                </figure>
              );
            })}
          </div>
          <p className="mt-4 text-sm text-text-2">{t.formats}</p>
          <div className="mt-8 grid gap-8 border-t pt-8 sm:grid-cols-2">
            <div>
              <NotaPFWordmark />
              <p className="mt-4 max-w-md text-sm leading-relaxed text-text-2">{t.rules}</p>
            </div>
            <div>
              <div className="flex h-[31px] items-center gap-4">
                {[16, 32].map(size => <Image key={size} src={`/brand/notapf/icone-azul-${size}.png`} alt="" width={size} height={size} unoptimized />)}
                <a className="font-mono text-xs text-accent hover:underline" href="/brand/notapf/favicon-azul.ico" download>Favicon .ico</a>
              </div>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-text-2">{t.small}</p>
            </div>
          </div>
        </section>
        <section className="mt-14 border-t pt-10">
          <h2 className="text-3xl font-semibold tracking-tight">{t.colors}</h2>
          <p className="my-5 max-w-xl leading-relaxed text-text-2">{t.pairs}</p>
          <ul className="grid grid-cols-2 overflow-hidden rounded-xl border border-border sm:grid-cols-4">
            {palette.map((hex, index) => (
              <li key={hex} style={{ backgroundColor: hex }} className={`flex h-36 flex-col justify-between p-5 ${index < 3 ? "text-white" : "text-ink"}`}>
                <strong className="font-medium">{t.names[index]}</strong>
                <code className="font-mono text-sm">{hex}</code>
              </li>
            ))}
          </ul>
        </section>
        <section className="mt-14 grid gap-8 border-t pt-10 sm:grid-cols-2">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">{t.type}</h2>
            <p className="mt-5 max-w-md leading-relaxed text-text-2">{t.letters}</p>
          </div>
          <div className="flex flex-col justify-center gap-3 rounded-xl bg-accent-surface p-7">
            <p className="text-3xl font-semibold tracking-tight">{t.example}</p>
            <p className="font-mono text-sm text-accent">NFS-e 000248 · 2026</p>
          </div>
        </section>
      </main>
    </div>
  );
}
