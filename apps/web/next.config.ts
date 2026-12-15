import type { NextConfig } from "next";

const apiOrigin = process.env.API_ORIGIN?.replace(/\/+$/, "");

const landingOrigin = process.env.LANDING_ORIGIN?.replace(/\/+$/, "");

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
    const landing = landingOrigin
      ? [
          { source: "/", destination: `${landingOrigin}/` },
          { source: "/landing-static/:path+", destination: `${landingOrigin}/landing-static/:path+` },
        ]
      : [];
    const api = apiOrigin
      ? [
          { source: "/auth/:path*", destination: `${apiOrigin}/auth/:path*` },
          { source: "/api/:path*", destination: `${apiOrigin}/:path*` },
        ]
      : [];
    return { beforeFiles: landing, afterFiles: api, fallback: [] };
  },
};

export default nextConfig;
