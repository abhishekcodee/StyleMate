"use client";
import { useState } from "react";
import { useToast } from "@/components/providers";
import { Button, ButtonLink, Choices, Confirm, Empty, Loading, PageHead, Problem, SwatchChip, SwatchRow } from "@/components/ui";
import { api, type ApiError, useApi } from "@/lib/api";
import { day } from "@/lib/options";
import type { Analysis, GuideSeason, Palette, Swatch, SwatchNote } from "@/lib/types";

const TABS = { report: "My report", guide: "Seasonal palettes", saved: "Saved palettes" };

export default function ColorsPage() {
  const [tab, setTab] = useState("report");
  const palettes = useApi<Palette[]>("/colors/palettes");
  const toast = useToast();
  const save = async (name: string, colors: Swatch[], source: string, analysis_id?: string) => {
    try {
      await api("/colors/palettes", "POST", { name, colors: colors.map(({ name, hex }) => ({ name, hex })), source, analysis_id });
      await palettes.mutate();
      toast("Palette saved");
    } catch (e) {
      toast((e as ApiError).message, true);
    }
  };
  return (
    <>
      <PageHead title="Your colors">What to wear near your face, and what to build the rest around.</PageHead>
      <div className="mb-10"><Choices hideLegend legend="View" options={TABS} value={tab} onChange={(v: string) => setTab(v || tab)} /></div>
      {tab === "report" && <Report save={save} />}
      {tab === "guide" && <Guide save={save} />}
      {tab === "saved" && <Saved palettes={palettes} />}
    </>
  );
}

type Save = (name: string, colors: Swatch[], source: string, analysisId?: string) => Promise<void>;

function Group({ title, colors, onSave }: { title: string; colors: SwatchNote[]; onSave?: () => void }) {
  if (!colors.length) return null;
  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-3xl">{title}</h2>{onSave && <Button variant="outline" onClick={onSave}>Save palette</Button>}</div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-6">
        {colors.map((c) => <li key={c.name + c.hex}><SwatchChip swatch={c} size="lg" /><p className="mt-3 font-medium text-ink">{c.name}</p><p className="text-sm">{c.why}</p></li>)}
      </ul>
    </section>
  );
}

function Report({ save }: { save: Save }) {
  const toast = useToast();
  const { data, error, mutate } = useApi<Analysis[]>("/analyses");
  const [id, setId] = useState("");
  const [removing, setRemoving] = useState(false);
  if (error) return <Problem error={error} onRetry={() => mutate()} />;
  if (!data) return <Loading label="Opening your report" />;
  const a = data.find((x) => x.id === id) ?? data[0];
  if (!a) return <Empty title="No report yet" action={<ButtonLink href="/app/photo">Add a photo</ButtonLink>}>Add one daylight photo and we&apos;ll suggest your undertone, best colors and combinations. Or browse the seasonal palettes first.</Empty>;
  const r = a.report;
  return (
    <div className="space-y-16">
      <section className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <p className="text-smoke">{day(a.created_at)}</p>
          <h2 className="mt-2 text-5xl first-letter:uppercase">{r.undertone} undertone, {r.season} palette</h2>
          <div className="mt-6 flex items-center gap-4"><SwatchChip swatch={{ name: r.visible_skin_color, hex: r.visible_skin_hex }} size="sm" /><p>Skin color as it appears in this photo: {r.visible_skin_color}</p></div>
          {data.length > 1 && (
            <label className="mt-6 block max-w-xs"><span className="mb-1 block text-sm">Earlier reports</span>
              <select className="field" value={a.id} onChange={(e) => setId(e.target.value)}>{data.map((x) => <option key={x.id} value={x.id}>{day(x.created_at)}, {x.season}</option>)}</select>
            </label>
          )}
        </div>
        <div className="space-y-4">
          <p className="text-lg">{r.undertone_reasoning}</p>
          <p>{r.harmony}</p>
          <p>{r.season_note}</p>
          <div className="border-l-2 border-champagne pl-4">
            <p><span className="font-medium text-ink">Confidence: {r.undertone_confidence}.</span> {r.image_quality.lighting_note}</p>
            {r.image_quality.issues.length > 0 && <p className="mt-2">Seen in the photo: {r.image_quality.issues.join("; ")}</p>}
            <p className="mt-2 text-sm text-smoke">An AI suggestion from one photo. Light and camera settings affect it.</p>
          </div>
        </div>
      </section>
      <Group title="Wear these near your face" colors={r.best_colors} onSave={() => save("My best colors", r.best_colors, "analysis", a.id)} />
      <Group title="Your neutrals" colors={r.neutrals} onSave={() => save("My neutrals", r.neutrals, "analysis", a.id)} />
      <Group title="Accents" colors={r.accents} onSave={() => save("My accents", r.accents, "analysis", a.id)} />
      <Group title="Possibly less flattering" colors={r.less_flattering} />
      {r.combinations.length > 0 && (
        <section>
          <h2 className="mb-5 text-3xl">Combinations to try</h2>
          <ul className="grid gap-x-10 gap-y-8 md:grid-cols-2">
            {r.combinations.map((c) => <li key={c.name} className="flex gap-5"><SwatchRow colors={c.colors} /><div><p className="font-medium text-ink">{c.name}</p><p>{c.how_to_wear}</p></div></li>)}
          </ul>
        </section>
      )}
      <section className="grid gap-10 md:grid-cols-2">
        {r.hairstyles.length > 0 && <div><h2 className="mb-4 text-3xl">Hairstyles</h2>{r.face_shape && <p className="mb-3 text-smoke">Visible face shape: {r.face_shape}</p>}<ul className="space-y-3">{r.hairstyles.map((h) => <li key={h.name}><span className="font-medium text-ink">{h.name}.</span> {h.why}</li>)}</ul></div>}
        {r.styling_tips.length > 0 && <div><h2 className="mb-4 text-3xl">Styling notes</h2><ul className="space-y-3">{r.styling_tips.map((t) => <li key={t}>{t}</li>)}</ul></div>}
      </section>
      <Button variant="quiet" onClick={() => setRemoving(true)}>Delete this report</Button>
      <Confirm title="Delete this report?" open={removing} onClose={() => setRemoving(false)} action="Delete report"
        onConfirm={async () => { try { await api(`/analyses/${a.id}`, "DELETE"); await mutate(); toast("Report deleted"); } catch (e) { toast((e as ApiError).message, true); } }}>
        <p>Outfit ideas will stop using it. Palettes you saved stay.</p>
      </Confirm>
    </div>
  );
}

