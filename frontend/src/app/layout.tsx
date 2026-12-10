import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Providers } from "@/components/providers";
import "./globals.css";

// Served from this repository, so builds and pages never depend on a font service.
const hanken = localFont({ src: "../fonts/hanken-grotesk-latin-wght-normal.woff2", variable: "--font-hanken", weight: "100 900" });
const hedvig = localFont({ src: "../fonts/hedvig-letters-serif-latin-400-normal.woff2", variable: "--font-hedvig", weight: "400", adjustFontFallback: "Times New Roman" });

export const metadata: Metadata = {
  title: { default: "STYLEMATE AI: Your Personal AI Fashion Stylist", template: "%s | STYLEMATE AI" },
  description: "Discover your style. Dress with confidence. Personal color analysis, outfits, wardrobe and virtual try-on.",
};
export const viewport: Viewport = { themeColor: "#e2d0ab" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${hanken.variable} ${hedvig.variable}`}>
      <body className="min-h-dvh font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
