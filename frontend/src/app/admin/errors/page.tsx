"use client";
import { Load, Title } from "@/components/admin";
import { when } from "@/lib/options";

type Row = { id: string; method: string; path: string; kind: string; message: string; detail: string | null; created_at: string };

export default function Page() {
  return <><Title>Error log</Title><Load<Row[]> path="/admin/errors">{(d) => d.length ? <div className="border-t border-line">{d.map((e) => <details key={e.id} className="border-b border-line bg-white"><summary className="grid gap-x-5 px-4 py-3 md:grid-cols-[10rem_1fr]"><span className="text-smoke">{when(e.created_at)}</span><span><span className="font-medium text-ink">{e.kind}</span> at {e.method} {e.path}<span className="block break-words">{e.message}</span></span></summary>{e.detail && <pre className="overflow-x-auto bg-mist p-4 text-sm">{e.detail}</pre>}</details>)}</div> : <p className="border border-dashed border-ink/25 p-8">No server errors recorded.</p>}</Load></>;
}
