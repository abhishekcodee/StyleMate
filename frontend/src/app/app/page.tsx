"use client";
import Image from "next/image";
import Link from "next/link";
import { Garment } from "@/components/garment";
import { OutfitCard } from "@/components/outfit-card";
import { ButtonLink, Loading, SwatchChip } from "@/components/ui";
import { useApi, useMe, useSite } from "@/lib/api";
import { ACTIVITY, when } from "@/lib/options";
import type { Analysis, Palette, Recommendation } from "@/lib/types";

const MISSING: Record<string, string> = {
  age_range: "age range", clothing_category: "what you shop for", height_cm: "height", country: "country", styles: "styles",
  favorite_colors: "favorite colors", occasions: "occasions", budget_range: "budget", fashion_notes: "notes", measurements: "measurements", city: "city",
};

export default function Today() {
  const { data: me } = useMe();
  const { data: site } = useSite();
  const { data: counts } = useApi<{ photos: number; analyses: number; wardrobe: number; saved: number }>("/me/counts");
  const { data: recs } = useApi<Recommendation[]>("/outfits");
  const { data: analyses } = useApi<Analysis[]>("/analyses");
  const { data: palettes } = useApi<Palette[]>("/colors/palettes");
  const { data: activity } = useApi<{ id: string; kind: string; created_at: string }[]>("/me/activity");
  if (!me || !counts || !recs) return <Loading label="Laying out your day" />;

  const latest = recs[0];
  const isToday = latest && new Date(latest.created_at).toDateString() === new Date().toDateString();
  const colors = analyses?.[0]?.report.best_colors ?? palettes?.[0]?.colors;
  const next = !counts.photos ? { text: "Start with one daylight photo, and we'll suggest your colors.", label: "Upload photo", href: "/app/photo" }
    : !counts.analyses && site?.features.ai ? { text: "Your photo is ready. See which colors suit you.", label: "Analyse my style", href: "/app/photo" }
    : counts.wardrobe < 3 ? { text: "Add a few clothes you own and we'll start pairing them.", label: "Add clothes", href: "/app/wardrobe" }
    : { text: "Tell us the occasion and we'll put the outfit together.", label: "Get dressed", href: "/app/outfits" };

  return (
    <div className="space-y-16 md:space-y-24">
      <section className="-mx-5 -mt-9 grid bg-champagne md:-mx-10 md:-mt-14 lg:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col justify-center px-5 py-14 md:px-10 md:py-20">
          <h1 className="text-5xl md:text-7xl">Hello, {me.name.split(" ")[0]}</h1>
          <p className="mt-5 max-w-md text-xl">{next.text}</p>
          <div className="mt-8 flex flex-wrap gap-3"><ButtonLink href={next.href}>{next.label}</ButtonLink>{next.href !== "/app/outfits" && <ButtonLink href="/app/outfits" variant="outline">Find an outfit</ButtonLink>}</div>
          {me.completion < 100 && (
            <div className="mt-12 max-w-md">
              <div className="flex justify-between gap-4"><p className="text-ink">Profile {me.completion}% complete</p><Link href="/app/settings" className="font-medium text-ink underline underline-offset-4">Finish it</Link></div>
              <div className="mt-2 h-1 bg-ink/15"><div className="h-full bg-ink" style={{ width: `${me.completion}%` }} /></div>
              <p className="mt-2 text-sm">Still to add: {me.missing.slice(0, 3).map((m) => MISSING[m] ?? m.replaceAll("_", " ")).join(", ")}</p>
            </div>
          )}
        </div>
        <div className="relative min-h-72 lg:min-h-[34rem]"><Image src="https://images.unsplash.com/photo-1784653193092-43c8a20f92dd?w=1600&q=80&auto=format" alt="Man in a grey turtleneck against a green wall" fill priority sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover object-[50%_25%]" /></div>
      </section>

      <section>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><h2 className="text-4xl">{latest && !isToday ? "Your latest outfit" : "Today's outfit"}</h2>{latest && <ButtonLink href="/app/outfits" variant="outline">{isToday ? "More looks" : "Find one for today"}</ButtonLink>}</div>
        {latest?.outfits[0] ? <OutfitCard key={latest.outfits[0].id} outfit={latest.outfits[0]} source={latest.source} /> : (
          <Link href="/app/outfits" className="group grid items-center gap-8 bg-mist p-7 md:grid-cols-[1fr_1.2fr] md:p-12">
            <div><p className="font-display text-3xl text-ink">Nothing laid out yet</p><p className="mt-3">Choose an occasion and your outfit will be waiting here.</p><p className="mt-5 font-medium text-ink underline underline-offset-4">Choose an occasion</p></div>
            <div className="flex justify-between gap-3">{["shirt", "trousers", "loafers", "watch"].map((g) => <Garment key={g} type={g} hex="#dcd7cb" className="h-28 w-1/4 md:h-44" />)}</div>
          </Link>
        )}
      </section>

      <section className="grid gap-14 lg:grid-cols-2">
        <div>
          <div className="mb-5 flex items-end justify-between gap-4"><h2 className="text-3xl">Recommended colors</h2><Link href="/app/colors" className="font-medium text-ink underline underline-offset-4">All colors</Link></div>
          {colors ? <><ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">{colors.slice(0, 6).map((c) => <li key={c.name + c.hex}><SwatchChip swatch={c} size="lg" /><p className="mt-2 text-sm">{c.name}</p></li>)}</ul><p className="mt-4 text-sm text-smoke">{analyses?.[0] ? "From your latest report" : `From your saved palette, ${palettes?.[0].name}`}</p></>
            : <p>Have a photo analysed, or save a seasonal palette, and your colors appear here.</p>}
        </div>
        <div>
          <h2 className="mb-5 text-3xl">Your rooms</h2>
          <ul className="divide-y divide-line border-y border-line">
            {[["My Wardrobe", "/app/wardrobe", `${counts.wardrobe} ${counts.wardrobe === 1 ? "piece" : "pieces"}`], ["Wardrobe outfits", "/app/wardrobe?tab=outfits", "From clothes you own"], ["Saved looks", "/app/saved", String(counts.saved)], ["Virtual try-on", "/app/try-on", site?.features.tryon ? "Open" : "Not connected yet"], ["Assistant", "/app/assistant", site?.features.ai ? "Ask a question" : "Not connected yet"], ["Shop", "/app/shop", "By budget and palette"]].map(([l, h, n]) => (
              <li key={h}><Link href={h} className="flex items-baseline justify-between gap-4 py-3.5 hover:text-ink"><span className="font-display text-2xl text-ink">{l}</span><span className="text-smoke">{n}</span></Link></li>
            ))}
          </ul>
        </div>
      </section>

      <section>
        <h2 className="mb-5 text-3xl">Recent activity</h2>
        {activity?.length ? <ul className="grid gap-x-14 sm:grid-cols-2">{activity.slice(0, 8).map((a) => <li key={a.id} className="flex justify-between gap-4 border-b border-line py-3"><span>{ACTIVITY[a.kind] ?? a.kind}</span><span className="shrink-0 text-smoke">{when(a.created_at)}</span></li>)}</ul> : <p>What you do here will be listed here, for you only.</p>}
      </section>
    </div>
  );
}
