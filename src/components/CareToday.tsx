"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useFamily } from "./FamilyProvider";
import { CircleHeader } from "./CircleHeader";
import { ContactsCard } from "./ContactsCard";
import { InviteCard } from "./InviteCard";
import { TaskList } from "./TaskList";
import { Button, Card, Empty } from "./ui";
import { MedsToday } from "./MedsToday";
import { PersonFace } from "./PersonFace";
import { addDays, ageFrom, euro, fmt, fromIso, iso, relativeDay, today } from "@/lib/dates";
import { categoryOf } from "@/lib/events";
import { WEEKDAYS, fetchOccurrences, returnLabel } from "@/lib/occurrences";
import { errorMessage, supabase } from "@/lib/supabase";
import { myNextTurn, nextTurn, rotation } from "@/lib/turns";
import type { CareNote, Expense, HealthRecord, Occurrence, Task } from "@/lib/types";

const MOODS = [
  { value: "bien", icon: "🙂", label: "Bien" },
  { value: "regular", icon: "😐", label: "Regular" },
  { value: "mal", icon: "🙁", label: "Mal" },
] as const;

/** [2, 4] → «martes y jueves» */
const listDays = (ns: number[]) => {
  const names = ns.map((n) => WEEKDAYS[n - 1].long.toLowerCase());
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} y ${names.at(-1)}` : names[0];
};

const TURN_COLORS = ["#6750B4", "#2E9E6B", "#E0A33B", "#2F6FDB", "#D9692A", "#C0392B"];

/** Pantalla «Hoy» de un grupo de cuidado de un mayor */
export function CareToday() {
  const { family, children, userId, access, isParent, turn, nameOf, turnChanges, carers, selfCare } = useFamily();
  const [events, setEvents] = useState<Occurrence[] | null>(null);
  const [medical, setMedical] = useState<Occurrence[] | null>(null);
  const others = (events ?? []).filter((e) => e.category !== "medico" && e.category !== "dentista");
  const [meds, setMeds] = useState<HealthRecord[]>([]);
  const [notes, setNotes] = useState<CareNote[]>([]);
  const [pending, setPending] = useState<Expense[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);

  const t = today();
  const todayKey = iso(t);
  const now = turn(t);
  const next = nextTurn(family, carers, t, turnChanges);
  const mine = now?.member.user_id === userId ? null : myNextTurn(family, carers, userId, t, turnChanges);
  const pendingTurns = isParent ? turnChanges.filter((c) => c.status === "pending" && c.requested_by !== userId) : [];
  const people = rotation(family, carers);
  const age = children.length === 1 ? ageFrom(children[0].birthdate) : null;
  // Los próximos 4 turnos
  const upcoming: NonNullable<ReturnType<typeof turn>>[] = [];
  for (let u = now, i = 0; u && i < 4; i++) {
    upcoming.push(u);
    u = turn(addDays(u.end, 1));
  }
  const person = children.length === 0 ? "la persona cuidada" : children.map((c) => c.name).join(" y ");
  const canNotes = access === "full" || access === "care";
  const nameOfUser = (uid: string) => (uid === userId ? "Tú" : carers.find((m) => m.user_id === uid)?.display_name ?? "Alguien");

  const loadTasks = useCallback(async () => {
    const { data } = await supabase.from("tasks").select("*").eq("family_id", family.id).order("created_at");
    setTasks((data ?? []) as Task[]);
  }, [family.id]);

  const loadNotes = useCallback(async () => {
    const { data } = await supabase.from("care_notes").select("*").eq("family_id", family.id).order("created_at", { ascending: false }).limit(5);
    setNotes((data ?? []) as CareNote[]);
  }, [family.id]);

  useEffect(() => {
    const fid = family.id;
    // Lo que se repite (fisio, comidas…) sale una sola vez, con sus días
    fetchOccurrences(fid, todayKey, iso(addDays(fromIso(todayKey), 14))).then((l) => {
      const seen = new Set<string>();
      setEvents(l.filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true))).slice(0, 6));
    });
    Promise.all([
      fetchOccurrences(fid, todayKey, iso(addDays(fromIso(todayKey), 60)), { category: "medico" }),
      fetchOccurrences(fid, todayKey, iso(addDays(fromIso(todayKey), 60)), { category: "dentista" }),
    ]).then(([a, b]) => setMedical([...a, ...b].sort((x, y) => (x.on + (x.time ?? "")).localeCompare(y.on + (y.time ?? ""))).slice(0, 4)));
    if (canNotes) {
      supabase
        .from("health_records").select("*").eq("family_id", fid).eq("kind", "medicacion")
        .or(`end_date.is.null,end_date.gte.${todayKey}`)
        .then(({ data }) => setMeds(((data ?? []) as HealthRecord[]).filter((m) => !m.date || m.date <= todayKey)));
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadNotes();
    }
    if (access === "full")
      supabase.from("expenses").select("*").eq("family_id", fid).eq("status", "pending").neq("created_by", userId)
        .then(({ data }) => setPending((data ?? []) as Expense[]));
    loadTasks();
  }, [family.id, todayKey, userId, access, canNotes, loadNotes, loadTasks]);

  return (
    <>

      <CircleHeader compact />

      {/* Quién es y de quién es el turno */}
      <section className="flex flex-col gap-3.5 rounded-[26px] bg-gradient-to-br from-[#6750B4] to-[#8B74D6] p-[18px] text-white">
        <div className="flex items-center gap-3.5">
          <span className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white text-[28px] font-extrabold text-[#6750B4]">
            <PersonFace personId={children[0]?.person_id} name={children[0]?.name ?? "?"} className="flex h-16 w-16 items-center justify-center rounded-full" />
            <span className="absolute -top-0.5 -right-0.5 flex h-[22px] w-[22px] items-center justify-center rounded-full bg-white text-[13px] text-[#C0392B]" aria-hidden="true">♥</span>
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-[25px] leading-tight font-extrabold tracking-tight">{selfCare ? "Tu cuidado" : person}</h1>
            {age !== null && <p className="text-[13px] font-semibold opacity-85">{age} años</p>}
          </div>
        </div>
        {children[0] && (
          <div className="-mt-1 flex gap-2">
            <Link href={`/ficha?id=${children[0].id}`} className="flex h-9 items-center rounded-full bg-white px-3.5 text-[13px] font-extrabold text-ink">
              {selfCare ? "Tu ficha" : "Su ficha"}: salud, medicación, notas ›
            </Link>
            <Link href={`/emergencia?id=${children[0].id}`} aria-label="Ficha de emergencia" className="flex h-9 items-center rounded-full bg-[#B3261E] px-3.5 text-[13px] font-extrabold text-white">🆘</Link>
          </div>
        )}
        <div className="rounded-2xl bg-white/15 px-3.5 py-3">
          {now ? (
            <>
              <p className="text-xs font-bold tracking-wide uppercase opacity-85">{family.care_turn_days === 1 ? "Hoy" : "Este turno"} {selfCare ? "te cuida" : "le cuida"}</p>
              <p className="text-[19px] font-extrabold">
                {now.member.user_id === userId ? "Tú" : now.member.display_name}
                {family.care_turn_days !== 1 || now.change ? <span className="text-[15px] font-bold opacity-90"> · hasta el {fmt(now.end, { weekday: "long", day: "numeric" })}</span> : null}
              </p>
              {next && <p className="mt-0.5 text-[13px] font-semibold opacity-90">Después: {next.member.user_id === userId ? "tú" : next.member.display_name}{next.member.noApp ? " (sin app)" : ""}</p>}
            </>
          ) : (
            <p className="text-sm font-semibold">Sin turnos fijos: apuntad en el calendario quién va cada día o a cada cita.</p>
          )}
        </div>
      </section>

      {/* Próximos turnos en una barra */}
      {upcoming.length > 1 && (
        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold">Turnos</h2>
            <Link href="/calendario" className="py-1 text-[13px] font-bold text-mama">Pedir un cambio</Link>
          </div>
          <div className="flex gap-1.5">
            {upcoming.map((u, i) => (
              <div key={i} className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="h-2 rounded-full" style={{ background: TURN_COLORS[people.findIndex((p) => p.user_id === u.member.user_id) % TURN_COLORS.length] ?? "#8A90A0", opacity: i === 0 ? 1 : 0.85 }} />
                <span className="truncate text-[11.5px] leading-tight font-extrabold">{u.member.user_id === userId ? "Tú" : u.member.display_name}</span>
                <span className="text-[11px] leading-tight font-semibold text-muted">
                  {u.start.getTime() === u.end.getTime() ? fmt(u.start, { day: "numeric", month: "short" }) : `${fmt(u.start, { day: "numeric" })}–${fmt(u.end, { day: "numeric", month: "short" })}`}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
      {mine && mine.start > t && next?.member.user_id !== userId && (
        <p className="-mt-1.5 px-1 text-[13px] font-semibold text-muted">
          Tu próximo turno: {relativeDay(mine.start).toLowerCase()}
          {family.care_turn_days !== 1 ? `, hasta el ${fmt(mine.end, { day: "numeric", month: "long" })}` : ""}
        </p>
      )}


      {/* Citas médicas */}
      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold">🩺 Citas médicas</h2>
          <Link href="/calendario" className="py-2 text-[13px] font-bold text-mama">+ Apuntar</Link>
        </div>
        {medical === null ? (
          <Empty>Cargando…</Empty>
        ) : medical.length === 0 ? (
          <Empty>No hay citas médicas en los próximos dos meses.</Empty>
        ) : (
          medical.map((e, i) => (
            <div key={e.id + e.on} className={i === 0 ? "rounded-2xl border-2 border-[#FBE9E9] p-3" : "border-t border-[#EEF0F3] pt-2.5"}>
              {i === 0 && <p className="text-[11px] font-extrabold tracking-wide text-[#B5463F] uppercase">La próxima · {relativeDay(fromIso(e.on)).toLowerCase()}</p>}
              <p className={i === 0 ? "mt-0.5 text-lg font-extrabold" : "text-sm font-extrabold"}>{e.title}</p>
              <p className="text-[13px] font-semibold text-[#4B5563]">
                {i > 0 ? `${relativeDay(fromIso(e.on))} · ` : ""}{e.time ?? "Sin hora"}{e.location ? ` · 📍 ${e.location}` : ""}
              </p>
              <p className="mt-0.5 text-xs">
                {e.assigned_to ? <span className="font-bold text-[#2E8F63]">Le lleva {e.assigned_to}</span> : <span className="font-bold text-alert-ink">¿Quién le lleva? Sin asignar</span>}
              </p>
            </div>
          ))
        )}
      </Card>

      {/* Lo que hay que hacer */}
      {others.length > 0 && (
      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold">Otros recados</h2>
          <Link href="/calendario" className="py-2 text-[13px] font-bold text-mama">+ Apuntar</Link>
        </div>
        {(
          others.map((e) => (
            <div key={e.id + e.on} className="flex items-start gap-3">
              <div className={`mt-0.5 h-9 w-1 shrink-0 rounded ${categoryOf(e.category).dot}`} />
              <div className="min-w-0">
                <p className="text-sm font-bold">
                  {e.title}
                  <span className="font-semibold text-muted">
                    {" "}·{" "}
                    {e.repeat_weekdays?.length ? `cada ${listDays(e.repeat_weekdays)}` : relativeDay(fromIso(e.on))}
                    {e.time ? ` ${e.time}` : ""}
                  </span>
                </p>
                <p className="text-xs text-muted">
                  {e.assigned_to ? `Le lleva ${e.assigned_to}` : <span className="font-bold text-alert-ink">¿Quién le lleva? Sin asignar</span>}
                  {e.pickup_by ? ` · recoge ${e.pickup_by}` : ""}
                  {e.return_to ? ` · vuelve ${returnLabel(e.return_to, nameOf)}` : ""}
                </p>
              </div>
            </div>
          ))
        )}
      </Card>
      )}

      <MedsToday meds={meds} add={children.map((c) => ({ id: c.id, name: c.name }))} />

      <ContactsCard compact />

      {canNotes && <Diary notes={notes} onSaved={loadNotes} nameOfUser={nameOfUser} person={children[0]?.name ?? "él/ella"} />}

      {(pending.length > 0 || pendingTurns.length > 0) && (
        <Card className="flex flex-col gap-2 border-2 border-papa-soft">
          <h2 className="text-base font-extrabold">Por aprobar</h2>
          {pendingTurns.map((c) => (
            <Link key={c.id} href="/calendario" className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-papa-soft px-3 py-2.5 text-[13px] font-semibold">
              <span>
                {nameOfUser(c.requested_by)} pide cambiar el turno: {fmt(fromIso(c.start_date), { day: "numeric", month: "short" })}
                {c.end_date !== c.start_date ? ` – ${fmt(fromIso(c.end_date), { day: "numeric", month: "short" })}` : ""}
              </span>
              <span aria-hidden="true">›</span>
            </Link>
          ))}
          {pending.map((x) => (
            <Link key={x.id} href="/gastos" className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-papa-soft px-3 py-2.5">
              <span className="text-[13px] font-semibold">{x.is_settlement ? `Pago de ${nameOfUser(x.paid_by)}` : `Gasto: ${x.concept}`}</span>
              <span className="text-[13px] font-extrabold">{euro(Number(x.amount))}</span>
            </Link>
          ))}
        </Card>
      )}

      <Card className="flex flex-col">
        <h2 className="mb-2 text-base font-extrabold">Pendientes</h2>
        <TaskList kind="task" tasks={tasks.filter((x) => x.kind === "task")} onChange={loadTasks} placeholder="Ej. Pedir cita al traumatólogo" />
      </Card>

      {isParent && people.length < 2 && <InviteCard />}
    </>
  );
}

/** ¿Cómo ha ido hoy? Notas cortas que ven todos los que cuidan */
function Diary({ notes, onSaved, nameOfUser, person }: { notes: CareNote[]; onSaved: () => void; nameOfUser: (u: string) => string; person: string }) {
  const { family, children } = useFamily();
  const [body, setBody] = useState("");
  const [mood, setMood] = useState<CareNote["mood"]>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    const { error } = await supabase
      .from("care_notes")
      .insert({ family_id: family.id, child_id: children[0]?.id ?? null, body: body.trim(), mood });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    setBody("");
    setMood(null);
    setError(null);
    onSaved();
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-base font-extrabold">¿Cómo está {person} hoy?</h2>
      <form onSubmit={save} className="flex flex-col gap-2.5">
        <div className="flex gap-2" role="group" aria-label="Cómo está">
          {MOODS.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => setMood(mood === m.value ? null : m.value)}
              aria-pressed={mood === m.value}
              className={`flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl text-sm font-bold ${mood === m.value ? "bg-ink text-white" : "bg-bg"}`}
            >
              <span aria-hidden="true">{m.icon}</span> {m.label}
            </button>
          ))}
        </div>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={2}
          maxLength={2000}
          placeholder="Ej. Ha comido bien y hemos dado un paseo. Le duele la rodilla."
          className="rounded-xl border border-[#D5D8DE] bg-white px-3 py-2.5 text-[16px]"
        />
        {error && <p className="text-sm font-semibold text-alert-ink">{error}</p>}
        {body.trim() && <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar nota"}</Button>}
      </form>
      {notes.map((n) => {
        const d = new Date(n.created_at);
        const icon = MOODS.find((m) => m.value === n.mood)?.icon;
        return (
          <div key={n.id} className="border-t border-[#EEF0F3] pt-2.5">
            <p className="text-xs font-bold text-muted">
              {icon && <span aria-hidden="true">{icon} </span>}
              {nameOfUser(n.author)} · {relativeDay(new Date(d.getFullYear(), d.getMonth(), d.getDate())).toLowerCase()}{" "}
              {fmt(d, { hour: "2-digit", minute: "2-digit" })}
            </p>
            <p className="text-sm whitespace-pre-line">{n.body}</p>
          </div>
        );
      })}
    </Card>
  );
}
