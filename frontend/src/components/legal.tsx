import { Brand } from "./brand";
import { SiteFooter } from "./site-footer";

export function Legal({ title, sections }: { title: string; sections: [string, string[]][] }) {
  return (
    <>
      <header className="mx-auto max-w-[90rem] px-5 py-6 md:px-10"><Brand className="text-ink" /></header>
      <main className="mx-auto max-w-2xl px-5 py-12 md:py-20">
        <h1 className="text-5xl md:text-6xl">{title}</h1>
        <p className="mt-4 text-smoke">Last updated 10 December 2026</p>
        {sections.map(([h, ps]) => <section key={h} className="mt-11"><h2 className="text-3xl">{h}</h2>{ps.map((p) => <p key={p} className="mt-3">{p}</p>)}</section>)}
      </main>
      <SiteFooter />
    </>
  );
}
