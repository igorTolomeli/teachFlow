const MONEY = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;
const DOT_DECIMAL = /^(\d+)\.(\d{1,2})$/;
export const MAX_PRICE_CENTS = 100_000_000;

/**
 * Parses a BRL amount typed by a person ("150", "150,5", "1.500,00",
 * "1500.00") into integer cents, using string arithmetic only.
 */
export function parseMoneyToCents(value: string): number | null {
  const input = value.replace(/^R\$\s*/i, "").replace(/\s/g, "");
  let integer: string;
  let fraction: string;

  const dotDecimal = DOT_DECIMAL.exec(input);
  const money = MONEY.exec(input);
  if (dotDecimal) {
    integer = dotDecimal[1];
    fraction = dotDecimal[2];
  } else if (money) {
    integer = money[1].replaceAll(".", "");
    fraction = money[2] ?? "";
  } else {
    return null;
  }

  const cents = Number(integer) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents <= MAX_PRICE_CENTS ? cents : null;
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatCents(cents: number): string {
  return brl.format(cents / 100);
}

/** Value for a form input ("1500,00"). */
export function centsToInput(cents: number): string {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, "0")}`;
}
