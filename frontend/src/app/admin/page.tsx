"use client";
import Link from "next/link";
import { Load, Title } from "@/components/admin";
import { inr } from "@/lib/options";

type Overview = { users: number; new_users_7d: number; active_24h: number; active_30d: number; subscriptions: Record<string, number>; revenue_inr_30d: number; errors_24h: number; products: number; reviews_waiting: number };

export default function Page() {
  return (
    <><Title>Overview</Title>
      <Load<Overview> path="/admin/overview">{(o) => {
        const paid = Object.entries(o.subscriptions).filter(([c]) => c !== "free");
        const rows: [string, string | number, string, string][] = [
          ["Users", o.users, `${o.new_users_7d} joined in the last 7 days`, "users"], ["Active users, 30 days", o.active_30d, `${o.active_24h} in the last 24 hours`, "users"],
          ["Active plans", paid.reduce((s, [, n]) => s + n, 0), paid.map(([c, n]) => `${n} ${c}`).join(", ") || "Includes plans granted by admins", "plans"],
          ["Confirmed payments, 30 days", inr(o.revenue_inr_30d), "Verified by Razorpay", "payments"], ["Live products", o.products, "Shown in the shop", "products"],
          ["Reviews to read", o.reviews_waiting, "Published only after approval", "reviews"], ["Errors, 24 hours", o.errors_24h, "Server errors only", "errors"],
        ];
        return <dl className="divide-y divide-line border-y border-line">{rows.map(([l, v, n, h]) => <div key={l} className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 py-4 md:grid-cols-[18rem_10rem_1fr]"><dt><Link href={`/admin/${h}`} className="font-medium text-ink underline-offset-4 hover:underline">{l}</Link></dt><dd className="font-display text-3xl text-ink">{v}</dd><dd className="text-smoke">{n}</dd></div>)}</dl>;
      }}</Load></>
  );
}
