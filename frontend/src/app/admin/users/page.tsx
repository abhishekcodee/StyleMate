"use client";
import { useDeferredValue, useState } from "react";
import { Load, Pager, Table, Title, useAction } from "@/components/admin";
import { Button, Check, Field, Modal, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { day, when } from "@/lib/options";

type User = { id: string; name: string; email: string; is_active: boolean; is_admin: boolean; created_at: string; last_seen_at: string | null; plan: string; plan_source: string | null; plan_ends_at: string | null };

export default function Page() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [user, setUser] = useState<User | null>(null);
  const search = useDeferredValue(q);
  return (
    <><Title>Users</Title>
      <div className="mb-6 max-w-sm"><Field label="Search by name or email"><input type="search" className="field" maxLength={120} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></Field></div>
      <Load<{ items: User[]; page: number; pages: number; total: number }> path={`/admin/users?q=${encodeURIComponent(search)}&page=${page}`}>{(d, reload) => <>
        <Table empty="No users match." head={["Name", "Plan", "Joined", "Last seen", "Status", ""]} rows={d.items.map((u) => [
          <div key="n"><p className="font-medium text-ink">{u.name}</p><p className="text-smoke">{u.email}</p></div>,
          <span key="p" className="capitalize">{u.plan}{u.plan_ends_at && <span className="block text-sm text-smoke normal-case">until {day(u.plan_ends_at)}</span>}</span>,
          day(u.created_at), u.last_seen_at ? when(u.last_seen_at) : "Never", u.is_active ? (u.is_admin ? "Administrator" : "Active") : "Suspended",
          <Button key="b" variant="quiet" onClick={() => setUser(u)}>Manage</Button>])} />
        <Pager {...d} onPage={setPage} />
        <Modal title={user?.name ?? ""} open={!!user} onClose={() => setUser(null)}>{user && <Edit user={user} onDone={async () => { await reload(); setUser(null); }} />}</Modal>
      </>}</Load></>
  );
}

function Edit({ user, onDone }: { user: User; onDone: () => Promise<void> }) {
  const { busy, run } = useAction();
  const [active, setActive] = useState(user.is_active);
  const [admin, setAdmin] = useState(user.is_admin);
  const [plan, setPlan] = useState("");
  const [days, setDays] = useState("30");
  const save = () => run(async () => {
    await api(`/admin/users/${user.id}`, "PATCH", { ...(active !== user.is_active && { is_active: active }), ...(admin !== user.is_admin && { is_admin: admin }), ...(plan && { plan, ...(plan !== "free" && days && { plan_days: Number(days) }) }) });
    await onDone();
  }, "User updated");
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <p className="break-all">{user.email}</p>
      <div className="grid grid-cols-2 gap-4"><Field label="Change plan"><Select empty={`Keep ${user.plan}`} options={{ free: "Free", pro: "Pro", premium: "Premium" }} value={plan} onChange={(e) => setPlan(e.target.value)} /></Field>
        {plan && plan !== "free" && <Field label="Days" hint="Empty means no end date"><input type="number" min={1} max={3650} className="field" value={days} onChange={(e) => setDays(e.target.value)} /></Field>}</div>
      <Check checked={active} onChange={(e) => setActive(e.target.checked)}>Account is active. Turning this off signs them out everywhere.</Check>
      <Check checked={admin} onChange={(e) => setAdmin(e.target.checked)}>Administrator. Full access to this panel.</Check>
      <p className="text-sm text-smoke">Photos, wardrobes and chats are never visible here.</p>
      <Button type="submit" busy={busy}>Save user</Button>
    </form>
  );
}
