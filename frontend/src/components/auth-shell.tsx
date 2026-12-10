import Image from "next/image";
import { Brand } from "./brand";

export function AuthShell({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-5 py-6 md:px-12">
        <Brand className="text-ink" />
        <div className="m-auto w-full max-w-md py-12">
          <h1 className="text-4xl md:text-5xl">{title}</h1>
          {intro && <p className="mt-3 text-lg text-smoke">{intro}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </div>
      <div className="relative hidden lg:block">
        <Image src="https://images.unsplash.com/photo-1713296134277-6917ab5b752f?w=1600&q=80&auto=format" alt="Woman in a red embroidered jacket and black skirt on palace steps" fill priority sizes="55vw" className="object-cover" />
      </div>
    </main>
  );
}
