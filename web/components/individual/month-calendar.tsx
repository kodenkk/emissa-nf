import { useLocale, useTranslations } from "next-intl";
import { displayDate, today, type Row } from "@/lib/individual-book";

export function MonthCalendar({
  period,
  items,
  selected,
  select,
  deadlines = [],
}: {
  period: string;
  items: Row[];
  selected: string;
  select: (date: string) => void;
  deadlines?: string[];
}) {
  const t = useTranslations("Book");
  const weekday = new Intl.DateTimeFormat(useLocale() === "pt" ? "pt-BR" : "en", {
    weekday: "short",
    timeZone: "UTC",
  });
  const start = new Date(period + "-01T00:00:00Z");
  const length = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  const counts = new Map<string, number>();
  for (const { details: d } of items) {
    if (!d.done && !d.paidOn && d.date) counts.set(d.date, (counts.get(d.date) ?? 0) + 1);
  }
  const now = today();
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs tabular-nums">
        {Array.from({ length: 7 }, (_, i) => (
          <span className="py-2 capitalize text-text-3" key={i}>
            {weekday.format(Date.UTC(2026, 1, 1 + i))}
          </span>
        ))}
        {Array.from({ length }, (_, i) => {
          const date = period + "-" + String(i + 1).padStart(2, "0"),
            count = (counts.get(date) ?? 0) + deadlines.filter((day) => day === date).length;
          return (
            <button
              type="button"
              key={date}
              style={!i ? { gridColumnStart: start.getUTCDay() + 1 } : undefined}
              aria-pressed={date === selected}
              aria-current={date === now ? "date" : undefined}
              aria-label={t("events", { date: displayDate(date), count })}
              onClick={() => select(selected === date ? "" : date)}
              className={
                "relative flex h-11 flex-col items-center justify-center rounded-lg border text-sm hover:border-accent " +
                (date === selected
                  ? "border-accent bg-accent-surface text-accent"
                  : date === now
                    ? "border-accent-border text-accent"
                    : "border-transparent bg-bg")
              }
            >
              {i + 1}
              {!!count && (
                <span
                  className={
                    "absolute bottom-1 size-1.5 rounded-full " + (date < now ? "bg-warn" : "bg-accent")
                  }
                />
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-text-3">{t("dateHint")}</p>
    </div>
  );
}
