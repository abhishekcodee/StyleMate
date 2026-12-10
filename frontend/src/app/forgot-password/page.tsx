import type { Metadata } from "next";
import { Suspense } from "react";
import { ForgotForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Reset password" };

export default function Page() {
  return (
    <AuthShell title="Reset your password" intro="We’ll email you a link.">
      <Suspense><ForgotForm /></Suspense>
    </AuthShell>
  );
}
