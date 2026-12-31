import { addDays, fromIso, iso } from "./dates";
import { supabase } from "./supabase";
import type { Family, Member, TurnChange } from "./types";

/** Los de la app más los hermanos sin app (solo círculos de cuidado), para los turnos */
export async function withHelpers(family: Pick<Family, "id" | "kind">, members: Member[]): Promise<Member[]> {
  if (family.kind !== "care") return members;
  const { data, error } = await supabase.rpc("care_helpers", { fam: family.id });
  if (error || !data) return members; // sin el 014 todavía: como antes
  const extra = (data as { id: string; name: string }[])
    .filter((p) => !members.some((m) => m.user_id === p.id))
    .map((p): Member => ({
      family_id: family.id, user_id: p.id, display_name: p.name, role: "cuida", access: "full",
      notify_prefs: null, related_to: null, label: null, auto: true, noApp: true,
    }));
  return [...members, ...extra];
}

/** Quién entra en los turnos: los que cuidan con acceso completo, en el orden elegido */
export function rotation(family: Family, members: Member[]): Member[] {
  const carers = members.filter((m) => m.role !== "otro" && m.access === "full");
  const order = family.care_rotation ?? [];
  const chosen = order.map((id) => carers.find((m) => m.user_id === id)).filter(Boolean) as Member[];
  // Quien se une después y aún no está en el orden, va al final
  return [...chosen, ...carers.filter((m) => !order.includes(m.user_id))];
}

const DAY = 86_400_000;

export type Turn = { member: Member; start: Date; end: Date; index: number; change?: TurnChange };

/** El turno que cubre un día: quién cuida y desde/hasta cuándo (con los cambios aprobados) */
export function turnOn(family: Family, members: Member[], d: Date, changes: TurnChange[] = []): Turn | null {
  const base = baseTurn(family, members, d);
  const key = iso(d);
  const ch = changes.find((c) => c.status === "approved" && c.start_date <= key && key <= c.end_date);
  const cover = ch && members.find((m) => m.user_id === ch.covered_by);
  if (ch && cover) return { member: cover, start: fromIso(ch.start_date), end: fromIso(ch.end_date), index: base?.index ?? 0, change: ch };
  return base;
}

function baseTurn(family: Family, members: Member[], d: Date): Turn | null {
  const list = rotation(family, members);
  const days = family.care_turn_days;
  if (!days || list.length === 0 || !family.care_anchor) return null;
  const anchor = fromIso(family.care_anchor);
  const k = Math.floor(Math.round((fromIso(iso(d)).getTime() - anchor.getTime()) / DAY) / days);
  const index = ((k % list.length) + list.length) % list.length;
  const start = addDays(anchor, k * days);
  return { member: list[index], start, end: addDays(start, days - 1), index };
}

/** El siguiente turno después del actual */
export function nextTurn(family: Family, members: Member[], d: Date, changes: TurnChange[] = []): Turn | null {
  const now = turnOn(family, members, d, changes);
  if (!now || rotation(family, members).length < 2) return null;
  return turnOn(family, members, addDays(now.end, 1), changes);
}

/** Próximos turnos de una persona (para «¿cuándo me toca?») */
export function myNextTurn(family: Family, members: Member[], userId: string, from: Date, changes: TurnChange[] = []): Turn | null {
  const days = family.care_turn_days ?? 0;
  const n = rotation(family, members).length;
  if (!days || !n) return null;
  let t = turnOn(family, members, from, changes);
  for (let i = 0; t && i <= n + changes.length + 1; i++) {
    if (t.member.user_id === userId && t.end >= from) return t;
    t = turnOn(family, members, addDays(t.end, 1), changes);
  }
  return null;
}

export const TURN_OPTIONS: { days: number | null; label: string }[] = [
  { days: 7, label: "Una semana cada uno" },
  { days: 14, label: "Dos semanas cada uno" },
  { days: 1, label: "Un día cada uno" },
  { days: 3, label: "Tres días cada uno" },
  { days: null, label: "Sin turnos fijos" },
];

/** Reparto entre hermanos: lo que ha puesto cada uno menos lo que le toca */
export function careBalances(
  expenses: { amount: number; paid_by: string; paid_to: string | null; status: string; is_settlement: boolean }[],
  people: Member[],
) {
  const ids = people.map((p) => p.user_id);
  const net = new Map(ids.map((id) => [id, 0]));
  for (const e of expenses) {
    if (e.status !== "approved" || !net.has(e.paid_by)) continue;
    const amount = Number(e.amount);
    if (e.is_settlement) {
      if (!e.paid_to || !net.has(e.paid_to)) continue;
      net.set(e.paid_by, net.get(e.paid_by)! + amount);
      net.set(e.paid_to, net.get(e.paid_to)! - amount);
      continue;
    }
    const share = amount / ids.length;
    for (const id of ids) net.set(id, net.get(id)! - share);
    net.set(e.paid_by, net.get(e.paid_by)! + amount);
  }
  return net;
}
