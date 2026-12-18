export function pragueDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find(value => value.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function insurerPeriodEnd(from: string, now = new Date()): string {
  if (!from) return "";
  const today = pragueDate(now);
  const yearEnd = `${from.slice(0, 4)}-12-31`;
  return from > today ? "" : today < yearEnd ? today : yearEnd;
}
