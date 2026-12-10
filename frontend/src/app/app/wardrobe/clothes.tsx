"use client";
import { Plus, Search, X } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { mutate as mutateAll } from "swr";
import { Garment } from "@/components/garment";
import { OwnedImage } from "@/components/outfit-card";
import { PhotoInput } from "@/components/photo-input";
import { useToast } from "@/components/providers";
import { Button, ButtonLink, Choices, Confirm, Empty, Field, Loading, Modal, Problem, Select } from "@/components/ui";
import { ALL_ITEMS, api, type ApiError, reloadWardrobe, shrink, useApi, useMe, useSite } from "@/lib/api";
import { day, FABRICS, GARMENTS, WARDROBE } from "@/lib/options";
import type { Swatch, WardrobeItem } from "@/lib/types";

const GREY = "#b8b4ab";
const SORTS = { recent: "Recently added", oldest: "Oldest first", name: "Name, A to Z", category: "Category" };
type Tag = { is_clothing: boolean; name: string; category: string; garment_type: string; color: Swatch; other_colors?: Swatch[]; pattern: string };

export function Clothes({ adding, setAdding }: { adding: boolean; setAdding: (v: boolean) => void }) {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [color, setColor] = useState("");
  const [sort, setSort] = useState("recent");
  const search = useDeferredValue(q);
  const { data: all } = useApi<WardrobeItem[]>(ALL_ITEMS);
  const { data, error, mutate } = useApi<WardrobeItem[]>(
    `/wardrobe?q=${encodeURIComponent(search)}&category=${category}&color=${color}&sort=${sort}`, { keepPreviousData: true });
  const [editing, setEditing] = useState<WardrobeItem | null>(null);
  const [openId, setOpenId] = useState("");
  const open = data?.find((i) => i.id === openId);
  const filtered = !!(q || category || color);
  const families = [...new Set((all ?? []).flatMap((i) => i.families))];
  const present = new Set((all ?? []).map((i) => i.category));

  return (
    <>
      <div className="mb-9 space-y-5">
        <div className="flex flex-wrap items-end gap-4">
          <label className="relative block min-w-60 flex-1 sm:max-w-md"><span className="sr-only">Search your wardrobe</span><Search className="absolute top-3.5 left-3.5 size-4 text-smoke" aria-hidden /><input type="search" className="field !pl-10" placeholder="Search by name, color or brand" maxLength={80} value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <div className="w-48"><Field label="Sort"><Select options={SORTS} value={sort} onChange={(e) => setSort(e.target.value)} /></Field></div>
        </div>
        <Choices hideLegend legend="Category" options={Object.fromEntries(Object.entries(WARDROBE).filter(([k]) => present.has(k) || k === category))} value={category} onChange={(v: string) => setCategory(v)} />
        {families.length > 1 && (
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-ink">Color</legend>
            <div className="flex flex-wrap gap-2">
              {FABRICS.filter((f) => families.includes(f.name)).map((f) => (
                <button key={f.name} type="button" aria-pressed={color === f.name} onClick={() => setColor(color === f.name ? "" : f.name)}
                  className={`flex min-h-10 items-center gap-2 border px-3 py-1.5 text-[0.95rem] ${color === f.name ? "border-ink bg-ink text-white" : "border-line bg-white text-charcoal hover:border-ink"}`}>
                  <span className="size-4 border border-ink/20" style={{ background: f.hex }} />{f.name}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        {filtered && <Button variant="quiet" onClick={() => { setQ(""); setCategory(""); setColor(""); }}><X className="size-4" aria-hidden />Clear filters</Button>}
      </div>
      {error ? <Problem error={error} onRetry={() => mutate()} /> : !data ? <Loading label="Opening the wardrobe" /> : !data.length ? (
        filtered ? <Empty title="No matches">Nothing in your wardrobe fits that search.</Empty>
          : <Empty title="Your rail is empty" action={<Button onClick={() => setAdding(true)}><Plus className="size-4" aria-hidden />Add your first piece</Button>}>Upload or photograph the clothes you own: shirts, pants, shoes, watches, belts. They stay saved to your account until you delete them, on every device you sign in to.</Empty>
      ) : (
        <>
          <p className="mb-4 text-sm text-smoke">{filtered ? `${data.length} of ${all?.length ?? data.length}` : data.length} {data.length === 1 ? "item" : "items"}</p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 lg:grid-cols-5">
            {data.map((i) => (
              <li key={i.id}>
                <button onClick={() => setOpenId(i.id)} className="group block w-full text-left">
                  <span className="flex aspect-[4/5] items-center justify-center overflow-hidden bg-mist"><ItemImage item={i} className="h-full p-4 transition-transform duration-300 group-hover:scale-[1.03]" /></span>
                  <span className="mt-3 block font-medium text-ink">{i.name}</span>
                  <span className="block text-sm text-smoke">{[WARDROBE[i.category as keyof typeof WARDROBE] ?? i.category, i.color_name, i.brand].filter(Boolean).join(" · ")}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <Modal title={editing ? "Edit item" : "Add new item"} open={adding || !!editing} onClose={() => { setAdding(false); setEditing(null); }} wide>
        {(adding || editing) && <ItemForm item={editing} onDone={async () => { await reloadWardrobe(); setAdding(false); setEditing(null); }} />}
      </Modal>
      <Modal title={open?.name ?? ""} open={!!open && !editing} onClose={() => setOpenId("")} wide>
        {open && <ItemDetail item={open} onEdit={() => setEditing(open)} onChange={() => reloadWardrobe()} onGone={() => setOpenId("")} />}
      </Modal>
    </>
  );
}

export function ItemImage({ item, className = "" }: { item: WardrobeItem; className?: string }) {
  if (!item.has_image) return <Garment type={item.garment_type} hex={item.color_hex ?? GREY} className={`mx-auto ${className}`} />;
  // eslint-disable-next-line @next/next/no-img-element -- private, cookie-protected image
  return <img src={`/api/wardrobe/${item.id}/image?v=${encodeURIComponent(item.updated_at)}`} alt={item.name} className={`w-full object-contain ${className}`} />;
}

function ItemDetail({ item, onEdit, onChange, onGone }: { item: WardrobeItem; onEdit: () => void; onChange: () => Promise<unknown>; onGone: () => void }) {
  const toast = useToast();
  const { data: site } = useSite();
  const { data: me } = useMe();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ApiError | null>(null);
  const [removing, setRemoving] = useState(false);
  const match = async () => {
    setBusy(true);
    setProblem(null);
    try { await api(`/wardrobe/${item.id}/matches`, "POST"); await onChange(); } catch (e) { setProblem(e as ApiError); }
    setBusy(false);
  };
  return (
    <div className="grid gap-8 md:grid-cols-[16rem_1fr]">
      <div>
        <div className="flex h-72 items-center justify-center bg-mist p-4"><ItemImage item={item} className="h-full" /></div>
        <p className="mt-4">{[WARDROBE[item.category as keyof typeof WARDROBE], item.color_name, item.pattern, item.brand].filter(Boolean).join(", ")}</p>
        {item.other_colors.length > 0 && <p className="mt-1 flex items-center gap-2 text-sm text-smoke">Also: {item.other_colors.map((c) => <span key={c.hex} className="inline-flex items-center gap-1"><span className="size-3 border border-ink/20" style={{ background: c.hex }} />{c.name}</span>)}</p>}
        {item.notes && <p className="mt-2 text-smoke">{item.notes}</p>}
        <p className="mt-2 text-sm text-smoke">Added {day(item.created_at)}</p>
        <div className="mt-4 flex gap-3"><Button variant="outline" onClick={onEdit}>Edit</Button><Button variant="quiet" onClick={() => setRemoving(true)}>Delete</Button></div>
      </div>
      <div>
        <h3 className="text-2xl">Goes well with</h3>
        {busy ? <Loading label="Trying it with everything you own" /> : item.matches ? (
          <>
            <p className="mt-2">{item.matches.summary}</p>
            <ul className="mt-5 space-y-5">
              {item.matches.pairings.map((p, i) => (
                <li key={i} className="grid grid-cols-[3.5rem_1fr] gap-4">
                  {p.wardrobe_item_id ? <OwnedImage id={p.wardrobe_item_id} type={p.garment_type} hex={p.color.hex} className="h-16" /> : <Garment type={p.garment_type} hex={p.color.hex} className="h-16" />}
                  <div><p className="font-medium text-ink">{p.name}{p.wardrobe_item_id ? <span className="font-normal text-brass"> (yours)</span> : <span className="font-normal text-smoke"> (not in your wardrobe)</span>}</p><p>{p.why}</p></div>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-smoke">Suggested by AI</p>
          </>
        ) : <p className="mt-2">{site?.features.ai && me?.plan.limits.wardrobe_ai ? "Get pairing ideas from your wardrobe and beyond." : "Build full outfits with this piece from the Outfit combinations tab."}</p>}
        {problem && <div className="mt-4"><Problem error={problem} /></div>}
        <div className="mt-5 flex flex-wrap gap-3">
          {site?.features.ai && !busy && <Button onClick={match}>{item.matches ? "Suggest again" : "Find matches"}</Button>}
          <ButtonLink href="/app/wardrobe?tab=outfits" variant="outline">Outfit combinations</ButtonLink>
          {item.has_image && <ButtonLink href={`/app/try-on?item=${item.id}`} variant="outline">Try it on</ButtonLink>}
        </div>
      </div>
      <Confirm title={`Delete ${item.name}?`} open={removing} onClose={() => setRemoving(false)} action="Delete item"
        onConfirm={async () => { try { await api(`/wardrobe/${item.id}`, "DELETE"); onGone(); await onChange(); await mutateAll("/outfits/saved"); toast("Item deleted"); } catch (e) { toast((e as ApiError).message, true); } }}>
        <p>This item and its photo are removed for good and won&apos;t be used in any new outfit. Your other clothes stay as they are. Saved outfits that used it will show it as no longer in your wardrobe.</p>
      </Confirm>
    </div>
  );
}

function ItemForm({ item, onDone }: { item: WardrobeItem | null; onDone: () => Promise<void> }) {
  const toast = useToast();
  const { data: me, mutate: reloadMe } = useMe();
  const { data: site } = useSite();
  const [file, setFile] = useState<Blob | null>(null);
  const [changing, setChanging] = useState(!item);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState<ApiError | null>(null);
  const [f, setF] = useState({
    name: item?.name ?? "", category: item?.category ?? "shirts", garment_type: item?.garment_type ?? "shirt",
    color_name: item?.color_name ?? "", color_hex: item?.color_hex ?? "", pattern: item?.pattern ?? "", brand: item?.brand ?? "", notes: item?.notes ?? "",
  });
  const [others, setOthers] = useState<Swatch[]>(item?.other_colors ?? []);
  const set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }));
  const canRead = site?.features.ai && me && me.plan.limits.wardrobe_ai > 0;

  const acceptFile = async (raw: Blob) => {
    setBusy("photo");
    const small = await shrink(raw);
    setFile(small);
    setChanging(false);
    setBusy("");
    if (canRead && !item) identify(small);
  };
  const identify = async (photo = file) => {
    if (!photo) return;
    setBusy("identify");
    setProblem(null);
    try {
      const body = new FormData();
      body.append("file", photo, "item.jpg");
      const t = await api<Tag>("/wardrobe/identify", "POST", body);
      if (t.is_clothing) {
        set({ name: t.name, category: t.category, garment_type: t.garment_type, color_name: t.color.name, color_hex: t.color.hex, pattern: t.pattern });
        setOthers(t.other_colors ?? []);
        toast("Filled in from the photo. Check and edit it before saving.");
      } else toast("That doesn't look like clothing. Fill in the details yourself.", true);
      await reloadMe();
    } catch (e) { setProblem(e as ApiError); }
    setBusy("");
  };
  const toggleOther = (c: Swatch) => setOthers((o) => o.some((x) => x.hex === c.hex) ? o.filter((x) => x.hex !== c.hex) : o.length >= 4 ? o : [...o, c]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("save");
    setProblem(null);
    try {
      const body = { ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null])), other_colors: others };
      const saved = await api<WardrobeItem>(item ? `/wardrobe/${item.id}` : "/wardrobe", item ? "PUT" : "POST", body);
      if (file) {
        const image = new FormData();
        image.append("file", file, "item.jpg");
        try { await api(`/wardrobe/${saved.id}/image`, "PUT", image); } catch (err) { toast(`Item saved, but not its photo. ${(err as ApiError).message}`, true); return await onDone(); }
      }
      toast(item ? "Changes saved" : "Added to your wardrobe. New outfits can use it now.");
      await onDone();
    } catch (err) { setProblem(err as ApiError); setBusy(""); }
  };

  return (
    <form onSubmit={save} className="space-y-6">
      {changing ? <PhotoInput facing="environment" action="Use this photo" busy={busy === "photo"} onSubmit={acceptFile} /> : (
        <div className="flex flex-wrap items-center gap-4 bg-mist p-4">
          {file ? <Preview file={file} /> : item && <ItemImage item={item} className="h-24 !w-20" />}
          <Button variant="outline" onClick={() => setChanging(true)}>{file || item?.has_image ? "Change photo" : "Add a photo"}</Button>
          {file && canRead && <Button busy={busy === "identify"} onClick={() => identify()}>{busy === "identify" ? "Reading the photo" : "Detect details with AI"}</Button>}
        </div>
      )}
      {!canRead && !item && <p className="text-sm text-smoke">Automatic detection of category and colors is part of plans with AI wardrobe tagging. You can fill in the details yourself.</p>}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Clothing name"><input required maxLength={160} className="field" placeholder="Navy linen shirt" value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Brand, optional"><input maxLength={80} className="field" value={f.brand} onChange={(e) => set({ brand: e.target.value })} /></Field>
        <Field label="Category"><Select options={WARDROBE} value={f.category} onChange={(e) => set({ category: e.target.value, garment_type: Object.keys(GARMENTS[e.target.value])[0] })} /></Field>
        <Field label="Clothing type"><Select options={GARMENTS[f.category]?.[f.garment_type] ? GARMENTS[f.category] : { ...GARMENTS[f.category], [f.garment_type]: f.garment_type.replaceAll("_", " ") }} value={f.garment_type} onChange={(e) => set({ garment_type: e.target.value })} /></Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">Main color</legend>
        <div className="flex flex-wrap items-center gap-2">
          {FABRICS.map((c) => <button key={c.name} type="button" aria-label={c.name} title={c.name} aria-pressed={f.color_hex === c.hex} onClick={() => set({ color_hex: c.hex, color_name: c.name })} className="size-9 border border-ink/20 aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-ink" style={{ background: c.hex }} />)}
          <label className="flex items-center gap-2 text-sm">Exact color<input type="color" className="h-9 w-12" value={f.color_hex || GREY} onChange={(e) => set({ color_hex: e.target.value })} /></label>
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">Other visible colors, optional</legend>
        <div className="flex flex-wrap items-center gap-2">
          {others.filter((o) => !FABRICS.some((c) => c.hex === o.hex)).map((o) => (
            <button key={o.hex} type="button" aria-pressed onClick={() => toggleOther(o)} title={`${o.name}, detected`} aria-label={o.name} className="size-7 border border-ink/20 outline-2 outline-offset-2 outline-ink" style={{ background: o.hex }} />
          ))}
          {FABRICS.map((c) => <button key={c.name} type="button" aria-label={`Also ${c.name}`} title={c.name} aria-pressed={others.some((o) => o.hex === c.hex)} onClick={() => toggleOther(c)} className="size-7 border border-ink/20 aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-ink" style={{ background: c.hex }} />)}
        </div>
        {others.length > 0 && <p className="mt-2 text-sm text-smoke">{others.map((o) => o.name).join(", ")}</p>}
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Color name"><input maxLength={60} className="field" value={f.color_name} onChange={(e) => set({ color_name: e.target.value })} /></Field>
        <Field label="Pattern"><input maxLength={60} className="field" placeholder="Solid, checked, striped" value={f.pattern} onChange={(e) => set({ pattern: e.target.value })} /></Field>
        <div className="sm:col-span-2"><Field label="Description, optional"><input maxLength={500} className="field" placeholder="Slim fit, dry clean only" value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></Field></div>
      </div>
      {problem && <Problem error={problem} />}
      <Button type="submit" busy={busy === "save"} disabled={!!busy}>{item ? "Save changes" : "Add to wardrobe"}</Button>
    </form>
  );
}

function Preview({ file }: { file: Blob }) {
  const [url] = useState(() => URL.createObjectURL(file));
  // eslint-disable-next-line @next/next/no-img-element -- local preview
  return <img src={url} alt="Chosen photo" onLoad={() => URL.revokeObjectURL(url)} className="h-24 w-20 object-cover" />;
}
