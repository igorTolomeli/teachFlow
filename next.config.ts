import type { NextConfig } from "next";

import { parseTunnelHosts } from "./src/lib/dev-tunnel";

const nextConfig: NextConfig = {
  // ExcelJS is a Node library; keep it out of the client bundle.
  serverExternalPackages: ["exceljs", "openai"],
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
  // Cache Components stays off while every screen depends on the session:
  // pages that read the session render per request (see docs/DEVELOPMENT.md).
  cacheComponents: false,
  poweredByHeader: false,
  // Dev-only: lets a tunnel (e.g. Cloudflare Quick Tunnel) load dev assets and HMR.
  allowedDevOrigins: parseTunnelHosts(process.env.DEV_TUNNEL_HOSTS),
  logging: {
    incomingRequests: { ignore: [/^\/api\/health$/] },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
