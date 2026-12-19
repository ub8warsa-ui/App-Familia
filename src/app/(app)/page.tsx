import Link from "next/link";
import { Avatar, Card, DemoBanner } from "@/components/ui";
import { DEMO_TODAY, custody, expenses, euro, family, guardianOn, upcoming } from "@/lib/demo-data";

const barColor = { papa: "bg-papa", mama: "bg-mama", pet: "bg-pet" } as const;

export default function HoyPage() {
  const today = DEMO_TODAY;
  const guardian = guardianOn(today);
  const withWho = guardian === "mama" ? "mamá" : "papá";
  const other = guardian === "mama" ? "papá" : "mamá";
  const dateLabel = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" }).format(today);
  const pending = expenses.find((e) => e.status === "pending");
  const kids = family.kids.map((k) => k.name).join(" y ");

  return (
    <>
      <header className="flex items-center justify-between">
        <div>
          <p className="text-[13px] font-semibold text-muted first-letter:uppercase">{dateLabel}</p>
          <h1 className="text-[26px] font-extrabold tracking-tight">Hola, {family.me.name}</h1>
        </div>
        <button
          aria-label="Avisos"
          className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
            <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
          </svg>
          <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-papa" />
        </button>
      </header>

      <DemoBanner />

      <section className={`flex flex-col gap-3.5 rounded-[22px] p-[18px] text-white ${guardian === "mama" ? "bg-mama" : "bg-papa"}`}>
        <h2 className="text-xs font-bold tracking-wider uppercase opacity-90">¿Dónde están hoy?</h2>
        <div className="flex items-center gap-3">
          <div className="flex">
            {family.kids.map((k, i) => (
              <div key={k.id} className={`rounded-full border-2 border-white/0 ${i > 0 ? "-ml-2.5" : ""}`}>
                <Avatar initial={k.initial} tone={i === 0 ? "mama" : "papa"} size={44} />
              </div>
            ))}
          </div>
          <div>
            <p className="text-lg font-extrabold">{kids}, con {withWho}</p>
            <p className="text-[13px] opacity-90">Semana de {withWho} · hasta mañana</p>
          </div>
        </div>
        <p className="flex items-center gap-2.5 rounded-[14px] bg-white/15 px-3 py-2.5 text-[13px] font-semibold">
          <span aria-hidden="true">→</span> {custody.handover} · cambio a casa de {other}
        </p>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Card className="rounded-[18px] p-3.5">
          <p className="text-xs font-semibold text-muted">¿Quién recoge?</p>
          <p className="mt-1 text-[15px] font-extrabold">Papá</p>
          <p className="text-xs text-muted">Domingo, 18:00</p>
        </Card>
        <Card className="rounded-[18px] p-3.5">
          <p className="text-xs font-semibold text-muted">Próxima cita médica</p>
          <p className="mt-1 text-[15px] font-extrabold">Martina</p>
          <p className="text-xs text-muted">Martes 9:30 · Pediatra</p>
        </Card>
      </div>

      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold">Próximamente</h2>
          <Link href="/calendario" className="py-2 text-[13px] font-bold text-mama">
            Ver calendario
          </Link>
        </div>
        {upcoming.map((e) => (
          <div key={e.title} className="flex items-center gap-3">
            <div className={`h-9 w-1 rounded ${barColor[e.color]}`} />
            <div>
              <p className="text-sm font-bold">{e.title}</p>
              <p className="text-xs text-muted">
                {e.when} · {e.detail}
              </p>
            </div>
          </div>
        ))}
      </Card>

      <Card className="flex flex-col gap-2.5">
        <h2 className="text-base font-extrabold">Tengo pendiente</h2>
        <label className="flex min-h-8 items-center gap-2.5 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-ink" /> Preparar mochila y medicina de Martina
        </label>
        {pending && (
          <Link
            href="/gastos"
            className="flex min-h-11 items-center justify-between rounded-xl bg-papa-soft px-3 py-2.5"
          >
            <span className="text-[13px] font-semibold">
              {family.other.name} pide aprobar: {pending.name.toLowerCase()}
            </span>
            <span className="text-[13px] font-extrabold">{euro(pending.amount)}</span>
          </Link>
        )}
      </Card>
    </>
  );
}
