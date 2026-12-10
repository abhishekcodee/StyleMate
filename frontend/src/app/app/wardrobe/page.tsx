"use client";
import { Plus } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button, PageHead } from "@/components/ui";
import { Analysis } from "./analysis";
import { Clothes } from "./clothes";
import { Combinations } from "./outfits";
import { PhotoMatch } from "./photo-match";
import { SavedLooks } from "./saved";

const TABS = { clothes: "My clothes", analysis: "Analyse wardrobe", outfits: "Outfit combinations", photo: "Match a photo", saved: "Saved outfits" };
type Tab = keyof typeof TABS;

function Wardrobe() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const [adding, setAdding] = useState(false);
  const tab = (params.get("tab") as Tab) in TABS ? (params.get("tab") as Tab) : "clothes";
  const go = (t: string) => router.replace(t === "clothes" ? path : `${path}?tab=${t}`, { scroll: false });
  const add = () => { go("clothes"); setAdding(true); };

  return (
    <>
      <PageHead title="My Wardrobe" action={<Button onClick={add}><Plus className="size-4" aria-hidden />Add new item</Button>}>
        Every piece you upload stays saved to your account until you delete it, and every outfit here is made only from clothes you own.
      </PageHead>
      <nav aria-label="Wardrobe sections" className="-mx-5 mb-10 overflow-x-auto border-b border-line px-5 md:mx-0 md:px-0">
        <ul className="flex min-w-max gap-6">
          {Object.entries(TABS).map(([k, label]) => (
            <li key={k}><button onClick={() => go(k)} aria-current={tab === k ? "page" : undefined} className="border-b-2 border-transparent py-3 text-smoke hover:text-ink aria-[current=page]:border-ink aria-[current=page]:text-ink">{label}</button></li>
          ))}
        </ul>
      </nav>
      {tab === "clothes" && <Clothes adding={adding} setAdding={setAdding} />}
      {tab === "analysis" && <Analysis onGo={go} />}
      {tab === "outfits" && <Combinations onAdd={add} />}
      {tab === "photo" && <PhotoMatch onAdd={add} />}
      {tab === "saved" && <SavedLooks onGo={go} />}
    </>
  );
}

export default function Page() {
  return <Suspense><Wardrobe /></Suspense>;
}
