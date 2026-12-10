"use client";
import { useState } from "react";
import { Load, Table, Title } from "@/components/admin";
import { Select } from "@/components/ui";

type Usage = { daily: { date: string; requests: number }[]; by_kind: { kind: string; provider: string; model: string; requests: number; failed: number; input_tokens: number; output_tokens: number; avg_latency_ms: number | null }[] };
const n = (x: number) => x.toLocaleString("en-IN");

export default function Page() {
  const [days, setDays] = useState("30");
  return (
    <><Title action={<div className="w-44"><Select aria-label="Period" options={{ 7: "Last 7 days", 30: "Last 30 days", 90: "Last 90 days" }} value={days} onChange={(e) => setDays(e.target.value)} /></div>}>AI usage</Title>
      <Load<Usage> path={`/admin/usage?days=${days}`}>{(u) => {
        const byDay = new Map(u.daily.map((d) => [d.date, d.requests]));
        const bars = Array.from({ length: Number(days) }, (_, i) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - (Number(days) - 1 - i)); const date = d.toISOString().slice(0, 10); return { date, requests: byDay.get(date) ?? 0 }; });
        const max = Math.max(1, ...bars.map((b) => b.requests));
        return <>
          <figure className="mb-10 bg-white p-5"><figcaption className="mb-4 flex justify-between"><span className="font-medium text-ink">Requests to AI services per day</span><span className="text-smoke">Highest: {Math.max(0, ...bars.map((b) => b.requests))}</span></figcaption>
            <div className="flex h-44 items-end gap-0.5 border-b border-ink">{bars.map((b) => <div key={b.date} title={`${b.date}: ${b.requests}`} className="min-w-0 flex-1 bg-brass hover:bg-ink" style={{ height: `${(b.requests / max) * 100}%` }} />)}</div>
            <div className="mt-2 flex justify-between text-sm text-smoke"><span>{bars[0].date}</span><span>{bars.at(-1)!.date}, UTC</span></div></figure>
          <Table empty="No AI requests in this period." head={["Feature", "Service", "Requests", "Failed", "Tokens in", "Tokens out", "Average time"]} rows={u.by_kind.map((k) => [<span key="k" className="text-ink">{k.kind.replaceAll("_", " ")}</span>, <span key="m">{k.provider}<span className="block text-sm text-smoke">{k.model}</span></span>, n(k.requests), n(k.failed), n(k.input_tokens), n(k.output_tokens), k.avg_latency_ms ? `${(k.avg_latency_ms / 1000).toFixed(1)} s` : "Not measured"])} />
        </>;
      }}</Load></>
  );
}
