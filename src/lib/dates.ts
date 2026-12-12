const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** `YYYY-MM` → `Mon YYYY`, e.g. `2021-04` → `Apr 2021`. */
function formatMonth(value: string): string {
  const [year, month] = value.split("-");
  const monthName = MONTHS[Number(month) - 1];
  return `${monthName} ${year}`;
}

/**
 * Formats an experience period (US-ABOUT-001): `("2021-04", null)` →
 * `Apr 2021 – Present`; `("2019-09", "2021-04")` → `Sep 2019 – Apr 2021`.
 */
export function formatPeriod(start: string, end: string | null): string {
  return `${formatMonth(start)} – ${end === null ? "Present" : formatMonth(end)}`;
}

const DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** Formats a date in UTC as `12 Dec 2026` (en-GB), so a build machine's time zone never shifts a day. */
export function formatDate(date: Date): string {
  return DATE_FORMATTER.format(date);
}
