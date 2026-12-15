import type { NextConfig } from "next";

const apiOrigin = process.env.API_ORIGIN?.replace(/\/+$/, "");

const nextConfig: NextConfig = {
  transpilePackages: ["@sql-learn/types", "@sql-learn/ui"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  async rewrites() {
    const api = apiOrigin
      ? [
          { source: "/auth/:path*", destination: `${apiOrigin}/auth/:path*` },
          { source: "/api/:path*", destination: `${apiOrigin}/:path*` },
        ]
      : [];

    return { beforeFiles: [], afterFiles: api, fallback: [] };
  },
};

export default nextConfig;
