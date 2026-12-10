import type { Metadata } from "next";
import { AdminShell } from "@/components/admin";

export const metadata: Metadata = { title: { absolute: "STYLEMATE AI" }, robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
