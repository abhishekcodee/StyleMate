"use client";
import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PhotoInput } from "@/components/photo-input";
import { useToast } from "@/components/providers";
import { Button, Check, Confirm, Loading, PageHead, Problem } from "@/components/ui";
import { api, type ApiError, shrink, useApi, useMe, useSite } from "@/lib/api";
import { day } from "@/lib/options";
import type { Analysis, Photo } from "@/lib/types";

const STEPS = ["Checking the light in your photo", "Reading visible skin color and contrast", "Choosing your colors", "Writing your report"];

export default function PhotoPage() {
  const router = useRouter();
  const toast = useToast();
  const { data: me, mutate: reloadMe } = useMe();
  const { data: site } = useSite();
  const { data: photos, error, mutate } = useApi<Photo[]>("/photos");
  const { mutate: reloadAnalyses } = useApi<Analysis[]>("/analyses");
  const [chosen, setChosen] = useState("");
  const [adding, setAdding] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [consent, setConsent] = useState(false);
  const [analysing, setAnalysing] = useState(false);
  const [problem, setProblem] = useState<ApiError | null>(null);
  const [removing, setRemoving] = useState<Photo | null>(null);

  if (error) return <Problem error={error} onRetry={() => mutate()} />;
  if (!photos || !me) return <Loading label="Finding your photos" />;
  const photo = photos.find((p) => p.id === chosen) ?? photos[0];
  const showInput = adding || !photo;
  const usage = me.usage.analysis;

  const upload = async (file: Blob) => {
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", await shrink(file), "photo.jpg");
      const added = await api<Photo>("/photos", "POST", body);
      await mutate();
      setChosen(added.id);
      setAdding(false);
      setProblem(null);
      toast("Photo added. Only you can see it.");
    } catch (e) {
      toast((e as ApiError).message, true);
    }
    setUploading(false);
  };
  const analyse = async () => {
    setAnalysing(true);
    setProblem(null);
    try {
      await api(`/photos/${photo.id}/analyse`, "POST", { consent: true });
      await Promise.all([reloadAnalyses(), reloadMe()]);
      router.push("/app/colors");
    } catch (e) {
      setProblem(e as ApiError);
      setAnalysing(false);
    }
  };

  return (
    <>
      <PageHead title="Your photo">Face the light, near a window if you can. No filters, no tinted glasses.</PageHead>
      <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
        <div>
          {showInput ? (
            <>
              <PhotoInput action="Save photo" busy={uploading} onSubmit={upload} />
              {photo && <Button variant="quiet" className="mt-3" onClick={() => setAdding(false)}>Back to my photos</Button>}
            </>
          ) : (
            <>
              <div className="flex justify-center bg-mist">
                {/* eslint-disable-next-line @next/next/no-img-element -- private, cookie-protected image */}
                <img src={`/api/photos/${photo.id}/image`} alt="Your selected photo" className="max-h-[65dvh] object-contain" />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-smoke">Deleted automatically on {day(photo.expires_at)}. <Link href="/app/settings#privacy" className="underline">Change</Link></p>
                <Button variant="quiet" onClick={() => setRemoving(photo)}><Trash2 className="size-4" aria-hidden />Delete photo</Button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {photos.map((p) => (
                  <button key={p.id} onClick={() => setChosen(p.id)} aria-pressed={p.id === photo.id} aria-label={`Photo from ${day(p.created_at)}`} className={`border-2 ${p.id === photo.id ? "border-ink" : "border-transparent"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/photos/${p.id}/image`} alt="" className="h-20 w-16 object-cover" />
                  </button>
                ))}
                <Button variant="outline" className="h-21" onClick={() => setAdding(true)}>Add another</Button>
              </div>
            </>
          )}
        </div>

        <div>
          {analysing ? (
            <div className="bg-mist"><Loading steps={STEPS} /><p className="px-6 pb-8 text-center text-sm text-smoke">This can take up to a minute. Keep the page open.</p></div>
          ) : (
            <div className="space-y-6">
              <h2 className="text-3xl">Analyse my style</h2>
              <p>You&apos;ll get suggested colors, neutrals, accents, hairstyle ideas and combinations.</p>
              <p className="border-l-2 border-champagne pl-4">Lighting, camera settings and makeup change how color looks in a photo. Treat undertone as a well-informed suggestion. We don&apos;t identify you, and we don&apos;t guess your ethnicity, body shape or measurements.</p>
              {site && !site.features.ai ? (
                <div className="bg-champagne/45 p-6">
                  <p className="font-display text-xl text-ink">Photo analysis isn&apos;t connected yet</p>
                  <p className="mt-2">You can still save a photo, and the color guide works without one.</p>
                  <p className="mt-3"><Link href="/app/colors" className="font-medium text-ink underline underline-offset-4">Open the color guide</Link></p>
                </div>
              ) : (
                <>
                  <Check checked={consent} onChange={(e) => setConsent(e.target.checked)}>I agree to this photo being sent to Anthropic&apos;s Claude for this analysis. <Link href="/privacy" className="underline">How we handle photos</Link></Check>
                  <Button disabled={!photo || !consent || showInput} onClick={analyse}>Analyse this photo</Button>
                  <p className="text-sm text-smoke">{usage.used} of {usage.limit} analyses used this month</p>
                </>
              )}
              {problem && <Problem error={problem} onRetry={analyse} />}
            </div>
          )}
        </div>
      </div>
      <Confirm title="Delete this photo?" open={!!removing} onClose={() => setRemoving(null)} action="Delete photo"
        onConfirm={async () => {
          try { await api(`/photos/${removing!.id}`, "DELETE"); await mutate(); toast("Photo deleted"); } catch (e) { toast((e as ApiError).message, true); }
        }}>
        <p>It is removed from our storage for good, along with any try-ons made from it. Color reports written from it stay until you delete them.</p>
      </Confirm>
    </>
  );
}
