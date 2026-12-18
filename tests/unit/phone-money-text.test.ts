import { describe, expect, it } from "vitest";

import { centsToInput, formatCents, parseMoneyToCents } from "@/lib/money";
import { normalizeName } from "@/lib/text";
import { formatPhone, normalizePhone } from "@/modules/students/phone";

describe("normalizePhone (E.164)", () => {
  it.each([
    ["(21) 98765-4321", "+5521987654321"],
    ["21987654321", "+5521987654321"],
    ["021 98765 4321", "+5521987654321"],
    ["+55 21 98765-4321", "+5521987654321"],
    ["0055 21 98765 4321", "+5521987654321"],
    ["5521987654321", "+5521987654321"],
    ["(11) 3456-7890", "+551134567890"],
  ])("normalizes Brazilian number %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it("adds the 9th digit to legacy 8-digit mobiles so both forms are the same student", () => {
    expect(normalizePhone("(21) 8765-4321")).toBe("+5521987654321");
    expect(normalizePhone("+55 21 8765-4321")).toBe(normalizePhone("21 98765-4321"));
  });

  it("keeps international numbers with their country code", () => {
    expect(normalizePhone("+351 912 345 678")).toBe("+351912345678");
    expect(normalizePhone("+1 (415) 555-0100")).toBe("+14155550100");
  });

  it.each(["", "abc", "12345", "(10) 98765-4321", "(21) 18765-4321", "+0 123 456 789", "+12"])(
    "rejects %j",
    (input) => {
      expect(normalizePhone(input)).toBeNull();
    },
  );

  it("formats Brazilian numbers for display", () => {
    expect(formatPhone("+5521987654321")).toBe("+55 (21) 98765-4321");
    expect(formatPhone("+551134567890")).toBe("+55 (11) 3456-7890");
    expect(formatPhone("+351912345678")).toBe("+351912345678");
  });
});

describe("money in integer cents", () => {
  it.each([
    ["150", 15000],
    ["150,5", 15050],
    ["150,50", 15050],
    ["1.500,00", 150000],
    ["1500.00", 150000],
    ["R$ 89,90", 8990],
    ["0", 0],
    ["0,01", 1],
  ])("parses %s", (input, cents) => {
    expect(parseMoneyToCents(input)).toBe(cents);
  });

  it.each(["", "-10", "10,999", "1,500.00", "abc", "10.5.3", "2000000"])("rejects %j", (input) => {
    expect(parseMoneyToCents(input)).toBeNull();
  });

  it("formats cents without floating-point drift", () => {
    expect(parseMoneyToCents("0,29")).toBe(29);
    expect(centsToInput(15050)).toBe("150,50");
    expect(centsToInput(7)).toBe("0,07");
    expect(formatCents(150000).replace(/\s/g, " ")).toBe("R$ 1.500,00");
  });
});

describe("normalizeName", () => {
  it("ignores case, accents and extra spaces", () => {
    expect(normalizeName("  Futevôlei  ")).toBe("futevolei");
    expect(normalizeName("FUTEVOLEI")).toBe(normalizeName("futevôlei"));
    expect(normalizeName("Beach   Tennis")).toBe("beach tennis");
  });
});
