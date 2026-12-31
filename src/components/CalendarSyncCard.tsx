"use client";

import { useState } from "react";
import { supabaseConfig } from "@/config/supabase";
import { errorMessage, supabase } from "@/lib/supabase";
import { Button, ErrorText, Sheet } from "./ui";

/** Ver todos tus círculos en Google Calendar o en el calendario del iPhone (se actualiza solo) */
export function CalendarSyncCard() {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(renew = false) {
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc("my_calendar_token", { p_new: renew });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    setUrl(`${supabaseConfig.url}/functions/v1/calendario?t=${data}`);
    setCopied(false);
  }

  const webcal = url?.replace(/^https?:/, "webcal:");
  return (
    <>
      <button onClick={() => { setOpen(true); load(); }} className="flex items-center gap-3 rounded-[20px] bg-white p-4 text-left">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mama-soft text-lg" aria-hidden="true">📆</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-extrabold">Verlo en Google o en el iPhone</span>
          <span className="block text-xs text-muted">Tus círculos en tu calendario de siempre, al día solos</span>
        </span>
        <span className="text-muted" aria-hidden="true">›</span>
      </button>
      {open && (
        <Sheet title="Tu calendario en otras apps" onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-3 text-sm">
            {!url ? <p className="text-muted">{busy ? "Preparando tu enlace…" : ""}</p> : (
              <>
                <a href={webcal} className="flex h-12 items-center justify-center rounded-xl bg-ink font-bold text-white">🍎 Añadir al calendario del iPhone</a>
                <Button variant="secondary" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); }}>
                  {copied ? "✓ Enlace copiado" : "Copiar enlace (para Google Calendar)"}
                </Button>
                <ol className="ml-4 list-decimal text-[13px] text-muted">
                  <li><b>iPhone:</b> pulsa el botón negro y luego «Suscribirse».</li>
                  <li><b>Google:</b> en el ordenador, Google Calendar → «Otros calendarios» → «+» → «Desde URL» → pega el enlace.</li>
                  <li>Se actualiza solo (Google puede tardar unas horas). Desde allí solo se ve: los cambios se hacen aquí.</li>
                </ol>
                <p className="rounded-xl bg-papa-soft px-3 py-2 text-[13px] font-semibold text-papa-ink">
                  Quien tenga este enlace ve tus calendarios. No lo compartas.
                </p>
                <button onClick={() => load(true)} disabled={busy} className="self-start py-1 text-[13px] font-bold text-alert-ink">
                  Cambiar el enlace (el anterior deja de funcionar)
                </button>
              </>
            )}
            <ErrorText>{error}</ErrorText>
          </div>
        </Sheet>
      )}
    </>
  );
}
