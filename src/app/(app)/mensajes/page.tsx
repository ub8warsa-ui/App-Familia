"use client";

import { FamilySwitcher } from "@/components/FamilySwitcher";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { Empty, PageHeader } from "@/components/ui";
import { fmt, iso } from "@/lib/dates";
import { shrinkImage } from "@/lib/image";
import { notify } from "@/lib/push";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Message } from "@/lib/types";

const MAX_MB = 10;

export default function MensajesPage() {
  const { family, members, userId, access } = useFamily();
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const requested = useRef(new Set<string>());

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

  // Enlaces temporales (1 h) para ver las fotos privadas
  useEffect(() => {
    const missing = (messages ?? []).map((m) => m.attachment_path).filter((p): p is string => Boolean(p) && !requested.current.has(p!));
    if (missing.length === 0) return;
    missing.forEach((p) => requested.current.add(p));
    supabase.storage
      .from("documents")
      .createSignedUrls(missing, 3600)
      .then(({ data }) => {
        if (!data) return;
        setUrls((u) => ({ ...u, ...Object.fromEntries(data.filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl as string])) }));
      });
  }, [messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages?.length, preview]);

  if (access !== "full") return <Empty>No tienes acceso a los mensajes.</Empty>;

  function pick(f: File | null) {
    setError(null);
    if (preview) URL.revokeObjectURL(preview);
    setPhoto(f);
    setPreview(f ? URL.createObjectURL(f) : null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body && !photo) return;
    setBusy(true);
    setError(null);
    let attachment_path: string | null = null;
    let attachment_mime: string | null = null;
    if (photo) {
      const file = await shrinkImage(photo);
      if (file.size > MAX_MB * 1024 * 1024) {
        setBusy(false);
        return setError(`La foto pesa más de ${MAX_MB} MB.`);
      }
      attachment_path = `${family.id}/messages/${crypto.randomUUID()}-${file.name.normalize("NFD").replace(/[^\w.-]+/g, "_")}`;
      attachment_mime = file.type || null;
      const up = await supabase.storage.from("documents").upload(attachment_path, file, { contentType: file.type || undefined });
      if (up.error) {
        setBusy(false);
        return setError(errorMessage(up.error));
      }
    }
    const { data, error } = await supabase
      .from("messages")
      .insert({ family_id: family.id, body, attachment_path, attachment_mime })
      .select()
      .single();
    setBusy(false);
    if (error) return setError(errorMessage(error));
    notify("message", data.id);
    setText("");
    pick(null);
    setMessages((list) => (list && !list.some((x) => x.id === data.id) ? [...list, data as Message] : list));
  }

  const nameOf = (uid: string) => members.find((m) => m.user_id === uid)?.display_name ?? "Antiguo miembro";
  let lastDay = "";

  return (
    <>
      <PageHeader title="Mensajes" />
      <FamilySwitcher always />
      <p className="-mt-2 text-xs text-muted">Solo sobre los niños. Los mensajes y las fotos quedan guardados y no se pueden editar ni borrar.</p>

      <div className={`flex flex-col gap-2 ${preview ? "pb-40" : "pb-20"}`}>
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
            const url = m.attachment_path ? urls[m.attachment_path] : null;
            return (
              <div key={m.id} className="flex flex-col">
                {showDay && (
                  <p className="my-2 self-center rounded-full bg-white px-3 py-1 text-[11px] font-bold text-muted first-letter:uppercase">
                    {fmt(d, { weekday: "long", day: "numeric", month: "long" })}
                  </p>
                )}
                <div className={`max-w-[82%] overflow-hidden rounded-2xl ${mine ? "self-end rounded-br-md bg-ink text-white" : "self-start rounded-bl-md bg-white"}`}>
                  {!mine && <p className="px-3.5 pt-2 text-[11px] font-bold text-mama">{nameOf(m.sender)}</p>}
                  {m.attachment_path && (
                    <a href={url ?? undefined} target="_blank" rel="noreferrer" className="block p-1">
                      {url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={url} alt="Foto enviada" className="max-h-72 w-full rounded-xl object-cover" />
                      ) : (
                        <div className="flex h-40 w-56 items-center justify-center rounded-xl bg-black/5 text-xs">Cargando foto…</div>
                      )}
                    </a>
                  )}
                  <div className="px-3.5 pb-2">
                    {m.body && <p className="pt-1 text-[15px] whitespace-pre-wrap break-words">{m.body}</p>}
                    <p className={`mt-0.5 text-right text-[10px] ${mine ? "text-white/70" : "text-muted"}`}>{fmt(d, { hour: "2-digit", minute: "2-digit" })}</p>
                  </div>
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
        {preview && (
          <div className="mx-auto mb-2 flex max-w-md items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Foto a enviar" className="h-20 w-20 rounded-xl object-cover" />
            <p className="flex-1 text-xs text-muted">Foto lista para enviar. Puedes añadir un texto.</p>
            <button type="button" onClick={() => pick(null)} aria-label="Quitar foto" className="h-11 w-11 rounded-full bg-white text-lg">×</button>
          </div>
        )}
        <div className="mx-auto flex max-w-md items-end gap-2">
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Enviar una foto"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z" />
              <circle cx="12" cy="13" r="3" />
            </svg>
          </button>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={1}
            maxLength={4000}
            placeholder="Escribe un mensaje…"
            aria-label="Mensaje"
            className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-2xl border border-[#D5D8DE] bg-white px-3.5 py-2.5 text-[16px] outline-none focus:border-mama"
          />
          <button disabled={busy || (!text.trim() && !photo)} className="h-11 shrink-0 rounded-full bg-ink px-4 text-sm font-bold text-white disabled:opacity-40">
            {busy ? "…" : "Enviar"}
          </button>
        </div>
        {error && <p className="mx-auto mt-1 max-w-md text-xs font-semibold text-alert-ink">{error}</p>}
      </form>
    </>
  );
}
