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
