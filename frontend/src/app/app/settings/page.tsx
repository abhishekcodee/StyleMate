"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { mutate as mutateAll } from "swr";
import { AboutFields, FitFields, PracticalFields, TasteFields } from "@/components/profile-fields";
import { useToast } from "@/components/providers";
import { Button, Check, Field, Loading, Modal, PageHead, Select } from "@/components/ui";
import { api, type ApiError, useApi, useMe } from "@/lib/api";
import type { Me } from "@/lib/types";

const Section = ({ id, title, children }: { id: string; title: string; children: React.ReactNode }) => (
  <section id={id} className="grid scroll-mt-24 gap-6 border-t border-ink py-10 lg:grid-cols-[18rem_1fr]"><h2 className="text-3xl">{title}</h2><div className="max-w-2xl">{children}</div></section>
);

export default function SettingsPage() {
  const { data: me } = useMe();
  return <><PageHead title="Settings" />{me ? <Forms key={me.id} me={me} /> : <Loading />}</>;
}

function Forms({ me }: { me: Me }) {
  const router = useRouter();
  const toast = useToast();
  const { mutate } = useMe();
  const review = useApi<{ display_name: string; quote: string; approved: boolean } | null>("/me/testimonial");
  const [name, setName] = useState(me.name);
  const [profile, setProfile] = useState(me.profile);
  const [privacy, setPrivacy] = useState(me.privacy);
  const [busy, setBusy] = useState("");
  const [deleting, setDeleting] = useState(false);
  const patch = (p: Partial<typeof profile>) => setProfile((v) => ({ ...v, ...p }));
  const run = (key: string, done: string, fn: (form: HTMLFormElement) => Promise<unknown>) => async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(key);
    try { await fn(form); toast(done); } catch (err) { toast((err as ApiError).message, true); }
    setBusy("");
  };
  const values = (form: HTMLFormElement) => Object.fromEntries(new FormData(form)) as Record<string, string>;

  return (
    <>
      <Section id="profile" title="Style profile">
        <form className="space-y-10" onSubmit={run("profile", "Profile saved", async () => mutate(await api<Me>("/me", "PATCH", { ...profile, name: name.trim() }), { revalidate: false }))}>
          <Field label="Name"><input required maxLength={120} className="field" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <AboutFields value={profile} onChange={patch} /><TasteFields value={profile} onChange={patch} /><FitFields value={profile} onChange={patch} /><PracticalFields value={profile} onChange={patch} />
          <Button type="submit" busy={busy === "profile"}>Save profile</Button>
        </form>
      </Section>
      <Section id="privacy" title="Photos and privacy">
        <form className="space-y-6" onSubmit={run("privacy", "Privacy settings saved", async () => { await api("/me/privacy", "PATCH", privacy); await mutate(); })}>
          <p>Your photos are private to you. Administrators can&apos;t open them.</p>
          <div className="max-w-64"><Field label="Delete my photos after"><Select options={{ 7: "7 days", 30: "30 days", 90: "90 days", 365: "1 year" }} value={privacy.photo_retention_days} onChange={(e) => setPrivacy({ ...privacy, photo_retention_days: Number(e.target.value) })} /></Field></div>
          <Check checked={privacy.training_consent} onChange={(e) => setPrivacy({ ...privacy, training_consent: e.target.checked })}>Allow STYLEMATE to use my photographs to improve its models. Off unless you turn it on. Nothing is used for this today, and we would tell you before that changes.</Check>
          <div className="flex flex-wrap gap-3"><Button type="submit" busy={busy === "privacy"}>Save privacy settings</Button><a href="/api/me/export" download="stylemate-data.json" className="inline-flex min-h-11 items-center px-2 font-medium text-ink underline underline-offset-4">Download my data</a></div>
        </form>
      </Section>
      <Section id="password" title="Password">
        <form className="max-w-sm space-y-5" onSubmit={run("password", "Password changed", async (form) => { await api("/auth/change-password", "POST", values(form)); form.reset(); })}>
          <input type="hidden" autoComplete="username" value={me.email} readOnly />
          <Field label="Current password"><input name="current_password" type="password" required autoComplete="current-password" className="field" /></Field>
          <Field label="New password" hint="At least 10 characters. Your other devices will be signed out."><input name="new_password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" className="field" /></Field>
          <Button type="submit" busy={busy === "password"}>Change password</Button>
        </form>
      </Section>
      <Section id="review" title="Write a review">
        {review.data === undefined ? <Loading /> : (
          <form className="space-y-5" onSubmit={run("review", "Thank you. We'll read it before it's published.", async (form) => { await api("/me/testimonial", "PUT", values(form)); await review.mutate(); })}>
            <p>{review.data ? (review.data.approved ? "Your review is on our home page. Editing it sends it back for approval." : "Your review is waiting for approval.") : "Tell others how it's going. Approved reviews appear on our home page with the name you choose."}</p>
            <Field label="Name to show"><input name="display_name" required maxLength={80} className="field" defaultValue={review.data?.display_name ?? me.name.split(" ")[0]} /></Field>
            <Field label="Your review" hint="20 to 400 characters"><textarea name="quote" required minLength={20} maxLength={400} rows={4} className="field" defaultValue={review.data?.quote} /></Field>
            <Button type="submit" variant="outline" busy={busy === "review"}>Send review</Button>
          </form>
        )}
      </Section>
      <Section id="delete" title="Delete account">
        <p className="mb-5">Removes your photos, wardrobe, looks, chats and profile straight away. This can&apos;t be undone.</p>
        <Button variant="danger" onClick={() => setDeleting(true)}>Delete my account</Button>
      </Section>
      <Modal title="Delete your account?" open={deleting} onClose={() => setDeleting(false)}>
        <form className="space-y-5" onSubmit={run("delete", "Your account has been deleted", async (form) => { await api("/me", "DELETE", values(form)); await mutateAll(() => true, undefined, { revalidate: false }); router.replace("/"); })}>
          <p>Everything you&apos;ve added is erased, and any remaining plan time is lost. Enter your password to confirm.</p>
          <Field label="Password"><input name="password" type="password" required autoComplete="current-password" className="field" /></Field>
          <div className="flex gap-3"><Button type="submit" variant="danger" busy={busy === "delete"}>Delete everything</Button><Button variant="outline" onClick={() => setDeleting(false)}>Keep my account</Button></div>
        </form>
      </Modal>
    </>
  );
}
