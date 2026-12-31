"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { CareToday } from "@/components/CareToday";
import { CircleHeader } from "@/components/CircleHeader";
import { InviteCard } from "@/components/InviteCard";
import { TaskList } from "@/components/TaskList";
import { Avatar, Card, Empty } from "@/components/ui";
import { nextHandover } from "@/lib/custody";
import { MedsToday } from "@/components/MedsToday";
import { PersonFace } from "@/components/PersonFace";
import { addDays, ageFrom, fmt, fromIso, iso, mondayOf, relativeDay, today } from "@/lib/dates";
import { categoryOf } from "@/lib/events";
import { supabase } from "@/lib/supabase";
import { fetchOccurrences, returnLabel } from "@/lib/occurrences";
import type { Expense, HealthRecord, Occurrence, Task } from "@/lib/types";

export default function HoyPage() {
  const { care } = useFamily();
  return care ? <CareToday /> : <KidsToday />;
}

function KidsToday() {
  const { family, me, members, children, pets, userId, changes, guardian, nameOf, access, isParent } = useFamily();
  const [events, setEvents] = useState<Occurrence[] | null>(null);
  const [nextMedical, setNextMedical] = useState<Occurrence | null>(null);
  const [pendingExpenses, setPendingExpenses] = useState<Expense[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [meds, setMeds] = useState<HealthRecord[]>([]);

  const t = today();
  const todayKey = iso(t);
  const g = guardian(t);
  const handover = nextHandover(family, changes, t);

  const loadTasks = useCallback(async () => {
    const { data } = await supabase.from("tasks").select("*").eq("family_id", family.id).order("created_at");
    setTasks((data ?? []) as Task[]);
  }, [family.id]);

  useEffect(() => {
    const fid = family.id;
    const in30 = iso(addDays(fromIso(todayKey), 30));
    const in180 = iso(addDays(fromIso(todayKey), 180));
    if (access !== "pets") {
      fetchOccurrences(fid, todayKey, in30).then((list) => setEvents(list.slice(0, 8)));
      fetchOccurrences(fid, todayKey, in180, { category: "medico" }).then((list) => setNextMedical(list[0] ?? null));
    }
    if (access === "full")
      supabase
        .from("expenses").select("*").eq("family_id", fid).eq("status", "pending").neq("created_by", userId)
        .then(({ data }) => setPendingExpenses((data ?? []) as Expense[]));
    if (access === "full" || access === "care") supabase
      .from("health_records").select("*").eq("family_id", fid).eq("kind", "medicacion")
      .or(`end_date.is.null,end_date.gte.${todayKey}`)
      .then(({ data }) => setMeds(((data ?? []) as HealthRecord[]).filter((m) => !m.date || m.date <= todayKey)));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadTasks();
  }, [family.id, userId, todayKey, loadTasks, access]);

  const childName = (id: string | null) => children.find((c) => c.id === id)?.name;
  const kidsLabel =
    children.length === 0 ? "Los niños" : children.length === 1 ? children[0].name : children.map((c) => c.name).join(" y ");

  // ¿Quién recoge hoy? Primero una recogida apuntada; si no, el cambio de casa
  const pickupToday = (events ?? []).find((e) => e.on === todayKey && e.category === "recogida");
  let pickupWho = "Nada previsto";
  let pickupWhen = "Hoy no hay recogidas apuntadas";
  if (pickupToday) {
    pickupWho = pickupToday.assigned_to || pickupToday.title;
    pickupWhen = `Hoy${pickupToday.time ? `, ${pickupToday.time}` : ""}${childName(pickupToday.child_id) ? ` · ${childName(pickupToday.child_id)}` : ""}`;
  } else if (handover && Math.round((handover.date.getTime() - t.getTime()) / 86400000) <= 1) {
    pickupWho = nameOf(handover.to);
    pickupWhen = `${relativeDay(handover.date)}${family.handover_time ? `, ${family.handover_time}` : ""} · cambio de casa`;
  }

  const pendingChanges = isParent ? changes.filter((c) => c.status === "pending" && c.requested_by !== userId) : [];
  const ownerName = (m: HealthRecord) => childName(m.child_id) ?? pets.find((p) => p.id === m.pet_id)?.name ?? "";

  if (access === "pets")
    return (
      <>
        <h1 className="text-[26px] font-extrabold tracking-tight">Hola, {me.display_name}</h1>
        <Card className="flex flex-col gap-2">
          <h2 className="text-base font-extrabold">Mascotas</h2>
          {pets.length === 0 ? <Empty>No hay mascotas todavía.</Empty> : pets.map((p) => (
            <Link key={p.id} href={`/mascota?id=${p.id}`} className="flex items-center gap-3 border-t border-[#EEF0F3] pt-3">
              <Avatar name={p.name} tone="pet" size={44} />
              <span className="flex-1 font-extrabold">{p.name}</span>
              <span className="text-muted" aria-hidden="true">›</span>
            </Link>
          ))}
        </Card>
      </>
    );
  const pack = tasks.filter((x) => x.kind === "pack");
  const todo = tasks.filter((x) => x.kind === "task");
  const homework = tasks.filter((x) => x.kind === "homework").sort((a, b) => (a.due_date ?? "9").localeCompare(b.due_date ?? "9"));
  const hwPending = homework.filter((x) => !x.done);
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  // Lo próximo: lo siguiente de hoy que aún no ha terminado, o lo primero de los próximos días
  const nextUp = (events ?? []).find((e) => e.on > todayKey || !e.time || (e.end_time ?? e.time) >= hhmm) ?? null;
  const nextDentist = (events ?? []).find((e) => e.category === "dentista") ?? null;
  const kid = children.length === 1 ? children[0] : null;
  const age = kid ? ageFrom(kid.birthdate) : null;
  const heroTone = g === "papa" ? "from-papa to-[#E98A50]" : "from-mama to-[#5B8DEF]";
  const days = (n: number) => (n === 0 ? "hoy" : n === 1 ? "mañana" : `en ${n} días`);
  const inDays = (on: string) => Math.round((fromIso(on).getTime() - t.getTime()) / 86400000);

  return (
    <>
      <CircleHeader compact />

      {/* Quién es y con quién está hoy */}
      <section className={`flex flex-col gap-3.5 rounded-[26px] bg-gradient-to-br p-[18px] text-white ${g ? heroTone : "from-mama to-[#5B8DEF]"}`}>
        <div className="flex items-center gap-3.5">
          <div className="flex">
            {(children.length ? children.slice(0, 3) : [{ id: "x", name: "?", person_id: null }]).map((c, i) => (
              <PersonFace key={c.id} personId={c.person_id} name={c.name}
                className={`flex h-16 w-16 items-center justify-center rounded-full bg-white text-[28px] font-extrabold text-ink ring-4 ring-white/30 ${i > 0 ? "-ml-5" : ""}`} />
            ))}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-[25px] leading-tight font-extrabold tracking-tight">{kidsLabel}</h1>
            {age !== null && <p className="text-[13px] font-semibold opacity-85">{age} años</p>}
          </div>
        </div>
        {children.length > 0 && (
          <div className="-mt-1 flex flex-wrap gap-2">
            {children.map((c) => (
              <Link key={c.id} href={`/ficha?id=${c.id}`} className="flex h-9 items-center rounded-full bg-white px-3.5 text-[13px] font-extrabold text-ink">
                {children.length > 1 ? `Ficha de ${c.name}` : "Su ficha: salud, cole, medicación"} ›
              </Link>
            ))}
            {children.length === 1 && (
              <Link href={`/emergencia?id=${children[0].id}`} className="flex h-9 items-center rounded-full bg-[#B3261E] px-3.5 text-[13px] font-extrabold text-white">🆘</Link>
            )}
          </div>
        )}
        {g && (
          <div className="rounded-2xl bg-white/15 px-3.5 py-3">
            <p className="text-xs font-bold tracking-wide uppercase opacity-85">Hoy {children.length > 1 ? "están" : "está"} con</p>
            <p className="text-[19px] font-extrabold">{g && members.find((m) => m.role === g)?.user_id === userId ? "Contigo" : nameOf(g)} 🏠</p>
            {handover && (
              <p className="mt-0.5 text-[13px] font-semibold opacity-90">
                {relativeDay(handover.date)}{family.handover_time ? ` a las ${family.handover_time}` : ""} pasa con {nameOf(handover.to)}
              </p>
            )}
          </div>
        )}
      </section>

      {children.length === 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-base font-extrabold">Empieza por aquí</h2>
          <p className="text-sm text-muted">Añade a tus hijos (y mascotas) para organizar su calendario, fichas y gastos.</p>
          <Link href="/" className="flex h-11 items-center justify-center rounded-xl bg-ink text-sm font-bold text-white">
            Añadir hijos
          </Link>
        </Card>
      )}

      {/* Lo próximo, en grande */}
      {nextUp && (
        <Link href="/calendario" className="flex flex-col rounded-[22px] border-2 border-[#E7F4EC] bg-white p-4">
          <p className="text-[11px] font-extrabold tracking-wide text-[#2E8F63] uppercase">Lo próximo · {days(inDays(nextUp.on))}</p>
          <p className="mt-1 text-[21px] leading-tight font-extrabold tracking-tight">{nextUp.title}</p>
          <p className="mt-0.5 text-sm font-semibold text-[#4B5563]">
            {relativeDay(fromIso(nextUp.on))}{nextUp.time ? ` ${nextUp.time}${nextUp.end_time ? ` – ${nextUp.end_time}` : ""}` : ""}
            {nextUp.location ? ` · 📍 ${nextUp.location}` : ""}
            {children.length > 1 && childName(nextUp.child_id) ? ` · ${childName(nextUp.child_id)}` : ""}
          </p>
          {(nextUp.assigned_to || nextUp.pickup_by) && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {nextUp.assigned_to && <WhoChip label="Lleva" name={nextUp.assigned_to} tone="papa" />}
              {nextUp.pickup_by && <WhoChip label="Recoge" name={nextUp.pickup_by} tone="mama" />}
            </div>
          )}
          {nextUp.return_to && <p className="mt-2 text-[12.5px] font-semibold text-muted">Después vuelve {returnLabel(nextUp.return_to, nameOf)}</p>}
          {nextUp.changed && <p className="mt-2 text-[12.5px] font-bold text-papa-ink">Cambiado este día</p>}
        </Link>
      )}

      <WeekStrip />

      {/* De un vistazo */}
      <div className="grid grid-cols-2 gap-2.5">
        <Tile href="#deberes" icon="📚" label="Deberes" value={hwPending.length ? `${hwPending.length} pendiente${hwPending.length > 1 ? "s" : ""}` : "Al día"}
          sub={hwPending[0] ? `${hwPending[0].title}${hwPending[0].due_date ? ` · ${relativeDay(fromIso(hwPending[0].due_date)).toLowerCase()}` : ""}` : "Apúntalos abajo"} alert={hwPending.some((x) => x.due_date && x.due_date <= todayKey)} />
        <Tile href="#ropa" icon="👕" label={family.custody_type !== "none" ? "Ropa para el cambio" : "Ropa y mochila"} value={pack.filter((x) => !x.done).length ? `${pack.filter((x) => !x.done).length} ${pack.filter((x) => !x.done).length === 1 ? "cosa" : "cosas"}` : "Nada pendiente"}
          sub={handover ? `Cambio ${relativeDay(handover.date).toLowerCase()}` : "Lo que hay que llevar"} />
        <Tile href="/calendario" icon="🩺" label="Médico" value={nextMedical ? nextMedical.title : "Ninguna cita"}
          sub={nextMedical ? `${relativeDay(fromIso(nextMedical.on))}${nextMedical.time ? ` ${nextMedical.time}` : ""}${children.length > 1 && childName(nextMedical.child_id) ? ` · ${childName(nextMedical.child_id)}` : ""}` : "Apúntala como «Médico»"} />
        <Tile href="/calendario" icon="🦷" label="Dientes" value={nextDentist ? nextDentist.title : "Ninguna cita"}
          sub={nextDentist ? `${relativeDay(fromIso(nextDentist.on))}${nextDentist.time ? ` ${nextDentist.time}` : ""}` : "Dentista u ortodoncia"} />
        <Tile href="/calendario" icon="🚗" label="¿Quién recoge?" value={pickupWho} sub={pickupWhen} />
        {access === "full" && <Tile href="/gastos" icon="💶" label="Gastos" value={pendingExpenses.length ? `${pendingExpenses.length} por aprobar` : "Todo al día"} sub="Ver y añadir" alert={pendingExpenses.length > 0} />}
      </div>

      {pendingChanges.length > 0 && (
        <Card className="flex flex-col gap-2 border-2 border-papa-soft">
          <h2 className="text-base font-extrabold">Por aprobar</h2>
          {pendingChanges.map((c) => (
            <Link key={c.id} href="/calendario" className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-papa-soft px-3 py-2.5 text-[13px] font-semibold">
              <span>Cambio de custodia: {fmt(fromIso(c.start_date), { day: "numeric", month: "short" })}{c.end_date !== c.start_date ? ` – ${fmt(fromIso(c.end_date), { day: "numeric", month: "short" })}` : ""}</span>
              <span aria-hidden="true">›</span>
            </Link>
          ))}
        </Card>
      )}

      <MedsToday meds={meds} owner={children.length > 1 || pets.length ? ownerName : undefined} add={children.map((c) => ({ id: c.id, name: c.name }))} />

      <section id="deberes" className="flex scroll-mt-4 flex-col rounded-[20px] bg-white p-4">
        <h2 className="mb-2 text-base font-extrabold">📚 Deberes</h2>
        <TaskList kind="homework" tasks={homework} onChange={loadTasks} placeholder="Ej. Ficha de mates" withDate />
      </section>

      <section id="ropa" className="flex scroll-mt-4 flex-col rounded-[20px] bg-white p-4">
        <h2 className="text-base font-extrabold">👕 {family.custody_type !== "none" ? "Ropa y cosas para el cambio" : "Ropa y mochila"}</h2>
        <p className="mb-2 text-xs text-muted">
          {handover ? `Próximo cambio: ${relativeDay(handover.date).toLowerCase()}${family.handover_time ? `, ${family.handover_time}` : ""}` : "Ropa de cambio, equipación, mochila, medicinas…"}
        </p>
        <TaskList kind="pack" tasks={pack} onChange={loadTasks} placeholder="Ej. Equipación de baloncesto" />
      </section>

      <Card className="flex flex-col">
        <h2 className="mb-2 text-base font-extrabold">Pendientes</h2>
        <TaskList kind="task" tasks={todo} onChange={loadTasks} placeholder="Ej. Firmar autorización excursión" />
      </Card>

      {members.length === 1 && isParent && <InviteCard />}
    </>
  );
}

