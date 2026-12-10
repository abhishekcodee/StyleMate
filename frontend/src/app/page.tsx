import Image from "next/image";
import { Check } from "lucide-react";
import { Brand } from "@/components/brand";
import { Garment } from "@/components/garment";
import { Hero } from "@/components/hero";
import { SampleLooks, SeasonPicker } from "@/components/samples";
import { SiteFooter } from "@/components/site-footer";
import { ButtonLink } from "@/components/ui";
import { inr } from "@/lib/options";
import type { GuideSeason, Site } from "@/lib/types";

export const dynamic = "force-dynamic";

async function load<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${process.env.API_URL ?? "http://localhost:8000"}/api${path}`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(6000),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null; // the page still works; sections that need live data say so
  }
}

const photo = (id: string) => `https://images.unsplash.com/photo-${id}?w=1600&q=80&auto=format`;
const wrap = "mx-auto max-w-[90rem] px-5 md:px-10";
const NAV = [["Colors", "#colors"], ["Outfits", "#outfits"], ["Try-on", "#try-on"], ["Wardrobe", "#wardrobe"], ["Pricing", "#pricing"]];
const STEPS = [
  ["Tell us how you dress", "Your style, sizes, budget and the occasions you dress for. Skip anything you like."],
  ["Add one photo", "Upload or use your camera, in daylight. We read visible coloring only, after you agree."],
  ["Get dressed", "Colors, complete outfits and pairings from your own wardrobe, with the reason for each."],
];
const PAIRS: [string, string, string][] = [
  ["trousers", "Beige chinos", "#d8c4a0"], ["trousers", "Black trousers", "#1d1d1f"], ["sneakers", "White sneakers", "#f5f5f2"],
  ["loafers", "Brown loafers", "#70431f"], ["watch", "Silver watch", "#b9bcc0"], ["belt", "Brown belt", "#70431f"],
];
const FITTING = [["blazer", "#7a1f32", "Maroon blazer"], ["kurta", "#f7f0df", "Ivory kurta"]];

