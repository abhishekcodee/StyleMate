"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { mutate } from "swr";
import { api, type ApiError, useSite } from "@/lib/api";
import type { Me } from "@/lib/types";
import { Button, ButtonLink, Field } from "./ui";

function useSubmit(action: (form: Record<string, string>) => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError("");
    try {
      await action(form);
    } catch (err) {
      setError((err as ApiError).message);
      setBusy(false);
    }
  };
  return { busy, error, onSubmit };
}

const Alert = ({ text }: { text: string }) =>
  text ? <p role="alert" className="border-l-2 border-danger bg-white px-4 py-3 text-danger">{text}</p> : null;
const link = "font-medium text-ink underline underline-offset-4";

async function enter(me: Me, go: (path: string) => void, next?: string | null) {
  await mutate(() => true, undefined, { revalidate: false }); // drop anything cached for another account
  await mutate("/me", me, { revalidate: false });
  go(!me.onboarded ? "/onboarding" : next && /^\/(app|admin)(\/|$)/.test(next) ? next : "/app");
}

export function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const { busy, error, onSubmit } = useSubmit(async (f) => enter(await api<Me>("/auth/login", "POST", f), router.replace, next));
  return (
    <form onSubmit={onSubmit} method="post" className="space-y-5">
      <Alert text={error} />
      <Field label="Email"><input name="email" type="email" required autoComplete="email" className="field" /></Field>
      <Field label="Password"><input name="password" type="password" required autoComplete="current-password" className="field" /></Field>
      <Button type="submit" busy={busy} className="w-full">Log in</Button>
      <p className="flex flex-wrap justify-between gap-3">
        <Link href="/forgot-password" className={link}>Forgot your password?</Link>
        <Link href="/register" className={link}>Create an account</Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const { data: site } = useSite();
  const { busy, error, onSubmit } = useSubmit(async (f) => enter(await api<Me>("/auth/register", "POST", f), router.replace));
  if (site && !site.registrations_open)
    return <p>New accounts are closed at the moment. <Link href="/login" className={link}>Log in</Link> if you already have one.</p>;
  return (
    <form onSubmit={onSubmit} method="post" className="space-y-5">
      <Alert text={error} />
      <Field label="Name"><input name="name" required maxLength={120} autoComplete="name" className="field" /></Field>
      <Field label="Email"><input name="email" type="email" required autoComplete="email" className="field" /></Field>
      <Field label="Password" hint="At least 10 characters"><input name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" className="field" /></Field>
      <Button type="submit" busy={busy} className="w-full">Create account</Button>
      <p className="text-sm text-smoke">By creating an account you agree to the <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.</p>
      <p>Already a member? <Link href="/login" className={link}>Log in</Link></p>
    </form>
  );
}

export function ForgotForm() {
  const [sent, setSent] = useState("");
  const { busy, error, onSubmit } = useSubmit(async (f) => {
    await api("/auth/forgot-password", "POST", f);
    setSent(f.email);
  });
  if (sent)
    return (
      <div className="space-y-5">
        <p>If an account exists for <strong>{sent}</strong>, a reset link is on its way. It works for 30 minutes.</p>
        <ButtonLink href="/login" variant="outline">Back to log in</ButtonLink>
      </div>
    );
  return (
    <form onSubmit={onSubmit} method="post" className="space-y-5">
      <Alert text={error} />
      <Field label="Email"><input name="email" type="email" required autoComplete="email" className="field" /></Field>
      <Button type="submit" busy={busy} className="w-full">Send reset link</Button>
      <p><Link href="/login" className={link}>Back to log in</Link></p>
    </form>
  );
}

const subscribe = () => () => {};
const hashToken = () => new URLSearchParams(location.hash.slice(1)).get("token") ?? "";

export function ResetForm() {
  const token = useSyncExternalStore(subscribe, hashToken, () => null);
  const [done, setDone] = useState(false);
  const { busy, error, onSubmit } = useSubmit(async ({ password }) => {
    await api("/auth/reset-password", "POST", { token, password });
    setDone(true);
  });
  if (done)
    return (
      <div className="space-y-5">
        <p>Your password has changed and every device has been signed out.</p>
        <ButtonLink href="/login">Log in</ButtonLink>
      </div>
    );
  if (token === "")
    return (
      <div className="space-y-5">
        <p>This link is incomplete. Open the full link from your email, or ask for a new one.</p>
        <ButtonLink href="/forgot-password">Get a new link</ButtonLink>
      </div>
    );
  return (
    <form onSubmit={onSubmit} method="post" className="space-y-5">
      <Alert text={error} />
      <Field label="New password" hint="At least 10 characters"><input name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" className="field" /></Field>
      <Button type="submit" busy={busy} className="w-full">Change password</Button>
    </form>
  );
}
