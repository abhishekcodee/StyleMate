"use client";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { LookCard } from "@/components/look-card";
import { useToast } from "@/components/providers";
import { Button, Choices, Confirm, Empty, Field, Loading, Problem, Select } from "@/components/ui";
import { api, type ApiError, useApi, useMe, useSite } from "@/lib/api";
import { when } from "@/lib/options";
import type { MissingPiece, Recommendation } from "@/lib/types";
import { AiSwitch, useWardrobeAi } from "./shared";

const STYLES = { "": "Any style", Formal: "Formal", "Smart casual": "Smart casual", Casual: "Casual", Ethnic: "Ethnic", Relaxed: "Relaxed" };

export function Missing({ items, title = "Missing from your wardrobe" }: { items?: MissingPiece[]; title?: string }) {
  if (!items?.length) return null;
  return (
    <div className="border border-dashed border-ink/25 p-5">
      <p className="font-medium text-ink">{title}</p>
      <p className="text-sm text-smoke">Suggestions to buy. These are not in your wardrobe and are not used in the outfits above.</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">{items.map((m) => <li key={m.name}><span className="text-ink">{m.name}:</span> {m.why}</li>)}</ul>
    </div>
  );
}

export function Combinations({ onAdd }: { onAdd: () => void }) {
  const toast = useToast();
  const { data: site } = useSite();
  const { mutate: reloadMe } = useMe();
  const { available } = useWardrobeAi();
  const { data, error, mutate } = useApi<Recommendation[]>("/wardrobe/outfits?kind=closet");
  const [choice, setUseAi] = useState<boolean | null>(null);
  const useAi = choice ?? available;
  const [occasion, setOccasion] = useState("");
  const [style, setStyle] = useState("");
  const [count, setCount] = useState("4");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ApiError | null>(null);
  const [removing, setRemoving] = useState("");

  const run = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const rec = await api<Recommendation>("/wardrobe/outfits", "POST", { occasion: occasion || null, style: style || null, count: Number(count), use_ai: useAi && available });
      if (rec.request.exhausted) toast("You've seen every combination your wardrobe makes. Add clothes for new ones.");
      await Promise.all([mutate(), reloadMe()]);
      document.getElementById("combos")?.scrollIntoView({ behavior: "smooth" });
    } catch (e) { setProblem(e as ApiError); }
    setBusy(false);
  };

  return (
    <div className="space-y-10">
      <section className="space-y-6 bg-champagne/45 p-6 md:p-8">
        <div><h2 className="text-3xl">Outfit combinations from your wardrobe</h2><p className="mt-2 max-w-2xl">Complete looks built only from the clothes, shoes, watches and accessories you have uploaded. Each new request brings different combinations, and new clothes are included as soon as you add them.</p></div>
        {site && <Choices legend="Occasion, optional" options={site.categories.occasion.map((c) => c.label)} value={occasion} onChange={(v: string) => setOccasion(v)} />}
        <div className="grid max-w-xl gap-5 sm:grid-cols-2">
          <Field label="Style"><Select options={STYLES} value={style} onChange={(e) => setStyle(e.target.value)} /></Field>
          <Field label="How many outfits"><Select options={{ 2: "2", 3: "3", 4: "4", 6: "6" }} value={count} onChange={(e) => setCount(e.target.value)} /></Field>
        </div>
        <AiSwitch value={useAi} onChange={setUseAi} />
        <div className="flex flex-wrap gap-3">
          <Button busy={busy} onClick={run}><RefreshCw className="size-4" aria-hidden />{data?.length ? "Generate new combinations" : "Generate outfit combinations"}</Button>
        </div>
        {problem && <div><Problem error={problem} />{problem.code === "wardrobe_too_small" && <Button className="mt-4" onClick={onAdd}>Add clothes</Button>}</div>}
      </section>
      {busy && useAi && <Loading steps={["Looking through every piece you own", "Pairing tops and bottoms", "Choosing shoes and accessories", "Scoring each look"]} />}

      <div id="combos" className="scroll-mt-24 space-y-14">
        {error ? <Problem error={error} onRetry={() => mutate()} /> : !data ? <Loading /> : !data.length ? (
          !busy && <Empty title="No combinations yet">Add at least a top, a bottom and some shoes, then generate. Every look will show the photos of your own clothes.</Empty>
        ) : data.map((r) => (
          <section key={r.id} className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><h3 className="text-3xl">{r.occasion}{r.request.style ? `, ${r.request.style}` : ""}</h3><p className="text-smoke">{when(r.created_at)} · {r.outfits.length} {r.outfits.length === 1 ? "outfit" : "outfits"}</p></div>
              <Button variant="quiet" onClick={() => setRemoving(r.id)}>Delete set</Button>
            </div>
            <div className="grid gap-6 xl:grid-cols-2">{r.outfits.map((o) => <LookCard key={o.id} outfit={o} source={r.source} onChange={() => mutate()} />)}</div>
            <Missing items={r.request.missing} />
          </section>
        ))}
      </div>
      <Confirm title="Delete this set of outfits?" open={!!removing} onClose={() => setRemoving("")} action="Delete outfits"
        onConfirm={async () => { try { await api(`/outfits/recommendations/${removing}`, "DELETE"); await mutate(); toast("Outfits deleted"); } catch (e) { toast((e as ApiError).message, true); } }}>
        <p>Only these outfit suggestions are deleted. Your clothes stay in your wardrobe. Saved outfits must be removed from saved first.</p>
      </Confirm>
    </div>
  );
}
