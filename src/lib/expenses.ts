import type { Expense, ExpenseCategory, Member } from "./types";

export const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string; color: string }[] = [
  { value: "ropa", label: "Ropa y calzado", color: "#8E5BD9" },
  { value: "colegio", label: "Colegio y material", color: "#2F6FDB" },
  { value: "comedor", label: "Comedor", color: "#5B8DEF" },
  { value: "extraescolares", label: "Extraescolares", color: "#2E9E6B" },
  { value: "salud", label: "Médicos y farmacia", color: "#C0392B" },
  { value: "ocio", label: "Ocio y cumpleaños", color: "#E0A800" },
  { value: "mascotas", label: "Mascotas", color: "#1F7A52" },
  { value: "cuidados", label: "Cuidadora o residencia", color: "#6B4FB8" },
  { value: "hogar", label: "Casa y compra", color: "#C98A00" },
  { value: "otros", label: "Otros", color: "#8A90A0" },
];

/** Las que tienen sentido en un grupo de cuidado de un mayor */
export const CARE_CATEGORIES: ExpenseCategory[] = ["salud", "cuidados", "hogar", "ropa", "ocio", "otros"];

export const expenseCategory = (c: ExpenseCategory) => EXPENSE_CATEGORIES.find((x) => x.value === c) ?? EXPENSE_CATEGORIES.at(-1)!;

/**
 * Balance entre los dos progenitores.
 * Positivo: el otro te debe. Negativo: tú le debes.
 * Cada gasto aprobado se reparte según su porcentaje (o el de la familia);
 * los pagos para saldar cuentan íntegros a favor de quien paga.
 */
export function balanceFor(userId: string, expenses: Expense[], members: Member[], defaultSplitMama: number) {
  const roleOf = (uid: string) => members.find((m) => m.user_id === uid)?.role;
  const myRole = roleOf(userId);
  let mamaCredit = 0;
  let papaCredit = 0;
  for (const e of expenses) {
    if (e.status !== "approved") continue;
    const payer = roleOf(e.paid_by);
    if (payer !== "mama" && payer !== "papa") continue;
    const amount = Number(e.amount);
    if (e.is_settlement) {
      if (payer === "mama") mamaCredit += amount;
      else papaCredit += amount;
      continue;
    }
    const split = e.split_mama ?? defaultSplitMama;
    const mamaShare = (amount * split) / 100;
    if (payer === "mama") mamaCredit += amount - mamaShare;
    else papaCredit += mamaShare;
  }
  if (myRole === "mama") return mamaCredit - papaCredit;
  if (myRole === "papa") return papaCredit - mamaCredit;
  return 0;
}
