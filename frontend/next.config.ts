import type { NextConfig } from "next";

const api = process.env.API_URL ?? "http://localhost:8000";
const dev = process.env.NODE_ENV !== "production";

// Razorpay's checkout window is the only third-party script.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https:",
  "font-src 'self'",
  `connect-src 'self' https://*.razorpay.com${dev ? " ws:" : ""}`,
  "frame-src https://*.razorpay.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://*.razorpay.com",
].join("; ");

const nextConfig: NextConfig = {
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  images: { remotePatterns: [{ protocol: "https", hostname: "images.unsplash.com" }] },
  experimental: { proxyTimeout: 180_000 }, // AI answers can take longer than the 30 s default
  // The browser only ever talks to this origin, so the session cookie stays first-party.
  rewrites: async () => [{ source: "/api/:path*", destination: `${api}/api/:path*` }],
  headers: async () => [
    {
      source: "/((?!api/).*)",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
      ],
    },
  ],
};

export default nextConfig;
