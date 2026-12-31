"use client";

import { useState, type FormEvent } from "react";
import { useFamily } from "./FamilyProvider";
import { Button, ErrorText, Field, Input, Select, Sheet } from "./ui";
import { CATEGORIES } from "@/lib/events";
import { WEEKDAYS } from "@/lib/occurrences";
import { notify } from "@/lib/push";
import { errorMessage, supabase } from "@/lib/supabase";
import type { EventCategory, FamilyEvent } from "@/lib/types";

/** Fin de temporada por defecto: el 30 de junio siguiente */
function seasonEnd(from: string) {
  const [y, m] = from.split("-").map(Number);
  return `${m >= 7 ? y + 1 : y}-06-30`;
}

type DayTimes = Record<string, { time: string; end: string; lleva: string; recoge: string }>;

/** Nuevo evento, o editar uno (toda la serie si se repite) */
export function EventSheet({ defaultDate, event, onClose, onSaved }: { defaultDate: string; event?: FamilyEvent; onClose: () => void; onSaved: (date: string) => void }) {
  const { family, children, nameOf, care, members } = useFamily();
  const [title, setTitle] = useState(event?.title ?? "");
  const [category, setCategory] = useState<EventCategory>(event?.category ?? (care ? "medico" : "general"));
  const [date, setDate] = useState(event?.date ?? defaultDate);
  const [time, setTime] = useState(event?.time ?? "");
  const [endTime, setEndTime] = useState(event?.end_time ?? "");
  const [location, setLocation] = useState(event?.location ?? "");
  const [childId, setChildId] = useState(event?.child_id ?? "");
  const [assignedTo, setAssignedTo] = useState(event?.assigned_to ?? "");
  const [pickupBy, setPickupBy] = useState(event?.pickup_by ?? "");
  const initialReturn = event?.return_to && !["guardian", "mama", "papa"].includes(event.return_to) ? "otro" : event?.return_to ?? "";
  const [returnTo, setReturnTo] = useState(initialReturn);
  const [returnOther, setReturnOther] = useState(initialReturn === "otro" ? event?.return_to ?? "" : "");
  const [notes, setNotes] = useState(event?.notes ?? "");
  const [repeat, setRepeat] = useState<number[]>(event?.repeat_weekdays ?? []);
  const [repeatUntil, setRepeatUntil] = useState(event?.repeat_until ?? "");
  // Horario propio de cada día (si no se pone, vale el de arriba)
  const [perDay, setPerDay] = useState(Boolean(event?.repeat_times && Object.keys(event.repeat_times).length));
  const [dayTimes, setDayTimes] = useState<DayTimes>(() =>
    Object.fromEntries(Object.entries(event?.repeat_times ?? {}).map(([k, v]) => [k, { time: v.time ?? "", end: v.end ?? "", lleva: v.lleva ?? "", recoge: v.recoge ?? "" }])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleDay(n: number) {
    setRepeat((r) => {
      const on = r.includes(n);
      if (!on && !repeatUntil) setRepeatUntil(seasonEnd(date));
      return on ? r.filter((x) => x !== n) : [...r, n].sort();
    });
  }
  const setDay = (n: number, k: "time" | "end" | "lleva" | "recoge", v: string) =>
    setDayTimes((d) => ({ ...d, [n]: { time: d[n]?.time ?? time, end: d[n]?.end ?? endTime, lleva: d[n]?.lleva ?? assignedTo, recoge: d[n]?.recoge ?? pickupBy, [k]: v } }));
  const perDayPeople = perDay && repeat.length > 1 && !care;

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const repeating = repeat.length > 0;
    const times = repeating && perDay
      ? Object.fromEntries(repeat.map((n) => [String(n), {
          time: dayTimes[n]?.time || time || null,
          end: dayTimes[n]?.end || endTime || null,
          lleva: care ? null : (dayTimes[n]?.lleva ?? assignedTo).trim() || null,
          recoge: care ? null : (dayTimes[n]?.recoge ?? pickupBy).trim() || null,
        }]))
      : null;
    const row = {
      family_id: family.id,
      title,
      category,
      date,
      time: time || null,
      end_time: endTime || null,
      location: location.trim() || null,
      child_id: childId || (care && children.length === 1 ? children[0].id : null),
      assigned_to: assignedTo || null,
      pickup_by: pickupBy || null,
      return_to: returnTo === "otro" ? returnOther || null : returnTo || null,
      notes: notes || null,
      repeat_weekdays: repeating ? repeat : null,
      repeat_until: repeating && repeatUntil ? repeatUntil : null,
      repeat_times: times,
    };
    const res = event
      ? await supabase.from("events").update(row).eq("id", event.id).select("id").single()
      : await supabase.from("events").insert(row).select("id").single();
    setBusy(false);
    if (res.error) return setError(errorMessage(res.error));
    if (!event) notify("event", res.data?.id);
    onSaved(date);
  }

  return (
    <Sheet title={event ? (event.repeat_weekdays?.length ? "Editar toda la serie" : "Editar") : "Nuevo evento"} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="¿Qué es?">
          <Input required autoFocus={!event} value={title} onChange={(e) => setTitle(e.target.value)}
            placeholder={care ? "Ej. Cardiólogo, análisis, fisio…" : "Ej. Baloncesto, pediatra, cumpleaños…"} />
        </Field>
        <Field label="Tipo">
          <Select value={category} onChange={(e) => setCategory(e.target.value as EventCategory)}>
            {CATEGORIES.filter((c) => !care || ["medico", "general", "cumple", "recogida"].includes(c.value)).map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </Select>
        </Field>
        {children.length > (care ? 1 : 0) && (
          <Field label="¿Para quién?">
            <Select value={childId} onChange={(e) => setChildId(e.target.value)}>
              <option value="">Toda la familia</option>
              {children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        )}

        <fieldset className="flex flex-col gap-2 rounded-2xl bg-white p-3">
          <legend className="sr-only">¿Cuándo?</legend>
          <p className="text-xs font-bold text-muted">¿Se repite cada semana? Marca los días</p>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((w) => {
              const on = repeat.includes(w.n);
              return (
                <button type="button" key={w.n} aria-pressed={on} aria-label={w.long} onClick={() => toggleDay(w.n)}
                  className={`h-10 rounded-lg text-sm font-bold ${on ? "bg-ink text-white" : "bg-bg text-muted"}`}>
                  {w.short}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
            <Field label={repeat.length ? "Empieza el" : "Día"}>
              <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            {repeat.length > 0 ? (
              <Field label="Hasta (fin de temporada)">
                <Input type="date" value={repeatUntil} onChange={(e) => setRepeatUntil(e.target.value)} />
              </Field>
            ) : <span />}
          </div>
          {repeat.length > 1 && (
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" checked={perDay} onChange={(e) => setPerDay(e.target.checked)} className="h-5 w-5 accent-ink" />
              <span className="text-sm font-bold">{care ? "Cada día tiene su horario" : "Cada día tiene su horario y quién lleva y recoge"}</span>
            </label>
          )}
          {repeat.length > 1 && perDay ? (
            <div className="flex flex-col gap-2">
              {repeat.map((n) => (
                <div key={n} className="flex flex-col gap-2 rounded-2xl bg-bg p-3">
                  <div className="grid grid-cols-[76px_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2">
                    <span className="text-sm font-extrabold">{WEEKDAYS[n - 1].long}</span>
                    <Input type="time" aria-label={`${WEEKDAYS[n - 1].long}: empieza`} value={dayTimes[n]?.time ?? time} onChange={(e) => setDay(n, "time", e.target.value)} />
                    <Input type="time" aria-label={`${WEEKDAYS[n - 1].long}: termina`} value={dayTimes[n]?.end ?? endTime} onChange={(e) => setDay(n, "end", e.target.value)} />
                  </div>
                  {!care && (
                    <div className="grid grid-cols-2 gap-2">
                      <Input aria-label={`${WEEKDAYS[n - 1].long}: quién lo lleva`} placeholder="Lleva…" value={dayTimes[n]?.lleva ?? assignedTo} onChange={(e) => setDay(n, "lleva", e.target.value)} list="quien" />
                      <Input aria-label={`${WEEKDAYS[n - 1].long}: quién lo recoge`} placeholder="Recoge…" value={dayTimes[n]?.recoge ?? pickupBy} onChange={(e) => setDay(n, "recoge", e.target.value)} list="quien" />
                    </div>
                  )}
                </div>
              ))}
              <datalist id="quien">
                {members.map((m) => <option key={m.user_id} value={m.display_name} />)}
              </datalist>
              <p className="text-xs text-muted">Para los partidos (cada sábado a una hora y en un sitio), mejor apúntalos uno a uno, o impórtalos del club.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
              <Field label="Empieza (opcional)"><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
              <Field label="Termina (opcional)"><Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} /></Field>
            </div>
          )}
        </fieldset>

        <Field label="¿Dónde? (opcional)">
          <Input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={200} placeholder={care ? "Ej. Hospital Puerta de Hierro, consulta 12" : "Ej. Pabellón municipal, pista 2"} />
        </Field>

        {care ? (
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-xs font-bold text-muted">¿Quién le acompaña?</legend>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => (
                <button key={m.user_id} type="button" aria-pressed={assignedTo === m.display_name}
                  onClick={() => setAssignedTo(assignedTo === m.display_name ? "" : m.display_name)}
                  className={`h-10 rounded-full px-4 text-sm font-bold ${assignedTo === m.display_name ? "bg-ink text-white" : "bg-white"}`}>
                  {m.display_name}
                </button>
              ))}
            </div>
            <Input value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} placeholder="U otra persona…" aria-label="Otra persona" className="mt-1" />
          </fieldset>
        ) : (
          <>
            {!perDayPeople && <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
              <Field label={category === "recogida" ? "¿Quién recoge?" : "¿Quién lo lleva?"}>
                <Input value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} placeholder="Ej. Papá, abuela…" />
              </Field>
              <Field label={category === "recogida" ? "¿Quién lo entrega?" : "¿Quién lo recoge?"}>
                <Input value={pickupBy} onChange={(e) => setPickupBy(e.target.value)} placeholder="Ej. Mamá" />
              </Field>
            </div>}
            <Field label="Después, ¿adónde vuelve?">
              <Select value={returnTo} onChange={(e) => setReturnTo(e.target.value)}>
                <option value="">Sin indicar</option>
                <option value="guardian">A la casa donde le toca ese día</option>
                <option value="mama">A casa de {nameOf("mama")}</option>
                <option value="papa">A casa de {nameOf("papa")}</option>
                <option value="otro">Otro sitio…</option>
              </Select>
            </Field>
            {returnTo === "otro" && (
              <Field label="¿Dónde?"><Input value={returnOther} onChange={(e) => setReturnOther(e.target.value)} placeholder="Ej. a casa de los abuelos" /></Field>
            )}
          </>
        )}
        <Field label="Notas (opcional)">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={care ? "Ej. ir en ayunas, llevar los informes…" : "Ej. llevar la equipación azul"} />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</Button>
      </form>
    </Sheet>
  );
}

