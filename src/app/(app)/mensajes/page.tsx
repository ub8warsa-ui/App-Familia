"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { Empty, PageHeader } from "@/components/ui";
import { fmt, iso } from "@/lib/dates";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Message } from "@/lib/types";

export default function MensajesPage() {
  const { family, members, userId, access } = useFamily();
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    supabase
      .from("messages")
      .select("*")
      .eq("family_id", family.id)
      .order("created_at", { ascending: true })
      .limit(500)
      .then(({ data }) => alive && setMessages((data ?? []) as Message[]));

    const channel = supabase
      .channel(`messages-${family.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `family_id=eq.${family.id}` }, (payload) => {
        const m = payload.new as Message;
        setMessages((list) => (list && !list.some((x) => x.id === m.id) ? [...list, m] : list));
      })
      .subscribe();
    return () => {
      alive = false;
      supabase.removeChannel(channel);
    };
  }, [family.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages?.length]);

  if (access !== "full") return <Empty>No tienes acceso a los mensajes.</Empty>;

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.from("messages").insert({ family_id: family.id, body }).select().single();
    setBusy(false);
    if (error) return setError(errorMessage(error));
    setText("");
    setMessages((list) => (list && !list.some((x) => x.id === data.id) ? [...list, data as Message] : list));
  }

  const nameOf = (uid: string) => members.find((m) => m.user_id === uid)?.display_name ?? "Antiguo miembro";
  let lastDay = "";

  return (
    <>
      <PageHeader title="Mensajes" />
      <p className="-mt-2 text-xs text-muted">Solo sobre los niños. Los mensajes quedan guardados y no se pueden editar ni borrar.</p>

      <div className="flex flex-col gap-2 pb-20">
        {messages === null ? (
          <Empty>Cargando…</Empty>
        ) : messages.length === 0 ? (
          <Empty>Todavía no hay mensajes. Escribe el primero.</Empty>
        ) : (
          messages.map((m) => {
            const d = new Date(m.created_at);
            const day = iso(d);
            const showDay = day !== lastDay;
            lastDay = day;
            const mine = m.sender === userId;
            return (
              <div key={m.id} className="flex flex-col">
                {showDay && (
                  <p className="my-2 self-center rounded-full bg-white px-3 py-1 text-[11px] font-bold text-muted first-letter:uppercase">
                    {fmt(d, { weekday: "long", day: "numeric", month: "long" })}
                  </p>
                )}
                <div className={`max-w-[82%] rounded-2xl px-3.5 py-2 ${mine ? "self-end rounded-br-md bg-ink text-white" : "self-start rounded-bl-md bg-white"}`}>
                  {!mine && <p className="text-[11px] font-bold text-mama">{nameOf(m.sender)}</p>}
                  <p className="text-[15px] whitespace-pre-wrap break-words">{m.body}</p>
                  <p className={`mt-0.5 text-right text-[10px] ${mine ? "text-white/70" : "text-muted"}`}>{fmt(d, { hour: "2-digit", minute: "2-digit" })}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={send}
        className="fixed inset-x-0 bottom-[calc(66px+env(safe-area-inset-bottom))] z-10 border-t border-line bg-bg/95 px-4 py-2.5 backdrop-blur"
      >
        <div className="mx-auto flex max-w-md items-end gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={1}
            maxLength={4000}
            placeholder="Escribe un mensaje…"
            aria-label="Mensaje"
            className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-[#D5D8DE] bg-white px-3.5 py-2.5 text-[16px] outline-none focus:border-mama"
          />
          <button disabled={busy || !text.trim()} className="h-11 rounded-full bg-ink px-4 text-sm font-bold text-white disabled:opacity-40">
            Enviar
          </button>
        </div>
        {error && <p className="mx-auto mt-1 max-w-md text-xs font-semibold text-alert-ink">{error}</p>}
      </form>
    </>
  );
}
