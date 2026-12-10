import Link from "next/link";

export function Brand({ href = "/", className = "" }: { href?: string; className?: string }) {
  return <Link href={href} className={`font-display text-xl tracking-tight whitespace-nowrap ${className}`}>STYLEMATE AI</Link>;
}