/** Al tocar un evento del calendario: cambiar o cancelar solo ese día, editar la serie o borrar */
export function OccurrenceSheet({ occ, onClose, onChanged, onEditSeries }: { occ: import("@/lib/types").Occurrence; onClose: () => void; onChanged: () => void; onEditSeries: () => void }) {
  const repeating = Boolean(occ.repeat_weekdays?.length);
  const [mode, setMode] = useState<"menu" | "day">("menu");
  const [time, setTime] = useState(occ.time ?? "");
  const [end, setEnd] = useState(occ.end_time ?? "");
  const [location, setLocation] = useState(occ.location ?? "");
  const [note, setNote] = useState(occ.changed?.note ?? "");
  const [lleva, setLleva] = useState(occ.assigned_to ?? "");
  const [recoge, setRecoge] = useState(occ.pickup_by ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const day = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${occ.on}T12:00:00`));

  async function setException(value: Record<string, unknown> | null) {
    setBusy(true);
    const { data } = await supabase.from("events").select("exceptions").eq("id", occ.id).single();
    const ex = { ...((data?.exceptions as Record<string, unknown>) ?? {}) };
    if (value) ex[occ.on] = value;
    else delete ex[occ.on];
    const { error } = await supabase.from("events").update({ exceptions: Object.keys(ex).length ? ex : null }).eq("id", occ.id);
    setBusy(false);
    if (error) return setError(errorMessage(error));
    onChanged();
  }

  async function removeAll() {
    if (!confirm(repeating ? `¿Borrar «${occ.title}» todas las semanas?` : `¿Borrar «${occ.title}»?`)) return;
    setBusy(true);
    const { error } = await supabase.from("events").delete().eq("id", occ.id);
    setBusy(false);
    if (error) return setError(errorMessage(error));
    onChanged();
  }

  return (
    <Sheet title={occ.title} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p className="-mt-2 text-sm text-muted first-letter:uppercase">
          {day}
          {occ.time ? ` · ${occ.time}${occ.end_time ? `–${occ.end_time}` : ""}` : ""}
          {occ.location ? ` · ${occ.location}` : ""}
        </p>
        {(occ.assigned_to || occ.pickup_by) && (
          <p className="-mt-2 text-sm text-muted">
            {[occ.assigned_to && `Lleva: ${occ.assigned_to}`, occ.pickup_by && `Recoge: ${occ.pickup_by}`].filter(Boolean).join(" · ")}
          </p>
        )}
        {mode === "menu" ? (
          <>
            {repeating && (
              <>
                <Button onClick={() => setMode("day")}>Cambiar solo este día</Button>
                <Button variant="secondary" disabled={busy} onClick={() => setException({ cancel: true })}>No hay este día (cancelar solo este)</Button>
                {occ.changed && <Button variant="secondary" disabled={busy} onClick={() => setException(null)}>Volver al horario de siempre este día</Button>}
              </>
            )}
            <Button variant="secondary" onClick={onEditSeries}>{repeating ? "Editar toda la serie" : "Editar"}</Button>
            <Button variant="danger" disabled={busy} onClick={removeAll}>{repeating ? "Borrar toda la serie" : "Borrar"}</Button>
          </>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); setException({ time: time || null, end: end || null, location: location.trim() || null, note: note.trim() || null, lleva: lleva.trim() || null, recoge: recoge.trim() || null }); }} className="flex flex-col gap-3">
            <p className="text-sm font-bold">Solo el {day}:</p>
            <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
              <Field label="Empieza"><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
              <Field label="Termina"><Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
            </div>
            <Field label="¿Dónde?"><Input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={200} placeholder="Ej. Pabellón del colegio" /></Field>
            <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
              <Field label="Lo lleva"><Input value={lleva} onChange={(e) => setLleva(e.target.value)} placeholder="Ej. Papá" /></Field>
              <Field label="Lo recoge"><Input value={recoge} onChange={(e) => setRecoge(e.target.value)} placeholder="Ej. Mamá" /></Field>
            </div>
            <Field label="Nota"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej. entreno cambiado por partido" /></Field>
            <Button type="submit" disabled={busy}>Guardar este día</Button>
            <Button type="button" variant="secondary" onClick={() => setMode("menu")}>Volver</Button>
          </form>
        )}
        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  );
}