function WhoChip({ label, name, tone }: { label: string; name: string; tone: "mama" | "papa" }) {
  return (
    <span className={`inline-flex h-8 items-center gap-1.5 rounded-full pr-3 pl-1 text-[12.5px] font-bold ${tone === "papa" ? "bg-papa-soft text-papa-ink" : "bg-mama-soft text-mama-ink"}`}>
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[11px] font-extrabold">{name.trim().charAt(0).toUpperCase()}</span>
      {label}: {name}
    </span>
  );
}

function Tile({ href, icon, label, value, sub, alert }: { href: string; icon: string; label: string; value: string; sub?: string; alert?: boolean }) {
  return (
    <Link href={href} className={`flex min-w-0 flex-col gap-0.5 rounded-[18px] bg-white p-3.5 ${alert ? "ring-2 ring-alert-soft" : ""}`}>
      <span className="text-xl" aria-hidden="true">{icon}</span>
      <span className="text-xs font-bold text-muted">{label}</span>
      <span className="truncate text-[14.5px] leading-tight font-extrabold">{value}</span>
      {sub && <span className={`line-clamp-2 text-xs ${alert ? "font-bold text-alert-ink" : "text-muted"}`}>{sub}</span>}
    </Link>
  );
}

/** La semana en una tira: con quién duerme cada día y lo que tiene; al tocar un día, su lista */
function WeekStrip() {
  const { family, children, guardian, nameOf, members, userId } = useFamily();
  const t = today();
  const [weekStart, setWeekStart] = useState(() => mondayOf(t));
  const [sel, setSel] = useState(iso(t));
  const [occ, setOcc] = useState<Occurrence[]>([]);
  useEffect(() => {
    fetchOccurrences(family.id, iso(weekStart), iso(addDays(weekStart, 6))).then(setOcc);
  }, [family.id, weekStart]);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const list = occ.filter((e) => e.on === sel);
  const childName = (id: string | null) => (children.length > 1 ? children.find((c) => c.id === id)?.name : undefined);
  const hasCustody = family.custody_type !== "none";
  const bar = (d: Date) => {
    const gd = hasCustody ? guardian(d) : null;
    return gd === "mama" ? "bg-mama" : gd === "papa" ? "bg-papa" : "bg-[#E4E7EC]";
  };
  const meLabel = (g: "mama" | "papa") => (members.find((m) => m.role === g)?.user_id === userId ? "tú" : nameOf(g));

  return (
    <Card className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-extrabold">Su semana</h2>
        <div className="flex items-center gap-1">
          <button onClick={() => setWeekStart(addDays(weekStart, -7))} aria-label="Semana anterior" className="h-9 w-9 rounded-full text-muted">‹</button>
          <button onClick={() => setWeekStart(addDays(weekStart, 7))} aria-label="Semana siguiente" className="h-9 w-9 rounded-full text-muted">›</button>
        </div>
      </div>
      {hasCustody && (
        <div className="-mt-1.5 flex gap-3 text-[11px] font-bold text-muted">
          <span className="flex items-center gap-1"><span className="h-1 w-3 rounded bg-mama" />{meLabel("mama")}</span>
          <span className="flex items-center gap-1"><span className="h-1 w-3 rounded bg-papa" />{meLabel("papa")}</span>
        </div>
      )}
      <div className="flex gap-1">
        {week.map((d) => {
          const key = iso(d);
          const on = key === sel;
          const dots = occ.filter((e) => e.on === key).slice(0, 3);
          return (
            <button key={key} onClick={() => setSel(key)} aria-pressed={on} aria-label={fmt(d, { weekday: "long", day: "numeric" })}
              className={`flex flex-1 flex-col items-center gap-1 rounded-[14px] pt-2 pb-1.5 ${on ? "bg-ink text-white" : key === iso(t) ? "bg-bg" : ""}`}>
              <span className={`text-[10.5px] font-bold uppercase ${on ? "text-[#C9CDD6]" : "text-muted"}`}>{fmt(d, { weekday: "short" }).slice(0, 2)}</span>
              <span className="text-[15px] font-extrabold">{d.getDate()}</span>
              <span className={`h-1 w-6 rounded ${bar(d)}`} />
              <span className="flex h-1.5 gap-0.5">
                {dots.map((e, i) => <span key={i} className={`h-1.5 w-1.5 rounded-full ${categoryOf(e.category).dot}`} />)}
              </span>
            </button>
          );
        })}
      </div>
      {list.length === 0 ? (
        <p className="border-t border-[#EEF0F3] pt-2.5 text-sm text-muted">Nada apuntado este día.</p>
      ) : (
        list.map((e) => (
          <div key={e.id + e.on} className="flex gap-3 border-t border-[#EEF0F3] pt-2.5">
            <span className="w-12 shrink-0 text-[13px] font-extrabold">
              {e.time ?? "Día"}
              {e.end_time && <span className="block text-[11px] font-semibold text-muted">{e.end_time}</span>}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold">{childName(e.child_id) ? `${childName(e.child_id)}: ` : ""}{e.title}</p>
              <p className="text-xs text-muted">
                {[e.location && `📍 ${e.location}`, e.assigned_to && `lleva ${e.assigned_to}`, e.pickup_by && `recoge ${e.pickup_by}`].filter(Boolean).join(" · ") || categoryOf(e.category).label}
              </p>
            </div>
          </div>
        ))
      )}
    </Card>
  );
}
