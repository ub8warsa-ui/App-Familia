"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useFamily } from "./FamilyProvider";
import { FamilySwitcher } from "./FamilySwitcher";
import { ContactsCard } from "./ContactsCard";
import { InviteCard } from "./InviteCard";
import { OtherFamilies } from "./OtherFamilies";
import { TaskList } from "./TaskList";
import { Avatar, Button, Card, Empty } from "./ui";
import { addDays, euro, fmt, fromIso, iso, relativeDay, today } from "@/lib/dates";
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

const day = (d: Date) => fmt(d, { weekday: "long", day: "numeric", month: "long" });

/** Pantalla «Hoy» de un grupo de cuidado de un mayor */
export function CareToday() {
  const { family, me, members, children, userId, access, isParent, turn, nameOf, turnChanges } = useFamily();
  const [events, setEvents] = useState<Occurrence[] | null>(null);
  const [meds, setMeds] = useState<HealthRecord[]>([]);
  const [notes, setNotes] = useState<CareNote[]>([]);
  const [pending, setPending] = useState<Expense[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);

  const t = today();
  const todayKey = iso(t);
  const now = turn(t);
  const next = nextTurn(family, members, t, turnChanges);
  const mine = now?.member.user_id === userId ? null : myNextTurn(family, members, userId, t, turnChanges);
  const pendingTurns = isParent ? turnChanges.filter((c) => c.status === "pending" && c.requested_by !== userId) : [];
  const people = rotation(family, members);
  const person = children.length === 0 ? "la persona cuidada" : children.map((c) => c.name).join(" y ");
  const canNotes = access === "full" || access === "care";
  const nameOfUser = (uid: string) => (uid === userId ? "Tú" : members.find((m) => m.user_id === uid)?.display_name ?? "Alguien");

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
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold text-muted first-letter:uppercase">{day(t)}</p>
          <h1 className="text-[26px] font-extrabold tracking-tight">Hola, {me.display_name}</h1>
        </div>
        <Link href="/ajustes" className="flex h-10 shrink-0 items-center rounded-full bg-white px-3.5 text-[13px] font-bold">
          Ajustes
        </Link>
      </header>
      <FamilySwitcher />

      {/* De quién es el turno */}
      {now ? (
        <section className="flex flex-col gap-3 rounded-[22px] bg-[#6B4FB8] p-[18px] text-white">
          <h2 className="text-xs font-bold tracking-wider uppercase opacity-90">
            {family.care_turn_days === 1 ? "Hoy" : "Este turno"} cuida de {person}
          </h2>
          <div className="flex items-center gap-3">
            <div className="rounded-full ring-2 ring-white">
              <Avatar name={now.member.display_name} tone="purple" size={48} />
            </div>
            <div>
              <p className="text-xl leading-tight font-extrabold">{now.member.user_id === userId ? "Te toca a ti" : now.member.display_name}</p>
              {(family.care_turn_days !== 1 || now.change) && (
                <p className="text-[13px] opacity-90">
                  {now.change ? "Cambio de turno · " : ""}Hasta el {day(now.end)}
                </p>
              )}
            </div>
          </div>
          {next && (
            <p className="rounded-[14px] bg-white/15 px-3 py-2.5 text-[13px] font-semibold">
              → {relativeDay(next.start)}: {next.member.user_id === userId ? "te toca a ti" : `le toca a ${next.member.display_name}`}
            </p>
          )}
        </section>
      ) : (
        <Card className="flex flex-col gap-1">
          <h2 className="text-base font-extrabold">Cuidado de {person}</h2>
          <p className="text-sm text-muted">Sin turnos fijos. Apuntad en el calendario quién va cada día o a cada cita.</p>
        </Card>
      )}
      {mine && mine.start > t && next?.member.user_id !== userId && (
        <p className="-mt-1.5 px-1 text-[13px] font-semibold text-muted">
          Tu próximo turno: {relativeDay(mine.start).toLowerCase()}
          {family.care_turn_days !== 1 ? `, hasta el ${fmt(mine.end, { day: "numeric", month: "long" })}` : ""}
        </p>
      )}

      <OtherFamilies />

      {/* Lo que hay que hacer */}
      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold">Citas y recados</h2>
          <Link href="/calendario" className="py-2 text-[13px] font-bold text-mama">+ Apuntar</Link>
        </div>
        {events === null ? (
          <Empty>Cargando…</Empty>
        ) : events.length === 0 ? (
          <Empty>Nada en las próximas dos semanas. Apunta médicos, análisis o recados en el calendario.</Empty>
        ) : (
          events.map((e) => (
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

      {meds.length > 0 && (
        <Card className="flex flex-col gap-1">
          <h2 className="mb-1 text-base font-extrabold">Medicación</h2>
          {meds.map((m) => (
            <Link key={m.id} href={`/ficha?id=${m.child_id}`} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#C0392B]" />
              <div className="min-w-0">
                <p className="text-sm font-bold">{m.title}</p>
                <p className="text-xs text-muted">{[m.dose, m.schedule, m.times?.length && `🔔 ${m.times.join(", ")}`].filter(Boolean).join(" · ") || "Sin pauta apuntada"}</p>
              </div>
            </Link>
          ))}
        </Card>
      )}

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
