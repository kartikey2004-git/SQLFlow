import type { NextConfig } from "next";

export const ASSET_PREFIX = "/landing-static";

const nextConfig: NextConfig = {
  assetPrefix: ASSET_PREFIX,
  transpilePackages: ["@sql-learn/ui"],
  async rewrites() {
    return [{ source: `${ASSET_PREFIX}/_next/:path+`, destination: "/_next/:path+" }];
  },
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
};

export default nextConfig;
