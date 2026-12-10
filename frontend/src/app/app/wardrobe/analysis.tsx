"use client";
import { Sparkles } from "lucide-react";
import { useState } from "react";
import { Garment } from "@/components/garment";
import { ItemPhoto } from "@/components/look-card";
import { Button, Empty, Loading, Problem } from "@/components/ui";
import { api, type ApiError, useApi, useMe } from "@/lib/api";
import { KIND_LABEL, when } from "@/lib/options";
import type { ItemBrief, WardrobeAnalysis } from "@/lib/types";
import { AiSwitch, useWardrobeAi } from "./shared";

const GROUP_TITLE: Record<string, string> = {
  top: "Shirts, T-shirts and tops", one_piece: "Dresses and one-pieces", outerwear: "Jackets and layers", bottom: "Jeans, trousers and pants",
  footwear: "Shoes and sneakers", watch: "Watches", belt: "Belts", sunglasses: "Sunglasses", accessory: "Other accessories",
};

export function Analysis({ onGo }: { onGo: (tab: string) => void }) {
  const { data, error, mutate } = useApi<WardrobeAnalysis | null>("/wardrobe/analysis");
  const { mutate: reloadMe } = useMe();
  const { available } = useWardrobeAi();
  const [choice, setUseAi] = useState<boolean | null>(null);
  const useAi = choice ?? available;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ApiError | null>(null);

  const run = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await mutate(await api<WardrobeAnalysis>("/wardrobe/analysis", "POST", { use_ai: useAi && available }), { revalidate: false });
      await reloadMe();
    } catch (e) { setProblem(e as ApiError); }
    setBusy(false);
  };

  return (
    <div className="space-y-10">
      <section className="flex flex-col gap-5 bg-champagne/45 p-6 md:p-8">
        <div><h2 className="text-3xl">Analyse my entire wardrobe</h2><p className="mt-2 max-w-2xl">Counts every piece you own, its colors and styles, how many outfits they make together, which pieces work hardest, and what is missing.</p></div>
        <AiSwitch value={useAi} onChange={setUseAi} />
        <div><Button busy={busy} onClick={run}><Sparkles className="size-4" aria-hidden />{data ? "Analyse again" : "Analyse my entire wardrobe"}</Button></div>
        {problem && <Problem error={problem} />}
      </section>
      {busy && useAi && <Loading steps={["Reading every piece you own", "Comparing colors and styles", "Counting the combinations", "Finding what's missing"]} />}
      {error ? <Problem error={error} onRetry={() => mutate()} /> : data === undefined ? <Loading /> : data === null ? (
        !busy && <Empty title="No analysis yet">Add your clothes, then analyse them here. It only ever looks at what you have uploaded.</Empty>
      ) : <Report a={data} onGo={onGo} />}
    </div>
  );
}

function Tiles({ items, note }: { items: ItemBrief[]; note?: (i: ItemBrief) => string }) {
  return (
    <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-8">
      {items.map((i) => (
        <li key={i.id}>
          <div className="flex aspect-[4/5] items-center justify-center bg-mist p-2"><ItemPhoto id={i.id} type={i.garment_type} hex={i.color_hex ?? "#b8b4ab"} name={i.name} /></div>
          <p className="mt-1 text-sm leading-snug text-ink">{i.name}</p>
          {note && <p className="text-xs text-smoke">{note(i)}</p>}
        </li>
      ))}
    </ul>
  );
}

