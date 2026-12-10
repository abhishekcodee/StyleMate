"use client";
import { Plus, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Garment } from "@/components/garment";
import { OwnedImage } from "@/components/outfit-card";
import { PhotoInput } from "@/components/photo-input";
import { useToast } from "@/components/providers";
import { Button, ButtonLink, Choices, Confirm, Empty, Field, Loading, Modal, PageHead, Problem, Select } from "@/components/ui";
import { api, type ApiError, shrink, useApi, useMe, useSite } from "@/lib/api";
import { FABRICS, GARMENTS, WARDROBE } from "@/lib/options";
import type { Swatch, WardrobeItem } from "@/lib/types";

const GREY = "#b8b4ab";
type Tag = { is_clothing: boolean; name: string; category: string; garment_type: string; color: Swatch; pattern: string };

export default function WardrobePage() {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const search = useDeferredValue(q);
  const { data, error, mutate } = useApi<WardrobeItem[]>(`/wardrobe?q=${encodeURIComponent(search)}&category=${category}`, { keepPreviousData: true });
  const [editing, setEditing] = useState<WardrobeItem | "new" | null>(null);
  const [openId, setOpenId] = useState("");
  const open = data?.find((i) => i.id === openId);

  return (
    <>
      <PageHead title="Your wardrobe" action={<Button onClick={() => setEditing("new")}><Plus className="size-4" aria-hidden />Add clothes</Button>} />
      <div className="mb-9 space-y-5">
        <label className="relative block max-w-md"><span className="sr-only">Search your wardrobe</span><Search className="absolute top-3.5 left-3.5 size-4 text-smoke" aria-hidden /><input type="search" className="field !pl-10" placeholder="Search by name, color or brand" maxLength={80} value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <Choices hideLegend legend="Category" options={WARDROBE} value={category} onChange={(v: string) => setCategory(v)} />
      </div>
      {error ? <Problem error={error} onRetry={() => mutate()} /> : !data ? <Loading label="Opening the wardrobe" /> : !data.length ? (
        q || category ? <Empty title="No matches">Nothing in your wardrobe fits that search.</Empty>
          : <Empty title="Your rail is empty" action={<Button onClick={() => setEditing("new")}>Add your first piece</Button>}>Start with what you wore this week. Five or six pieces are enough to start making outfits.</Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 lg:grid-cols-5">
          {data.map((i) => (
            <li key={i.id}>
              <button onClick={() => setOpenId(i.id)} className="group block w-full text-left">
                <span className="flex aspect-[4/5] items-center justify-center overflow-hidden bg-mist"><ItemImage item={i} className="h-full p-4 transition-transform duration-300 group-hover:scale-[1.03]" /></span>
                <span className="mt-3 block font-medium text-ink">{i.name}</span>
                <span className="block text-sm text-smoke">{[i.color_name, i.brand].filter(Boolean).join(", ") || WARDROBE[i.category as keyof typeof WARDROBE]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Modal title={editing === "new" ? "Add clothes" : "Edit item"} open={!!editing} onClose={() => setEditing(null)} wide>
        {editing && <ItemForm item={editing === "new" ? null : editing} onDone={async () => { await mutate(); setEditing(null); }} />}
      </Modal>
      <Modal title={open?.name ?? ""} open={!!open && !editing} onClose={() => setOpenId("")} wide>
        {open && <ItemDetail item={open} onEdit={() => setEditing(open)} onChange={() => mutate()} onGone={() => setOpenId("")} />}
      </Modal>
    </>
  );
}

function ItemImage({ item, className = "" }: { item: WardrobeItem; className?: string }) {
  if (!item.has_image) return <Garment type={item.garment_type} hex={item.color_hex ?? GREY} className={`mx-auto ${className}`} />;
  // eslint-disable-next-line @next/next/no-img-element -- private, cookie-protected image
  return <img src={`/api/wardrobe/${item.id}/image?v=${encodeURIComponent(item.updated_at)}`} alt={item.name} className={`w-full object-contain ${className}`} />;
}

function ItemDetail({ item, onEdit, onChange, onGone }: { item: WardrobeItem; onEdit: () => void; onChange: () => Promise<unknown>; onGone: () => void }) {
  const toast = useToast();
  const { data: site } = useSite();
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
        <p className="mt-4">{[item.color_name, item.pattern, item.brand].filter(Boolean).join(", ")}</p>
        {item.notes && <p className="mt-2 text-smoke">{item.notes}</p>}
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
                  <div><p className="font-medium text-ink">{p.name}{p.wardrobe_item_id && <span className="font-normal text-brass"> (yours)</span>}</p><p>{p.why}</p></div>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-smoke">Suggested by AI</p>
          </>
        ) : <p className="mt-2">{site?.features.ai ? "Get pairing ideas from your wardrobe and beyond." : "AI pairings aren't connected yet. You can still match clothes by color from the Outfits page."}</p>}
        {problem && <div className="mt-4"><Problem error={problem} /></div>}
        <div className="mt-5 flex flex-wrap gap-3">
          {site?.features.ai && !busy && <Button onClick={match}>{item.matches ? "Suggest again" : "Find matches"}</Button>}
          <ButtonLink href="/app/outfits" variant="outline">Build an outfit</ButtonLink>
          {item.has_image && <ButtonLink href={`/app/try-on?item=${item.id}`} variant="outline">Try it on</ButtonLink>}
        </div>
      </div>
      <Confirm title={`Delete ${item.name}?`} open={removing} onClose={() => setRemoving(false)} action="Delete item"
        onConfirm={async () => { try { await api(`/wardrobe/${item.id}`, "DELETE"); onGone(); await onChange(); toast("Item deleted"); } catch (e) { toast((e as ApiError).message, true); } }}>
        <p>The item and its photo are removed for good.</p>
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
  const set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }));
  const canRead = site?.features.ai && me && me.plan.limits.wardrobe_ai > 0;

  const acceptFile = async (raw: Blob) => {
    setBusy("photo");
    const small = await shrink(raw);
    setFile(small);
    setChanging(false);
    setBusy("");
  };
  const identify = async () => {
    setBusy("identify");
    setProblem(null);
    try {
      const body = new FormData();
      body.append("file", file!, "item.jpg");
      const t = await api<Tag>("/wardrobe/identify", "POST", body);
      if (t.is_clothing) {
        set({ name: t.name, category: t.category, garment_type: t.garment_type, color_name: t.color.name, color_hex: t.color.hex, pattern: t.pattern });
        toast("Filled in from the photo. Check it before saving.");
      } else toast("That doesn't look like clothing. Fill in the details yourself.", true);
      await reloadMe();
    } catch (e) { setProblem(e as ApiError); }
    setBusy("");
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("save");
    setProblem(null);
    try {
      const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null]));
      const saved = await api<WardrobeItem>(item ? `/wardrobe/${item.id}` : "/wardrobe", item ? "PUT" : "POST", body);
      if (file) {
        const image = new FormData();
        image.append("file", file, "item.jpg");
        try { await api(`/wardrobe/${saved.id}/image`, "PUT", image); } catch (err) { toast(`Item saved, but not its photo. ${(err as ApiError).message}`, true); return await onDone(); }
      }
      toast(item ? "Changes saved" : "Added to your wardrobe");
      await onDone();
    } catch (err) { setProblem(err as ApiError); setBusy(""); }
  };

  return (
    <form onSubmit={save} className="space-y-6">
      {changing ? <PhotoInput facing="environment" action="Use this photo" busy={busy === "photo"} onSubmit={acceptFile} /> : (
        <div className="flex flex-wrap items-center gap-4 bg-mist p-4">
          {file ? <Preview file={file} /> : item && <ItemImage item={item} className="h-24 !w-20" />}
          <Button variant="outline" onClick={() => setChanging(true)}>{file || item?.has_image ? "Change photo" : "Add a photo"}</Button>
          {file && canRead && <Button busy={busy === "identify"} onClick={identify}>Fill in details with AI</Button>}
        </div>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name"><input required maxLength={160} className="field" placeholder="Navy linen shirt" value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Brand, optional"><input maxLength={80} className="field" value={f.brand} onChange={(e) => set({ brand: e.target.value })} /></Field>
        <Field label="Category"><Select options={WARDROBE} value={f.category} onChange={(e) => set({ category: e.target.value, garment_type: Object.keys(GARMENTS[e.target.value])[0] })} /></Field>
        <Field label="Type"><Select options={GARMENTS[f.category][f.garment_type] ? GARMENTS[f.category] : { ...GARMENTS[f.category], [f.garment_type]: f.garment_type.replaceAll("_", " ") }} value={f.garment_type} onChange={(e) => set({ garment_type: e.target.value })} /></Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">Main color</legend>
        <div className="flex flex-wrap items-center gap-2">
          {FABRICS.map((c) => <button key={c.name} type="button" aria-label={c.name} title={c.name} aria-pressed={f.color_hex === c.hex} onClick={() => set({ color_hex: c.hex, color_name: c.name })} className="size-9 border border-ink/20 aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-ink" style={{ background: c.hex }} />)}
          <label className="flex items-center gap-2 text-sm">Exact color<input type="color" className="h-9 w-12" value={f.color_hex || GREY} onChange={(e) => set({ color_hex: e.target.value })} /></label>
        </div>
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Color name"><input maxLength={60} className="field" value={f.color_name} onChange={(e) => set({ color_name: e.target.value })} /></Field>
        <Field label="Pattern"><input maxLength={60} className="field" placeholder="Solid, checked, striped" value={f.pattern} onChange={(e) => set({ pattern: e.target.value })} /></Field>
        <div className="sm:col-span-2"><Field label="Notes"><input maxLength={500} className="field" placeholder="Slim fit, dry clean only" value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></Field></div>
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
