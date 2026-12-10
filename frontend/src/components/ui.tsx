"use client";
import Link from "next/link";
import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import type { ApiError } from "@/lib/api";
import type { Swatch } from "@/lib/types";

const VARIANTS = {
  solid: "bg-ink text-white hover:bg-charcoal",
  champagne: "bg-champagne text-ink hover:bg-white",
  outline: "border border-ink/25 text-ink hover:border-ink",
  quiet: "text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink !px-1",
  danger: "bg-danger text-white hover:bg-danger/85",
};
const base = "inline-flex min-h-11 items-center justify-center gap-2 px-5 py-2.5 text-[0.95rem] font-medium transition-colors disabled:opacity-45";
type Look = { variant?: keyof typeof VARIANTS };

export function Button({ variant = "solid", busy, children, className = "", ...rest }: ComponentProps<"button"> & Look & { busy?: boolean }) {
  return (
    <button type="button" {...rest} disabled={rest.disabled || busy} aria-busy={busy} className={`${base} ${VARIANTS[variant]} ${className}`}>
      {busy && <Needle className="size-4" />}
      {children}
    </button>
  );
}
export function ButtonLink({ variant = "solid", className = "", ...rest }: ComponentProps<typeof Link> & Look) {
  return <Link {...rest} className={`${base} ${VARIANTS[variant]} ${className}`} />;
}

/** Running stitch in a circle: the loading mark used everywhere. */
export function Needle({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <circle cx="24" cy="24" r="19" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="stitch" />
    </svg>
  );
}
export function Loading({ label = "Loading", steps }: { label?: string; steps?: string[] }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!steps) return;
    const t = setInterval(() => setN((x) => Math.min(x + 1, steps.length - 1)), 7000);
    return () => clearInterval(t);
  }, [steps]);
  return (
    <div role="status" className="flex flex-col items-center gap-4 px-6 py-16 text-center text-smoke">
      <Needle className="size-10 text-brass" />
      <p>{steps ? steps[n] : label}</p>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-sm text-smoke">{hint}</span>}
    </label>
  );
}
export function Select({ options, empty, ...rest }: ComponentProps<"select"> & { options: Record<string, string>; empty?: string }) {
  return (
    <select {...rest} className="field">
      {empty !== undefined && <option value="">{empty}</option>}
      {Object.entries(options).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
export function Check({ children, ...rest }: ComponentProps<"input">) {
  return (
    <label className="flex cursor-pointer gap-3 text-[0.95rem]">
      <input type="checkbox" {...rest} className="mt-1 size-4 shrink-0 accent-black" />
      <span>{children}</span>
    </label>
  );
}
/** Pick one (value is a string) or several (value is an array). */
export function Choices({ legend, options, value, onChange, hideLegend }: {
  legend: string; options: string[] | Record<string, string>; value: string | string[]; onChange: (v: never) => void; hideLegend?: boolean;
}) {
  const entries = Array.isArray(options) ? options.map((o) => [o, o]) : Object.entries(options);
  const many = Array.isArray(value);
  const set = onChange as (v: unknown) => void;
  return (
    <fieldset>
      <legend className={hideLegend ? "sr-only" : "mb-2 text-sm font-medium text-ink"}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {entries.map(([v, label]) => {
          const on = many ? value.includes(v) : value === v;
          return (
            <button key={v} type="button" aria-pressed={on}
              onClick={() => set(many ? (on ? value.filter((x) => x !== v) : [...value, v]) : on ? "" : v)}
              className={`min-h-10 border px-3.5 py-1.5 text-[0.95rem] transition-colors ${on ? "border-ink bg-ink text-white" : "border-line bg-white text-charcoal hover:border-ink"}`}>
              {label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function SwatchChip({ swatch, size = "md", selected, onClick }: {
  swatch: Swatch; size?: "xs" | "sm" | "fit" | "md" | "lg"; selected?: boolean; onClick?: () => void;
}) {
  const dims = { xs: "h-8 w-6", sm: "h-12 w-10", fit: "h-11 w-9 xs:h-12 xs:w-10", md: "h-20 w-16", lg: "h-28 w-full" }[size];
  const cut = (
    <span className={`block transition-transform duration-200 ${selected ? "-translate-y-1.5" : ""} [filter:drop-shadow(0_0_0.5px_#000a)_drop-shadow(0_0_0.5px_#0008)]`}>
      <span className={`pinked block ${dims}`} style={{ backgroundColor: swatch.hex }} />
    </span>
  );
  if (!onClick) return <span title={swatch.name} className="block shrink-0">{cut}</span>;
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} aria-label={swatch.name} title={swatch.name}
      className={`shrink-0 pb-1 hover:[&>span]:-translate-y-1 ${selected ? "border-b-2 border-ink" : "border-b-2 border-transparent"}`}>
      {cut}
    </button>
  );
}
export function SwatchRow({ colors }: { colors: Swatch[] }) {
  return <div className="flex gap-1">{colors.map((c, i) => <SwatchChip key={i} swatch={c} size="xs" />)}</div>;
}

export function PageHead({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 md:mb-12">
      <div className="max-w-2xl">
        <h1 className="text-4xl md:text-5xl">{title}</h1>
        {children && <p className="mt-3 text-lg text-smoke">{children}</p>}
      </div>
      {action}
    </header>
  );
}
export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 border border-dashed border-ink/25 p-7 md:p-12">
      <h2 className="text-2xl md:text-3xl">{title}</h2>
      <p className="max-w-lg text-smoke">{children}</p>
      {action}
    </div>
  );
}

/** One place that turns API failures into something the member can act on. */
export function Problem({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  const upgrade = error.code === "quota_exceeded";
  const offline = error.code === "integration_unavailable";
  return (
    <div role="alert" className={`flex flex-col items-start gap-3 p-6 ${upgrade || offline ? "bg-champagne/45" : "border border-danger/40 bg-white"}`}>
      <p className="font-display text-xl text-ink">
        {upgrade ? "That needs a different plan" : offline ? "Not connected yet" : "That didn't work"}
      </p>
      <p className="max-w-xl">{error.message}</p>
      {upgrade && <ButtonLink href="/app/plan">Compare plans</ButtonLink>}
      {!upgrade && !offline && onRetry && <Button variant="outline" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function Modal({ title, open, onClose, children, wide }: {
  title: string; open: boolean; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (open && el && !el.open) el.showModal();
    if (!open && el?.open) el.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}
      className={`m-auto max-h-[92dvh] w-[min(94vw,var(--w))] overflow-y-auto bg-paper text-charcoal backdrop:bg-black/60 ${wide ? "[--w:56rem]" : "[--w:34rem]"}`}>
      {open && (
        <div className="p-6 md:p-8">
          <div className="mb-6 flex items-start justify-between gap-4">
            <h2 id={id} className="text-3xl">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="-m-2 p-2 text-smoke hover:text-ink"><X className="size-5" /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
export function Confirm({ title, open, onClose, onConfirm, action, children }: {
  title: string; open: boolean; onClose: () => void; onConfirm: () => Promise<unknown>; action: string; children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={title} open={open} onClose={onClose}>
      <div className="mb-7">{children}</div>
      <div className="flex flex-wrap gap-3">
        <Button variant="danger" busy={busy} onClick={async () => { setBusy(true); try { await onConfirm(); onClose(); } finally { setBusy(false); } }}>{action}</Button>
        <Button variant="outline" onClick={onClose}>Keep it</Button>
      </div>
    </Modal>
  );
}
