import { Brand } from "@/components/brand";
import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[90rem] flex-col px-5 py-6 md:px-10">
      <Brand className="text-ink" />
      <div className="my-auto max-w-xl py-16"><h1 className="text-5xl md:text-7xl">This hanger is empty</h1><p className="mt-5 text-lg">The page doesn&apos;t exist or has moved.</p><ButtonLink href="/" className="mt-8">Go to the home page</ButtonLink></div>
    </main>
  );
}
