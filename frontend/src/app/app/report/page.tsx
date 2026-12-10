"use client";
import { useState } from "react";
import { Button, ButtonLink, Empty, Loading, PageHead, Problem } from "@/components/ui";
import { api, type ApiError, useApi, useMe, useSite } from "@/lib/api";
import { day } from "@/lib/options";

type Report = { id: string; created_at: string; content: { title: string; summary: string; sections: { heading: string; body: string; actions: string[] }[]; wardrobe_gaps: string[] } };
const STEPS = ["Reading your profile and colors", "Going through your wardrobe", "Looking for gaps", "Writing it up"];

export default function ReportPage() {
  const { data: me, mutate: reloadMe } = useMe();
  const { data: site } = useSite();
  const { data, error, mutate } = useApi<Report[]>("/reports");
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ApiError | null>(null);
  if (error) return <Problem error={error} onRetry={() => mutate()} />;
  if (!me || !site || !data) return <Loading label="Finding your reports" />;
  const report = data.find((r) => r.id === id) ?? data[0];
  const { limit, used } = me.usage.report;
  const write = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const made = await api<Report>("/reports", "POST");
      await Promise.all([mutate(), reloadMe()]);
      setId(made.id);
    } catch (e) { setProblem(e as ApiError); }
    setBusy(false);
  };
  return (
    <>
      <PageHead title="Style report" action={site.features.ai && limit > 0 && !busy && <Button onClick={write}>{report ? "Write a new report" : "Write my report"}</Button>}>
        A longer read on your style: what works, what to change and what your wardrobe is missing.{limit > 0 && ` ${used} of ${limit} used this month.`}
      </PageHead>
      {problem && <div className="mb-8"><Problem error={problem} onRetry={write} /></div>}
      {busy ? <div className="bg-mist"><Loading steps={STEPS} /></div> : report ? (
        <article className="mx-auto max-w-2xl">
          <div className="mb-4 flex flex-wrap gap-x-5 gap-y-1 print:hidden">{data.map((r) => <button key={r.id} aria-pressed={r.id === report.id} onClick={() => setId(r.id)} className="text-smoke underline-offset-4 hover:underline aria-pressed:text-ink aria-pressed:underline">{day(r.created_at)}</button>)}</div>
          <h2 className="text-5xl">{report.content.title}</h2>
          <p className="mt-5 text-xl">{report.content.summary}</p>
          {report.content.sections.map((s) => <section key={s.heading} className="mt-11"><h3 className="text-3xl">{s.heading}</h3><p className="mt-3 whitespace-pre-wrap">{s.body}</p><ul className="mt-4 space-y-2 border-l-2 border-champagne pl-5">{s.actions.map((a) => <li key={a}>{a}</li>)}</ul></section>)}
          {report.content.wardrobe_gaps.length > 0 && <section className="mt-11 bg-champagne/45 p-7"><h3 className="text-3xl">Worth adding</h3><ul className="mt-3 list-disc space-y-1 pl-5">{report.content.wardrobe_gaps.map((g) => <li key={g}>{g}</li>)}</ul></section>}
          <p className="mt-8 text-sm text-smoke">Written by AI from your profile, colors and wardrobe.</p>
          <Button variant="outline" className="mt-5 print:hidden" onClick={() => window.print()}>Print or save as PDF</Button>
        </article>
      ) : !site.features.ai ? <Empty title="Reports aren't connected yet" action={<ButtonLink href="/app/colors">Open your colors</ButtonLink>}>They need an AI service that hasn&apos;t been set up.</Empty>
        : limit === 0 ? <Empty title={`Reports aren't part of the ${me.plan.name} plan`} action={<ButtonLink href="/app/plan">Compare plans</ButtonLink>}>Upgrade for a full written review of your style.</Empty>
        : <Empty title="No report yet">It gets better with a color analysis and a few wardrobe items, so add those first if you can.</Empty>}
    </>
  );
}
