"use client";
import { useState } from "react";
import { Load, Table, Title, useAction } from "@/components/admin";
import { Button, Check, Confirm, Field, Modal, Select } from "@/components/ui";
import { api } from "@/lib/api";

type Row = { id: string; kind: "occasion" | "product" | "style"; slug: string; label: string; position: number; is_active: boolean };
const KINDS = { occasion: "Occasions", product: "Shop categories", style: "Styles" };

export default function Page() {
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [removing, setRemoving] = useState<Row | null>(null);
  const { busy, run } = useAction();
  return (
    <><Title action={<Button onClick={() => setEditing("new")}>Add category</Button>}>Categories</Title>
      <Load<Row[]> path="/admin/categories">{(d, reload) => <>
        {(Object.keys(KINDS) as Row["kind"][]).map((k) => <section key={k} className="mb-10"><h2 className="mb-3 text-2xl">{KINDS[k]}</h2><Table empty="None yet." head={["Name", "Code", "Order", "Status", ""]} rows={d.filter((c) => c.kind === k).map((c) => [<span key="l" className="text-ink">{c.label}</span>, c.slug, c.position, c.is_active ? "Shown" : "Hidden", <div key="a" className="flex gap-3"><Button variant="quiet" onClick={() => setEditing(c)}>Edit</Button><Button variant="quiet" onClick={() => setRemoving(c)}>Delete</Button></div>])} /></section>)}
        <Modal title={editing === "new" ? "Add category" : "Edit category"} open={!!editing} onClose={() => setEditing(null)}>{editing && (() => {
          const c = editing === "new" ? null : editing;
          return <form className="space-y-5" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await run(async () => { await api(c ? `/admin/categories/${c.id}` : "/admin/categories", c ? "PUT" : "POST", { kind: c?.kind ?? f.get("kind"), label: f.get("label"), position: Number(f.get("position")), is_active: f.get("is_active") === "on" }); await reload(); }, "Category saved")) setEditing(null); }}>
            {!c && <Field label="Used for"><Select name="kind" options={KINDS} /></Field>}
            <Field label="Name"><input name="label" required maxLength={80} className="field" defaultValue={c?.label} /></Field>
            <Field label="Order" hint="Lower numbers come first"><input name="position" type="number" min={0} max={1000} required className="field" defaultValue={c?.position ?? 50} /></Field>
            <Check name="is_active" defaultChecked={c?.is_active ?? true}>Show to members</Check>
            <Button type="submit" busy={busy}>Save category</Button></form>;
        })()}</Modal>
        <Confirm title={`Delete ${removing?.label}?`} open={!!removing} onClose={() => setRemoving(null)} action="Delete category" onConfirm={() => run(async () => { await api(`/admin/categories/${removing!.id}`, "DELETE"); await reload(); }, "Category deleted")}><p>Members can no longer pick it. Existing looks and products keep their text.</p></Confirm>
      </>}</Load></>
  );
}
