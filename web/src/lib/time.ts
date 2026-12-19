/** Pad a number to two digits */
export function pad2(value: number): string {
  return value.toString().padStart(2, "0");
}

/** Local time HH:mm:ss */
export function formatClock(value: string | number | Date, locale: string): string {
  return new Date(value).toLocaleTimeString(locale, { hour12: false });
}

/** Local date and time yyyy-MM-dd HH:mm */
export function formatDateTime(value: string | number | Date, locale: string): string {
  return new Date(value).toLocaleString(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
