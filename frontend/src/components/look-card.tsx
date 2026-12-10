"use client";
import { Bookmark, Info, Shuffle } from "lucide-react";
import { useState } from "react";
import { mutate as mutateAll } from "swr";
import { ALL_ITEMS, api, type ApiError, useApi } from "@/lib/api";
import { KIND_LABEL } from "@/lib/options";
import type { Outfit, Piece, Source, WardrobeItem } from "@/lib/types";
import { Garment } from "./garment";
import { SOURCE } from "./outfit-card";
import { useToast } from "./providers";
import { Button, Modal, SwatchRow } from "./ui";

/** The member's own photo of an item, or the item's drawing in its color when there is no photo. */
export function ItemPhoto({ id, type, hex, name, className = "h-full" }: { id: string | null; type: string; hex: string; name: string; className?: string }) {
  const { data } = useApi<WardrobeItem[]>(ALL_ITEMS);
  const item = id ? data?.find((i) => i.id === id) : undefined;
  if (!item?.has_image) return <Garment type={type} hex={hex} className={`mx-auto ${className}`} />;
  // eslint-disable-next-line @next/next/no-img-element -- private, cookie-protected image
  return <img src={`/api/wardrobe/${item.id}/image?v=${encodeURIComponent(item.updated_at)}`} alt={name} className={`mx-auto w-full object-contain ${className}`} />;
}

const label = (p: Piece) => KIND_LABEL[p.kind ?? p.slot] ?? "Piece";

export function ScoreBadge({ total }: { total: number }) {
  const tone = total >= 80 ? "bg-ink text-white" : total >= 65 ? "bg-champagne text-ink" : "bg-mist text-ink";
  return <span className={`inline-flex items-baseline gap-1 px-3 py-1.5 ${tone}`}><span className="font-display text-2xl">{total}</span><span className="text-sm">/100 match</span></span>;
}

/** A complete outfit laid out with the real photos of the clothes the member owns. */
export function LookCard({ outfit: initial, source, onChange, compact }: {
  outfit: Outfit; source: Source; onChange?: () => Promise<unknown> | void; compact?: boolean;
}) {
  const toast = useToast();
  const [saved, setSaved] = useState(initial.saved);
  const [busy, setBusy] = useState("");
  const [open, setOpen] = useState(false);
  const d = initial.details;
  const pieces = d.pieces;
  const varied = source.startsWith("closet") || source.startsWith("photo");

  const save = async () => {
    setBusy("save");
    try {
      await api(`/outfits/${initial.id}/save`, saved ? "DELETE" : "PUT", saved ? undefined : {});
      setSaved(!saved);
      toast(saved ? "Removed from saved outfits" : "Outfit saved");
      await mutateAll("/outfits/saved");
      await onChange?.();
    } catch (e) { toast((e as ApiError).message, true); }
    setBusy("");
  };
  const another = async () => {
    setBusy("another");
    try {
      const next = await api<Outfit>(`/wardrobe/outfits/${initial.id}/another`, "POST", { use_ai: source.endsWith("_ai") });
      toast(next.details.repeat ? "You've seen every new combination; here is the next best one again." : "Added another combination below");
      await onChange?.();
    } catch (e) { toast((e as ApiError).message, true); }
    setBusy("");
  };

  return (
    <article className="flex flex-col bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-0 md:p-6 md:pb-0">
        <div>
          <h3 className="text-2xl md:text-3xl">{initial.title}</h3>
          <p className="mt-1 text-smoke">{[initial.style_category, d.occasion || d.occasion_fit].filter(Boolean).join(" · ")}</p>
        </div>
        {d.score && <ScoreBadge total={d.score.total} />}
      </div>

      <ul aria-label="Pieces in this outfit" className={`grid gap-3 p-5 md:p-6 ${compact ? "grid-cols-3 sm:grid-cols-5" : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6"}`}>
        {pieces.map((p, i) => (
          <li key={i} className={p.removed ? "opacity-50" : ""}>
            <div className="flex aspect-[4/5] items-center justify-center bg-mist p-2">
              <ItemPhoto id={p.wardrobe_item_id} type={p.garment_type} hex={p.color.hex} name={p.name} />
            </div>
            <p className="mt-1.5 text-xs tracking-wide text-smoke uppercase">{label(p)}</p>
            <p className="text-sm leading-snug text-ink">{p.name}</p>
            {p.removed && <p className="text-xs text-danger">No longer in your wardrobe</p>}
          </li>
        ))}
      </ul>

      <div className="flex flex-1 flex-col gap-3 px-5 pb-5 md:px-6 md:pb-6">
        {d.recommended_colors.length > 0 && (
          <div className="flex flex-wrap items-center gap-3"><SwatchRow colors={d.recommended_colors} /><span className="text-sm text-smoke">{d.recommended_colors.map((c) => c.name).filter(Boolean).join(", ")}</span></div>
        )}
        <p>{d.why_it_works}</p>
        {d.missing && d.missing.length > 0 && (
          <p className="text-sm"><span className="font-medium text-ink">Not in your wardrobe, would finish it: </span>{d.missing.map((m) => m.name).join(", ")}</p>
        )}
        <div className="mt-auto flex flex-wrap gap-2 pt-2">
          <Button variant={saved ? "solid" : "outline"} busy={busy === "save"} onClick={save}><Bookmark className={`size-4 ${saved ? "fill-current" : ""}`} aria-hidden />{saved ? "Remove from saved" : "Save outfit"}</Button>
          {varied && <Button variant="outline" busy={busy === "another"} disabled={!!busy} onClick={another}><Shuffle className="size-4" aria-hidden />Try another combination</Button>}
          <Button variant="quiet" onClick={() => setOpen(true)}><Info className="size-4" aria-hidden />View outfit details</Button>
        </div>
        <p className="text-sm text-smoke">{SOURCE[source]}</p>
      </div>

      <Modal title={initial.title} open={open} onClose={() => setOpen(false)} wide>
        <LookDetails outfit={initial} />
      </Modal>
    </article>
  );
}