function Report({ a, onGo }: { a: WardrobeAnalysis; onGo: (tab: string) => void }) {
  const inv = a.inventory;
  const ai = a.insights;
  const max = Math.max(...inv.colors.map((c) => c.count), 1);
  return (
    <div className="space-y-12">
      <div>
        <p className="text-sm text-smoke">Analysed {when(a.created_at)} · {a.item_count} items · {a.source === "ai" ? "Counts from your records, insights by AI" : "Worked out by color and style rules, not AI"}</p>
        {a.stale && <p className="mt-3 bg-mist p-4">Your wardrobe has changed since this analysis. Analyse again to include the latest pieces.</p>}
        <div className="mt-4 space-y-2 text-lg">{inv.summary.map((s) => <p key={s}>{s}</p>)}</div>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        {[["Complete outfits possible", inv.combinations.possible], ["Strong combinations (75+)", inv.combinations.strong], ["Pieces in your wardrobe", inv.total]].map(([l, n]) => (
          <div key={l} className="bg-white p-5"><p className="font-display text-5xl text-ink">{n}</p><p className="mt-1 text-smoke">{l}</p></div>
        ))}
      </section>
      <div className="flex flex-wrap gap-3"><Button onClick={() => onGo("outfits")}>See outfit combinations</Button><Button variant="outline" onClick={() => onGo("photo")}>Match a photo</Button></div>

      {ai && (
        <section className="space-y-6 border-l-4 border-brass bg-white p-6 md:p-8">
          <h3 className="text-3xl">Your style, read by AI</h3>
          <p className="text-lg">{ai.style_identity}</p>
          <p><span className="font-medium text-ink">Colors: </span>{ai.color_story}</p>
          {ai.strengths.length > 0 && <div><h4 className="font-medium text-ink">Strengths</h4><ul className="mt-1 list-disc pl-5">{ai.strengths.map((s) => <li key={s}>{s}</li>)}</ul></div>}
          {ai.versatile.length > 0 && <div><h4 className="font-medium text-ink">Your most versatile pieces</h4><ul className="mt-1 space-y-1">{ai.versatile.map((v) => <li key={v.wardrobe_item_id}><span className="text-ink">{v.name}:</span> {v.why}</li>)}</ul></div>}
          {ai.underused.length > 0 && <div><h4 className="font-medium text-ink">Harder to pair, and how to wear them</h4><ul className="mt-1 space-y-1">{ai.underused.map((v) => <li key={v.wardrobe_item_id}><span className="text-ink">{v.name}:</span> {v.why}</li>)}</ul></div>}
          {ai.matching_tips.length > 0 && <div><h4 className="font-medium text-ink">Matching ideas</h4><ul className="mt-1 list-disc pl-5">{ai.matching_tips.map((s) => <li key={s}>{s}</li>)}</ul></div>}
        </section>
      )}

      <section>
        <h3 className="mb-5 text-3xl">What you have</h3>
        <ul className="mb-8 flex flex-wrap gap-2">{inv.by_category.map((c) => <li key={c.category} className="border border-line bg-white px-3 py-1.5">{c.label} <span className="text-smoke">{c.count}</span></li>)}</ul>
        <div className="space-y-8">
          {Object.keys(GROUP_TITLE).filter((k) => inv.groups[k]?.length).map((k) => [k, inv.groups[k]] as const).map(([k, items]) => (
            <div key={k}><h4 className="mb-3 text-xl">{GROUP_TITLE[k] ?? KIND_LABEL[k]} <span className="text-smoke">({items.length})</span></h4><Tiles items={items} note={(i) => i.color_name ?? ""} /></div>
          ))}
        </div>
      </section>

      <section className="grid gap-12 lg:grid-cols-2">
        <div>
          <h3 className="mb-4 text-3xl">Colors</h3>
          {inv.colors.length ? (
            <ul className="space-y-2">{inv.colors.map((c) => (
              <li key={c.family} className="grid grid-cols-[6rem_1fr_2rem] items-center gap-3"><span>{c.family}</span><span className="h-4 border border-ink/15" style={{ width: `${(c.count / max) * 100}%`, background: c.hex ?? "#ccc" }} /><span className="text-right text-smoke">{c.count}</span></li>
            ))}</ul>
          ) : <p>No colors saved yet. Add a color to each item for better matching.</p>}
          {inv.neutral_share !== null && <p className="mt-4 text-sm text-smoke">{inv.neutral_share}% neutrals (black, white, grey, navy, beige, brown). Neutrals pair with almost anything.</p>}
          {inv.no_color > 0 && <p className="mt-2 text-sm text-smoke">{inv.no_color} {inv.no_color === 1 ? "item has" : "items have"} no color saved, so they can only be matched loosely.</p>}
        </div>
        <div>
          <h3 className="mb-4 text-3xl">Styles</h3>
          <ul className="divide-y divide-line border-y border-line">{inv.styles.map((s) => <li key={s.style} className="py-3"><p className="flex justify-between"><span className="font-medium text-ink">{s.style}</span><span className="text-smoke">{s.count} {s.count === 1 ? "piece" : "pieces"}</span></p><p className="text-sm text-smoke">{s.occasions}</p></li>)}</ul>
        </div>
      </section>

      {inv.versatile.length > 0 && <section><h3 className="mb-2 text-3xl">Matching possibilities</h3><p className="mb-5">The pieces that appear in the most strong combinations.</p><Tiles items={inv.versatile} note={(i) => `In ${(i as ItemBrief & { looks: number }).looks} strong looks`} /></section>}
      {inv.unpaired.length > 0 && <section><h3 className="mb-2 text-3xl">Harder to pair</h3><p className="mb-5">These didn&apos;t make a strong combination yet. A missing piece below may fix that.</p><Tiles items={inv.unpaired} /></section>}

      <section>
        <h3 className="text-3xl">Missing essentials</h3>
        <p className="mt-1 text-sm text-smoke">Suggestions to buy. They are not in your wardrobe and are never shown as yours.</p>
        {[...inv.gaps, ...(ai?.gaps ?? [])].length ? (
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[...inv.gaps, ...(ai?.gaps ?? [])].map((g) => (
              <li key={g.name} className="flex gap-4 border border-dashed border-ink/25 p-4"><Garment type="other" hex="#dcd7cb" className="h-14 w-12 shrink-0" /><div><p className="font-medium text-ink">{g.name}</p><p className="text-sm">{g.why}</p></div></li>
            ))}
          </ul>
        ) : <p className="mt-4">Nothing essential is missing. Nicely done.</p>}
      </section>
    </div>
  );
}
