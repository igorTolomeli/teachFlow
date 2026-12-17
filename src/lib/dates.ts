/** Hour (0–23) of `date` in the given IANA time zone. */
export function hourInTimeZone(date: Date, timeZone: string) {
  const hour = new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone })
    .formatToParts(date)
    .find((part) => part.type === "hour")?.value;
  return Number(hour);
}

export function greetingFor(date: Date, timeZone: string) {
  const hour = hourInTimeZone(date, timeZone);
  if (hour >= 5 && hour < 12) return "Bom dia";
  if (hour >= 12 && hour < 18) return "Boa tarde";
  return "Boa noite";
}

/** e.g. "quinta-feira, 17 de dezembro" */
export function formatLongDate(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone,
  }).format(date);
}
