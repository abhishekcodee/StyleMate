"use client";
import { useState } from "react";
import { Load, Table, Title, useAction } from "@/components/admin";
import { Button, Check, Field } from "@/components/ui";
import { api } from "@/lib/api";

type Settings = { registrations_open: boolean; ai_enabled: boolean; notice: string };
type System = { settings: Settings; integrations: { name: string; used_for: string; configured: boolean; detail: string; env: string }[] };

export default function Page() {
  return <><Title>System</Title><Load<System> path="/admin/system">{(s, reload) => <><Form settings={s.settings} reload={reload} /><h2 className="mt-14 mb-3 text-3xl">Integrations</h2><p className="mb-5 max-w-2xl">Keys live only in the server&apos;s environment variables, so they can&apos;t be seen or changed here. &ldquo;Configured&rdquo; means the settings are present, not that the key has been tested.</p><Table empty="" head={["Service", "Used for", "Status", "Details", "Server variables"]} rows={s.integrations.map((i) => [<span key="n" className="font-medium text-ink">{i.name}</span>, i.used_for, <span key="s" className={i.configured ? "text-ink" : "text-danger"}>{i.configured ? "Configured" : "Not set"}</span>, i.detail, <code key="e">{i.env}</code>])} /></>}</Load></>;
}
function Form({ settings, reload }: { settings: Settings; reload: () => Promise<unknown> }) {
  const [v, setV] = useState(settings);
  const { busy, run } = useAction();
  return <form className="max-w-2xl space-y-5" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/admin/system", "PUT", v); await reload(); }, "Settings saved"); }}>
    <Check checked={v.registrations_open} onChange={(e) => setV({ ...v, registrations_open: e.target.checked })}>People can create new accounts</Check>
    <Check checked={v.ai_enabled} onChange={(e) => setV({ ...v, ai_enabled: e.target.checked })}>AI features are on. Turn this off to stop all AI spending.</Check>
    <Field label="Notice for everyone" hint="Shown at the top of every page. Leave empty for none."><input maxLength={300} className="field" value={v.notice} onChange={(e) => setV({ ...v, notice: e.target.value })} /></Field>
    <Button type="submit" busy={busy}>Save settings</Button></form>;
}
