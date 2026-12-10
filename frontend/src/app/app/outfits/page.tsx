"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { OutfitCard } from "@/components/outfit-card";
import { useToast } from "@/components/providers";
import { Button, ButtonLink, Check, Choices, Confirm, Empty, Field, Loading, PageHead, Problem, Select } from "@/components/ui";
import { api, type ApiError, useApi, useMe, useSite } from "@/lib/api";
import { when } from "@/lib/options";
import type { Recommendation } from "@/lib/types";

const STEPS = ["Reading your profile", "Looking through your wardrobe", "Balancing colors", "Finishing with shoes and accessories"];

function Outfits() {
  const toast = useToast();
  const params = useSearchParams();
  const { data: me, mutate: reloadMe } = useMe();
  const { data: site } = useSite();
  const { data, error, mutate } = useApi<Recommendation[]>("/outfits");
  const [occasion, setOccasion] = useState(params.get("occasion") ?? "");
  const [form, setForm] = useState({ style: "", color: "", budget: "", weather: "", notes: "", wardrobe_only: false });
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState<ApiError | null>(null);
  const [removing, setRemoving] = useState("");
  const set = (k: string, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));
  if (!me || !site) return <Loading label="Opening the outfit room" />;

  const run = async (mode: "generate" | "match-wardrobe") => {
    setBusy(mode);
    setProblem(null);
    try {
      const body = mode === "generate" ? { ...Object.fromEntries(Object.entries(form).filter(([, v]) => v !== "")), occasion } : { occasion };
      await api(`/outfits/${mode}`, "POST", body);
      await Promise.all([mutate(), reloadMe()]);
      document.getElementById("looks")?.scrollIntoView({ behavior: "smooth" });
    } catch (e) {
      setProblem(e as ApiError);
    }
    setBusy("");
  };
  const usage = me.usage.outfits;

  return (
    <>
      <PageHead title="What are you dressing for?" action={<ButtonLink href="/app/saved" variant="outline">Saved looks</ButtonLink>} />
      <form className="space-y-7" onSubmit={(e) => { e.preventDefault(); run("generate"); }}>
        <Choices hideLegend legend="Occasion" options={site.categories.occasion.map((c) => c.label)} value={occasion} onChange={(v: string) => setOccasion(v)} />
        <details className="border-y border-line py-4">
          <summary className="font-medium text-ink">Style, color, weather and budget</summary>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Style"><Select empty="From my profile" options={Object.fromEntries(site.categories.style.map((c) => [c.label, c.label]))} value={form.style} onChange={(e) => set("style", e.target.value)} /></Field>
            <Field label="Color to include"><input className="field" maxLength={60} value={form.color} onChange={(e) => set("color", e.target.value)} /></Field>
            <Field label="Weather"><input className="field" maxLength={80} placeholder="Humid evening" value={form.weather} onChange={(e) => set("weather", e.target.value)} /></Field>
            <Field label="Budget for the outfit, ₹"><input type="number" min={100} max={1000000} className="field" value={form.budget} onChange={(e) => set("budget", e.target.value)} /></Field>
            <div className="sm:col-span-2 lg:col-span-4"><Field label="Anything else?"><input className="field" maxLength={300} placeholder="Outdoor venue, lots of standing" value={form.notes} onChange={(e) => set("notes", e.target.value)} /></Field></div>
          </div>
        </details>
        {me.plan.limits.wardrobe_ai > 0 && <Check checked={form.wardrobe_only} onChange={(e) => set("wardrobe_only", e.target.checked)}>Only use clothes from my wardrobe</Check>}
        <div className="flex flex-wrap items-center gap-3">
          {site.features.ai && <Button type="submit" disabled={!occasion || !!busy} busy={busy === "generate"}>Style me with AI</Button>}
          <Button variant={site.features.ai ? "outline" : "solid"} disabled={!occasion || !!busy} busy={busy === "match-wardrobe"} onClick={() => run("match-wardrobe")}>Match clothes I own</Button>
        </div>
        <p className="max-w-2xl text-sm text-smoke">
          {site.features.ai ? `${usage.used} of ${usage.limit} AI outfit requests used this month. ` : "AI outfits aren't connected yet. "}
          Matching clothes you own follows simple color rules, works on every plan and needs a few items in your <Link href="/app/wardrobe" className="underline">wardrobe</Link>.
        </p>
      </form>

      {problem && <div className="mt-8"><Problem error={problem} />{problem.code === "wardrobe_too_small" && <ButtonLink href="/app/wardrobe" className="mt-4">Add clothes</ButtonLink>}</div>}
      {busy === "generate" && <div className="mt-10 bg-mist"><Loading steps={STEPS} /></div>}

      <div id="looks" className="mt-14 scroll-mt-24 space-y-16">
        {error ? <Problem error={error} onRetry={() => mutate()} /> : !data ? <Loading /> : !data.length ? (
          !busy && <Empty title="Your looks will hang here">Pick an occasion above. Every look comes with shoes, accessories and the reason it works.</Empty>
        ) : data.map((r) => (
          <section key={r.id}>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div><h2 className="text-4xl">{r.occasion}</h2><p className="text-smoke">{when(r.created_at)}</p></div>
              <Button variant="quiet" onClick={() => setRemoving(r.id)}>Delete</Button>
            </div>
            <div className="space-y-6">{r.outfits.map((o) => <OutfitCard key={o.id} outfit={o} source={r.source} onSaved={() => mutate()} />)}</div>
          </section>
        ))}
      </div>
      <Confirm title="Delete these looks?" open={!!removing} onClose={() => setRemoving("")} action="Delete looks"
        onConfirm={async () => { try { await api(`/outfits/recommendations/${removing}`, "DELETE"); await mutate(); toast("Looks deleted"); } catch (e) { toast((e as ApiError).message, true); } }}>
        <p>Any of them you saved will leave your saved looks too.</p>
      </Confirm>
    </>
  );
}

export default function Page() {
  return <Suspense><Outfits /></Suspense>;
}
