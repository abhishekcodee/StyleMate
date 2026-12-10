import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Log in" };

export default function Page() {
  return (
    <AuthShell title="Welcome back" intro="Your wardrobe is where you left it.">
      <Suspense><LoginForm /></Suspense>
    </AuthShell>
  );
}