function LookDetails({ outfit }: { outfit: Outfit }) {
  const d = outfit.details;
  const rows: [string, string | undefined][] = [
    ["Why these clothes match", d.why_it_works], ["Why the colors work", d.color_story],
    ["What makes it stylish", d.why_stylish], ["Where to wear it", d.occasion || d.occasion_fit],
  ];
  return (
    <div className="space-y-7">
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {d.pieces.map((p, i) => (
          <li key={i}>
            <div className="flex aspect-[4/5] items-center justify-center bg-mist p-2"><ItemPhoto id={p.wardrobe_item_id} type={p.garment_type} hex={p.color.hex} name={p.name} /></div>
            <p className="mt-1 text-sm text-ink">{p.name}</p>
            <p className="text-xs text-smoke">{[label(p), p.color.name, p.detail].filter(Boolean).join(", ")}</p>
          </li>
        ))}
      </ul>
      <dl className="grid gap-5 sm:grid-cols-2">
        {rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="font-medium text-ink">{k}</dt><dd className="mt-1">{v}</dd></div>)}
        <div><dt className="font-medium text-ink">Style category</dt><dd className="mt-1">{outfit.style_category}</dd></div>
        {d.recommended_colors.length > 0 && <div><dt className="font-medium text-ink">Color combination</dt><dd className="mt-2"><SwatchRow colors={d.recommended_colors} /></dd></div>}
      </dl>
      {d.alternatives.length > 0 && <section><h3 className="text-xl">Alternative combinations</h3><ul className="mt-2 list-disc space-y-1 pl-5">{d.alternatives.map((a) => <li key={a}>{a}</li>)}</ul></section>}
      {d.missing && d.missing.length > 0 && (
        <section><h3 className="text-xl">Not in your wardrobe</h3><p className="text-sm text-smoke">Suggestions to buy. They are not part of this outfit.</p>
          <ul className="mt-2 space-y-1">{d.missing.map((m) => <li key={m.name}><span className="text-ink">{m.name}:</span> {m.why}</li>)}</ul></section>
      )}
      {d.score && (
        <section>
          <div className="flex flex-wrap items-center gap-3"><h3 className="text-xl">Match score</h3><ScoreBadge total={d.score.total} /></div>
          <p className="mt-2 text-sm text-smoke">{d.score.method}</p>
          <ul className="mt-4 space-y-3">
            {d.score.parts.map((p) => (
              <li key={p.label}>
                <div className="flex justify-between gap-4 text-sm"><span className="font-medium text-ink">{p.label}</span><span>{p.points} of {p.max}</span></div>
                <div className="mt-1 h-1.5 bg-ink/10"><div className="h-full bg-brass" style={{ width: `${(p.points / p.max) * 100}%` }} /></div>
                <p className="mt-1 text-sm">{p.why}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
