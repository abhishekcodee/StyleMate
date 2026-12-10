"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { PhotoInput } from "@/components/photo-input";
import { useToast } from "@/components/providers";
import { Button, ButtonLink, Check, Choices, Confirm, Field, Loading, Needle, PageHead, Problem } from "@/components/ui";
import { api, type ApiError, shrink, useApi, useMe } from "@/lib/api";
import { when } from "@/lib/options";
import type { Photo, TryOn, WardrobeItem } from "@/lib/types";

const CATEGORY = { shirt: "Shirt", tshirt: "T-shirt", jacket: "Jacket", jeans: "Jeans", trousers: "Trousers", dress: "Dress", traditional: "Traditional wear" };
const SOURCE = { upload: "A picture of it", wardrobe: "From my wardrobe", describe: "Describe it" };

function TryOnPage() {
  const toast = useToast();
  const preset = useSearchParams().get("item") ?? "";
  const { data: me, mutate: reloadMe } = useMe();
  const { data: status } = useApi<{ configured: boolean; provider: string; model: string }>("/tryons/status");
  const { data: photos } = useApi<Photo[]>("/photos");
  const { data: clothes } = useApi<WardrobeItem[]>("/wardrobe?q=&category=");
  const { data: results, error, mutate } = useApi<TryOn[]>("/tryons");
  const [photoId, setPhotoId] = useState("");
  const [category, setCategory] = useState("");
  const [source, setSource] = useState(preset ? "wardrobe" : "upload");
  const [item, setItem] = useState(preset);
  const [garment, setGarment] = useState<Blob | null>(null);
  const [description, setDescription] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ApiError | null>(null);
  const [removing, setRemoving] = useState("");
  if (!me || !status || !photos) return <Loading label="Opening the fitting room" />;

  const photo = photos.find((p) => p.id === photoId) ?? photos[0];
  const owned = clothes?.filter((c) => c.has_image) ?? [];
  const ready = photo && category && consent && (source === "upload" ? garment : source === "wardrobe" ? item : description.trim().length > 4);
  const submit = async () => {
    setBusy(true);
    setProblem(null);
    const body = new FormData();
    body.append("photo_id", photo.id);
    body.append("category", category);
    body.append("consent", "true");
    if (source === "upload") body.append("garment", garment!, "garment.jpg");
    if (source === "wardrobe") body.append("wardrobe_item_id", item);
    if (source === "describe") body.append("description", description.trim());
    try {
      await api("/tryons", "POST", body);
      await Promise.all([mutate(), reloadMe()]);
      toast("In the fitting room. This usually takes under a minute.");
      document.getElementById("results")?.scrollIntoView({ behavior: "smooth" });
    } catch (e) { setProblem(e as ApiError); }
    setBusy(false);
  };

  return (
    <>
      <PageHead title="Virtual try-on">A realistic preview of color and style. It can&apos;t tell you whether a size will fit.</PageHead>
      {!status.configured ? <NotConfigured provider={status.provider} model={status.model} admin={me.is_admin} /> : me.usage.tryon.limit === 0 ? (
        <div className="flex flex-col items-start gap-4 bg-champagne/45 p-7 md:p-10"><h2 className="text-3xl">Try-on isn&apos;t part of the {me.plan.name} plan</h2><p>Upgrade to see clothes on your own photo.</p><ButtonLink href="/app/plan">Compare plans</ButtonLink></div>
      ) : (
        <div className="grid gap-12 lg:grid-cols-2">
          <section>
            <h2 className="mb-4 text-3xl">You</h2>
            {photo ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
                <img src={`/api/photos/${photo.id}/image`} alt="Photo to dress" className="max-h-[32rem] w-full bg-mist object-contain" />
                <div className="mt-3 flex flex-wrap gap-2">
                  {photos.map((p) => <button key={p.id} onClick={() => setPhotoId(p.id)} aria-pressed={p.id === photo.id} aria-label={`Photo from ${when(p.created_at)}`} className={`border-2 ${p.id === photo.id ? "border-ink" : "border-transparent"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/photos/${p.id}/image`} alt="" className="h-16 w-14 object-cover" /></button>)}
                  <ButtonLink href="/app/photo" variant="quiet">Add another photo</ButtonLink>
                </div>
                <p className="mt-3 text-sm text-smoke">Best with one person, facing forward, with the area you&apos;re dressing fully visible.</p>
              </>
            ) : <div className="bg-mist p-8"><p className="mb-4">Add a photo of yourself first.</p><ButtonLink href="/app/photo">Add a photo</ButtonLink></div>}
          </section>
          <section className="space-y-7">
            <h2 className="text-3xl">The clothes</h2>
            <Choices legend="What is it?" options={CATEGORY} value={category} onChange={(v: string) => setCategory(v)} />
            <Choices legend="How will you show it?" options={SOURCE} value={source} onChange={(v: string) => setSource(v || source)} />
            {source === "upload" && <div>{garment && <p className="mb-3 text-ink">Picture ready. Choose another to replace it.</p>}<PhotoInput facing="environment" action="Use this picture" busy={false} onSubmit={async (b) => { setGarment(await shrink(b)); toast("Garment picture ready"); }} /></div>}
            {source === "wardrobe" && (owned.length ? (
              <ul className="grid max-h-80 grid-cols-3 gap-3 overflow-y-auto p-1 sm:grid-cols-4">
                {owned.map((c) => <li key={c.id}><button onClick={() => setItem(c.id)} aria-pressed={item === c.id} className="w-full border-2 border-transparent text-left text-sm aria-pressed:border-ink">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/wardrobe/${c.id}/image`} alt="" className="aspect-square w-full bg-mist object-contain" /><span className="block p-1">{c.name}</span></button></li>)}
              </ul>
            ) : <p>None of your wardrobe items have photos yet. <Link href="/app/wardrobe" className="underline">Add some</Link></p>)}
            {source === "describe" && <Field label="Describe the garment" hint="We first create a picture of it with AI, then dress you in that."><textarea rows={3} maxLength={400} className="field" placeholder="Emerald silk kurta with a band collar and thin gold piping" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>}
            <Check checked={consent} onChange={(e) => setConsent(e.target.checked)}>I agree to my photo and this garment being sent to fal.ai to create the preview. <Link href="/privacy" className="underline">How we handle photos</Link></Check>
            <Button disabled={!ready} busy={busy} onClick={submit}>Try it on</Button>
            <p className="text-sm text-smoke">{me.usage.tryon.used} of {me.usage.tryon.limit} try-ons used this month</p>
            {problem && <Problem error={problem} />}
          </section>
        </div>
      )}
      <section id="results" className="mt-16 scroll-mt-24">
        {error ? <Problem error={error} onRetry={() => mutate()} /> : !!results?.length && (
          <><h2 className="mb-6 text-3xl">Your try-ons</h2><ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">{results.map((t) => <Result key={t.id} tryon={t} onDone={() => { mutate(); reloadMe(); }} onDelete={() => setRemoving(t.id)} />)}</ul></>
        )}
      </section>
      <Confirm title="Delete this try-on?" open={!!removing} onClose={() => setRemoving("")} action="Delete try-on"
        onConfirm={async () => { try { await api(`/tryons/${removing}`, "DELETE"); await mutate(); toast("Try-on deleted"); } catch (e) { toast((e as ApiError).message, true); } }}>
        <p>The preview is removed from our storage for good.</p>
      </Confirm>
    </>
  );
}

function Result({ tryon, onDone, onDelete }: { tryon: TryOn; onDone: () => void; onDelete: () => void }) {
  const toast = useToast();
  const running = tryon.status === "garment" || tryon.status === "tryon";
  const { data } = useApi<TryOn>(running ? `/tryons/${tryon.id}` : null, { refreshInterval: 4000, onSuccess: (t) => { if (t.status === "completed" || t.status === "failed") onDone(); } });
  const t = data ?? tryon;
  const src = `/api/tryons/${t.id}/image`;
  const share = async () => {
    try {
      const blob = await (await fetch(src)).blob();
      await navigator.share({ files: [new File([blob], "stylemate-try-on.jpg", { type: blob.type })] });
    } catch (e) { if ((e as Error).name !== "AbortError") toast("Sharing isn't available here. Download it instead.", true); }
  };
  return (
    <li>
      <div className="flex aspect-[3/4] items-center justify-center bg-mist">
        {/* eslint-disable-next-line @next/next/no-img-element -- private image */}
        {t.status === "completed" ? <img src={src} alt={`AI preview of you wearing: ${t.description ?? CATEGORY[t.garment_category as keyof typeof CATEGORY]}`} className="size-full object-contain" />
          : t.status === "failed" ? <p className="p-6 text-center">{t.error ?? "This try-on didn't work. It hasn't been counted."}</p>
          : <div role="status" className="flex flex-col items-center gap-3 p-6 text-center text-smoke"><Needle className="size-9 text-brass" />{t.status === "garment" ? "Making the garment" : "Fitting it to your photo"}</div>}
      </div>
      <p className="mt-3 font-medium text-ink">{CATEGORY[t.garment_category as keyof typeof CATEGORY]}</p>
      <p className="text-sm text-smoke">{when(t.created_at)}{t.status === "completed" && ". AI-generated preview"}</p>
      <div className="flex flex-wrap gap-4">
        {t.status === "completed" && <><a href={src} download="stylemate-try-on.jpg" className="py-2 font-medium text-ink underline underline-offset-4">Download</a><button onClick={share} className="py-2 font-medium text-ink underline underline-offset-4">Share</button></>}
        {!running && <button onClick={onDelete} className="py-2 text-smoke underline underline-offset-4">Delete</button>}
      </div>
    </li>
  );
}

function NotConfigured({ provider, model, admin }: { provider: string; model: string; admin: boolean }) {
  return (
    <div className="grid gap-8 bg-champagne/45 p-7 md:grid-cols-2 md:p-12">
      <div><h2 className="text-4xl">The fitting room isn&apos;t connected yet</h2><p className="mt-4 text-lg">We only show previews made by a real try-on model. Pasting a shirt over your photo would mislead you, so this page stays closed until the service is set up.</p><div className="mt-6 flex flex-wrap gap-3"><ButtonLink href="/app/outfits">Find an outfit</ButtonLink><ButtonLink href="/app/photo" variant="outline">Get your photo ready</ButtonLink></div></div>
      <div className="bg-paper p-6">
        <h3 className="text-2xl">Integration status</h3>
        <dl className="mt-4 grid grid-cols-[7rem_1fr] gap-y-2"><dt className="text-smoke">Service</dt><dd>{provider}</dd><dt className="text-smoke">Model</dt><dd className="break-all">{model}</dd><dt className="text-smoke">Built in</dt><dd>Yes</dd><dt className="text-smoke">Credentials</dt><dd className="text-danger">Missing</dd></dl>
        {admin && <ol className="mt-5 list-decimal space-y-1 border-t border-line pt-5 pl-5"><li>Create an API key in your fal.ai dashboard.</li><li>Set <code>FAL_KEY</code> in the backend environment.</li><li>Restart the API. This page opens by itself.</li></ol>}
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense><TryOnPage /></Suspense>;
}
