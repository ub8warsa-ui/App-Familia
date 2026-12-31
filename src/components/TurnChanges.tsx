"use client";

import { useState, type FormEvent } from "react";
import { useFamily } from "./FamilyProvider";
import { Button, Card, Empty, ErrorText, Field, Input, Select, Sheet } from "./ui";
import { fmt, fromIso, iso, today } from "@/lib/dates";
import { notify } from "@/lib/push";
import { errorMessage, supabase } from "@/lib/supabase";
import { rotation } from "@/lib/turns";
import type { TurnChange } from "@/lib/types";

const short = (s: string) => fmt(fromIso(s), { day: "numeric", month: "short" });
const range = (c: TurnChange) => (c.start_date === c.end_date ? short(c.start_date) : `del ${short(c.start_date)} al ${short(c.end_date)}`);

/** Cambios de turno entre hermanos: pedir, aprobar y ver los próximos */
export function TurnChanges({ defaultDate }: { defaultDate: string }) {
  const { family, carers: members, userId, isParent, turnChanges, reload } = useFamily();
  const [open, setOpen] = useState(false);
  const nameOf = (uid: string) => (uid === userId ? "ti" : members.find((m) => m.user_id === uid)?.display_name ?? "alguien");
  const pending = turnChanges.filter((c) => c.status === "pending");
  const upcoming = turnChanges.filter((c) => c.status === "approved" && c.end_date >= iso(today()));

  async function answer(c: TurnChange, status: "approved" | "rejected") {
    await supabase.from("turn_changes").update({ status }).eq("id", c.id);
    notify("turn_change_answer", c.id);
    reload();
  }
  async function cancel(c: TurnChange) {
    if (!confirm("¿Anular este cambio de turno?")) return;
    await supabase.from("turn_changes").delete().eq("id", c.id);
    reload();
  }

  if (!family.care_turn_days) return null;

  return (
    <>
      {pending.map((c) => {
        const mine = c.requested_by === userId;
        return (
          <Card key={c.id} className="flex flex-col gap-2.5 border-2 border-papa-soft">
            <div>
              <p className="text-xs font-bold text-papa-ink">{mine ? "Esperando respuesta" : `${nameOf(c.requested_by)} pide un cambio de turno`}</p>
              <p className="text-[15px] font-extrabold first-letter:uppercase">
                {range(c)}: cuida {nameOf(c.covered_by)}
              </p>
              {c.reason && <p className="text-xs text-muted">{c.reason}</p>}
            </div>
            {!isParent ? null : mine ? (
              <Button variant="secondary" onClick={() => cancel(c)}>Anular petición</Button>
            ) : (
              <div className="flex gap-2">
                <Button className="flex-1" onClick={() => answer(c, "approved")}>Vale</Button>
                <Button variant="secondary" className="flex-1" onClick={() => answer(c, "rejected")}>No puedo</Button>
              </div>
            )}
          </Card>
        );
      })}

      <Card className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold">Cambios de turno</h2>
          {isParent && (
            <button onClick={() => setOpen(true)} className="py-2 text-[13px] font-bold text-mama">
              + Pedir cambio
            </button>
          )}
        </div>
        {upcoming.length === 0 ? (
          <Empty>¿No puedes algún día? Pide que otro hermano te cubra.</Empty>
        ) : (
          upcoming.map((c) => (
            <div key={c.id} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#6B4FB8]" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold first-letter:uppercase">
                  {range(c)} · cuida {nameOf(c.covered_by)}
                </p>
                {c.reason && <p className="text-xs text-muted">{c.reason}</p>}
              </div>
              {isParent && (
                <button onClick={() => cancel(c)} aria-label="Anular cambio" className="h-11 w-11 text-lg text-muted">×</button>
              )}
            </div>
          ))
        )}
      </Card>

      {open && <TurnChangeSheet defaultDate={defaultDate} onClose={() => setOpen(false)} />}
    </>
  );
}

function TurnChangeSheet({ defaultDate, onClose }: { defaultDate: string; onClose: () => void }) {
  const { family, carers, userId, reload } = useFamily();
  const others = rotation(family, carers).filter((m) => m.user_id !== userId);
  const [start, setStart] = useState(defaultDate);
  const [end, setEnd] = useState(defaultDate);
  const [who, setWho] = useState(others[0]?.user_id ?? userId);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Si nadie más usa la app, no hay a quién pedir permiso: queda apuntado
  const alone = !rotation(family, carers).some((m) => m.user_id !== userId && !m.noApp);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (end < start) return setError("La fecha final no puede ser anterior a la inicial.");
    setBusy(true);
    const { data, error } = await supabase
      .from("turn_changes")
      .insert({ family_id: family.id, start_date: start, end_date: end, covered_by: who, reason: reason || null, status: alone ? "approved" : "pending" })
      .select("id")
      .single();
    setBusy(false);
    if (error) return setError(errorMessage(error));
    if (!alone) notify("turn_change", data?.id);
    await reload();
    onClose();
  }

  return (
    <Sheet title="Pedir un cambio de turno" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Desde">
            <Input type="date" required value={start} onChange={(e) => { setStart(e.target.value); if (end < e.target.value) setEnd(e.target.value); }} />
          </Field>
          <Field label="Hasta">
            <Input type="date" required value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        <Field label="¿Quién cuida esos días?">
          <Select value={who} onChange={(e) => setWho(e.target.value)}>
            {rotation(family, carers).map((m) => (
              <option key={m.user_id} value={m.user_id}>{m.user_id === userId ? `Yo (${m.display_name})` : m.noApp ? `${m.display_name} (sin app)` : m.display_name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Motivo (opcional)">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej. Viaje de trabajo" />
        </Field>
        <p className="text-xs text-muted">{alone ? "Como nadie más de los turnos usa la app, queda apuntado directamente." : "Tus hermanos recibirán un aviso para decir que sí."}</p>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? "Enviando…" : "Pedir cambio"}</Button>
      </form>
    </Sheet>
  );
}
