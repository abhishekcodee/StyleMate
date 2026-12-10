"use client";
import { Check } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/providers";
import { Button, Confirm, Loading, PageHead, Problem } from "@/components/ui";
import { api, type ApiError, useApi, useMe, useSite } from "@/lib/api";
import { day, inr } from "@/lib/options";
import type { Usage } from "@/lib/types";

type Billing = { plan: string; ends_at: string | null; source: string | null; usage: Usage; payments_configured: boolean; payments: { id: string; plan: string; amount_inr: number; payment_id: string; paid_at: string }[] };
type Order = { key_id: string; order_id: string; amount: number; currency: string; plan_name: string };
type Paid = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type Checkout = new (options: object) => { open: () => void };

const loadCheckout = () => new Promise<Checkout>((ok, fail) => {
  const w = window as unknown as { Razorpay?: Checkout };
  if (w.Razorpay) return ok(w.Razorpay);
  const s = document.createElement("script");
  s.src = "https://checkout.razorpay.com/v1/checkout.js";
  s.onload = () => (w.Razorpay ? ok(w.Razorpay) : fail());
  s.onerror = fail;
  document.head.append(s);
});

export default function PlanPage() {
  const toast = useToast();
  const { data: me, mutate: reloadMe } = useMe();
  const { data: site } = useSite();
  const { data, error, mutate } = useApi<Billing>("/billing");
  const [busy, setBusy] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  if (error) return <Problem error={error} onRetry={() => mutate()} />;
  if (!data || !site || !me) return <Loading label="Opening your plan" />;
  const reload = () => Promise.all([mutate(), reloadMe()]);

  const buy = async (code: string) => {
    setBusy(code);
    try {
      const order = await api<Order>("/billing/checkout", "POST", { plan: code });
      const Razorpay = await loadCheckout();
      new Razorpay({
        key: order.key_id, order_id: order.order_id, amount: order.amount, currency: order.currency, name: "STYLEMATE AI",
        description: `${order.plan_name}, 30 days`, prefill: { name: me.name, email: me.email }, theme: { color: "#000000" },
        modal: { ondismiss: () => setBusy("") },
        handler: async (r: Paid) => {
          try {
            const { active } = await api<{ active: boolean }>("/billing/verify", "POST", { order_id: r.razorpay_order_id, payment_id: r.razorpay_payment_id, signature: r.razorpay_signature });
            await reload();
            setWaiting(!active);
            if (active) toast(`Payment confirmed. ${order.plan_name} is active.`);
          } catch (e) { toast((e as ApiError).message, true); }
          setBusy("");
        },
      }).open();
    } catch (e) {
      toast((e as ApiError)?.message ?? "The payment window could not open. Check your connection and any blockers.", true);
      setBusy("");
    }
  };

  return (
    <>
      <PageHead title="Your plan">{me.plan.name}{data.ends_at ? `, until ${day(data.ends_at)}` : ""}. Payments cover 30 days and never renew by themselves.</PageHead>
      {waiting && <p role="status" className="mb-8 bg-champagne/45 p-5">Your bank hasn&apos;t confirmed the payment yet. Your plan changes as soon as it does, and you don&apos;t need to pay again.</p>}
      {!data.payments_configured && <p className="mb-8 bg-champagne/45 p-5">Online payments aren&apos;t connected yet, so plans can&apos;t be bought right now. Nothing will be charged.</p>}
      <div className="grid gap-5 lg:grid-cols-3">
        {site.plans.map((p) => {
          const current = p.code === data.plan;
          return (
            <section key={p.code} className={`flex flex-col bg-white p-7 ${current ? "outline-2 outline-ink" : "border border-line"}`}>
              <h2 className="text-3xl">{p.name}</h2><p className="text-smoke">{p.tagline}</p>
              <p className="mt-5 font-display text-4xl text-ink">{inr(p.price_inr)}{p.price_inr > 0 && <span className="ml-2 font-sans text-base">for 30 days</span>}</p>
              <ul className="my-6 flex-1 space-y-2">{p.features.map((f) => <li key={f} className="flex gap-3"><Check className="mt-1 size-4 shrink-0 text-brass" aria-hidden />{f}</li>)}</ul>
              {current && <p className="font-medium text-ink">Your current plan</p>}
              {p.price_inr > 0 && (!current || data.ends_at) && <Button className="mt-3" variant={current ? "outline" : "solid"} disabled={!data.payments_configured || !!busy} busy={busy === p.code} onClick={() => buy(p.code)}>{current ? "Add 30 days" : `Choose ${p.name}`}</Button>}
            </section>
          );
        })}
      </div>
      <section className="mt-16 grid gap-14 lg:grid-cols-2">
        <div><h2 className="mb-5 text-3xl">This month</h2>
          <ul className="space-y-4">{Object.entries(data.usage).filter(([, u]) => u.limit > 0).map(([k, u]) => <li key={k}><div className="flex justify-between gap-4"><span>{u.label}</span><span>{u.used} of {u.limit}</span></div><div className="mt-1.5 h-1 bg-line"><div className="h-full bg-ink" style={{ width: `${Math.min(100, (u.used / u.limit) * 100)}%` }} /></div></li>)}</ul>
        </div>
        <div><h2 className="mb-5 text-3xl">Payments</h2>
          {data.payments.length ? <ul className="divide-y divide-line">{data.payments.map((p) => <li key={p.id} className="flex justify-between gap-4 py-3"><span className="capitalize">{p.plan}<span className="block text-sm break-all normal-case text-smoke">{p.payment_id}</span></span><span className="text-right">{inr(p.amount_inr)}<span className="block text-sm text-smoke">{day(p.paid_at)}</span></span></li>)}</ul> : <p>No confirmed payments.</p>}
          {data.plan !== "free" && <Button variant="quiet" className="mt-5" onClick={() => setCancelling(true)}>End my plan now</Button>}
        </div>
      </section>
      <Confirm title="End your plan now?" open={cancelling} onClose={() => setCancelling(false)} action="End plan"
        onConfirm={async () => { try { await api("/billing/cancel", "POST"); await reload(); toast("You're on the Free plan"); } catch (e) { toast((e as ApiError).message, true); } }}>
        <p>You move to Free straight away and lose the remaining days. There&apos;s no need to do this to avoid a charge, because plans don&apos;t renew.</p>
      </Confirm>
    </>
  );
}
