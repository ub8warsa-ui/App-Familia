"use client";

import { Avatar, Field, Select } from "./ui";
import { TURN_OPTIONS } from "@/lib/turns";
import type { Member } from "@/lib/types";

export type TurnsDraft = { days: number | null; order: string[] };

/** Turnos entre hermanos: cuánto dura cada turno y en qué orden */
export function TurnsEditor({ value, onChange, people }: { value: TurnsDraft; onChange: (v: TurnsDraft) => void; people: Member[] }) {
  const ordered = value.order.map((id) => people.find((p) => p.user_id === id)).filter(Boolean) as Member[];
  const move = (i: number, d: -1 | 1) => {
    const o = [...value.order];
    [o[i], o[i + d]] = [o[i + d], o[i]];
    onChange({ ...value, order: o });
  };

  return (
    <div className="flex flex-col gap-3">
      <Field label="¿Cómo os turnáis?">
        <Select value={value.days ?? ""} onChange={(e) => onChange({ ...value, days: e.target.value ? Number(e.target.value) : null })}>
          {TURN_OPTIONS.map((o) => (
            <option key={o.label} value={o.days ?? ""}>{o.label}</option>
          ))}
        </Select>
      </Field>
      {value.days && (
        <div className="flex flex-col">
          <p className="mb-1 text-xs font-bold text-muted">Orden (el primero tiene el turno actual)</p>
          {ordered.length < 2 && <p className="text-sm text-muted">Cuando tus hermanos se unan con el código, aparecerán aquí.</p>}
          {ordered.map((p, i) => (
            <div key={p.user_id} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2">
              <span className="w-5 text-center text-sm font-extrabold text-muted">{i + 1}</span>
              <Avatar name={p.display_name} tone="purple" size={32} />
              <span className="flex-1 text-sm font-bold">{p.display_name}</span>
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Subir a ${p.display_name}`} className="h-10 w-10 rounded-lg bg-bg font-bold disabled:opacity-30">↑</button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === ordered.length - 1} aria-label={`Bajar a ${p.display_name}`} className="h-10 w-10 rounded-lg bg-bg font-bold disabled:opacity-30">↓</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
