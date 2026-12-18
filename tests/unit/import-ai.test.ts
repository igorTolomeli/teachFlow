import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

const parse = vi.fn();

vi.mock("openai", () => {
  class APIConnectionTimeoutError extends Error {
    override name = "APIConnectionTimeoutError";
  }
  class AuthenticationError extends Error {
    override name = "AuthenticationError";
  }
  class RateLimitError extends Error {
    override name = "RateLimitError";
  }
  class OpenAI {
    responses = { parse };
  }
  return {
    default: OpenAI,
    APIConnectionTimeoutError,
    AuthenticationError,
    RateLimitError,
  };
});

const { interpretSpreadsheet, maskImportSample, sketchForAi } =
  await import("@/modules/import/import.ai");

const suggestion = {
  sheets: [
    {
      name: "Lista",
      entity: "STUDENT" as const,
      confidence: "alta" as const,
      reason: "Cabeçalhos de aluno",
      columns: [
        {
          header: "Contato",
          field: "phone" as const,
          confidence: "media" as const,
          reason: "Parece telefone",
          needsConfirmation: false,
        },
      ],
    },
  ],
  relationships: [],
  ambiguities: [],
};

describe("import AI", () => {
  afterEach(() => {
    parse.mockReset();
    delete process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_IMPORT_MODEL;
  });

  it("masks personal and financial samples before any request", () => {
    expect(maskImportSample("Telefone", "21988887777")).toBe("000");
    expect(maskImportSample("E-mail", "ana@exemplo.com")).toBe("a@exemplo.com");
    expect(maskImportSample("Nome", "Ana Souza")).toBe("Nome");
    expect(maskImportSample("Valor", "150,00")).toBe("0,00");
    const sketch = sketchForAi([
      {
        name: "Alunos",
        headers: ["Nome", "Telefone", "Valor"],
        samples: [["Ana Souza", "21988887777", "150,00"]],
      },
    ]);
    expect(JSON.stringify(sketch)).not.toContain("21988887777");
    expect(JSON.stringify(sketch)).not.toContain("Ana Souza");
    expect(JSON.stringify(sketch)).not.toContain("150,00");
  });

  it("falls back when the key is missing and does not call OpenAI", async () => {
    await expect(
      interpretSpreadsheet([{ name: "Alunos", headers: ["Nome"], samples: [["Ana"]] }]),
    ).resolves.toBeNull();
    expect(parse).not.toHaveBeenCalled();
  });

  it("returns a typed suggestion from a simulated Responses API result", async () => {
    process.env.OPENAI_API_KEY = "test-key";
    process.env.OPENAI_IMPORT_MODEL = "gpt-6-luna";
    parse.mockResolvedValue({ output_parsed: suggestion });
    await expect(
      interpretSpreadsheet([{ name: "Lista", headers: ["Contato"], samples: [["21988887777"]] }]),
    ).resolves.toEqual(suggestion);
    expect(parse).toHaveBeenCalledOnce();
    const payload = JSON.stringify(parse.mock.calls[0]?.[0]);
    expect(payload).toContain("gpt-6-luna");
    expect(payload).not.toContain("21988887777");
    expect(payload).not.toContain("test-key");
  });

  it("falls back on invalid, timeout, auth and rate-limit failures", async () => {
    process.env.OPENAI_API_KEY = "test-key";
    parse.mockResolvedValueOnce({ output_parsed: { sheets: "nope" } });
    await expect(
      interpretSpreadsheet([{ name: "Lista", headers: ["X"], samples: [] }]),
    ).resolves.toBeNull();

    parse.mockRejectedValueOnce(
      Object.assign(new Error("timeout"), { name: "APIConnectionTimeoutError" }),
    );
    await expect(
      interpretSpreadsheet([{ name: "Lista", headers: ["X"], samples: [] }]),
    ).resolves.toBeNull();
    parse.mockRejectedValueOnce(
      Object.assign(new Error("auth"), { name: "AuthenticationError", status: 401 }),
    );
    await expect(
      interpretSpreadsheet([{ name: "Lista", headers: ["X"], samples: [] }]),
    ).resolves.toBeNull();
    parse.mockRejectedValueOnce(
      Object.assign(new Error("rate"), { name: "RateLimitError", status: 429 }),
    );
    await expect(
      interpretSpreadsheet([{ name: "Lista", headers: ["X"], samples: [] }]),
    ).resolves.toBeNull();
  });

  it("does not import persistence or write helpers", () => {
    const source = readFileSync("src/modules/import/import.ai.ts", "utf8");
    expect(source).not.toMatch(/prisma|executeImport|createStudent|recordPayment/);
  });
});
