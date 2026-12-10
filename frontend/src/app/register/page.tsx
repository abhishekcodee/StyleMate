import type { Metadata } from "next";
import { Suspense } from "react";
import { RegisterForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Create account" };

export default function Page() {
  return (
    <AuthShell title="Let’s find your style" intro="Free to start. No card needed.">
      <Suspense><RegisterForm /></Suspense>
    </AuthShell>
  );
}
