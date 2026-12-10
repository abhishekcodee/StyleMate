"use client";
import { Check } from "@/components/ui";
import { useMe, useSite } from "@/lib/api";

/** Whether this member can use the AI stylist on their wardrobe right now. */
export function useWardrobeAi() {
  const { data: me } = useMe();
  const { data: site } = useSite();
  const usage = me?.usage.wardrobe_ai;
  return { available: !!site?.features.ai && !!me && me.plan.limits.wardrobe_ai > 0, connected: !!site?.features.ai, usage };
}

/** "Use the AI stylist" switch, or a plain note on what the free rules engine does instead. */
export function AiSwitch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const { available, connected, usage } = useWardrobeAi();
  if (!available) {
    return <p className="max-w-2xl text-sm text-smoke">{connected ? "AI wardrobe styling is part of the Pro and Premium plans. " : "The AI stylist isn't connected yet. "}You get results from STYLEMATE&apos;s color and style rules, worked out only from the clothes you own.</p>;
  }
  return (
    <div>
      <Check checked={value} onChange={(e) => onChange(e.target.checked)}>Use the AI stylist</Check>
      {usage && <p className="mt-1 pl-7 text-sm text-smoke">{usage.used} of {usage.limit} AI wardrobe requests used this month. Without AI, color and style rules are used.</p>}
    </div>
  );
}
