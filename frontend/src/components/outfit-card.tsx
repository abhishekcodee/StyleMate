"use client";
import { Bookmark, ImagePlus } from "lucide-react";
import { useState } from "react";
import { mutate as mutateAll } from "swr";
import { ALL_ITEMS, api, type ApiError, useApi, useMe, useSite } from "@/lib/api";
import type { Outfit, Recommendation, WardrobeItem } from "@/lib/types";
import { Garment } from "./garment";
import { useToast } from "./providers";
import { Button, Needle, SwatchRow } from "./ui";

export const SOURCE: Record<Recommendation["source"], string> = {
  ai: "Suggested by AI", chat: "Suggested by AI in chat", wardrobe_ai: "Chosen by AI from your wardrobe",
  wardrobe_rules: "Matched by color rules, not AI",
  closet_ai: "Chosen by AI only from your wardrobe", closet_rules: "Combined from your wardrobe by color and style rules, not AI",
  photo_ai: "Matched to your photo by AI, from your wardrobe", photo_rules: "Matched to your photo's colors by rules, not AI",
};

export function OutfitCard({ outfit: initial, source, onSaved }: { outfit: Outfit; source: Recommendation["source"]; onSaved?: () => void }) {
  const toast = useToast();
  const { data: me } = useMe();
  const { data: site } = useSite();
  const [saved, setSaved] = useState(initial.saved);
  const [busy, setBusy] = useState("");
  const [visual, setVisual] = useState(initial.visual_status);
  useApi<Outfit>(visual === "processing" ? `/outfits/${initial.id}` : null, {
    refreshInterval: 4000,
    onSuccess: (o) => setVisual(o.visual_status),
  });
  const d = initial.details;

  const act = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    try { await fn(); } catch (e) { toast((e as ApiError).message, true); }
    setBusy("");
  };
  const save = () => act("save", async () => {
    await api(`/outfits/${initial.id}/save`, saved ? "DELETE" : "PUT", saved ? undefined : {});
    setSaved(!saved);
    toast(saved ? "Removed from saved looks" : "Saved to your looks");
    await mutateAll("/outfits/saved");
    onSaved?.();
  });
  const picture = () => act("visual", async () => {
    await api(`/outfits/${initial.id}/visual`, "POST");
    setVisual("processing");
  });

  return (
    <article className="bg-white">
      <div className="grid lg:grid-cols-[1.35fr_1fr]">
        <div className="bg-mist p-5 md:p-8">
          {visual === "completed" ? (
            // eslint-disable-next-line @next/next/no-img-element -- private, cookie-protected image
            <img src={`/api/outfits/${initial.id}/visual`} alt={`AI illustration of ${initial.title}`} className="mb-6 max-h-[34rem] w-full object-contain" />
          ) : visual === "processing" ? (
            <div role="status" className="mb-6 flex items-center gap-3 text-smoke"><Needle className="size-6 text-brass" />Making the picture. You can leave this page.</div>
          ) : null}
          <ul className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4">
            {d.pieces.map((p, i) => (
              <li key={i} title={p.detail}>
                {p.wardrobe_item_id ? <OwnedImage id={p.wardrobe_item_id} type={p.garment_type} hex={p.color.hex} /> : <Garment type={p.garment_type} hex={p.color.hex} className="mx-auto h-24 md:h-32" />}
                <p className="mt-2 text-center text-sm text-ink">{p.name}</p>
                {p.wardrobe_item_id && <p className="text-center text-sm text-brass">You own this</p>}
                {p.removed && <p className="text-center text-sm text-smoke">No longer in your wardrobe</p>}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-4 p-5 md:p-8">
          <div>
            <h3 className="text-3xl">{initial.title}</h3>
            <p className="mt-1 text-smoke">{initial.style_category}</p>
          </div>
          {d.recommended_colors.length > 0 && <SwatchRow colors={d.recommended_colors} />}
          <p>{d.why_it_works}</p>
          {d.occasion_fit && <p><span className="font-medium text-ink">For the occasion: </span>{d.occasion_fit}</p>}
          {d.fragrance && <p><span className="font-medium text-ink">Perfume: </span>{d.fragrance}</p>}
          {d.budget_note && <p><span className="font-medium text-ink">Budget: </span>{d.budget_note}</p>}
          {d.alternatives.length > 0 && (
            <details><summary className="font-medium text-ink">Alternatives</summary><ul className="mt-2 list-disc space-y-1 pl-5">{d.alternatives.map((a) => <li key={a}>{a}</li>)}</ul></details>
          )}
          {d.pieces.some((p) => p.detail) && <details><summary className="font-medium text-ink">Details for each piece</summary><ul className="mt-2 space-y-2">{d.pieces.filter((p) => p.detail).map((p, i) => <li key={i}><span className="text-ink">{p.name}:</span> {p.detail}</li>)}</ul></details>}
          <div className="mt-auto flex flex-wrap gap-2 pt-3">
            <Button variant={saved ? "solid" : "outline"} busy={busy === "save"} onClick={save}><Bookmark className={`size-4 ${saved ? "fill-current" : ""}`} aria-hidden />{saved ? "Saved" : "Save look"}</Button>
            {site?.features.tryon && me && me.plan.limits.visual > 0 && visual !== "completed" && visual !== "processing" && (
              <Button variant="outline" busy={busy === "visual"} onClick={picture}><ImagePlus className="size-4" aria-hidden />{visual === "failed" ? "Try the picture again" : "Make a picture"}</Button>
            )}
          </div>
          <p className="text-sm text-smoke">{SOURCE[source]}{visual === "completed" && ". The picture is an AI illustration, not a real product."}</p>
        </div>
      </div>
    </article>
  );
}

/** The member's own photo of the piece, or the drawing when there is no photo. */
export function OwnedImage({ id, type, hex, className = "h-24 md:h-32" }: { id: string; type: string; hex: string; className?: string }) {
  const { data } = useApi<WardrobeItem[]>(ALL_ITEMS);
  if (!data?.find((i) => i.id === id)?.has_image) return <Garment type={type} hex={hex} className={`mx-auto ${className}`} />;
  // eslint-disable-next-line @next/next/no-img-element -- private, cookie-protected image
  return <img src={`/api/wardrobe/${id}/image`} alt="" className={`mx-auto w-full object-contain ${className}`} />;
}
