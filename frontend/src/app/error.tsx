"use client";
import { Button } from "@/components/ui";

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-5 py-24"><h1 className="text-5xl">A seam came loose</h1><p className="mt-5 text-lg">This page stopped working. Your saved data is safe.</p><Button className="mt-8" onClick={() => retry()}>Reload this page</Button></main>
  );
}
