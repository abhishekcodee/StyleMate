import Link from "next/link";
import { Brand } from "./brand";

const COLS: [string, [string, string][]][] = [
  ["Product", [["Color analysis", "/#colors"], ["Outfits", "/#outfits"], ["Virtual try-on", "/#try-on"], ["Wardrobe", "/#wardrobe"], ["Pricing", "/#pricing"]]],
  ["Account", [["Login", "/login"], ["Create account", "/register"], ["Reset password", "/forgot-password"]]],
  ["Trust", [["Privacy", "/privacy"], ["Terms", "/terms"], ["Questions", "/#faq"]]],
];

export function SiteFooter() {
  return (
    <footer className="on-dark border-t border-white/15 bg-ink text-white/75">
      <div className="mx-auto grid max-w-[90rem] gap-10 px-5 py-14 md:grid-cols-[2fr_1fr_1fr_1fr] md:px-10">
        <div>
          <Brand className="text-2xl text-white" />
          <p className="mt-3 max-w-xs">Discover your style. Dress with confidence.</p>
        </div>
        {COLS.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <p className="mb-3 font-medium text-white">{title}</p>
            <ul className="space-y-2">
              {links.map(([label, href]) => (
                <li key={href}><Link href={href} className="underline-offset-4 hover:text-white hover:underline">{label}</Link></li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <p className="mx-auto max-w-[90rem] px-5 pb-10 text-sm md:px-10">© 2026 STYLEMATE AI. Photography from Unsplash.</p>
    </footer>
  );
}
