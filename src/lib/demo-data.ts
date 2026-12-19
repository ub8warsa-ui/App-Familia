/**
 * Datos de ejemplo para enseñar la app antes de tener base de datos.
 * Más adelante se sustituirán por los datos reales de cada familia (Supabase).
 */

export type Guardian = "mama" | "papa";

/** Fecha «de hoy» de la demo, fija para que los ejemplos cuadren */
export const DEMO_TODAY = new Date(2026, 11, 19); // 19 de diciembre de 2026

export const family = {
  me: { name: "Laura", role: "mama" as Guardian },
  other: { name: "Javier", role: "papa" as Guardian },
  kids: [
    { id: "martina", name: "Martina", age: 5, initial: "M" },
    { id: "leo", name: "Leo", age: 8, initial: "L" },
  ],
  pets: [{ id: "luna", name: "Luna", kind: "Perra", age: 3 }],
};

/**
 * Régimen de custodia: semanas alternas de lunes a domingo.
 * La semana que empieza en `anchorMonday` es de mamá.
 */
export const custody = {
  anchorMonday: new Date(2026, 10, 30), // lunes 30 de noviembre de 2026
  firstGuardian: "mama" as Guardian,
  handover: "Domingo 18:00",
};

export function guardianOn(date: Date): Guardian {
  const ms = 24 * 60 * 60 * 1000;
  const days = Math.floor((date.getTime() - custody.anchorMonday.getTime()) / ms);
  const week = Math.floor(days / 7);
  const even = ((week % 2) + 2) % 2 === 0;
  return even ? custody.firstGuardian : custody.firstGuardian === "mama" ? "papa" : "mama";
}

/** Festivos nacionales de ejemplo (después se añadirán los autonómicos) */
export const holidays = ["2026-12-08", "2026-12-25", "2027-01-01", "2027-01-06"];

export const upcoming = [
  { title: "Fútbol de Leo", when: "Lunes 17:00", detail: "lleva papá", color: "papa" as const, day: 21 },
  { title: "Pediatra de Martina", when: "Martes 9:30", detail: "Dr. Ruiz · revisión", color: "papa" as const, day: 22 },
  { title: "Veterinario de Luna", when: "Viernes 10:30", detail: "vacuna anual", color: "pet" as const, day: 25 },
];

export const martinaProfile = {
  allergy: "Alergia a la penicilina",
  fields: [
    { label: "Pediatra", value: "Dr. Ruiz" },
    { label: "Colegio", value: "CEIP Los Olivos · 3º Inf." },
    { label: "Medicación", value: "Ventolín si tose" },
    { label: "Actividades", value: "Natación · martes" },
  ],
};

export const members = [
  { initial: "J", name: "Javier · papá", sees: "Todo lo de Leo y Martina", tone: "papa" },
  { initial: "C", name: "Abuela Carmen", sees: "Solo calendario y recogidas", tone: "purple" },
  { initial: "S", name: "Sofía · niñera", sees: "Recogidas, alergias y teléfonos", tone: "pet" },
  { initial: "P", name: "Pablo · vecino", sees: "Solo Luna (paseos y comida)", tone: "gray" },
] as const;

export type Expense = {
  id: string;
  name: string;
  amount: number;
  paidBy: Guardian;
  forWho: string;
  status: "approved" | "pending";
};

export const expenses: Expense[] = [
  { id: "botas", name: "Botas de fútbol", amount: 45.9, paidBy: "papa", forWho: "Leo", status: "pending" },
  { id: "comedor", name: "Comedor escolar", amount: 98, paidBy: "mama", forWho: "Leo y Martina", status: "approved" },
  { id: "farmacia", name: "Farmacia", amount: 12.4, paidBy: "mama", forWho: "Martina", status: "approved" },
  { id: "vet", name: "Veterinario", amount: 35, paidBy: "papa", forWho: "Luna", status: "approved" },
];

/** Lo que el otro progenitor te debe (positivo) o tú le debes (negativo), reparto 50/50 */
export function balanceForMama(list: Expense[]): number {
  const approved = list.filter((e) => e.status === "approved");
  const mama = approved.filter((e) => e.paidBy === "mama").reduce((s, e) => s + e.amount, 0);
  const papa = approved.filter((e) => e.paidBy === "papa").reduce((s, e) => s + e.amount, 0);
  return (mama - papa) / 2;
}

export const euro = (n: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);
