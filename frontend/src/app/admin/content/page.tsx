"use client";
import { useState } from "react";
import { Load, Title, useAction } from "@/components/admin";
import { Button, Field } from "@/components/ui";
import { api } from "@/lib/api";
import type { Site } from "@/lib/types";

export default function Page() {
  return <><Title>Website content</Title><Load<Site> path="/site">{(s, reload) => <Form landing={s.landing ?? { headline: "", subtitle: "", faqs: [] }} reload={reload} />}</Load></>;
}
function Form({ landing, reload }: { landing: NonNullable<Site["landing"]>; reload: () => Promise<unknown> }) {
  const [v, setV] = useState(landing);
  const { busy, run } = useAction();
  const faq = (i: number, patch: object) => setV({ ...v, faqs: v.faqs.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  return (
    <form className="max-w-3xl space-y-6" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/admin/content/landing", "PUT", v); await reload(); }, "Published. The home page updates within a minute."); }}>
      <Field label="Headline"><input required maxLength={120} className="field" value={v.headline} onChange={(e) => setV({ ...v, headline: e.target.value })} /></Field>
      <Field label="Subtitle"><textarea required rows={3} maxLength={400} className="field" value={v.subtitle} onChange={(e) => setV({ ...v, subtitle: e.target.value })} /></Field>
      <h2 className="pt-4 text-2xl">Questions and answers</h2>
      {v.faqs.map((f, i) => <div key={i} className="space-y-4 bg-white p-5"><Field label="Question"><input required maxLength={200} className="field" value={f.question} onChange={(e) => faq(i, { question: e.target.value })} /></Field><Field label="Answer"><textarea required rows={3} maxLength={1500} className="field" value={f.answer} onChange={(e) => faq(i, { answer: e.target.value })} /></Field><Button variant="quiet" onClick={() => setV({ ...v, faqs: v.faqs.filter((_, j) => j !== i) })}>Remove question</Button></div>)}
      <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={v.faqs.length >= 20} onClick={() => setV({ ...v, faqs: [...v.faqs, { question: "", answer: "" }] })}>Add question</Button><Button type="submit" busy={busy}>Publish changes</Button></div>
    </form>
  );
}
