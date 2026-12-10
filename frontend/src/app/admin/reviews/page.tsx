"use client";
import { Load, Table, Title, useAction } from "@/components/admin";
import { Button } from "@/components/ui";
import { api } from "@/lib/api";
import { when } from "@/lib/options";

type Review = { id: string; display_name: string; quote: string; approved: boolean; updated_at: string };

export default function Page() {
  const { busy, run } = useAction();
  return <><Title>Reviews</Title><Load<Review[]> path="/admin/testimonials">{(d, reload) => {
    const act = (id: string, action: string, done: string) => run(async () => { await api(`/admin/testimonials/${id}/${action}`, "POST"); await reload(); }, done);
    return <Table empty="No one has written a review yet." head={["Name", "Review", "Updated", "Status", ""]} rows={d.map((r) => [r.display_name, <p key="q" className="max-w-md">{r.quote}</p>, when(r.updated_at), r.approved ? "Published" : "Waiting", <div key="a" className="flex gap-3"><Button variant="outline" disabled={busy} onClick={() => act(r.id, r.approved ? "hide" : "approve", r.approved ? "Review hidden" : "Review published")}>{r.approved ? "Hide" : "Publish"}</Button><Button variant="quiet" disabled={busy} onClick={() => act(r.id, "delete", "Review deleted")}>Delete</Button></div>])} />;
  }}</Load></>;
}