function Guide({ save }: { save: Save }) {
  const { data, error } = useApi<GuideSeason[]>("/colors/guide");
  const [tone, setTone] = useState("");
  if (error) return <Problem error={error} />;
  if (!data) return <Loading label="Laying out the swatches" />;
  return (
    <div className="space-y-10">
      <div className="max-w-2xl space-y-5">
        <p>General color theory, the same for everyone. If you know your undertone, filter by it. Gold jewellery often suits warm tones and silver cool ones; both suit neutral.</p>
        <Choices legend="Undertone" options={{ warm: "Warm", cool: "Cool", neutral: "Neutral" }} value={tone} onChange={(v: string) => setTone(v)} />
      </div>
      {data.filter((s) => !tone || tone === "neutral" || s.undertone === tone).map((s) => (
        <section key={s.season} className="border-t border-ink pt-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div className="max-w-xl"><h2 className="text-4xl">{s.title}</h2><p className="mt-2">{s.summary}</p></div><Button variant="outline" onClick={() => save(`${s.title} palette`, s.best, "guide")}>Save palette</Button></div>
          <ul className="grid grid-cols-3 gap-4 sm:grid-cols-6">{s.best.map((c) => <li key={c.name}><SwatchChip swatch={c} size="lg" /><p className="mt-2 text-sm">{c.name}</p></li>)}</ul>
          <div className="mt-7 grid gap-6 sm:grid-cols-3">
            {([["Neutrals", s.neutrals], ["Accents", s.accents], ["Go carefully", s.careful]] as const).map(([t, c]) => <div key={t}><p className="mb-2 font-medium text-ink">{t}</p><SwatchRow colors={c} /><p className="mt-2 text-sm">{c.map((x) => x.name).join(", ")}</p></div>)}
          </div>
          <div className="mt-7"><p className="mb-3 font-medium text-ink">Wear together</p><ul className="flex flex-wrap gap-x-10 gap-y-5">{s.combinations.map((c) => <li key={c.name} className="flex items-center gap-3"><SwatchRow colors={c.colors} /><span className="text-sm">{c.name}</span></li>)}</ul></div>
        </section>
      ))}
    </div>
  );
}

function Saved({ palettes: { data, error, mutate } }: { palettes: ReturnType<typeof useApi<Palette[]>> }) {
  const toast = useToast();
  if (error) return <Problem error={error} onRetry={() => mutate()} />;
  if (!data) return <Loading />;
  if (!data.length) return <Empty title="No saved palettes">Save colors from your report or a seasonal palette and they&apos;ll be here when you shop.</Empty>;
  return (
    <ul className="grid gap-10 md:grid-cols-2">
      {data.map((p) => (
        <li key={p.id} className="border-t border-ink pt-4">
          <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-2xl">{p.name}</h2>
            <Button variant="quiet" onClick={async () => { try { await api(`/colors/palettes/${p.id}`, "DELETE"); await mutate(); toast("Palette removed"); } catch (e) { toast((e as ApiError).message, true); } }}>Remove</Button></div>
          <ul className="grid grid-cols-4 gap-3 sm:grid-cols-6">{p.colors.map((c, i) => <li key={i}><SwatchChip swatch={c} size="lg" /><p className="mt-2 text-sm">{c.name}</p></li>)}</ul>
        </li>
      ))}
    </ul>
  );
}
