"use client";
import { Send, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { OutfitCard } from "@/components/outfit-card";
import { ProductCard } from "@/components/product-card";
import { useToast } from "@/components/providers";
import { Button, ButtonLink, Confirm, Loading, Needle, PageHead, Problem } from "@/components/ui";
import { api, type ApiError, useApi, useMe, useSite } from "@/lib/api";
import type { ChatMessage, Conversation } from "@/lib/types";

const ASKS = ["What should I wear for an interview?", "Which shoes match my black trousers?", "Suggest an outfit under ₹2,000.", "What colors suit me?", "What should I wear for a date?"];

export default function AssistantPage() {
  const toast = useToast();
  const { data: me, mutate: reloadMe } = useMe();
  const { data: site } = useSite();
  const { data: list, mutate: reloadList } = useApi<Conversation[]>("/chat");
  const [id, setId] = useState("");
  const { data: chat, error, mutate } = useApi<Conversation>(id ? `/chat/${id}` : null, { revalidateOnFocus: false });
  const [text, setText] = useState("");
  const [sending, setSending] = useState("");
  const [problem, setProblem] = useState<ApiError | null>(null);
  const [removing, setRemoving] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const messages = id ? chat?.messages ?? [] : [];
  const count = messages.length;

  useEffect(() => {
    if (count || sending) end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [count, sending]);
  if (!me || !site) return <Loading label="Finding your stylist" />;

  const send = async (message: string) => {
    if (!message.trim() || sending) return;
    setSending(message);
    setText("");
    setProblem(null);
    try {
      const reply = await api<Conversation>("/chat", "POST", { message, ...(id ? { conversation_id: id } : {}) });
      if (reply.id === id) await mutate();
      else setId(reply.id);
      await Promise.all([reloadList(), reloadMe()]);
    } catch (e) {
      setProblem(e as ApiError);
      setText(message);
    }
    setSending("");
  };
  const blocked = !site.features.ai ? "off" : me.usage.chat.limit === 0 ? "plan" : "";

  return (
    <>
      <PageHead title="STYLEMATE Assistant">Ask anything about clothes. It knows your profile, colors and wardrobe.</PageHead>
      {blocked && (
        <div className="mb-8 flex flex-col items-start gap-4 bg-champagne/45 p-7 md:p-10">
          <h2 className="text-3xl">{blocked === "off" ? "The assistant isn't connected yet" : `The assistant isn't part of the ${me.plan.name} plan`}</h2>
          <p className="max-w-xl">{blocked === "off" ? "It needs an AI service that hasn't been set up. We won't fake answers in the meantime." : "Upgrade to chat with a stylist that knows what you own."}</p>
          {blocked === "plan" ? <ButtonLink href="/app/plan">Compare plans</ButtonLink> : <ButtonLink href={me.is_admin ? "/admin/system" : "/app/outfits"}>{me.is_admin ? "See what's missing" : "Match clothes you own"}</ButtonLink>}
        </div>
      )}
      {(!blocked || !!list?.length) && (
        <div className="grid gap-8 lg:grid-cols-[15rem_1fr] lg:gap-14">
          <aside>
            <Button variant="outline" className="w-full" onClick={() => { setId(""); setProblem(null); }}>New conversation</Button>
            <ul className="mt-4 flex gap-4 overflow-x-auto lg:block">
              {list?.map((c) => <li key={c.id} className="shrink-0"><button onClick={() => { setId(c.id); setProblem(null); }} aria-pressed={c.id === id} className="max-w-56 truncate py-2 text-left text-smoke hover:text-ink aria-pressed:font-medium aria-pressed:text-ink">{c.title}</button></li>)}
            </ul>
          </aside>
          <section className="flex min-h-[55dvh] flex-col" aria-label="Conversation">
            {id && chat && <div className="mb-2 flex justify-end"><Button variant="quiet" onClick={() => setRemoving(true)}><Trash2 className="size-4" aria-hidden />Delete conversation</Button></div>}
            {error ? <Problem error={error} /> : id && !chat ? <Loading /> : !count && !sending ? (
              <div className="mb-8"><h2 className="mb-5 text-3xl">What are we solving today?</h2><ul className="space-y-1">{ASKS.map((a) => <li key={a}><button disabled={!!blocked} onClick={() => send(a)} className="border-b border-line py-3 text-left text-lg hover:border-ink hover:text-ink disabled:opacity-50">{a}</button></li>)}</ul></div>
            ) : (
              <ol className="mb-8 space-y-8" aria-live="polite">
                {messages.map((m) => <Message key={m.id} message={m} />)}
                {sending && <><li className="ml-auto w-fit max-w-[85%] bg-ink px-5 py-3 text-white">{sending}</li><li className="flex items-center gap-3 text-smoke"><Needle className="size-6 text-brass" />Thinking about your wardrobe</li></>}
              </ol>
            )}
            {problem && <div className="mb-5"><Problem error={problem} /></div>}
            <div ref={end} />
            {!blocked && (
              <form className="sticky bottom-0 mt-auto bg-paper pt-2 pb-4" onSubmit={(e) => { e.preventDefault(); send(text); }}>
                <div className="flex gap-2">
                  <textarea aria-label="Your message" rows={2} maxLength={2000} className="field resize-none" placeholder="Ask about an outfit, a color or something you own" value={text} onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} />
                  <Button type="submit" aria-label="Send" disabled={!text.trim() || !!sending}><Send className="size-5" aria-hidden /></Button>
                </div>
                <p className="mt-2 text-sm text-smoke">AI can be wrong. {me.usage.chat.used} of {me.usage.chat.limit} messages used this month.</p>
              </form>
            )}
          </section>
        </div>
      )}
      <Confirm title="Delete this conversation?" open={removing} onClose={() => setRemoving(false)} action="Delete conversation"
        onConfirm={async () => { try { await api(`/chat/${id}`, "DELETE"); setId(""); await reloadList(); toast("Conversation deleted"); } catch (e) { toast((e as ApiError).message, true); } }}>
        <p>All of its messages are removed for good.</p>
      </Confirm>
    </>
  );
}

function Message({ message: m }: { message: ChatMessage }) {
  if (m.role === "user") return <li className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap bg-ink px-5 py-3 text-white">{m.content}</li>;
  return (
    <li className="space-y-5">
      <p className="max-w-2xl text-lg whitespace-pre-wrap">{m.content}</p>
      {m.recommendation?.outfits.map((o) => <OutfitCard key={o.id} outfit={o} source="chat" />)}
      {m.products.length > 0 && <ul className="grid grid-cols-2 gap-5 md:grid-cols-3">{m.products.map((p) => <ProductCard key={p.id} product={p} />)}</ul>}
    </li>
  );
}
