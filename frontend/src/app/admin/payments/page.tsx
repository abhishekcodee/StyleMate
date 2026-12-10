"use client";
import { Load, Table, Title } from "@/components/admin";
import { inr, when } from "@/lib/options";

type Payment = { id: string; email: string | null; plan: string; amount_inr: number; status: string; order_id: string; payment_id: string | null; created_at: string };

export default function Page() {
  return <><Title>Payments</Title><p className="mb-6 max-w-2xl">&ldquo;Created&rdquo; means the payment window was opened. Only &ldquo;paid&rdquo; has been confirmed by Razorpay.</p>
    <Load<Payment[]> path="/admin/payments">{(d) => <Table empty="No payments yet." head={["Date", "User", "Plan", "Amount", "Status", "Razorpay reference"]} rows={d.map((p) => [when(p.created_at), p.email ?? "Deleted account", <span key="p" className="capitalize">{p.plan}</span>, inr(p.amount_inr), <span key="s" className="capitalize">{p.status}</span>, p.payment_id ?? p.order_id])} />}</Load></>;
}
