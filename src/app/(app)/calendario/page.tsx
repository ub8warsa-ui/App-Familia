"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { Button, Card, Empty, ErrorText, Field, Input, PageHeader, PlusIcon, Select, Sheet } from "@/components/ui";
import { addDays, fmt, fromIso, guardianOn, iso, mondayOf, today } from "@/lib/dates";
import { errorMessage, supabase } from "@/lib/supabase";
import type { FamilyEvent } from "@/lib/types";

/** Festivos nacionales de España (los autonómicos llegarán más adelante) */
const HOLIDAYS = new Set([
  "2026-01-01", "2026-01-06", "2026-04-03", "2026-05-01", "2026-08-15", "2026-10-12", "2026-11-01", "2026-12-08", "2026-12-25",
  "2027-01-01", "2027-01-06", "2027-03-26", "2027-05-01", "2027-08-15", "2027-10-12", "2027-11-01", "2027-12-06", "2027-12-08", "2027-12-25",
]);

export default function CalendarioPage() {
  const { family, children } = useFamily();
  const t = today();
  const [month, setMonth] = useState(new Date(t.getFullYear(), t.getMonth(), 1));
  const [selected, setSelected] = useState(iso(t));
  const [events, setEvents] = useState<FamilyEvent[]>([]);
  const [adding, setAdding] = useState(false);

  const cells = useMemo(() => {
    const start = mondayOf(month);
    const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
    const end = addDays(mondayOf(last), 6);
    const out: Date[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
    return out;
  }, [month]);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("events")
      .select("*")
      .eq("family_id", family.id)
      .gte("date", iso(cells[0]))
      .lte("date", iso(cells[cells.length - 1]))
      .order("date")
      .order("time", { nullsFirst: true });
    setEvents((data ?? []) as FamilyEvent[]);
  }, [family.id, cells]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const byDay = useMemo(() => {
    const m = new Map<string, FamilyEvent[]>();
    for (const e of events) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [events]);

  const dayEvents = byDay.get(selected) ?? [];
  const childName = (id: string | null) => children.find((c) => c.id === id)?.name;
  const hasCustody = family.custody_type === "alternate_weeks";

  async function remove(id: string) {
    if (!confirm("¿Borrar este evento?")) return;
    await supabase.from("events").delete().eq("id", id);
    load();
  }

  return (
    <>
      <PageHeader
        title="Calendario"
        action={
          <button
            aria-label="Añadir evento"
            onClick={() => setAdding(true)}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-white"
          >
            <PlusIcon />
          </button>
        }
      />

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
            const g = guardianOn(family, d);
            const isToday = key === iso(t);
            const isSel = key === selected;
            const holiday = HOLIDAYS.has(key);
            return (
              <button
                key={key}
                onClick={() => setSelected(key)}
                aria-label={fmt(d, { weekday: "long", day: "numeric", month: "long" })}
                aria-pressed={isSel}
                className={`flex h-[42px] flex-col items-center justify-center gap-0.5 rounded-[10px] text-sm
                  ${g === "mama" ? "bg-mama-soft" : g === "papa" ? "bg-papa-soft" : "bg-bg"}
                  ${outside ? "opacity-45" : ""}
                  ${isSel ? "shadow-[inset_0_0_0_2px_var(--color-ink)]" : isToday ? "shadow-[inset_0_0_0_2px_var(--color-mama)]" : ""}
                  ${holiday ? "font-extrabold text-[#C0392B]" : isToday ? "font-extrabold" : "font-semibold"}`}
              >
                <span>{d.getDate()}</span>
                <span className={`h-1.5 w-1.5 rounded-full ${byDay.has(key) ? "bg-ink" : "bg-transparent"}`} />
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 pt-1 text-xs font-semibold text-muted">
          {hasCustody && (
            <>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-mama-soft" />Con mamá</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-papa-soft" />Con papá</span>
            </>
          )}
          <span className="flex items-center gap-1.5"><span className="font-extrabold text-[#C0392B]">8</span>Festivo</span>
        </div>
      </Card>

      <Card className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold first-letter:uppercase">
            {fmt(fromIso(selected), { weekday: "long", day: "numeric", month: "long" })}
          </h2>
          <button onClick={() => setAdding(true)} className="py-2 text-[13px] font-bold text-mama">
            + Añadir
          </button>
        </div>
        {dayEvents.length === 0 ? (
          <Empty>Nada apuntado este día.</Empty>
        ) : (
          dayEvents.map((e) => (
            <div key={e.id} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2">
              <div className="w-12 shrink-0 text-[13px] font-bold text-muted">{e.time ?? "Todo el día"}</div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{e.title}</p>
                {(childName(e.child_id) || e.notes) && (
                  <p className="text-xs text-muted">{[childName(e.child_id), e.notes].filter(Boolean).join(" · ")}</p>
                )}
              </div>
              <button onClick={() => remove(e.id)} aria-label={`Borrar ${e.title}`} className="h-11 w-11 text-lg text-muted">
                ×
              </button>
            </div>
          ))
        )}
      </Card>

      {adding && (
        <AddEventSheet
          defaultDate={selected}
          onClose={() => setAdding(false)}
          onSaved={(date) => {
            setAdding(false);
            setSelected(date);
            const d = fromIso(date);
            setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
            load();
          }}
        />
      )}
    </>
  );
}

function AddEventSheet({ defaultDate, onClose, onSaved }: { defaultDate: string; onClose: () => void; onSaved: (date: string) => void }) {
  const { family, children } = useFamily();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState("");
  const [childId, setChildId] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.from("events").insert({
      family_id: family.id,
      title,
      date,
      time: time || null,
      child_id: childId || null,
      notes: notes || null,
    });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    onSaved(date);
  }

  return (
    <Sheet title="Nuevo evento" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="¿Qué es?">
          <Input required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej. Pediatra, fútbol, cumpleaños…" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Día">
            <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Hora (opcional)">
            <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
        {children.length > 0 && (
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
        <Field label="Notas (opcional)">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej. lleva papá, traer cartilla…" />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>
          {busy ? "Guardando…" : "Guardar"}
        </Button>
      </form>
    </Sheet>
  );
}
