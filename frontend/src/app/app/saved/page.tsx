"use client";
import { OutfitCard } from "@/components/outfit-card";
import { ButtonLink, Empty, Loading, PageHead, Problem } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { SavedOutfit } from "@/lib/types";

export default function SavedPage() {
  const { data, error, mutate } = useApi<SavedOutfit[]>("/outfits/saved");
  return (
    <>
      <PageHead title="Saved looks" action={<ButtonLink href="/app/outfits" variant="outline">Find more outfits</ButtonLink>} />
      {error ? <Problem error={error} onRetry={() => mutate()} /> : !data ? <Loading /> : !data.length ? (
        <Empty title="Nothing saved yet" action={<ButtonLink href="/app/outfits">Find an outfit</ButtonLink>}>Save the looks you&apos;d actually wear and they&apos;ll wait for you here.</Empty>
      ) : (
        <div className="space-y-12">{data.map((s) => <section key={s.id}><h2 className="mb-4 text-2xl">{s.occasion}</h2><OutfitCard outfit={s.outfit} source={s.source} /></section>)}</div>
      )}
    </>
  );
}
