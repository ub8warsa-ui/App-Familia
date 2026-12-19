import { addDays, fromIso, iso, mondayOf } from "./dates";
import type { CustodyChange, CustodyType, Family, Guardian } from "./types";

/**
 * Cada modelo de custodia es un ciclo de 14 días (dos semanas, de lunes a domingo).
 * "A" = el progenitor `custody_first`, "B" = el otro.
 */
export const CUSTODY_PRESETS: { type: CustodyType; label: string; help: string; cycle: string }[] = [
  { type: "alternate_weeks", label: "Semanas alternas", help: "Una semana con cada uno, de lunes a domingo.", cycle: "AAAAAAABBBBBBB" },
  { type: "alternate_weekends", label: "Fines de semana alternos", help: "Entre semana con uno; fin de semana (vie-dom) sí, fin de semana no con el otro.", cycle: "AAAABBBAAAAAAA" },
  { type: "2-2-3", label: "2-2-3", help: "Lun-mar con uno, mié-jue con el otro, vie-dom alternando.", cycle: "AABBAAABBAABBB" },
  { type: "2-2-5-5", label: "2-2-5-5", help: "Lun-mar fijos con uno, mié-jue fijos con el otro y fines de semana largos alternos.", cycle: "AABBAAAAABBBBB" },
  { type: "sole", label: "Custodia exclusiva", help: "Siempre con el mismo progenitor; las visitas se apuntan como cambios.", cycle: "AAAAAAAAAAAAAA" },
  { type: "custom", label: "Personalizado", help: "Tú eliges día a día las dos semanas del ciclo.", cycle: "AAAAAAABBBBBBB" },
  { type: "none", label: "Vivimos juntos / no aplica", help: "Sin reparto de días.", cycle: "" },
];

export const presetFor = (t: CustodyType) => CUSTODY_PRESETS.find((p) => p.type === t)!;

export const otherOf = (g: Guardian): Guardian => (g === "mama" ? "papa" : "mama");

const DAY = 24 * 60 * 60 * 1000;

/** Con quién toca según el ciclo, sin contar cambios puntuales */
export function cycleGuardian(family: Pick<Family, "custody_type" | "custody_anchor" | "custody_first" | "custody_cycle">, d: Date): Guardian | null {
  if (family.custody_type === "none" || !family.custody_anchor || !family.custody_first) return null;
  const cycle = family.custody_cycle || presetFor(family.custody_type)?.cycle;
  if (!cycle || cycle.length !== 14) return null;
  const days = Math.round((d.getTime() - fromIso(family.custody_anchor).getTime()) / DAY);
  const idx = ((days % 14) + 14) % 14;
  return cycle[idx] === "A" ? family.custody_first : otherOf(family.custody_first);
}

/** Con quién están ese día, teniendo en cuenta vacaciones y cambios aprobados */
export function guardianOn(family: Family, changes: CustodyChange[], d: Date): Guardian | null {
  const key = iso(d);
  const change = changes.find((c) => c.status === "approved" && c.start_date <= key && key <= c.end_date);
  if (change) return change.guardian;
  return cycleGuardian(family, d);
}

/** Próximo día en que los niños cambian de casa (o null si no hay cambios en 60 días) */
export function nextHandover(family: Family, changes: CustodyChange[], from: Date) {
  const now = guardianOn(family, changes, from);
  if (!now) return null;
  for (let i = 1; i <= 60; i++) {
    const d = addDays(from, i);
    const g = guardianOn(family, changes, d);
    if (g && g !== now) return { date: d, to: g };
  }
  return null;
}

/** Lunes de referencia por defecto: el de esta semana */
export const defaultAnchor = (today: Date) => iso(mondayOf(today));

/** Desplaza el ciclo una semana (para cuadrar en qué semana del ciclo estáis) */
export const shiftAnchor = (anchor: string, weeks: number) => iso(addDays(fromIso(anchor), 7 * weeks));
