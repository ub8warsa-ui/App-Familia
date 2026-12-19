"use client";

import { CUSTODY_PRESETS, cycleGuardian, presetFor, shiftAnchor } from "@/lib/custody";
import { addDays, fromIso, iso, mondayOf, today } from "@/lib/dates";
import { REGIONS } from "@/lib/holidays";
import type { CustodyType, Guardian } from "@/lib/types";
import { Field, Input, Select } from "./ui";

export type CustodyDraft = {
  custody_type: CustodyType;
  custody_cycle: string;
  custody_anchor: string;
  custody_first: Guardian;
  handover_time: string;
  region: string;
};

const DAYS = ["L", "M", "X", "J", "V", "S", "D"];

/** Elegir modelo de custodia con vista previa de las próximas dos semanas */
export function CustodyEditor({ value, onChange }: { value: CustodyDraft; onChange: (v: CustodyDraft) => void }) {
  const set = (patch: Partial<CustodyDraft>) => onChange({ ...value, ...patch });
  const preset = presetFor(value.custody_type);
  const start = mondayOf(today());
  const cells = Array.from({ length: 14 }, (_, i) => addDays(start, i));
  const hasCycle = value.custody_type !== "none";

  function toggle(d: Date) {
    if (value.custody_type !== "custom") return;
    const days = Math.round((d.getTime() - fromIso(value.custody_anchor).getTime()) / 86400000);
    const idx = ((days % 14) + 14) % 14;
    const c = value.custody_cycle.split("");
    c[idx] = c[idx] === "A" ? "B" : "A";
    set({ custody_cycle: c.join("") });
  }

  return (
    <div className="flex flex-col gap-4">
      <Field label="Modelo de custodia">
        <Select
          value={value.custody_type}
          onChange={(e) => {
            const t = e.target.value as CustodyType;
            set({ custody_type: t, custody_cycle: presetFor(t).cycle });
          }}
        >
          {CUSTODY_PRESETS.map((p) => (
            <option key={p.type} value={p.type}>
              {p.label}
            </option>
          ))}
        </Select>
      </Field>
      <p className="-mt-2 text-xs text-muted">{preset.help}</p>

      {hasCycle && (
        <div className="flex flex-col gap-2 rounded-2xl bg-bg p-3">
          <p className="text-xs font-bold text-muted">
            Así quedarían estas dos semanas{value.custody_type === "custom" ? " · toca un día para cambiarlo" : ""}
          </p>
          {[0, 1].map((w) => (
            <div key={w}>
              <p className="mb-1 text-[11px] font-bold text-muted">{w === 0 ? "Esta semana" : "La semana que viene"}</p>
              <div className="grid grid-cols-7 gap-1">
                {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
                  const g = cycleGuardian(value, d);
                  return (
                    <button
                      type="button"
                      key={iso(d)}
                      onClick={() => toggle(d)}
                      aria-label={`${DAYS[i]} ${d.getDate()}: con ${g === "mama" ? "mamá" : "papá"}`}
                      className={`flex h-12 flex-col items-center justify-center rounded-lg text-[11px] font-bold ${
                        g === "mama" ? "bg-mama-soft text-mama-ink" : "bg-papa-soft text-papa-ink"
                      } ${iso(d) === iso(today()) ? "ring-2 ring-ink" : ""}`}
                    >
                      <span className="text-muted">{DAYS[i]}</span>
                      <span>{g === "mama" ? "Mamá" : "Papá"}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="mt-1 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => set({ custody_first: value.custody_first === "mama" ? "papa" : "mama" })}
              className="h-10 rounded-xl bg-white text-xs font-bold"
            >
              ⇄ Cambiar mamá / papá
            </button>
            <button
              type="button"
              onClick={() => set({ custody_anchor: shiftAnchor(value.custody_anchor, 1) })}
              className="h-10 rounded-xl bg-white text-xs font-bold"
            >
              ↻ Mover una semana
            </button>
          </div>
          <p className="text-[11px] text-muted">Usa estos botones hasta que coincida con vuestro calendario real.</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        {hasCycle && (
          <Field label="Hora del cambio">
            <Input type="time" value={value.handover_time} onChange={(e) => set({ handover_time: e.target.value })} />
          </Field>
        )}
        <Field label="Comunidad (festivos)">
          <Select value={value.region} onChange={(e) => set({ region: e.target.value })}>
            <option value="">Solo nacionales</option>
            {REGIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </div>
  );
}

export function defaultDraft(): CustodyDraft {
  return {
    custody_type: "alternate_weeks",
    custody_cycle: presetFor("alternate_weeks").cycle,
    custody_anchor: iso(mondayOf(today())),
    custody_first: "mama",
    handover_time: "18:00",
    region: "",
  };
}
