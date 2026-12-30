"use client";

import { FamilySwitcher } from "@/components/FamilySwitcher";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { TurnChanges } from "@/components/TurnChanges";
import { Button, Card, Empty, ErrorText, Field, Input, PageHeader, PlusIcon, Select, Sheet } from "@/components/ui";
import { otherOf } from "@/lib/custody";
import { addDays, fmt, fromIso, iso, mondayOf, today } from "@/lib/dates";
import { CATEGORIES, categoryOf } from "@/lib/events";
import { useHolidays } from "@/lib/holidays";
import { notify } from "@/lib/push";
import { errorMessage, supabase } from "@/lib/supabase";
import { WEEKDAYS, fetchOccurrences, returnLabel } from "@/lib/occurrences";
import type { CustodyChange, EventCategory, Guardian, Occurrence } from "@/lib/types";

const shortDate = (s: string) => fmt(fromIso(s), { day: "numeric", month: "short" });

export default function CalendarioPage() {
  const { family, children, changes, guardian, nameOf, userId, members, reload, isParent, care, turn } = useFamily();
  const t = today();
  const [month, setMonth] = useState(new Date(t.getFullYear(), t.getMonth(), 1));
  const [selected, setSelected] = useState(iso(t));
  const [events, setEvents] = useState<Occurrence[]>([]);
  const [sheet, setSheet] = useState<"event" | "change" | null>(null);

  const cells = useMemo(() => {
    const start = mondayOf(month);
    const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
    const end = addDays(mondayOf(last), 6);
    const out: Date[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
    return out;
  }, [month]);

  const holidays = useHolidays([month.getFullYear(), month.getFullYear() + (month.getMonth() === 11 ? 1 : 0)], family.region);

  const load = useCallback(async () => {
    setEvents(await fetchOccurrences(family.id, iso(cells[0]), iso(cells[cells.length - 1])));
  }, [family.id, cells]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const byDay = useMemo(() => {
    const m = new Map<string, Occurrence[]>();
    for (const e of events) m.set(e.on, [...(m.get(e.on) ?? []), e]);
    return m;
  }, [events]);

  const pendingFor = (key: string) =>
    changes.find((c) => c.status === "pending" && c.start_date <= key && key <= c.end_date);

  const dayEvents = byDay.get(selected) ?? [];
  const childName = (id: string | null) => children.find((c) => c.id === id)?.name;
  const hasCustody = family.custody_type !== "none";
  const selGuardian = guardian(fromIso(selected));
  const selTurn = turn(fromIso(selected));
  const pendingChanges = changes.filter((c) => c.status === "pending");
  const upcomingChanges = changes.filter((c) => c.status === "approved" && c.end_date >= iso(t));

  async function removeEvent(e: Occurrence) {
    if (!confirm(e.repeat_weekdays?.length ? `«${e.title}» se repite. ¿Borrar todas sus repeticiones?` : "¿Borrar este evento?")) return;
    await supabase.from("events").delete().eq("id", e.id);
    load();
  }

  async function answerChange(c: CustodyChange, status: "approved" | "rejected") {
    await supabase.from("custody_changes").update({ status }).eq("id", c.id);
    notify("change_answer", c.id);
    reload();
  }

  async function cancelChange(c: CustodyChange) {
    if (!confirm("¿Anular este cambio?")) return;
    await supabase.from("custody_changes").delete().eq("id", c.id);
    reload();
  }

  return (
    <>
      <PageHeader
        title="Calendario"
        action={
          <button
            aria-label="Añadir evento"
            onClick={() => setSheet("event")}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-white"
          >
            <PlusIcon />
          </button>
        }
      />
      <FamilySwitcher always />

      {pendingChanges.map((c) => {
        const mine = c.requested_by === userId;
        const who = members.find((m) => m.user_id === c.requested_by)?.display_name ?? "Alguien";
        return (
          <Card key={c.id} className="flex flex-col gap-2.5 border-2 border-papa-soft">
            <div>
              <p className="text-xs font-bold text-papa-ink">{mine ? "Esperando respuesta" : `${who} propone un cambio`}</p>
              <p className="text-[15px] font-extrabold">
                {c.start_date === c.end_date ? shortDate(c.start_date) : `Del ${shortDate(c.start_date)} al ${shortDate(c.end_date)}`} con{" "}
                {nameOf(c.guardian)}
              </p>
              {c.reason && <p className="text-xs text-muted">{c.reason}</p>}
            </div>
            {!isParent ? null : mine ? (
              <Button variant="secondary" onClick={() => cancelChange(c)}>Anular propuesta</Button>
            ) : (
              <div className="flex gap-2">
                <Button className="flex-1" onClick={() => answerChange(c, "approved")}>Aceptar</Button>
                <Button variant="secondary" className="flex-1" onClick={() => answerChange(c, "rejected")}>Rechazar</Button>
              </div>
            )}
          </Card>
        );
      })}

      <Card className="flex flex-col gap-2 rounded-[22px] px-3">
        <div className="flex items-center justify-between px-1">
          <button aria-label="Mes anterior" className="h-10 w-11 text-xl text-muted" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
            ‹
          </button>
          <h2 className="text-base font-extrabold first-letter:uppercase">{fmt(month, { month: "long", year: "numeric" })}</h2>
          <button aria-label="Mes siguiente" className="h-10 w-11 text-xl text-muted" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
            ›
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-muted">
          {["L", "M", "X", "J", "V", "S", "D"].map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((d) => {
            const key = iso(d);
            const outside = d.getMonth() !== month.getMonth();
            const g = guardian(d);
            const isToday = key === iso(t);
            const isSel = key === selected;
            const holiday = holidays[key];
            const pending = pendingFor(key);
            const dt = care ? turn(d) : null;
            return (
              <button
                key={key}
                onClick={() => setSelected(key)}
                aria-label={`${fmt(d, { weekday: "long", day: "numeric", month: "long" })}${holiday ? `, festivo: ${holiday}` : ""}`}
                aria-pressed={isSel}
                className={`relative flex h-[42px] flex-col items-center justify-center gap-0.5 rounded-[10px] text-sm
                  ${g === "mama" ? "bg-mama-soft" : g === "papa" ? "bg-papa-soft" : dt && dt.index % 2 === 1 ? "bg-[#EEE8FA]" : "bg-bg"}
                  ${outside ? "opacity-45" : ""}
                  ${isSel ? "shadow-[inset_0_0_0_2px_var(--color-ink)]" : isToday ? "shadow-[inset_0_0_0_2px_var(--color-mama)]" : ""}
                  ${holiday ? "font-extrabold text-[#C0392B]" : isToday ? "font-extrabold" : "font-semibold"}`}
              >
                <span>{d.getDate()}</span>
                <span className="flex gap-0.5">
                  {(byDay.get(key) ?? []).slice(0, 3).map((e) => (
                    <span key={e.id} className={`h-1.5 w-1.5 rounded-full ${categoryOf(e.category).dot}`} />
                  ))}
                </span>
                {pending && <span className="absolute top-0.5 right-1 text-[9px] font-black text-papa-ink">?</span>}
                {dt && <span className="absolute top-0.5 left-1 text-[9px] font-black text-[#6B4FB8]">{dt.member.display_name.charAt(0).toUpperCase()}</span>}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 pt-1 text-xs font-semibold text-muted">
          {hasCustody && (
            <>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-mama-soft" />Con {nameOf("mama")}</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-papa-soft" />Con {nameOf("papa")}</span>
            </>
          )}
          {care && family.care_turn_days && (
            <span className="flex items-center gap-1.5"><span className="font-black text-[#6B4FB8]">U</span>Inicial de quién tiene el turno</span>
          )}
          <span className="flex items-center gap-1.5"><span className="font-extrabold text-[#C0392B]">8</span>Festivo</span>
        </div>
      </Card>

      <Card className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold first-letter:uppercase">
              {fmt(fromIso(selected), { weekday: "long", day: "numeric", month: "long" })}
            </h2>
            <p className="text-xs text-muted">
              {selGuardian ? `Con ${nameOf(selGuardian)}` : selTurn ? `Turno de ${selTurn.member.user_id === userId ? "ti" : selTurn.member.display_name}` : ""}
              {holidays[selected] ? `${selGuardian || selTurn ? " · " : ""}Festivo: ${holidays[selected]}` : ""}
            </p>
          </div>
          <button onClick={() => setSheet("event")} className="shrink-0 py-2 text-[13px] font-bold text-mama">
            + Añadir
          </button>
        </div>
        {dayEvents.length === 0 ? (
          <Empty>Nada apuntado este día.</Empty>
        ) : (
          dayEvents.map((e) => (
            <div key={e.id} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${categoryOf(e.category).dot}`} />
              <div className="w-12 shrink-0 text-[13px] font-bold text-muted">
                {e.time ?? "Día"}
                {e.end_time && <span className="block text-[11px] font-semibold">{e.end_time}</span>}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">
                  {e.title}
                  {e.repeat_weekdays?.length ? <span className="ml-1.5 text-[11px] font-bold text-muted">↻ cada {e.repeat_weekdays.map((n) => WEEKDAYS[n - 1].short).join(" ")}</span> : null}
                </p>
                <p className="text-xs text-muted">
                  {[
                    categoryOf(e.category).label,
                    childName(e.child_id),
                    e.assigned_to && `Lleva: ${e.assigned_to}`,
                    e.pickup_by && `Recoge: ${e.pickup_by}`,
                    returnLabel(e.return_to, nameOf) && `Vuelve ${returnLabel(e.return_to, nameOf)}`,
                    e.notes,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <button onClick={() => removeEvent(e)} aria-label={`Borrar ${e.title}`} className="h-11 w-11 text-lg text-muted">
                ×
              </button>
            </div>
          ))
        )}
      </Card>

      {care && <TurnChanges defaultDate={selected} />}

      {hasCustody && (
        <Card className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold">Cambios y vacaciones</h2>
            {isParent && (
              <button onClick={() => setSheet("change")} className="py-2 text-[13px] font-bold text-mama">
                + Pedir cambio
              </button>
            )}
          </div>
          {upcomingChanges.length === 0 ? (
            <Empty>Sin cambios sobre el calendario habitual.</Empty>
          ) : (
            upcomingChanges.map((c) => (
              <div key={c.id} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${c.guardian === "mama" ? "bg-mama" : "bg-papa"}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">
                    {c.start_date === c.end_date ? shortDate(c.start_date) : `${shortDate(c.start_date)} – ${shortDate(c.end_date)}`} · con {nameOf(c.guardian)}
                  </p>
                  {c.reason && <p className="text-xs text-muted">{c.reason}</p>}
                </div>
                {isParent && (
                  <button onClick={() => cancelChange(c)} aria-label="Anular cambio" className="h-11 w-11 text-lg text-muted">
                    ×
                  </button>
                )}
              </div>
            ))
          )}
        </Card>
      )}

      {sheet === "event" && (
        <AddEventSheet
          defaultDate={selected}
          onClose={() => setSheet(null)}
          onSaved={(date) => {
            setSheet(null);
            setSelected(date);
            const d = fromIso(date);
            setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
            load();
          }}
        />
      )}
      {sheet === "change" && (
        <ChangeSheet
          defaultDate={selected}
          defaultGuardian={selGuardian ? otherOf(selGuardian) : "mama"}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function AddEventSheet({ defaultDate, onClose, onSaved }: { defaultDate: string; onClose: () => void; onSaved: (date: string) => void }) {
  const { family, children, nameOf, care, members } = useFamily();
  const [endTime, setEndTime] = useState("");
  const [pickupBy, setPickupBy] = useState("");
  const [returnTo, setReturnTo] = useState("");
  const [returnOther, setReturnOther] = useState("");
  const [repeat, setRepeat] = useState<number[]>([]);
  const [repeatUntil, setRepeatUntil] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<EventCategory>(care ? "medico" : "general");
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState("");
  const [childId, setChildId] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.from("events").insert({
      family_id: family.id,
      title,
      category,
      date,
      time: time || null,
      child_id: childId || (care && children.length === 1 ? children[0].id : null),
      assigned_to: assignedTo || null,
      notes: notes || null,
      end_time: endTime || null,
      pickup_by: pickupBy || null,
      return_to: returnTo === "otro" ? returnOther || null : returnTo || null,
      repeat_weekdays: repeat.length ? [...repeat].sort() : null,
      repeat_until: repeat.length && repeatUntil ? repeatUntil : null,
    }).select("id").single();
    setBusy(false);
    if (error) return setError(errorMessage(error));
    notify("event", data?.id);
    onSaved(date);
  }

  return (
    <Sheet title="Nuevo evento" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="¿Qué es?">
          <Input required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={care ? "Ej. Cardiólogo, análisis, fisio…" : "Ej. Pediatra, fútbol, cumpleaños…"} />
        </Field>
        <Field label="Tipo">
          <Select value={category} onChange={(e) => setCategory(e.target.value as EventCategory)}>
            {CATEGORIES.filter((c) => !care || ["medico", "general", "cumple", "recogida"].includes(c.value)).map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Día">
            <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Empieza (opcional)">
            <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
        {!care && (
          <Field label="Termina (opcional)">
            <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </Field>
        )}
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-xs font-bold text-muted">¿Se repite cada semana?</legend>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((w) => {
              const on = repeat.includes(w.n);
              return (
                <button
                  type="button"
                  key={w.n}
                  aria-pressed={on}
                  aria-label={w.long}
                  onClick={() => setRepeat((r) => (on ? r.filter((x) => x !== w.n) : [...r, w.n]))}
                  className={`h-10 rounded-lg text-sm font-bold ${on ? "bg-ink text-white" : "bg-white text-muted"}`}
                >
                  {w.short}
                </button>
              );
            })}
          </div>
          {repeat.length > 0 && (
            <Field label="Hasta (vacío = sin fin, p. ej. fin de curso)">
              <Input type="date" value={repeatUntil} onChange={(e) => setRepeatUntil(e.target.value)} />
            </Field>
          )}
        </fieldset>
        {children.length > (care ? 1 : 0) && (
          <Field label="¿Para quién?">
            <Select value={childId} onChange={(e) => setChildId(e.target.value)}>
              <option value="">Toda la familia</option>
              {children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {care ? (
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-xs font-bold text-muted">¿Quién le acompaña?</legend>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => (
                <button
                  key={m.user_id}
                  type="button"
                  aria-pressed={assignedTo === m.display_name}
                  onClick={() => setAssignedTo(assignedTo === m.display_name ? "" : m.display_name)}
                  className={`h-10 rounded-full px-4 text-sm font-bold ${assignedTo === m.display_name ? "bg-ink text-white" : "bg-white"}`}
                >
                  {m.display_name}
                </button>
              ))}
            </div>
            <Input value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} placeholder="U otra persona…" aria-label="Otra persona" className="mt-1" />
          </fieldset>
        ) : (<>
        <div className="grid grid-cols-2 gap-3">
          <Field label={category === "recogida" ? "¿Quién recoge?" : "¿Quién lo lleva?"}>
            <Input value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} placeholder="Ej. Papá, abuela…" />
          </Field>
          <Field label={category === "recogida" ? "¿Quién lo entrega?" : "¿Quién lo recoge?"}>
            <Input value={pickupBy} onChange={(e) => setPickupBy(e.target.value)} placeholder="Ej. Mamá" />
          </Field>
        </div>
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
          <Field label="¿Dónde?">
            <Input value={returnOther} onChange={(e) => setReturnOther(e.target.value)} placeholder="Ej. a casa de los abuelos" />
          </Field>
        )}
        </>)}
        <Field label="Notas (opcional)">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={care ? "Ej. ir en ayunas, llevar los informes…" : "Ej. traer cartilla, ropa de deporte…"} />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</Button>
      </form>
    </Sheet>
  );
}

function ChangeSheet({
  defaultDate,
  defaultGuardian,
  onClose,
  onSaved,
}: {
  defaultDate: string;
  defaultGuardian: Guardian;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { family, members, nameOf } = useFamily();
  const [start, setStart] = useState(defaultDate);
  const [end, setEnd] = useState(defaultDate);
  const [g, setG] = useState<Guardian>(defaultGuardian);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bothParents = members.filter((m) => m.role !== "otro").length > 1;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (end < start) return setError("La fecha final no puede ser anterior a la inicial.");
    setBusy(true);
    const { data, error } = await supabase.from("custody_changes").insert({
      family_id: family.id,
      start_date: start,
      end_date: end,
      guardian: g,
      reason: reason || null,
      status: bothParents ? "pending" : "approved",
    }).select("id").single();
    setBusy(false);
    if (error) return setError(errorMessage(error));
    if (bothParents) notify("change", data?.id);
    onSaved();
  }

  return (
    <Sheet title="Pedir un cambio" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <p className="text-sm text-muted">Para vacaciones, intercambios de fines de semana o cualquier día que no siga el calendario habitual.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Desde">
            <Input type="date" required value={start} onChange={(e) => { setStart(e.target.value); if (end < e.target.value) setEnd(e.target.value); }} />
          </Field>
          <Field label="Hasta (incluido)">
            <Input type="date" required value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        <Field label="Esos días estarán con">
          <Select value={g} onChange={(e) => setG(e.target.value as Guardian)}>
            <option value="mama">{nameOf("mama")} (mamá)</option>
            <option value="papa">{nameOf("papa")} (papá)</option>
          </Select>
        </Field>
        <Field label="Motivo (opcional)">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej. Vacaciones de verano, boda familiar…" />
        </Field>
        {bothParents && <p className="text-xs text-muted">El otro progenitor tendrá que aceptarlo para que cambie el calendario.</p>}
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? "Enviando…" : bothParents ? "Enviar propuesta" : "Guardar cambio"}</Button>
      </form>
    </Sheet>
  );
}
