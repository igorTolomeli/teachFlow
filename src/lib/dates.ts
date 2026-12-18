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

/** e.g. "19:00" */
export function formatTime(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone }).format(
    date,
  );
}

/** e.g. "ter., 22/12" */
export function formatShortDate(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    timeZone,
  }).format(date);
}

/** e.g. "ter., 22/12 às 19:00" */
export function formatDateTime(date: Date, timeZone: string) {
  return `${formatShortDate(date, timeZone)} às ${formatTime(date, timeZone)}`;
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
