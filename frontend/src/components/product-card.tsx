import { ExternalLink } from "lucide-react";
import { day, inr } from "@/lib/options";
import type { Product } from "@/lib/types";

export function ProductCard({ product: p }: { product: Product }) {
  return (
    <li className="flex flex-col">
      <a href={p.product_url} target="_blank" rel="noopener noreferrer sponsored" className="group block">
        {/* eslint-disable-next-line @next/next/no-img-element -- retailer images come from many hosts */}
        <img src={p.image_url} alt={p.name} loading="lazy" referrerPolicy="no-referrer" className="aspect-[4/5] w-full bg-mist object-cover" />
        <span className="mt-3 block text-smoke">{p.brand}</span>
        <span className="block font-medium text-ink group-hover:underline">{p.name} <ExternalLink className="inline size-3.5" aria-label="opens the shop in a new tab" /></span>
      </a>
      <p className="mt-1 text-ink">{inr(p.price)}</p>
      {p.palette_match && <p className="text-sm text-brass">Close to {p.palette_match} in your palette</p>}
      <p className="mt-1 text-sm text-smoke">Price seen {day(p.price_checked_at)}. Check the shop for price and stock.</p>
    </li>
  );
}
