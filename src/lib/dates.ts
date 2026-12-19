/** Fecha local → "AAAA-MM-DD" */
export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "AAAA-MM-DD" → fecha local (sin desfases de zona horaria) */
export const fromIso = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const today = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Lunes de la semana de `d` */
export const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));

const DAY = 24 * 60 * 60 * 1000;

export const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-ES", opts).format(d);

/** "hoy", "mañana", "lunes 21", … */
export function relativeDay(d: Date, ref = today()) {
  const diff = Math.round((d.getTime() - ref.getTime()) / DAY);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Mañana";
  if (diff > 1 && diff < 7) return fmt(d, { weekday: "long" }).replace(/^./, (c) => c.toUpperCase());
  return fmt(d, { weekday: "short", day: "numeric", month: "short" }).replace(/^./, (c) => c.toUpperCase());
}

export const euro = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);

export const ageFrom = (birth: string | null) => {
  if (!birth) return null;
  const b = fromIso(birth);
  const t = today();
  let a = t.getFullYear() - b.getFullYear();
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--;
  return a;
};
