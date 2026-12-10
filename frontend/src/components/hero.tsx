"use client";
import { motion } from "framer-motion";
import { useState } from "react";
import { ButtonLink, SwatchChip } from "./ui";

const PHOTO = "https://images.unsplash.com/photo-1701365676249-9d7ab5022dec?w=2000&q=80&auto=format";
// Outline of the kurta in the photograph, in an 800 x 640 frame.
const KURTA =
  "M374 249 C368 258 362 266 357 270 C347 276 336 279 326 282 C314 286 304 289 294 293 C282 297 274 301 268 307 C260 313 256 319 252 328 C241 385 230 440 227 490 C225 540 225 590 227 640 L500 640 L500 585 C508 560 520 520 526 470 C532 420 533 370 526 338 C520 322 505 314 490 307 C476 300 462 294 455 288 L455 279 L448 287 L434 301 C430 296 426 292 420 289 C406 283 388 268 374 249 Z";
const CLOTH = [
  { name: "Original", hex: "" },
  { name: "Bottle green", hex: "#1f5a45" },
  { name: "Rust", hex: "#b4532f" },
  { name: "Ink blue", hex: "#24365f" },
  { name: "Ivory", hex: "#f7f0df" },
  { name: "Maroon", hex: "#7a1f32" },
  { name: "Charcoal", hex: "#3d3d40" },
  { name: "Teal", hex: "#1d6f74" },
];

function Portrait({ hex, viewBox, className, id }: { hex: string; viewBox: string; className: string; id: string }) {
  return (
    <svg
      viewBox={viewBox}
      preserveAspectRatio="xMidYMin slice"
      className={className}
      role="img"
      aria-label="Man in a kurta against a plain champagne wall"
    >
      <defs>
        <clipPath id={`${id}-clip`}>
          <path d={KURTA} />
        </clipPath>
        {/* Turns the real cloth into pale grey, so its own folds shade the new color. */}
        <filter id={`${id}-cloth`} colorInterpolationFilters="sRGB">
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncR type="linear" slope="1.75" intercept="-0.46" />
            <feFuncG type="linear" slope="1.75" intercept="-0.46" />
            <feFuncB type="linear" slope="1.75" intercept="-0.46" />
          </feComponentTransfer>
        </filter>
      </defs>
      {/* The wall continues to the left as a mirror image, which leaves room for the headline. */}
      <image href={PHOTO} width="800" height="640" transform="scale(-1 1)" />
      <image href={PHOTO} width="800" height="640" />
      <g
        clipPath={`url(#${id}-clip)`}
        style={{ isolation: "isolate", opacity: hex ? 1 : 0, transition: "opacity .35s" }}
      >
        <image href={PHOTO} width="800" height="640" filter={`url(#${id}-cloth)`} />
        <rect
          width="800"
          height="640"
          style={{ fill: hex || "#f3dfa0", mixBlendMode: "multiply", transition: "fill .45s" }}
        />
      </g>
    </svg>
  );
}

export function Hero({ headline, subtitle }: { headline: string; subtitle: string }) {
  const [pick, setPick] = useState(CLOTH[1]);
  return (
    <section className="relative bg-[#dcc89c] lg:min-h-[min(100dvh,56rem)]">
      <Portrait id="hero-wide" hex={pick.hex} viewBox="-215 30 850 490" className="absolute inset-0 hidden size-full lg:block" />
      <Portrait id="hero-tall" hex={pick.hex} viewBox="190 25 380 330" className="block h-[44dvh] min-h-72 w-full sm:aspect-[38/31] sm:h-auto lg:hidden" />
      <div className="relative mx-auto flex max-w-[90rem] flex-col justify-between gap-8 px-5 pt-5 pb-10 md:px-10 lg:min-h-[min(100dvh,56rem)] lg:pt-36 lg:pb-12">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8 }} className="max-w-[36rem]">
          <h1 className="text-[clamp(2.7rem,5.6vw,5.4rem)] leading-[0.98]">{headline}</h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-ink/85">{subtitle}</p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <ButtonLink href="/register" className="min-h-13 px-7">Start Your Style Journey</ButtonLink>
            <ButtonLink href="#how" variant="quiet">See how it works</ButtonLink>
          </div>
        </motion.div>
        <div className="order-first lg:order-none">
          <p className="mb-2 text-sm text-ink/80">
            Change his kurta: <span className="font-medium text-ink">{pick.name}</span>
          </p>
          <div className="flex gap-1 xs:gap-1.5">
            {CLOTH.map((c) => (
              <SwatchChip
                key={c.name}
                swatch={{ name: c.name, hex: c.hex || "#eed993" }}
                size="fit"
                selected={c === pick}
                onClick={() => setPick(c)}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
