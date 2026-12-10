"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import type { GuideSeason } from "@/lib/types";
import { Garment } from "./garment";
import { SwatchChip } from "./ui";

type Look = { title: string; why: string; pieces: [type: string, name: string, hex: string][] };
const LOOKS: Record<string, Look> = {
  Interview: {
    title: "Calm, pressed, prepared",
    why: "A pale blue shirt keeps attention on your face, and charcoal is softer than black in daylight. Belt and shoes share one brown, so nothing distracts.",
    pieces: [["shirt", "Pale blue shirt", "#bcd0e4"], ["trousers", "Charcoal trousers", "#3b3c40"], ["loafers", "Dark brown loafers", "#4b2c1b"], ["watch", "Steel watch", "#b9bcc0"], ["belt", "Dark brown belt", "#4b2c1b"]],
  },
  Wedding: {
    title: "Evening sangeet",
    why: "Bottle green and ivory are festive without matching the wedding party. The tan sandals and gold-tone watch keep the rest warm.",
    pieces: [["kurta", "Ivory silk kurta", "#f3ead6"], ["waistcoat", "Bottle green waistcoat", "#1f5a45"], ["joggers", "Ivory churidar", "#efe5d0"], ["sandals", "Tan kolhapuris", "#a8703f"], ["watch", "Gold-tone watch", "#c6a052"]],
  },
  "Date night": {
    title: "Easy, but on purpose",
    why: "Rust brings warmth near the face under low light. Dark denim sharpens it, and suede boots keep it relaxed.",
    pieces: [["polo", "Rust knit polo", "#b4532f"], ["trousers", "Indigo jeans", "#26334f"], ["boots", "Sand suede boots", "#b7986c"], ["watch", "Leather-strap watch", "#6a4429"], ["bracelet", "Silver cuff", "#b9bcc0"]],
  },
  College: {
    title: "A full day of lectures",
    why: "Quiet colors that mix with everything else you own. The olive layer comes off when the afternoon heats up.",
    pieces: [["tshirt", "White T-shirt", "#f7f6f1"], ["jacket", "Olive overshirt", "#6b6a34"], ["trousers", "Stone chinos", "#cfc0a1"], ["sneakers", "White sneakers", "#f4f4f1"], ["bag", "Black tote", "#232323"]],
  },
};

export function SampleLooks() {
  const [name, setName] = useState("Wedding");
  const look = LOOKS[name];
  return (
    <div>
      <div role="group" aria-label="Occasion" className="flex gap-6 overflow-x-auto border-b border-ink/15">
        {Object.keys(LOOKS).map((k) => (
          <button
            key={k}
            onClick={() => setName(k)}
            aria-pressed={k === name}
            className={`shrink-0 border-b-2 py-3 text-lg ${k === name ? "border-ink text-ink" : "border-transparent text-smoke hover:text-ink"}`}
          >
            {k}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={name}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="grid gap-10 pt-10 lg:grid-cols-[1fr_20rem]"
        >
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-5">
            {look.pieces.map(([type, label, hex]) => (
              <li key={label}>
                <Garment type={type} hex={hex} className="mx-auto h-36 w-full md:h-44" />
                <p className="mt-3 text-center text-sm">{label}</p>
              </li>
            ))}
          </ul>
          <div>
            <h3 className="text-3xl">{look.title}</h3>
            <p className="mt-4">{look.why}</p>
            <p className="mt-5 text-sm text-smoke">A sample look we wrote. Yours are built from your profile.</p>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export function SeasonPicker({ guide }: { guide: GuideSeason[] }) {
  const [n, setN] = useState(1);
  const s = guide[n];
  return (
    <div>
      <div className="grid grid-cols-6 gap-1.5 sm:gap-3">
        {s.best.map((c) => (
          <div key={c.name}>
            <SwatchChip swatch={c} size="lg" />
            <p className="mt-2 hidden text-sm text-white/80 sm:block">{c.name}</p>
          </div>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2" role="group" aria-label="Seasonal palette">
        {guide.map((g, i) => (
          <button
            key={g.season}
            onClick={() => setN(i)}
            aria-pressed={i === n}
            className={`border-b py-2 font-display text-2xl ${i === n ? "border-champagne text-champagne" : "border-transparent text-white/65 hover:text-white"}`}
          >
            {g.title}
          </button>
        ))}
      </div>
      <p className="mt-4 text-white/80">
        {s.summary} Often suggested for {s.undertone} undertones.
      </p>
    </div>
  );
}
