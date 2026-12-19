"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { InviteCard } from "@/components/InviteCard";
import { Avatar, Button, Card, Empty, roleLabel } from "@/components/ui";
import { euro, fmt, fromIso, guardianOn, iso, nextHandover, relativeDay, today } from "@/lib/dates";
import { supabase } from "@/lib/supabase";
import type { Expense, FamilyEvent, Guardian } from "@/lib/types";

export default function HoyPage() {
  const { family, me, members, children, userId } = useFamily();
  const [events, setEvents] = useState<FamilyEvent[] | null>(null);
  const [pending, setPending] = useState<Expense[]>([]);

  const t = today();
  const guardian = guardianOn(family, t);

  useEffect(() => {
    supabase
      .from("events")
      .select("*")
      .eq("family_id", family.id)
      .gte("date", iso(t))
      .order("date")
      .order("time", { nullsFirst: true })
      .limit(5)
      .then(({ data }) => setEvents((data ?? []) as FamilyEvent[]));
    supabase
      .from("expenses")
      .select("*")
      .eq("family_id", family.id)
      .eq("status", "pending")
      .neq("created_by", userId)
      .then(({ data }) => setPending((data ?? []) as Expense[]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family.id, userId]);

  const nameOf = (g: Guardian) => members.find((m) => m.role === g)?.display_name ?? roleLabel[g];
  const childName = (id: string | null) => children.find((c) => c.id === id)?.name;
  const kidsLabel =
    children.length === 0 ? "Los niños" : children.length === 1 ? children[0].name : children.map((c) => c.name).join(" y ");
  const handoverDay = nextHandover(t);
  const other: Guardian | null = guardian ? (guardian === "mama" ? "papa" : "mama") : null;

  return (
    <>
      <header>
        <p className="text-[13px] font-semibold text-muted first-letter:uppercase">
          {fmt(t, { weekday: "long", day: "numeric", month: "long" })}
        </p>
        <h1 className="text-[26px] font-extrabold tracking-tight">Hola, {me.display_name}</h1>
      </header>

      {guardian && (
        <section className={`flex flex-col gap-3.5 rounded-[22px] p-[18px] text-white ${guardian === "mama" ? "bg-mama" : "bg-papa"}`}>
          <h2 className="text-xs font-bold tracking-wider uppercase opacity-90">¿Dónde están hoy?</h2>
          <div className="flex items-center gap-3">
            {children.length > 0 && (
              <div className="flex">
                {children.slice(0, 3).map((c, i) => (
                  <div key={c.id} className={i > 0 ? "-ml-2.5" : ""}>
                    <Avatar name={c.name} tone={i % 2 === 0 ? "mama" : "papa"} size={44} />
                  </div>
                ))}
              </div>
            )}
            <div>
              <p className="text-lg leading-tight font-extrabold">
                {kidsLabel}, con {nameOf(guardian)}
              </p>
              <p className="mt-0.5 text-[13px] opacity-90">Semana de {roleLabel[guardian]}</p>
            </div>
          </div>
          {other && (
            <p className="rounded-[14px] bg-white/15 px-3 py-2.5 text-[13px] font-semibold">
              → {relativeDay(handoverDay)}
              {family.handover_time ? ` ${family.handover_time}` : ""} · cambio a casa de {nameOf(other)}
            </p>
          )}
        </section>
      )}

      {children.length === 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-base font-extrabold">Empieza por aquí</h2>
          <p className="text-sm text-muted">Añade a tus hijos (y mascotas) para organizar su calendario, fichas y gastos.</p>
          <Link href="/familia" className="flex h-11 items-center justify-center rounded-xl bg-ink text-sm font-bold text-white">
            Añadir hijos
          </Link>
        </Card>
      )}

      {members.length === 1 && <InviteCard />}

      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold">Próximamente</h2>
          <Link href="/calendario" className="py-2 text-[13px] font-bold text-mama">
            Ver calendario
          </Link>
        </div>
        {events === null ? (
          <Empty>Cargando…</Empty>
        ) : events.length === 0 ? (
          <Empty>No hay nada apuntado. Añade citas, extraescolares o cumpleaños desde el calendario.</Empty>
        ) : (
          events.map((e) => {
            const g = guardianOn(family, fromIso(e.date));
            return (
              <div key={e.id} className="flex items-center gap-3">
                <div className={`h-9 w-1 shrink-0 rounded ${g === "papa" ? "bg-papa" : g === "mama" ? "bg-mama" : "bg-pet"}`} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{e.title}</p>
                  <p className="text-xs text-muted">
                    {relativeDay(fromIso(e.date))}
                    {e.time ? ` ${e.time}` : ""}
                    {childName(e.child_id) ? ` · ${childName(e.child_id)}` : ""}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </Card>

      {pending.length > 0 && (
        <Card className="flex flex-col gap-2.5">
          <h2 className="text-base font-extrabold">Tengo pendiente</h2>
          {pending.map((x) => (
            <Link
              key={x.id}
              href="/gastos"
              className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-papa-soft px-3 py-2.5"
            >
              <span className="text-[13px] font-semibold">Aprobar gasto: {x.concept}</span>
              <span className="text-[13px] font-extrabold">{euro(Number(x.amount))}</span>
            </Link>
          ))}
        </Card>
      )}

      <Button variant="ghost" className="self-center text-muted" onClick={() => supabase.auth.signOut()}>
        Cerrar sesión
      </Button>
    </>
  );
}