export default async function Home() {
  const [site, guide] = await Promise.all([load<Site>("/site"), load<GuideSeason[]>("/colors/guide")]);
  return (
    <>
      {site?.notice && <p className="bg-ink px-5 py-2.5 text-center text-sm text-white">{site.notice}</p>}
      <div className="relative">
        <header className="absolute inset-x-0 top-0 z-20">
          <div className={`${wrap} flex h-16 items-center justify-between gap-4 lg:h-20`}>
            <Brand className="text-ink" />
            <nav aria-label="Main" className="hidden gap-8 text-ink lg:flex">
              {NAV.map(([label, href]) => (
                <a key={href} href={href} className="underline-offset-8 hover:underline">{label}</a>
              ))}
            </nav>
            <div className="flex items-center gap-1 sm:gap-2">
              <ButtonLink href="/login" variant="quiet" className="!px-2 no-underline">Login</ButtonLink>
              <ButtonLink href="/register" className="!px-4">Get Started</ButtonLink>
            </div>
          </div>
        </header>
        <Hero
          headline={site?.landing?.headline ?? "Your Personal AI Fashion Stylist"}
          subtitle={site?.landing?.subtitle ?? "Add a photo and a few preferences. STYLEMATE suggests the colors, outfits, shoes and accessories that work for you."}
        />
      </div>

      <main>
        <section id="how" className={`${wrap} py-20 md:py-28`}>
          <h2 className="max-w-3xl text-4xl md:text-6xl">Discover your style. Dress with confidence.</h2>
          <ol className="mt-12 grid gap-10 md:mt-16 md:grid-cols-3 md:gap-12">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="border-t border-ink pt-5">
                <span className="font-display text-5xl text-brass">{i + 1}</span>
                <h3 className="mt-6 text-2xl">{title}</h3>
                <p className="mt-3 max-w-sm">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="colors" className="on-dark bg-ink text-white">
          <div className="mx-auto grid max-w-[90rem] lg:grid-cols-2">
            <div className="relative min-h-[110vw] sm:min-h-[70vw] lg:min-h-[48rem]">
              <Image
                src={photo("1788500657759-6af4660f20eb")}
                alt="Woman in a grey waistcoat and trousers, seated against a dark studio wall"
                fill
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="object-cover object-top"
              />
            </div>
            <div className="flex flex-col justify-center gap-10 px-5 py-16 md:px-10 lg:px-16">
              <div>
                <h2 className="text-4xl text-white md:text-5xl">The right color does half the work</h2>
                <p className="mt-5 max-w-lg text-lg text-white/80">
                  Your report suggests your undertone, best colors, neutrals and accents, and the shades that may fight
                  with your face. Lighting changes what a camera sees, so it also tells you how sure it is.
                </p>
              </div>
              {guide && <SeasonPicker guide={guide} />}
            </div>
          </div>
        </section>

        <section id="outfits" className={`${wrap} py-20 md:py-28`}>
          <h2 className="max-w-3xl text-4xl md:text-6xl">Whole outfits, down to the belt</h2>
          <p className="mt-5 mb-10 max-w-xl text-lg">
            Pick an occasion and get several complete looks, each with alternatives and a plain reason why it works.
          </p>
          <SampleLooks />
        </section>

        <section id="try-on" className="bg-champagne">
          <div className={`${wrap} grid items-center gap-12 py-20 md:py-28 lg:grid-cols-[1fr_1.1fr]`}>
            <div>
              <h2 className="text-4xl md:text-6xl">See it on you first</h2>
              <p className="mt-5 max-w-lg text-lg">
                Choose your photo and a garment: a picture from any shop, something you own, or a description. A
                dedicated try-on model redraws it on you and keeps your face and pose as closely as it can.
              </p>
              <p className="mt-4 max-w-lg">
                Shirts, T-shirts, jeans, trousers, jackets, dresses and traditional wear. It shows look and color, not size.
              </p>
              <ButtonLink href="/register" className="mt-8">Create your account</ButtonLink>
            </div>
            <div className="grid min-w-0 grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-4">
              <div className="relative aspect-[3/4]">
                <Image src={photo("1787435946842-a01a34946d8a")} alt="Man in a black suit posing against a white wall" fill sizes="(min-width: 1024px) 30vw, 60vw" className="object-cover" />
              </div>
              <div className="flex flex-col gap-4">
                {FITTING.map(([type, hex, label]) => (
                  <div key={label} className="flex flex-1 flex-col items-center justify-center bg-paper p-4">
                    <Garment type={type} hex={hex} className="h-28 max-w-full md:h-40" />
                    <p className="mt-3 text-sm">{label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="wardrobe" className={`${wrap} grid gap-12 py-20 md:py-28 lg:grid-cols-[1.1fr_1fr] lg:gap-20`}>
          <div className="relative min-h-[26rem] lg:order-last lg:min-h-full">
            <Image src={photo("1551232864-3f0890e580d9")} alt="Jackets and shirts hanging on a black clothes rail" fill sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />
          </div>
          <div>
            <h2 className="text-4xl md:text-6xl">You already own more outfits than you think</h2>
            <p className="mt-5 max-w-lg text-lg">
              Photograph your clothes once. STYLEMATE identifies each piece and pairs it with the rest.
            </p>
            <div className="mt-10 grid grid-cols-[7rem_1fr] items-center gap-6 border-t border-ink/15 pt-8 sm:grid-cols-[9rem_1fr]">
              <div>
                <Garment type="shirt" hex="#1f2d4d" className="w-full" />
                <p className="mt-3 text-center text-sm">Navy shirt</p>
              </div>
              <ul className="grid grid-cols-3 gap-x-3 gap-y-5">
                {PAIRS.map(([type, label, hex]) => (
                  <li key={label}>
                    <Garment type={type} hex={hex} className="mx-auto h-16 sm:h-20" />
                    <p className="mt-2 text-center text-sm">{label}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="reviews" className="border-t border-ink/15">
          <div className={`${wrap} py-20 md:py-24`}>
            <h2 className="text-4xl md:text-5xl">What members say</h2>
            {site?.testimonials.length ? (
              <div className="mt-12 grid gap-12 md:grid-cols-2">
                {site.testimonials.map((t) => (
                  <figure key={t.quote}>
                    <blockquote className="font-display text-2xl leading-snug text-ink md:text-3xl">“{t.quote}”</blockquote>
                    <figcaption className="mt-4">{t.display_name}</figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <p className="mt-5 max-w-xl text-lg">
                No reviews yet. We only publish words written by real members, so this space is waiting for yours.
              </p>
            )}
          </div>
        </section>

        <section id="pricing" className="bg-white">
          <div className={`${wrap} py-20 md:py-28`}>
            <h2 className="text-4xl md:text-6xl">Start free. Pay when it earns its place.</h2>
            <p className="mt-5 max-w-xl text-lg">Each payment covers 30 days. Nothing renews by itself.</p>
            {site ? (
              <div className="mt-12 grid lg:grid-cols-3">
                {site.plans.map((p) => {
                  const dark = p.code === "pro";
                  return (
                    <div key={p.code} className={`flex flex-col p-7 md:p-9 ${dark ? "on-dark bg-ink text-white" : "border border-line"}`}>
                      <h3 className={`text-3xl ${dark ? "text-white" : ""}`}>{p.name}</h3>
                      <p className={`mt-1 ${dark ? "text-white/75" : "text-smoke"}`}>{p.tagline}</p>
                      <p className="mt-7 font-display text-5xl">
                        {inr(p.price_inr)}
                        {p.price_inr > 0 && <span className="ml-2 font-sans text-base">for 30 days</span>}
                      </p>
                      <ul className="my-8 flex-1 space-y-3">
                        {p.features.map((f) => (
                          <li key={f} className="flex gap-3">
                            <Check className={`mt-1 size-4 shrink-0 ${dark ? "text-champagne" : "text-brass"}`} aria-hidden />
                            {f}
                          </li>
                        ))}
                      </ul>
                      <ButtonLink href="/register" variant={dark ? "champagne" : "outline"}>
                        {p.price_inr ? `Start with ${p.name}` : "Start free"}
                      </ButtonLink>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-10 border border-line p-6">Prices can&apos;t be loaded right now. Refresh in a moment.</p>
            )}
          </div>
        </section>

        {!!site?.landing?.faqs.length && (
          <section id="faq" className={`${wrap} grid gap-10 py-20 md:py-28 lg:grid-cols-[1fr_2fr]`}>
            <h2 className="text-4xl md:text-5xl">Questions worth asking</h2>
            <div className="border-t border-ink/20">
              {site.landing.faqs.map((f) => (
                <details key={f.question} className="group border-b border-ink/20">
                  <summary className="flex list-none items-center justify-between gap-6 py-5 text-lg font-medium text-ink [&::-webkit-details-marker]:hidden">
                    {f.question}
                    <span aria-hidden className="text-2xl font-light transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="max-w-2xl pb-6">{f.answer}</p>
                </details>
              ))}
            </div>
          </section>
        )}

        <section className="on-dark bg-ink">
          <div className={`${wrap} flex flex-wrap items-end justify-between gap-8 py-20 md:py-28`}>
            <h2 className="max-w-2xl text-4xl text-white md:text-6xl">Tomorrow morning, know what to wear</h2>
            <ButtonLink href="/register" variant="champagne" className="min-h-13 px-7">Start Your Style Journey</ButtonLink>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
