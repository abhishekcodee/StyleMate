"use client";
import { useDeferredValue, useRef, useState } from "react";
import { Load, Pager, Table, Title, useAction } from "@/components/admin";
import { Button, Check, Confirm, Field, Modal, Select } from "@/components/ui";
import { api, useSite } from "@/lib/api";
import { day, inr } from "@/lib/options";
import type { Product } from "@/lib/types";

type Import = { added: number; updated: number; skipped: number; errors: string[] };

export default function Page() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [removing, setRemoving] = useState<Product | null>(null);
  const [result, setResult] = useState<Import | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const search = useDeferredValue(q);
  const { busy, run } = useAction();
  return (
    <><Title action={<Button onClick={() => setEditing("new")}>Add product</Button>}>Products</Title>
      <Load<{ items: Product[]; page: number; pages: number; total: number }> path={`/admin/products?q=${encodeURIComponent(search)}&page=${page}`}>{(d, reload) => <>
        <div className="mb-8 bg-white p-6">
          <p className="max-w-3xl">Import a retailer or affiliate CSV. Required columns: <code>external_id, name, brand, category, price, image_url, product_url</code>. Optional: <code>description, gender, style, color_name, color_hex, sizes</code> (separate sizes with |). Use category codes from the Categories page, such as <code>shirts</code>. Links must start with https.</p>
          <input ref={file} type="file" accept=".csv,text/csv" className="sr-only" tabIndex={-1} aria-label="Product CSV" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const body = new FormData(); body.append("file", f); run(async () => { setResult(await api<Import>("/admin/products/import", "POST", body)); await reload(); }, "Import finished"); }} />
          <div className="mt-4 flex flex-wrap gap-3"><Button variant="outline" busy={busy} onClick={() => file.current?.click()}>Import CSV</Button><Button variant="outline" disabled={busy} onClick={() => run(async () => { setResult(await api<Import>("/admin/products/sync", "POST")); await reload(); }, "Feed synced")}>Sync affiliate feed</Button></div>
          {result && <div role="status" className="mt-4"><p className="text-ink">{result.added} added, {result.updated} updated, {result.skipped} skipped</p><ul className="text-danger">{result.errors.map((e) => <li key={e}>{e}</li>)}</ul></div>}
        </div>
        <div className="mb-5 max-w-sm"><Field label="Search products"><input type="search" maxLength={120} className="field" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></Field></div>
        <Table empty="No products." head={["Product", "Category", "Price", "Checked", "Status", ""]} rows={d.items.map((p) => [<div key="n"><p className="font-medium text-ink">{p.name}</p><p className="text-smoke">{p.brand}</p></div>, p.category, inr(p.price), day(p.price_checked_at), p.is_active ? "Live" : "Hidden", <div key="a" className="flex gap-3"><Button variant="quiet" onClick={() => setEditing(p)}>Edit</Button><Button variant="quiet" onClick={() => setRemoving(p)}>Delete</Button></div>])} />
        <Pager {...d} onPage={setPage} />
        <Modal wide title={editing === "new" ? "Add product" : "Edit product"} open={!!editing} onClose={() => setEditing(null)}>{editing && <Form product={editing === "new" ? null : editing} onDone={async () => { await reload(); setEditing(null); }} />}</Modal>
        <Confirm title={`Delete ${removing?.name}?`} open={!!removing} onClose={() => setRemoving(null)} action="Delete product" onConfirm={() => run(async () => { await api(`/admin/products/${removing!.id}`, "DELETE"); await reload(); }, "Product deleted")}><p>It leaves the shop at once.</p></Confirm>
      </>}</Load></>
  );
}

function Form({ product: p, onDone }: { product: Product | null; onDone: () => Promise<void> }) {
  const { data: site } = useSite();
  const { busy, run } = useAction();
  const [active, setActive] = useState(p?.is_active ?? true);
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    run(async () => {
      await api(p ? `/admin/products/${p.id}` : "/admin/products", p ? "PUT" : "POST", { ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim() || null])), description: v.description.trim(), price: Number(v.price), sizes: v.sizes.split(",").map((s) => s.trim()).filter(Boolean), is_active: active, gender: p?.gender ?? null });
      await onDone();
    }, p ? "Product saved" : "Product added");
  };
  if (!site) return null;
  const text = (name: keyof Product, label: string, required = false, extra = {}) => <Field label={label}><input name={name} required={required} className="field" defaultValue={String(p?.[name] ?? "")} {...extra} /></Field>;
  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        {text("name", "Name", true, { maxLength: 300 })}{text("brand", "Brand", true, { maxLength: 120 })}
        <Field label="Category"><Select name="category" required defaultValue={p?.category} options={{ ...Object.fromEntries(site.categories.product.map((c) => [c.slug, c.label])), ...(p && !site.categories.product.some((c) => c.slug === p.category) ? { [p.category]: p.category } : {}) }} /></Field>
        {text("price", "Price in ₹, as shown in the shop today", true, { type: "number", min: 1, step: "0.01" })}
        {text("product_url", "Link to the product", true, { type: "url", pattern: "https://.+", placeholder: "https://" })}{text("image_url", "Link to the picture", true, { type: "url", pattern: "https://.+", placeholder: "https://" })}
        <Field label="Style"><Select name="style" empty="None" defaultValue={p?.style ?? ""} options={Object.fromEntries(site.categories.style.map((c) => [c.label, c.label]))} /></Field>
        <Field label="Sizes" hint="Separate with commas"><input name="sizes" className="field" defaultValue={p?.sizes.join(", ")} /></Field>
        {text("color_name", "Color name", false, { maxLength: 60 })}{text("color_hex", "Color code", false, { pattern: "#[0-9a-fA-F]{6}", placeholder: "#1f2d4d" })}
      </div>
      <Field label="Description"><textarea name="description" rows={3} maxLength={4000} className="field" defaultValue={p?.description} /></Field>
      <Check checked={active} onChange={(e) => setActive(e.target.checked)}>Show in the shop</Check>
      <p className="text-sm text-smoke">Saving records today as the date the price was checked.</p>
      <Button type="submit" busy={busy}>{p ? "Save product" : "Add product"}</Button>
    </form>
  );
}
