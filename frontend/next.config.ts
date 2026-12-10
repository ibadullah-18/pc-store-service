import type { NextConfig } from "next";

const storeApi = process.env.STORE_API_URL ?? "http://127.0.0.1:51994";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Browser calls that carry the customer session go to the same origin as
  // the site, so the API's Secure, HttpOnly, SameSite=Strict cookie applies.
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${storeApi}/api/:path*` },
      { source: "/signin-google", destination: `${storeApi}/signin-google` },
    ];
  },
};

export default nextConfig;
