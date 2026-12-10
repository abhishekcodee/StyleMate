"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Brand } from "@/components/brand";
import { AboutFields, FitFields, PracticalFields, TasteFields } from "@/components/profile-fields";
import { useToast } from "@/components/providers";
import { Button, Field, Loading, Problem } from "@/components/ui";
import { api, type ApiError, useMe } from "@/lib/api";
import type { Me, Profile } from "@/lib/types";

const STEPS = [
  { title: "First, a little about you", Fields: AboutFields },
  { title: "What do you love to wear?", Fields: TasteFields },
  { title: "Your fit", Fields: FitFields },
  { title: "Budget and house rules", Fields: PracticalFields },
];

export default function Onboarding() {
  const { data: me, error } = useMe();
  if (error) return <main className="mx-auto max-w-xl p-6"><Problem error={error} /></main>;
  if (!me) return <Loading label="Opening your profile" />;
  return <Steps me={me} />;
}

function Steps({ me }: { me: Me }) {
  const router = useRouter();
  const toast = useToast();
  const { mutate } = useMe();
  const [n, setN] = useState(0);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(me.name);
  const [profile, setProfile] = useState<Profile>(me.profile);
  const { title, Fields } = STEPS[n];

  const go = async (skip: boolean) => {
    setBusy(true);
    const last = n === STEPS.length - 1;
    try {
      const body = { ...(skip ? {} : { ...profile, ...(name.trim() ? { name: name.trim() } : {}) }), ...(last ? { onboarded: true } : {}) };
      if (Object.keys(body).length) await mutate(await api<Me>("/me", "PATCH", body), { revalidate: false });
      if (last) return router.replace("/app/photo");
      setN(n + 1);
      window.scrollTo({ top: 0 });
    } catch (e) {
      toast((e as ApiError).message, true);
    }
    setBusy(false);
  };
  const leave = async () => {
    setBusy(true);
    try {
      await mutate(await api<Me>("/me", "PATCH", { onboarded: true }), { revalidate: false });
      router.replace("/app");
    } catch (e) {
      toast((e as ApiError).message, true);
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col px-5 py-6">
      <div className="flex items-center justify-between">
        <Brand className="text-ink" />
        <Button variant="quiet" onClick={leave} disabled={busy}>Finish later</Button>
      </div>
      <div className="mt-8 h-0.5 bg-line" role="progressbar" aria-label="Profile setup" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={n + 1}>
        <div className="h-full bg-ink transition-[width] duration-300" style={{ width: `${((n + 1) / STEPS.length) * 100}%` }} />
      </div>
      <form className="flex flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); go(false); }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={n} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="py-10">
            <p className="mb-2 text-smoke">Step {n + 1} of {STEPS.length}</p>
            <h1 className="mb-9 text-4xl md:text-5xl">{title}</h1>
            {n === 0 && <div className="mb-7 max-w-sm"><Field label="What should we call you?"><input className="field" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></Field></div>}
            <Fields value={profile} onChange={(p) => setProfile((v) => ({ ...v, ...p }))} />
          </motion.div>
        </AnimatePresence>
        <div className="sticky bottom-0 mt-auto flex items-center gap-3 border-t border-line bg-paper py-4">
          <Button type="submit" busy={busy}>{n === STEPS.length - 1 ? "Finish" : "Continue"}</Button>
          <Button variant="quiet" onClick={() => go(true)} disabled={busy}>Skip this</Button>
          {n > 0 && <Button variant="quiet" className="ml-auto" onClick={() => setN(n - 1)} disabled={busy}>Back</Button>}
        </div>
      </form>
    </main>
  );
}
