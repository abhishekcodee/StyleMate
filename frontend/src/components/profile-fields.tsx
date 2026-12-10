"use client";
import { useSite } from "@/lib/api";
import { AGE, BUDGET, CLOTHING, FABRICS } from "@/lib/options";
import type { Profile } from "@/lib/types";
import { Choices, Field, Select, SwatchChip } from "./ui";

type Props = { value: Profile; onChange: (patch: Partial<Profile>) => void };
const num = (v: string) => (v === "" ? null : Number(v));
const MEASURES = ["chest", "waist", "hips", "inseam", "shoulder"] as const;

export function AboutFields({ value, onChange }: Props) {
  return (
    <div className="space-y-7">
      <Choices legend="What do you shop for?" options={CLOTHING} value={value.clothing_category ?? ""} onChange={(v: string) => onChange({ clothing_category: v || null })} />
      <Choices legend="Age range" options={AGE} value={value.age_range ?? ""} onChange={(v: string) => onChange({ age_range: v || null })} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Country"><input className="field" maxLength={80} autoComplete="country-name" value={value.country ?? ""} onChange={(e) => onChange({ country: e.target.value || null })} /></Field>
        <Field label="City" hint="Helps us suggest fabrics for your climate"><input className="field" maxLength={80} autoComplete="address-level2" value={value.city ?? ""} onChange={(e) => onChange({ city: e.target.value || null })} /></Field>
      </div>
    </div>
  );
}

export function FitFields({ value, onChange }: Props) {
  return (
    <div className="space-y-6">
      <div className="max-w-48"><Field label="Height in cm"><input type="number" min={90} max={250} className="field" value={value.height_cm ?? ""} onChange={(e) => onChange({ height_cm: num(e.target.value) })} /></Field></div>
      <fieldset>
        <legend className="text-sm font-medium text-ink">Measurements in cm</legend>
        <p className="mt-1 mb-4 text-sm text-smoke">Entirely optional. We never estimate these from your photo.</p>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {MEASURES.map((m) => (
            <Field key={m} label={m[0].toUpperCase() + m.slice(1)}>
              <input type="number" min={20} max={250} step="0.5" className="field" value={value.measurements[m] ?? ""}
                onChange={(e) => {
                  const next = { ...value.measurements };
                  if (e.target.value === "") delete next[m];
                  else next[m] = Number(e.target.value);
                  onChange({ measurements: next });
                }} />
            </Field>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

export function TasteFields({ value, onChange }: Props) {
  const { data: site } = useSite();
  const labels = (kind: "style" | "occasion", chosen: string[]) => [...new Set([...(site?.categories[kind] ?? []).map((c) => c.label), ...chosen])];
  const toggle = (name: string) =>
    onChange({ favorite_colors: value.favorite_colors.includes(name) ? value.favorite_colors.filter((c) => c !== name) : [...value.favorite_colors, name] });
  return (
    <div className="space-y-8">
      <Choices legend="Styles you like" options={labels("style", value.styles)} value={value.styles} onChange={(v: string[]) => onChange({ styles: v })} />
      <fieldset>
        <legend className="mb-3 text-sm font-medium text-ink">Favorite colors{value.favorite_colors.length > 0 && <span className="font-normal text-smoke">: {value.favorite_colors.join(", ")}</span>}</legend>
        <div className="flex flex-wrap gap-2">
          {FABRICS.map((c) => <SwatchChip key={c.name} swatch={c} size="sm" selected={value.favorite_colors.includes(c.name)} onClick={() => toggle(c.name)} />)}
        </div>
      </fieldset>
      <Choices legend="Occasions you dress for" options={labels("occasion", value.occasions)} value={value.occasions} onChange={(v: string[]) => onChange({ occasions: v })} />
    </div>
  );
}

export function PracticalFields({ value, onChange }: Props) {
  return (
    <div className="space-y-6">
      <div className="max-w-72"><Field label="Usual budget for one piece"><Select options={BUDGET} empty="No preference" value={value.budget_range ?? ""} onChange={(e) => onChange({ budget_range: e.target.value || null })} /></Field></div>
      <Field label="Anything else your stylist should know?" hint="Fits you like, things you never wear, modesty or fabric preferences">
        <textarea rows={4} maxLength={600} className="field" value={value.fashion_notes ?? ""} onChange={(e) => onChange({ fashion_notes: e.target.value || null })} />
      </Field>
    </div>
  );
}
