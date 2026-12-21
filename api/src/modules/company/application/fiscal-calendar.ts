import { BadRequestException } from '@nestjs/common';

const root =
  'https://www.gov.br/receitafederal/pt-br/assuntos/agenda-tributaria';
const months =
  'janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro'.split(
    ' ',
  );
export type Obligation = 'carne' | 'inss' | 'rural' | 'dirpf' | 'quota';
type Deadline = {
  kind: Obligation;
  date: string;
  source: string;
  official: boolean;
};
type Calendar = {
  items: Deadline[];
  checkedAt: string | null;
  partial: boolean;
};
const cache = new Map<string, { value: Promise<Calendar>; until: number }>();

// A calculated bank day remains a forecast until the matching tax code is published.
function easter(year: number) {
  const a = year % 19,
    b = Math.floor(year / 100),
    c = year % 100;
  const h =
    (19 * a +
      b -
      Math.floor(b / 4) -
      Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) +
      15) %
    30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  return Date.UTC(
    year,
    2,
    h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 22,
  );
}
export { open as bankDay };
function open(date: Date) {
  const holiday = [
    '01-01',
    '04-21',
    '05-01',
    '09-07',
    '10-12',
    '11-02',
    '11-15',
    '11-20',
    '12-25',
  ].includes(date.toISOString().slice(5, 10));
  const offset = (date.getTime() - easter(date.getUTCFullYear())) / 86400000;
  return (
    !holiday &&
    ![0, 6].includes(date.getUTCDay()) &&
    ![-48, -47, -2, 60].includes(offset)
  );
}
export function forecasts(period: string): Deadline[] {
  const year = Number(period.slice(0, 4)),
    month = Number(period.slice(-2));
  function bank(day: number, direction: number) {
    const date = new Date(Date.UTC(year, month - 1, day));
    while (!open(date)) date.setUTCDate(date.getUTCDate() + direction);
    return date.toISOString().slice(0, 10);
  }
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const fallback = (kind: Obligation, date: string) => ({
    kind,
    date,
    official: false,
    source: root,
  });
  const items = [
    fallback('inss', bank(15, 1)),
    fallback('rural', bank(20, -1)),
    fallback(
      'carne',
      month === 12
        ? bank(Number(bank(last, -1).slice(-2)) - 1, -1)
        : bank(last, -1),
    ),
  ];
  if (period === '2026-05')
    items.push({
      kind: 'dirpf',
      date: '2026-05-29',
      source: root + '/2026/maio/dia-29-05-2026',
      official: true,
    });
  return items;
}

export function codes(html: string) {
  const found = new Set<Obligation>();
  for (const row of html.split(/<\/tr\s*>/i)) {
    const value = row
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/\s+/g, ' ')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (/\b0190\b/.test(value) && /carne.{0,5}leao/i.test(value))
      found.add('carne');
    if (
      /\b(1007|1163|1287)\b/.test(value) &&
      /contribuinte individual/i.test(value)
    )
      found.add('inss');
    if (
      /comercializacao.{0,60}producao rural.{0,70}(pessoa fisica|PF)\b/i.test(
        value,
      )
    )
      found.add('rural');
    if (/\b0211\b/.test(value) && /ajuste anual/i.test(value))
      found.add('quota');
    if (/DIRPF\s*[-–]\s*Declaracao de Ajuste Anual/i.test(value))
      found.add('dirpf');
  }
  return found;
}
async function page(url: string) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(4500),
    redirect: 'error',
  });
  if (!res.ok || !res.headers.get('content-type')?.includes('text/html'))
    throw new Error('Agenda indisponível');
  return res.text();
}
async function discover(period: string) {
  const [year, month] = period.split('-');
  const slug = months[Number(month) - 1];
  const index = await page(root + '/' + year);
  // Construct all URLs locally, never follow user-provided links or remote redirects.
  const segment = index.match(
    new RegExp('/agenda-tributaria/' + year + '/(' + slug + ')["\\x27/]', 'i'),
  )?.[1];
  if (!segment) throw new Error('Mês ainda não publicado');
  const base = root + '/' + year + '/' + segment;
  const html = await page(base);
  const days = new Set<string>();
  for (const match of html.matchAll(/\/dia-(\d{2})-(\d{2})-(\d{4})["'/]/g)) {
    const [, day, m, y] = match;
    if (
      y === year &&
      m === month &&
      +day > 0 &&
      +day <= new Date(Date.UTC(+year, +month, 0)).getUTCDate()
    )
      days.add(day);
  }
  if (!days.size) throw new Error('Calendário sem datas');
  return [...days].map((day) => ({
    date: period + '-' + day,
    source: base + '/dia-' + day + '-' + month + '-' + year,
  }));
}
async function readPublished(period: string) {
  const days = await discover(period);
  const published = new Map<Obligation, Deadline[]>();
  let partial = false;
  const relevant = days.filter((d) => Number(d.date.slice(-2)) >= 14);
  for (let i = 0; i < relevant.length; i += 3) {
    await Promise.all(
      relevant.slice(i, i + 3).map(async (d) => {
        try {
          for (const kind of codes(await page(d.source))) {
            const list = published.get(kind) ?? [];
            list.push({ ...d, kind, official: true });
            published.set(kind, list);
          }
        } catch {
          partial = true;
        }
      }),
    );
  }
  return { published, partial };
}
async function refresh(period: string, last?: Calendar): Promise<Calendar> {
  const items = last?.items.slice() ?? forecasts(period);
  const lastChecked = last?.checkedAt ?? null;
  try {
    const { published, partial: failed } = await readPublished(period);
    let partial = mergePublished(items, published) || failed;
    if (!published.has('carne') || !published.has('inss')) partial = true;
    return {
      items,
      partial,
      checkedAt: published.size ? new Date().toISOString() : lastChecked,
    };
  } catch {
    return { items, partial: true, checkedAt: lastChecked };
  }
}
function mergePublished(
  items: Deadline[],
  published: Map<Obligation, Deadline[]>,
) {
  let partial = false;
  for (const [kind, list] of published) {
    if (list.length !== 1) {
      partial = true;
      continue;
    }
    const idx = items.findIndex((i) => i.kind === kind);
    if (idx < 0) items.push(list[0]);
    else items[idx] = list[0];
  }
  return partial;
}
export function calendar(period: string) {
  if (
    !/^20\d{2}-(0[1-9]|1[0-2])$/.test(period) ||
    Number(period.slice(0, 4)) < 2026 ||
    Number(period.slice(0, 4)) > new Date().getUTCFullYear() + 1
  )
    throw new BadRequestException('Período inválido.');
  const hit = cache.get(period);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = Promise.resolve(hit?.value).then((last) =>
    refresh(period, last),
  );
  const entry = { value, until: Date.now() + 6 * 3600000 };
  cache.set(period, entry);
  void value.then((v) => {
    if (v.partial) entry.until = Date.now() + 15 * 60000;
  });
  return value;
}
