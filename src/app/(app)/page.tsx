"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { CareToday } from "@/components/CareToday";
import { FamilySwitcher } from "@/components/FamilySwitcher";
import { InviteCard } from "@/components/InviteCard";
import { OtherFamilies } from "@/components/OtherFamilies";
import { TaskList } from "@/components/TaskList";
import { Avatar, Card, Empty } from "@/components/ui";
import { nextHandover } from "@/lib/custody";
import { addDays, euro, fmt, fromIso, iso, relativeDay, today } from "@/lib/dates";
import { categoryOf } from "@/lib/events";
import { supabase } from "@/lib/supabase";
import { fetchOccurrences } from "@/lib/occurrences";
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
  const ownerHref = (m: HealthRecord) => (m.pet_id ? `/mascota?id=${m.pet_id}` : `/ficha?id=${m.child_id}`);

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

  return (
    <>
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold text-muted first-letter:uppercase">{fmt(t, { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="text-[26px] font-extrabold tracking-tight">Hola, {me.display_name}</h1>
        </div>
        <Link href="/ajustes" aria-label="Ajustes" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </Link>
      </header>
      <FamilySwitcher />

      {g && (
        <section className={`flex flex-col gap-3.5 rounded-[22px] p-[18px] text-white ${g === "mama" ? "bg-mama" : "bg-papa"}`}>
          <h2 className="text-xs font-bold tracking-wider uppercase opacity-90">¿Dónde están hoy?</h2>
          <div className="flex items-center gap-3">
            {children.length > 0 && (
              <div className="flex">
                {children.slice(0, 3).map((c, i) => (
                  <div key={c.id} className={`rounded-full ring-2 ring-white ${i > 0 ? "-ml-2.5" : ""}`}>
                    <Avatar name={c.name} tone={i % 2 === 0 ? "mama" : "papa"} size={44} />
                  </div>
                ))}
              </div>
            )}
            <p className="text-lg leading-tight font-extrabold">
              {kidsLabel}, con {nameOf(g)}
            </p>
          </div>
          {handover && (
            <p className="rounded-[14px] bg-white/15 px-3 py-2.5 text-[13px] font-semibold">
              → {relativeDay(handover.date)}
              {family.handover_time ? ` ${family.handover_time}` : ""} · pasan a casa de {nameOf(handover.to)}
            </p>
          )}
        </section>
      )}

      <OtherFamilies />

      {children.length === 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-base font-extrabold">Empieza por aquí</h2>
          <p className="text-sm text-muted">Añade a tus hijos (y mascotas) para organizar su calendario, fichas y gastos.</p>
          <Link href={family.key ? "/personas" : "/familia"} className="flex h-11 items-center justify-center rounded-xl bg-ink text-sm font-bold text-white">
            Añadir hijos
          </Link>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Card className="rounded-[18px] p-3.5">
          <p className="text-xs font-semibold text-muted">¿Quién recoge?</p>
          <p className="mt-1 text-[15px] leading-tight font-extrabold">{pickupWho}</p>
          <p className="mt-0.5 text-xs text-muted">{pickupWhen}</p>
        </Card>
        <Link href="/calendario" className="rounded-[18px] bg-white p-3.5">
          <p className="text-xs font-semibold text-muted">Próxima cita médica</p>
          {nextMedical ? (
            <>
              <p className="mt-1 text-[15px] leading-tight font-extrabold">{childName(nextMedical.child_id) ?? nextMedical.title}</p>
              <p className="mt-0.5 text-xs text-muted">
                {relativeDay(fromIso(nextMedical.on))}
                {nextMedical.time ? ` ${nextMedical.time}` : ""} · {nextMedical.title}
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-[15px] font-extrabold">Ninguna</p>
              <p className="mt-0.5 text-xs text-muted">Apúntalas como «Médico»</p>
            </>
          )}
        </Link>
      </div>

      {(pendingChanges.length > 0 || pendingExpenses.length > 0) && (
        <Card className="flex flex-col gap-2 border-2 border-papa-soft">
          <h2 className="text-base font-extrabold">Por aprobar</h2>
          {pendingChanges.map((c) => (
            <Link key={c.id} href="/calendario" className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-papa-soft px-3 py-2.5 text-[13px] font-semibold">
              <span>Cambio de custodia: {fmt(fromIso(c.start_date), { day: "numeric", month: "short" })}{c.end_date !== c.start_date ? ` – ${fmt(fromIso(c.end_date), { day: "numeric", month: "short" })}` : ""}</span>
              <span aria-hidden="true">›</span>
            </Link>
          ))}
          {pendingExpenses.map((x) => (
            <Link key={x.id} href="/gastos" className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-papa-soft px-3 py-2.5">
              <span className="text-[13px] font-semibold">Gasto: {x.concept}</span>
              <span className="text-[13px] font-extrabold">{euro(Number(x.amount))}</span>
            </Link>
          ))}
        </Card>
      )}

      {meds.length > 0 && (
        <Card className="flex flex-col gap-1">
          <h2 className="mb-1 text-base font-extrabold">Medicación en curso</h2>
          {meds.map((m) => (
            <Link key={m.id} href={ownerHref(m)} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#C0392B]" />
              <div className="min-w-0">
                <p className="text-sm font-bold">
                  {ownerName(m)} · {m.title}
                </p>
                <p className="text-xs text-muted">{[m.dose, m.schedule, m.times?.length && `🔔 ${m.times.join(", ")}`, m.end_date && `hasta ${fmt(fromIso(m.end_date), { day: "numeric", month: "short" })}`].filter(Boolean).join(" · ")}</p>
              </div>
            </Link>
          ))}
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold">Próximamente</h2>
          <Link href="/calendario" className="py-2 text-[13px] font-bold text-mama">Ver calendario</Link>
        </div>
        {events === null ? (
          <Empty>Cargando…</Empty>
        ) : events.length === 0 ? (
          <Empty>No hay nada apuntado. Añade citas, extraescolares o cumpleaños desde el calendario.</Empty>
        ) : (
          events.slice(0, 5).map((e) => (
            <div key={e.id + e.on} className="flex items-center gap-3">
              <div className={`h-9 w-1 shrink-0 rounded ${categoryOf(e.category).dot}`} />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{e.title}</p>
                <p className="text-xs text-muted">
                  {relativeDay(fromIso(e.on))}
                  {e.time ? ` ${e.time}` : ""}
                  {childName(e.child_id) ? ` · ${childName(e.child_id)}` : ""}
                  {e.assigned_to ? ` · ${e.assigned_to}` : ""}
                </p>
              </div>
            </div>
          ))
        )}
      </Card>

      {family.custody_type !== "none" && (
        <Card className="flex flex-col">
          <h2 className="text-base font-extrabold">Para llevar a la otra casa</h2>
          <p className="mb-2 text-xs text-muted">
            {handover ? `Próximo cambio: ${relativeDay(handover.date).toLowerCase()}${family.handover_time ? `, ${family.handover_time}` : ""}` : "Mochila, medicinas, ropa, deberes…"}
          </p>
          <TaskList kind="pack" tasks={pack} onChange={loadTasks} placeholder="Ej. Mochila del cole" />
        </Card>
      )}

      <Card className="flex flex-col">
        <h2 className="mb-2 text-base font-extrabold">Tareas pendientes</h2>
        <TaskList kind="task" tasks={todo} onChange={loadTasks} placeholder="Ej. Firmar autorización excursión" />
      </Card>

      {members.length === 1 && isParent && <InviteCard />}
    </>
  );
}
