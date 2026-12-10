"use client";
import { useState } from "react";
import { ItemPhoto, LookCard } from "@/components/look-card";
import { PhotoInput } from "@/components/photo-input";
import { Button, Choices, Empty, Loading, Problem, SwatchRow } from "@/components/ui";
import { ALL_ITEMS, api, type ApiError, shrink, useApi, useMe, useSite } from "@/lib/api";
import { when } from "@/lib/options";
import type { Recommendation, WardrobeItem } from "@/lib/types";
import { Missing } from "./outfits";
import { AiSwitch, useWardrobeAi } from "./shared";

export function PhotoMatch({ onAdd }: { onAdd: () => void }) {
  const { data: site } = useSite();
  const { mutate: reloadMe } = useMe();
  const { available } = useWardrobeAi();
  const { data, error, mutate } = useApi<Recommendation[]>("/wardrobe/outfits?kind=photo");
  const [choice, setUseAi] = useState<boolean | null>(null);
  const useAi = choice ?? available;
  const [occasion, setOccasion] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState<ApiError | null>(null);
  const [key, setKey] = useState(0);

  const submit = async (raw: Blob) => {
    setBusy(true);
    setProblem(null);
    try {
      const file = await shrink(raw);
      const body = new FormData();
      body.append("file", file, "reference.jpg");
      body.append("use_ai", String(useAi && available));
      if (occasion) body.append("occasion", occasion);
      await api<Recommendation>("/wardrobe/match-photo", "POST", body);
      setPreview((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(file); });
      await Promise.all([mutate(), reloadMe()]);
      setKey((k) => k + 1);
      document.getElementById("matches")?.scrollIntoView({ behavior: "smooth" });
    } catch (e) { setProblem(e as ApiError); }
    setBusy(false);
  };

  return (
    <div className="space-y-10">
      <section className="grid gap-8 bg-champagne/45 p-6 md:p-8 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-5">
          <h2 className="text-3xl">Upload a photo &amp; find my best outfit</h2>
          <p>Upload or take a photo of a shirt, pants, shoes, a full outfit, or any fashion inspiration. We compare its colors and style with your wardrobe and show which of your own clothes match it, using their real photos.</p>
          {site && <Choices legend="Occasion, optional" options={site.categories.occasion.map((c) => c.label)} value={occasion} onChange={(v: string) => setOccasion(v)} />}
          <AiSwitch value={useAi} onChange={setUseAi} />
          <p className="text-sm text-smoke">The reference photo is not stored. Only what was read from it is kept with the results.</p>
        </div>
        <div>
          <PhotoInput key={key} facing="environment" action="Find my best outfit" busy={busy} onSubmit={submit} />
          {problem && <div className="mt-4"><Problem error={problem} />{problem.code === "wardrobe_too_small" && <Button className="mt-4" onClick={onAdd}>Add clothes</Button>}</div>}
        </div>
      </section>
      {busy && <Loading steps={useAi ? ["Reading the photo", "Comparing it with your wardrobe", "Choosing pants, shoes and accessories", "Putting the outfits together"] : ["Reading the photo's colors", "Comparing them with your clothes"]} />}

      <div id="matches" className="scroll-mt-24 space-y-16">
        {error ? <Problem error={error} onRetry={() => mutate()} /> : !data ? <Loading /> : !data.length ? (
          !busy && <Empty title="No photo matches yet">Choose a photo above. Results use only clothes you have uploaded to your wardrobe.</Empty>
        ) : data.map((r, n) => <Result key={r.id} rec={r} preview={n === 0 ? preview : null} onChange={() => mutate()} />)}
      </div>
    </div>
  );
}

function Result({ rec, preview, onChange }: { rec: Recommendation; preview: string | null; onChange: () => Promise<unknown> }) {
  const { data: items } = useApi<WardrobeItem[]>(ALL_ITEMS);
  const ref = rec.request.reference;
  const byId = new Map(items?.map((i) => [i.id, i]));
  const groups = (rec.request.groups ?? []).map((g) => ({ ...g, items: g.items.filter((x) => byId.has(x.wardrobe_item_id)) })).filter((g) => g.items.length);
  return (
    <section className="space-y-8">
      <div className="grid items-start gap-6 md:grid-cols-[12rem_1fr]">
        {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the photo just sent */}
        {preview ? <img src={preview} alt="Your reference photo" className="max-h-64 w-full bg-mist object-contain" /> : <div className="flex h-40 items-center justify-center bg-mist p-4 text-center text-sm text-smoke">Reference photo, not stored</div>}
        <div>
          <h3 className="text-3xl">{rec.occasion}</h3>
          <p className="text-smoke">{when(rec.created_at)} · {rec.request.engine === "ai" ? "Read by AI" : "Matched by color, not AI"}</p>
          {ref && <p className="mt-3 text-lg">{ref.summary}</p>}
          {ref?.colors?.length ? <div className="mt-3 flex items-center gap-3"><SwatchRow colors={ref.colors} /><span className="text-sm text-smoke">Colors in the photo</span></div> : null}
          {ref?.pieces?.length ? <p className="mt-2 text-sm">Seen: {ref.pieces.map((p) => `${p.color.name} ${p.garment_type.replaceAll("_", " ")}`).join(", ")}</p> : null}
        </div>
      </div>
      {groups.length > 0 && (
        <div className="grid gap-8 lg:grid-cols-2">
          {groups.map((g) => (
            <div key={g.key}>
              <h4 className="mb-3 text-xl">{g.label}</h4>
              <ul className="space-y-3">
                {g.items.map((x) => {
                  const it = byId.get(x.wardrobe_item_id)!;
                  return (
                    <li key={x.wardrobe_item_id} className="grid grid-cols-[4.5rem_1fr] gap-4 bg-white p-3">
                      <div className="flex h-24 items-center justify-center bg-mist p-1.5"><ItemPhoto id={it.id} type={it.garment_type} hex={it.color_hex ?? "#b8b4ab"} name={it.name} /></div>
                      <div><p className="font-medium text-ink">{it.name}{typeof x.score === "number" && <span className="font-normal text-smoke"> · {x.score}</span>}</p><p className="text-sm">{x.why}</p></div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
      {rec.outfits.length > 0 && (
        <div>
          <h4 className="mb-4 text-2xl">Closest complete outfits from your wardrobe</h4>
          <div className="grid gap-6 xl:grid-cols-2">{rec.outfits.map((o) => <LookCard key={o.id} outfit={o} source={rec.source} onChange={onChange} compact />)}</div>
        </div>
      )}
      <Missing items={rec.request.missing} title="To match this photo more closely" />
    </section>
  );
}
