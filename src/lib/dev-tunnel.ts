/**
 * `DEV_TUNNEL_HOSTS`: comma-separated public hostnames of a development tunnel
 * (e.g. `*.trycloudflare.com`). Shared by `next.config.ts` and the server env,
 * so it cannot depend on `server-only`.
 */
export const TUNNEL_HOST_PATTERN = /^(\*\.)?([a-z0-9-]+\.)+[a-z]{2,}$/;

export function splitTunnelHosts(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
}

/** Hostnames as accepted by Next's `allowedDevOrigins`. Throws on malformed entries. */
export function parseTunnelHosts(value: string | undefined): string[] {
  const hosts = splitTunnelHosts(value);
  const invalid = hosts.filter((host) => !TUNNEL_HOST_PATTERN.test(host));
  if (invalid.length > 0) {
    throw new Error(
      `DEV_TUNNEL_HOSTS inválido: ${invalid.join(", ")}. Use hostnames sem esquema ou porta, como "*.trycloudflare.com".`,
    );
  }
  return hosts;
}
