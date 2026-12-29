import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          // Allow your app to be embedded in an iframe
          { key: "Content-Security-Policy", value: "frame-ancestors *;" },

          // IMPORTANT: explicitly override X-Frame-Options
          // (Some platforms set DENY by default)
          { key: "X-Frame-Options", value: "ALLOWALL" },
        ],
      },
      {
        // The "connect your account?" page must never be hidden inside another site
        source: "/api/:network(instagram|facebook)/callback",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none';" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
