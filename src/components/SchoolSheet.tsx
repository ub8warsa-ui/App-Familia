"use client";

import { useState, type FormEvent } from "react";
import { WEEKDAYS } from "@/lib/occurrences";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Child } from "@/lib/types";
import { useFamily } from "./FamilyProvider";
import { Button, ErrorText, Sheet } from "./ui";

type Day = { out: string; pickup: string };

/** Horario de salida del cole y quién recoge normalmente, de lunes a viernes */
export function SchoolSheet({ child, onClose }: { child: Child; onClose: () => void }) {
  const { reload } = useFamily();
  const [days, setDays] = useState<Record<string, Day>>(() =>
    Object.fromEntries(
      WEEKDAYS.slice(0, 5).map((w) => [String(w.n), { out: child.school_schedule?.[w.n]?.out ?? "", pickup: child.school_schedule?.[w.n]?.pickup ?? "" }]),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (n: string, k: keyof Day, v: string) => setDays((d) => ({ ...d, [n]: { ...d[n], [k]: v } }));

  function copyMonday() {
    setDays((d) => Object.fromEntries(Object.keys(d).map((n) => [n, { ...d["1"] }])));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const clean = Object.fromEntries(
      Object.entries(days)
        .filter(([, v]) => v.out || v.pickup)
        .map(([n, v]) => [n, { out: v.out || undefined, pickup: v.pickup.trim() || undefined }]),
    );
    const { error } = await supabase
      .from("children")
      .update({ school_schedule: Object.keys(clean).length ? clean : null })
      .eq("id", child.id);
    setBusy(false);
    if (error) return setError(errorMessage(error));
    await reload();
    onClose();
  }

  return (
    <Sheet title={`Horario del cole de ${child.name}`} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-3">
        <p className="text-sm text-muted">Hora de salida y quién le recoge normalmente. Si un día cambia, apúntalo en el calendario como «Recogida».</p>
        <div className="grid grid-cols-[72px_96px_1fr] items-center gap-2 text-xs font-bold text-muted">
          <span />
          <span>Sale a las</span>
          <span>Recoge</span>
        </div>
        {WEEKDAYS.slice(0, 5).map((w) => (
          <div key={w.n} className="grid grid-cols-[72px_96px_1fr] items-center gap-2">
            <span className="text-sm font-bold">{w.long}</span>
            <input
              type="time"
              aria-label={`${w.long}: hora de salida`}
              value={days[w.n].out}
              onChange={(e) => set(String(w.n), "out", e.target.value)}
              className="h-11 rounded-xl border border-[#D5D8DE] bg-white px-2 text-[16px]"
            />
            <input
              aria-label={`${w.long}: quién recoge`}
              value={days[w.n].pickup}
              onChange={(e) => set(String(w.n), "pickup", e.target.value)}
              placeholder="Ej. Abuela"
              className="h-11 min-w-0 rounded-xl border border-[#D5D8DE] bg-white px-3 text-[16px]"
            />
          </div>
        ))}
        <button type="button" onClick={copyMonday} className="self-start py-1 text-xs font-bold text-mama">
          Copiar el lunes a toda la semana
        </button>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar horario"}</Button>
      </form>
    </Sheet>
  );
}
