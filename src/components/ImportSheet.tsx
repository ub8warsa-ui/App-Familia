"use client";

import { useState } from "react";
import { useFamily } from "./FamilyProvider";
import { Button, ErrorText, Field, Select, Sheet } from "./ui";
import { parseIcs, type IcsEvent } from "@/lib/ics";
import { WEEKDAYS } from "@/lib/occurrences";
import { errorMessage, supabase } from "@/lib/supabase";
import type { EventCategory } from "@/lib/types";

/** Importar el calendario del club (archivo .ics): entrenos, partidos, lugares… */
export function ImportSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { family, children } = useFamily();
  const [items, setItems] = useState<IcsEvent[] | null>(null);
  const [childId, setChildId] = useState(children[0]?.id ?? "");
  const [category, setCategory] = useState<EventCategory>("extraescolar");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);

  async function read(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (file.size > 3 * 1024 * 1024) return setError("El archivo es demasiado grande.");
    const list = parseIcs(await file.text());
    if (list.length === 0) return setError("No he encontrado eventos en ese archivo. ¿Es un calendario .ics?");
    setItems(list);
  }

  async function save() {
    if (!items) return;
    setBusy(true);
    const rows = items.map((e) => ({
      family_id: family.id,
      title: e.title,
      category,
      date: e.date,
      time: e.time,
      end_time: e.end_time,
      location: e.location,
      notes: e.notes,
      child_id: childId || null,
      repeat_weekdays: e.repeat_weekdays,
      repeat_until: e.repeat_until,
      exceptions: e.exceptions,
      source_uid: e.uid,
    }));
    // Si ya se importó antes, se actualiza en vez de duplicarse
    const { error } = await supabase.from("events").upsert(rows, { onConflict: "family_id,source_uid" });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    setDone(rows.length);
  }

  const days = (e: IcsEvent) => (e.repeat_weekdays?.length ? `cada ${e.repeat_weekdays.map((n) => WEEKDAYS[n - 1].long.toLowerCase()).join(" y ")}` : e.date.split("-").reverse().join("/"));

  return (
    <Sheet title="Importar del club" onClose={onClose}>
      <div className="flex flex-col gap-4">
        {done !== null ? (
          <>
            <p className="rounded-xl bg-pet-soft p-3 text-sm font-bold text-pet-ink">✓ {done} {done === 1 ? "evento importado" : "eventos importados"}.</p>
            <p className="text-sm text-muted">Si el club cambia algo, vuelve a importar el archivo nuevo: lo que ya estaba se actualiza, sin duplicarse.</p>
            <Button onClick={onDone}>Ver el calendario</Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">
              En la app del club (o en Google Calendar) busca <b>«Exportar»</b>, <b>«Compartir calendario»</b> o <b>«Añadir a calendario»</b> y guarda el archivo <b>.ics</b>. Luego elígelo aquí.
            </p>
            <label className="flex h-12 cursor-pointer items-center justify-center rounded-xl bg-ink text-sm font-bold text-white">
              Elegir archivo .ics
              <input type="file" accept=".ics,text/calendar" className="sr-only" onChange={(e) => read(e.target.files?.[0])} />
            </label>
            {items && (
              <>
                <div className="flex max-h-56 flex-col gap-1.5 overflow-y-auto rounded-xl bg-white p-3">
                  <p className="text-xs font-bold text-muted">{items.length} eventos encontrados</p>
                  {items.slice(0, 30).map((e) => (
                    <div key={e.uid} className="border-t border-[#EEF0F3] pt-1.5 text-[13px]">
                      <p className="font-bold">{e.title}</p>
                      <p className="text-muted">
                        {days(e)}
                        {e.time ? ` · ${e.time}${e.end_time ? `–${e.end_time}` : ""}` : ""}
                        {e.location ? ` · ${e.location}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
                {children.length > 0 && (
                  <Field label="¿De quién es?">
                    <Select value={childId} onChange={(e) => setChildId(e.target.value)}>
                      {children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      <option value="">De toda la familia</option>
                    </Select>
                  </Field>
                )}
                <Field label="Tipo">
                  <Select value={category} onChange={(e) => setCategory(e.target.value as EventCategory)}>
                    <option value="extraescolar">Extraescolar / deporte</option>
                    <option value="colegio">Colegio</option>
                    <option value="general">Otro</option>
                  </Select>
                </Field>
                <Button onClick={save} disabled={busy}>{busy ? "Importando…" : `Importar ${items.length} eventos`}</Button>
              </>
            )}
          </>
        )}
        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  );
}
