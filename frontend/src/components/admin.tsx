"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { type ApiError, useApi, useMe } from "@/lib/api";
import NotFound from "@/app/not-found";
import { Brand } from "./brand";
import { useToast } from "./providers";
import { Button, Loading, Problem } from "./ui";

const NAV = [["Overview", ""], ["Users", "users"], ["AI usage", "usage"], ["Payments", "payments"], ["Products", "products"], ["Categories", "categories"], ["Website", "content"], ["Plans", "plans"], ["Reviews", "reviews"], ["Errors", "errors"], ["System", "system"]];

/** Presentation only. Every /api/admin route checks the role on the server and answers 404 to everyone else. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { data: me, error } = useMe();
  if (error && error.status !== 401) return <main className="mx-auto max-w-xl p-10"><Problem error={error} /></main>;
  if (!me && !error) return <Loading />;
  if (!me?.is_admin) return <NotFound />;
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[14rem_1fr]">
      <header className="on-dark bg-ink px-5 py-5 text-white lg:py-8">
        <Brand href="/admin" className="text-white" /><p className="text-white/65">Administration</p>
        <nav aria-label="Administration" className="mt-5 flex flex-wrap gap-x-5 gap-y-1 lg:mt-10 lg:block lg:space-y-1">
          {NAV.map(([label, slug]) => { const href = slug ? `/admin/${slug}` : "/admin"; return <Link key={slug} href={href} aria-current={path === href ? "page" : undefined} className="block shrink-0 py-1.5 text-white/70 hover:text-white aria-[current=page]:text-champagne">{label}</Link>; })}
          <Link href="/app" className="block shrink-0 py-1.5 text-white/70 hover:text-white lg:pt-8">Back to the app</Link>
        </nav>
      </header>
      <main className="min-w-0 px-5 py-8 md:px-10 md:py-10">{children}</main>
    </div>
  );
}

export const Title = ({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) => <div className="mb-8 flex flex-wrap items-center justify-between gap-4"><h1 className="text-4xl">{children}</h1>{action}</div>;

/** Loads an admin resource and hands it to the view, with loading and error states in one place. */
export function Load<T>({ path, children }: { path: string; children: (data: T, reload: () => Promise<unknown>) => React.ReactNode }) {
  const { data, error, mutate } = useApi<T>(path, { keepPreviousData: true });
  if (error) return <Problem error={error} onRetry={() => mutate()} />;
  return data === undefined ? <Loading /> : <>{children(data, () => mutate())}</>;
}

export function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="border border-dashed border-ink/25 p-8">{empty}</p>;
  return (
    <div className="overflow-x-auto bg-white"><table className="w-full text-left text-[0.95rem]">
      <thead><tr className="border-b border-ink">{head.map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium whitespace-nowrap text-ink">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line align-middle">{r.map((c, j) => <td key={j} className="px-4 py-3">{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (n: number) => void }) {
  return <div className="mt-5 flex items-center gap-4"><Button variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button><span>Page {page} of {pages}, {total} in total</span><Button variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button></div>;
}

export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await fn(); toast(done); return true; } catch (e) { toast((e as ApiError).message, true); return false; } finally { setBusy(false); }
  };
  return { busy, run };
}
