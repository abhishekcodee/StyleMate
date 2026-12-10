"use client";
import { useState } from "react";
import { Load, Title, useAction } from "@/components/admin";
import { Button, Check, Field, Select } from "@/components/ui";
import { api } from "@/lib/api";
import type { Plan, PlanLimits, Site } from "@/lib/types";

const LIMITS: [keyof PlanLimits, string][] = [["analysis", "Photo analyses"], ["outfits", "AI outfit requests"], ["chat", "Assistant messages"], ["wardrobe_ai", "Wardrobe AI requests"], ["tryon", "Try-ons"], ["visual", "Outfit pictures"], ["report", "Style reports"], ["wardrobe_items", "Wardrobe size"], ["outfit_options", "Looks per request"]];

export default function Page() {
  return <><Title>Pricing plans</Title><p className="mb-8 max-w-2xl">Limits are per calendar month and apply at once, including to current members. New prices apply to new payments. Keep the feature list in step with the limits.</p><Load<Site> path="/site">{(s, reload) => <div className="space-y-8">{s.plans.map((p) => <Form key={p.code} plan={p} reload={reload} />)}</div>}</Load></>;
}
function Form({ plan, reload }: { plan: Plan; reload: () => Promise<unknown> }) {
  const [v, setV] = useState({ ...plan, features: plan.features.join("\n") });
  const { busy, run } = useAction();
  const limit = (patch: Partial<PlanLimits>) => setV({ ...v, limits: { ...v.limits, ...patch } as PlanLimits });
  return (
    <form className="space-y-6 bg-white p-6" onSubmit={(e) => { e.preventDefault(); const { name, tagline, price_inr, limits } = v; run(async () => { await api(`/admin/plans/${plan.code}`, "PUT", { name, tagline, price_inr, limits, features: v.features.split("\n").map((f) => f.trim()).filter(Boolean) }); await reload(); }, `${name} saved`); }}>
      <h2 className="text-3xl">{plan.name}</h2>
      <div className="grid gap-5 sm:grid-cols-3"><Field label="Name"><input required maxLength={60} className="field" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field><Field label="Tagline"><input maxLength={200} className="field" value={v.tagline} onChange={(e) => setV({ ...v, tagline: e.target.value })} /></Field><Field label="Price in ₹ for 30 days"><input type="number" required min={0} max={1000000} disabled={plan.code === "free"} className="field" value={v.price_inr} onChange={(e) => setV({ ...v, price_inr: Number(e.target.value) })} /></Field></div>
      <Field label="Features shown to visitors" hint="One per line"><textarea rows={6} className="field" value={v.features} onChange={(e) => setV({ ...v, features: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">{LIMITS.map(([k, l]) => <Field key={k} label={l}><input type="number" required min={k === "outfit_options" ? 1 : 0} max={k === "outfit_options" ? 5 : 100000} className="field" value={Number(v.limits[k])} onChange={(e) => limit({ [k]: Number(e.target.value) })} /></Field>)}<Field label="AI depth"><Select options={{ low: "Quick", medium: "Balanced", high: "Thorough" }} value={v.limits.effort} onChange={(e) => limit({ effort: e.target.value as PlanLimits["effort"] })} /></Field></div>
      <div className="flex flex-wrap gap-8"><Check checked={v.limits.advanced_color} onChange={(e) => limit({ advanced_color: e.target.checked })}>Advanced color report</Check><Check checked={v.limits.shopping} onChange={(e) => limit({ shopping: e.target.checked })}>Shopping</Check></div>
      <Button type="submit" busy={busy}>Save {plan.name}</Button>
    </form>
  );
}
