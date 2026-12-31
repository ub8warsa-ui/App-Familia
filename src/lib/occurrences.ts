import { addDays, fromIso, iso } from "./dates";
import { supabase } from "./supabase";
import type { FamilyEvent, Occurrence } from "./types";

/** Día de la semana ISO: 1 = lunes … 7 = domingo */
export const isoWeekday = (d: Date) => ((d.getDay() + 6) % 7) + 1;

/** Convierte eventos (únicos o semanales) en apariciones día a día entre from y to (incluidos) */
export function expand(events: FamilyEvent[], from: string, to: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const e of events) {
    if (!e.repeat_weekdays || e.repeat_weekdays.length === 0) {
      if (e.date >= from && e.date <= to) out.push({ ...e, on: e.date });
      continue;
    }
    const start = e.date > from ? e.date : from;
    const end = e.repeat_until && e.repeat_until < to ? e.repeat_until : to;
    for (let d = fromIso(start); iso(d) <= end; d = addDays(d, 1)) {
      const wd = isoWeekday(d);
      if (!e.repeat_weekdays.includes(wd)) continue;
      const day = iso(d);
      const ex = e.exceptions?.[day];
      if (ex?.cancel) continue;
      // Cada día puede tener su horario, y un día concreto puede cambiar
      const slot = e.repeat_times?.[String(wd)];
      out.push({
        ...e,
        on: day,
        time: ex?.time ?? slot?.time ?? e.time,
        end_time: ex?.end ?? slot?.end ?? e.end_time,
        location: ex?.location ?? e.location ?? null,
        assigned_to: ex?.lleva ?? slot?.lleva ?? e.assigned_to,
        pickup_by: ex?.recoge ?? slot?.recoge ?? e.pickup_by,
        notes: ex?.note ?? e.notes,
        changed: ex,
      });
    }
  }
  return out.sort((a, b) => (a.on + (a.time ?? "")).localeCompare(b.on + (b.time ?? "")));
}

/** Trae de la base de datos los eventos de una familia que caen entre from y to, ya expandidos */
export async function fetchOccurrences(familyId: string, from: string, to: string, filter?: { category?: string; childId?: string }) {
  let q = supabase
    .from("events")
    .select("*")
    .eq("family_id", familyId)
    .lte("date", to)
    .or(`and(repeat_weekdays.is.null,date.gte.${from}),and(repeat_weekdays.not.is.null,or(repeat_until.is.null,repeat_until.gte.${from}))`);
  if (filter?.category) q = q.eq("category", filter.category);
  const { data } = await q;
  let rows = (data ?? []) as FamilyEvent[];
  if (filter?.childId) rows = rows.filter((e) => !e.child_id || e.child_id === filter.childId);
  return expand(rows, from, to);
}

export const WEEKDAYS = [
  { n: 1, short: "L", long: "Lunes" },
  { n: 2, short: "M", long: "Martes" },
  { n: 3, short: "X", long: "Miércoles" },
  { n: 4, short: "J", long: "Jueves" },
  { n: 5, short: "V", long: "Viernes" },
  { n: 6, short: "S", long: "Sábado" },
  { n: 7, short: "D", long: "Domingo" },
];

/** Texto de «adónde vuelve» */
export function returnLabel(v: string | null, nameOf: (g: "mama" | "papa") => string) {
  if (!v) return null;
  if (v === "mama" || v === "papa") return `a casa de ${nameOf(v)}`;
  if (v === "guardian") return "a la casa donde le toca";
  return v;
}
