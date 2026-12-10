"use client";
import { useDeferredValue, useState } from "react";
import { ProductCard } from "@/components/product-card";
import { ButtonLink, Choices, Empty, Field, Loading, PageHead, Problem, Select } from "@/components/ui";
import { useApi, useMe, useSite } from "@/lib/api";
import { BUDGET, BUDGET_RANGE, FABRICS } from "@/lib/options";
import type { Product } from "@/lib/types";

export default function ShopPage() {
  const { data: me } = useMe();
  const { data: site } = useSite();
  const [f, setF] = useState({ q: "", category: "", brand: "", color: "", size: "", style: "", budget: "" });
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const { budget, ...rest } = f;
  const [min, max] = BUDGET_RANGE[budget] ?? [];
  const query = useDeferredValue(new URLSearchParams(Object.entries({ ...rest, min_price: min ? String(min) : "", max_price: max ? String(max) : "" }).filter(([, v]) => v.trim())).toString());
  const { data, error, mutate } = useApi<{ items: Product[]; catalogue_empty: boolean }>(me?.plan.limits.shopping ? `/products?${query}` : null, { keepPreviousData: true });
  if (!me || !site) return <Loading label="Opening the shop" />;
  if (!me.plan.limits.shopping)
    return <><PageHead title="Shop" /><div className="flex flex-col items-start gap-4 bg-champagne/45 p-7 md:p-12"><h2 className="text-3xl">Shopping isn&apos;t part of the {me.plan.name} plan</h2><p className="max-w-lg">Paid plans search real products by budget, size and style, and point out the ones close to your palette.</p><ButtonLink href="/app/plan">Compare plans</ButtonLink></div></>;
  const labels = (k: "product" | "style", by: "slug" | "label") => Object.fromEntries(site.categories[k].map((c) => [c[by], c.label]));
  return (
    <>
      <PageHead title="Shop">Real listings only. You buy from the shop itself.</PageHead>
      {data?.catalogue_empty ? (
        <Empty title="No products yet" action={me.is_admin ? <ButtonLink href="/admin/products">Add products</ButtonLink> : <ButtonLink href="/app/outfits">Find an outfit</ButtonLink>}>
          {me.is_admin ? "Import a retailer or affiliate CSV, connect a feed, or add products by hand." : "Our catalogue is being connected. We'd rather show you nothing than made-up products."}
        </Empty>
      ) : (
        <>
          <div className="mb-10 space-y-6 border-b border-line pb-8">
            <Choices legend="Budget" options={BUDGET} value={budget} onChange={(v: string) => set("budget", v)} />
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
              <Field label="Search"><input type="search" maxLength={80} className="field" value={f.q} onChange={(e) => set("q", e.target.value)} /></Field>
              <Field label="Category"><Select empty="All" options={labels("product", "slug")} value={f.category} onChange={(e) => set("category", e.target.value)} /></Field>
              <Field label="Brand"><input maxLength={80} className="field" value={f.brand} onChange={(e) => set("brand", e.target.value)} /></Field>
              <Field label="Color"><Select empty="Any" options={Object.fromEntries(FABRICS.map((c) => [c.name, c.name]))} value={f.color} onChange={(e) => set("color", e.target.value)} /></Field>
              <Field label="Size"><input maxLength={20} className="field" placeholder="M, 32, 9" value={f.size} onChange={(e) => set("size", e.target.value)} /></Field>
              <Field label="Style"><Select empty="Any" options={labels("style", "label")} value={f.style} onChange={(e) => set("style", e.target.value)} /></Field>
            </div>
          </div>
          {error ? <Problem error={error} onRetry={() => mutate()} /> : !data ? <Loading label="Looking through the rails" /> : !data.items.length ? <Empty title="Nothing fits those filters">Try a wider budget, or remove the size or brand.</Empty>
            : <ul className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4">{data.items.map((p) => <ProductCard key={p.id} product={p} />)}</ul>}
        </>
      )}
    </>
  );
}
