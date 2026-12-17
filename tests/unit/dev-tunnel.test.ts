import { describe, expect, it } from "vitest";

import { parseTunnelHosts } from "@/lib/dev-tunnel";
import { parseServerEnv } from "@/lib/env";

const baseEnv = {
  DATABASE_URL: "postgresql://u:p@localhost:5440/db",
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3200",
};

describe("DEV_TUNNEL_HOSTS", () => {
  it("is empty by default, so no extra origin is trusted", () => {
    expect(parseTunnelHosts(undefined)).toEqual([]);
    expect(parseTunnelHosts("")).toEqual([]);
    expect(parseServerEnv(baseEnv).DEV_TUNNEL_HOSTS).toEqual([]);
  });

  it("accepts hostnames and single-label wildcards", () => {
    expect(parseTunnelHosts(" *.trycloudflare.com , Teste.Exemplo.dev ")).toEqual([
      "*.trycloudflare.com",
      "teste.exemplo.dev",
    ]);
  });

  it.each(["https://x.trycloudflare.com", "x.trycloudflare.com:443", "*", "**.example.com"])(
    "rejects %s",
    (value) => {
      expect(() => parseTunnelHosts(value)).toThrow(/DEV_TUNNEL_HOSTS/);
      expect(() => parseServerEnv({ ...baseEnv, DEV_TUNNEL_HOSTS: value })).toThrow(
        /DEV_TUNNEL_HOSTS/,
      );
    },
  );
});
