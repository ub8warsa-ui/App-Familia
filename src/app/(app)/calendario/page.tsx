import type { Metadata } from "next";
import { Avatar, Card, PageHeader } from "@/components/ui";
import { DEMO_TODAY, family, guardianOn, holidays, upcoming } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Calendario" };

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Devuelve las celdas (semanas completas, de lunes a domingo) del mes de `ref` */
function monthCells(ref: Date) {
  const first = new Date(ref.getFullYear(), ref.getMonth(), 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  const last = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
  const end = new Date(last);
  end.setDate(last.getDate() + (6 - ((last.getDay() + 6) % 7)));
  const cells: Date[] = [];
  for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) cells.push(new Date(d));
  return cells;
}

export default function CalendarioPage() {
  const today = DEMO_TODAY;
  const cells = monthCells(today);
  const monthLabel = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" }).format(today);
  const eventDays = new Set(upcoming.map((e) => e.day));

  return (
    <>
      <PageHeader
        title="Calendario"
        action={
          <button aria-label="Añadir evento" className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-white">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        }
      />

      <Card className="flex flex-col gap-2 rounded-[22px] px-3">
        <div className="flex items-center justify-between px-1">
          <button aria-label="Mes anterior" className="h-9 w-11 text-lg text-muted">‹</button>
          <h2 className="text-base font-extrabold first-letter:uppercase">{monthLabel}</h2>
          <button aria-label="Mes siguiente" className="h-9 w-11 text-lg text-muted">›</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-muted">
          {["L", "M", "X", "J", "V", "S", "D"].map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((d) => {
            const outside = d.getMonth() !== today.getMonth();
            const isToday = iso(d) === iso(today);
            const isHoliday = holidays.includes(iso(d));
            const g = guardianOn(d);
            return (
              <div
                key={iso(d)}
                className={`flex h-[42px] flex-col items-center justify-center gap-0.5 rounded-[10px] text-sm
                  ${g === "mama" ? "bg-mama-soft" : "bg-papa-soft"}
                  ${outside ? "opacity-45" : ""}
                  ${isToday ? "shadow-[inset_0_0_0_2px_var(--color-ink)]" : ""}
                  ${isHoliday ? "font-extrabold text-[#C0392B]" : isToday ? "font-extrabold" : "font-semibold"}`}
              >
                <span>{d.getDate()}</span>
                {!outside && eventDays.has(d.getDate()) && <span className="h-1.5 w-1.5 rounded-full bg-ink" />}
              </div>
            );
          })}
        </div>
        <div className="flex justify-center gap-4 pt-1 text-xs font-semibold text-muted">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-mama-soft" />Con mamá</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-papa-soft" />Con papá</span>
          <span className="flex items-center gap-1.5"><span className="font-extrabold text-[#C0392B]">8</span>Festivo</span>
        </div>
      </Card>

      <Card className="flex flex-col gap-2.5 border-2 border-papa-soft">
        <div className="flex items-center gap-2.5">
          <Avatar initial="J" tone="papa" />
          <div>
            <p className="text-sm font-extrabold">{family.other.name} propone un cambio</p>
            <p className="text-xs text-muted">Nochevieja con papá, 1 de enero con mamá</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button className="h-11 flex-1 rounded-xl bg-ink text-sm font-bold text-white">Aceptar</button>
          <button className="h-11 flex-1 rounded-xl border border-[#D5D8DE] bg-white text-sm font-bold">Proponer otra</button>
        </div>
      </Card>
    </>
  );
}
