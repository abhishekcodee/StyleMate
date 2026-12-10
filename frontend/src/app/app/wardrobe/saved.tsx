"use client";
import { LookCard } from "@/components/look-card";
import { ButtonLink, Empty, Loading, Problem } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { SavedOutfit } from "@/lib/types";

const MINE = ["closet_ai", "closet_rules", "photo_ai", "photo_rules"];

export function SavedLooks({ onGo }: { onGo: (tab: string) => void }) {
  const { data, error, mutate } = useApi<SavedOutfit[]>("/outfits/saved");
  const mine = data?.filter((s) => MINE.includes(s.source));
  if (error) return <Problem error={error} onRetry={() => mutate()} />;
  if (!mine) return <Loading />;
  return (
    <div className="space-y-6">
      <p className="text-smoke">Outfits you saved from your wardrobe. Other saved looks are in <ButtonLink href="/app/saved" variant="quiet">Saved looks</ButtonLink>.</p>
      {!mine.length ? (
        <Empty title="No saved outfits yet" action={<button className="font-medium text-ink underline underline-offset-4" onClick={() => onGo("outfits")}>Generate outfit combinations</button>}>Press Save outfit on any combination you like and it waits for you here, on every device.</Empty>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">{mine.map((s) => <LookCard key={s.id} outfit={s.outfit} source={s.source} onChange={() => mutate()} />)}</div>
      )}
    </div>
  );
}
