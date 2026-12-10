"use client";
import { Bell, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { mutate as mutateAll } from "swr";
import { api, type ApiError, useApi, useMe, useSite } from "@/lib/api";
import { when } from "@/lib/options";
import { Brand } from "./brand";
import { useToast } from "./providers";
import { Loading, Modal, Problem } from "./ui";

const NAV = [
  ["Today", "/app"], ["Colors", "/app/colors"], ["Outfits", "/app/outfits"], ["My Wardrobe", "/app/wardrobe"],
  ["Try-on", "/app/try-on"], ["Assistant", "/app/assistant"], ["Shop", "/app/shop"],
];
const MORE = [["Your photo", "/app/photo"], ["Saved looks", "/app/saved"], ["Style report", "/app/report"], ["Plan", "/app/plan"], ["Settings", "/app/settings"]];
type Note = { id: string; title: string; body: string; read: boolean; created_at: string };

export function MemberShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const toast = useToast();
  const { data: me, error, mutate } = useMe();
  const { data: site } = useSite();
  const { data: notes, mutate: reloadNotes } = useApi<Note[]>(me ? "/me/notifications" : null);
  const [menu, setMenu] = useState(false);
  const [bell, setBell] = useState(false);
  const signedOut = error?.status === 401;

  useEffect(() => {
    if (signedOut) router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [signedOut, router, path]);

  const logout = async () => {
    try {
      await api("/auth/logout", "POST");
      await mutateAll(() => true, undefined, { revalidate: false });
      router.replace("/login");
    } catch (e) {
      toast((e as ApiError).message, true);
    }
  };
  const openBell = () => {
    setBell(true);
    if (notes?.some((n) => !n.read)) api("/me/notifications/read", "POST").then(() => reloadNotes(), () => {});
  };

  if (error && !signedOut && !me) return <main className="mx-auto max-w-xl px-5 py-20"><Problem error={error} onRetry={() => mutate()} /></main>;
  if (!me || signedOut) return <Loading label="Opening your wardrobe" />;

  const more = me.is_admin ? [...MORE, ["Admin", "/admin"]] : MORE;
  const current = (href: string) => (path === href ? "page" as const : undefined);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-paper">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center justify-between gap-6 px-5 md:px-10">
          <Brand href="/app" className="text-ink" />
          <nav aria-label="Main" className="hidden h-full gap-6 xl:gap-8 lg:flex">
            {NAV.map(([label, href]) => (
              <Link key={href} href={href} aria-current={current(href)} className="flex items-center border-b-2 border-transparent text-smoke hover:text-ink aria-[current=page]:border-ink aria-[current=page]:text-ink">{label}</Link>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <button onClick={openBell} aria-label={`Notifications${notes?.some((n) => !n.read) ? ", new" : ""}`} className="relative p-2.5 text-ink">
              <Bell className="size-5" />
              {notes?.some((n) => !n.read) && <span className="absolute top-2 right-2 size-2 rounded-full bg-danger" />}
            </button>
            <button onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label={menu ? "Close menu" : "Open menu"} className="p-2.5 text-ink">{menu ? <X className="size-5" /> : <Menu className="size-5" />}</button>
          </div>
        </div>
        {menu && (
          <div className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-line bg-paper shadow-[0_20px_30px_-20px_rgb(0_0_0/0.25)]">
            <div className="mx-auto grid max-w-[90rem] gap-8 px-5 py-8 md:grid-cols-2 md:px-10">
              <nav aria-label="All pages" className="grid grid-cols-2 gap-x-6">
                {[...NAV, ...more].map(([label, href]) => (
                  <Link key={href} href={href} onClick={() => setMenu(false)} aria-current={current(href)} className="py-2 font-display text-2xl text-ink underline-offset-8 hover:underline aria-[current=page]:text-brass">{label}</Link>
                ))}
              </nav>
              <div className="border-t border-line pt-6 md:border-t-0 md:border-l md:pt-0 md:pl-8">
                <p className="font-medium text-ink">{me.name}</p>
                <p className="break-all text-smoke">{me.email}</p>
                <p className="mt-3">{me.plan.name} plan</p>
                <button onClick={logout} className="mt-4 font-medium text-ink underline underline-offset-4">Log out</button>
              </div>
            </div>
          </div>
        )}
      </header>
      {site?.notice && <p className="bg-champagne px-5 py-2 text-center text-sm text-ink">{site.notice}</p>}
      <main className="mx-auto w-full max-w-[90rem] flex-1 px-5 py-9 md:px-10 md:py-14">{children}</main>
      <Modal title="Notifications" open={bell} onClose={() => setBell(false)}>
        {notes?.length ? (
          <ul className="divide-y divide-line">
            {notes.map((n) => <li key={n.id} className="py-4"><p className="font-medium text-ink">{n.title}</p><p>{n.body}</p><p className="mt-1 text-sm text-smoke">{when(n.created_at)}</p></li>)}
          </ul>
        ) : <p>Nothing new. We&apos;ll tell you here when a try-on finishes or your plan changes.</p>}
      </Modal>
    </div>
  );
}
