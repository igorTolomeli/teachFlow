import { describe, expect, it } from "vitest";

import { sanitizeMobileNavIds } from "@/components/layout/mobile-nav-prefs";
import { defaultMobileNavIds, MOBILE_NAV_MAX_SHORTCUTS } from "@/components/layout/navigation";

describe("mobile nav preferences", () => {
  it("falls back to the default shortcuts", () => {
    expect(sanitizeMobileNavIds(null)).toEqual(defaultMobileNavIds());
    expect(sanitizeMobileNavIds([])).toEqual(defaultMobileNavIds());
    expect(sanitizeMobileNavIds(["desconhecido"])).toEqual(defaultMobileNavIds());
  });

  it("keeps authorized ids, drops duplicates and respects the maximum", () => {
    expect(
      sanitizeMobileNavIds(["financeiro", "aulas", "aulas", "conta", "cadastros", "inicio"]),
    ).toEqual(["financeiro", "aulas", "conta", "cadastros"]);
    expect(
      sanitizeMobileNavIds(["financeiro", "aulas", "conta", "cadastros", "inicio"]).length,
    ).toBe(MOBILE_NAV_MAX_SHORTCUTS);
  });
});
