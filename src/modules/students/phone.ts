/**
 * Phone numbers are stored in E.164 (`+5521987654321`): the identity used to
 * find a student (and, later, to match WhatsApp senders) inside an organization.
 *
 * Rules:
 * - `+` or `00` prefix → international number; otherwise the default country
 *   (Brazil, 55) is assumed and a leading trunk `0` is dropped.
 * - Brazilian numbers need a valid area code (11–99, no zero digit) and a
 *   9-digit mobile (starting with 9) or an 8-digit landline (starting with
 *   2–5). Legacy 8-digit mobiles (starting with 6–9) gain the 9th digit, so
 *   "+55 21 8765-4321" and "+55 21 98765-4321" are the same student.
 * - Other countries: 8 to 15 digits, without a leading zero.
 */

const BRAZIL = "55";

function normalizeBrazil(national: string): string | null {
  if (national.length !== 10 && national.length !== 11) return null;
  const areaCode = national.slice(0, 2);
  if (!/^[1-9][1-9]$/.test(areaCode)) return null;

  let subscriber = national.slice(2);
  if (subscriber.length === 9) {
    if (!subscriber.startsWith("9")) return null;
  } else if (/^[6-9]/.test(subscriber)) {
    subscriber = `9${subscriber}`;
  } else if (!/^[2-5]/.test(subscriber)) {
    return null;
  }
  return `+${BRAZIL}${areaCode}${subscriber}`;
}

export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  if (!/^[+\d\s().-]+$/.test(trimmed)) return null;

  const digits = trimmed.replace(/\D/g, "");
  let international: string;
  if (trimmed.startsWith("+")) {
    international = digits;
  } else if (digits.startsWith("00")) {
    international = digits.slice(2);
  } else {
    const national = digits.replace(/^0+/, "");
    if (national.length === 10 || national.length === 11) {
      return normalizeBrazil(national);
    }
    international = national;
  }

  if (international.startsWith(BRAZIL)) {
    return normalizeBrazil(international.slice(BRAZIL.length));
  }
  if (!/^[1-9]\d{7,14}$/.test(international)) return null;
  return `+${international}`;
}

/** "+5521987654321" → "+55 (21) 98765-4321"; other countries keep E.164. */
export function formatPhone(e164: string): string {
  const brazil = /^\+55(\d{2})(\d{4,5})(\d{4})$/.exec(e164);
  if (brazil) return `+55 (${brazil[1]}) ${brazil[2]}-${brazil[3]}`;
  return e164;
}
