"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { Button, Card, Field, Input } from "@/components/ui";
import { appConfig } from "@/config/app";
import { guardianOn } from "@/lib/custody";
import { addDays, euro, fmt, fromIso, iso, today } from "@/lib/dates";
import { categoryOf } from "@/lib/events";
import { fetchOccurrences } from "@/lib/occurrences";
import { supabase } from "@/lib/supabase";
import type { CustodyChange, Expense, Occurrence, TurnChange } from "@/lib/types";

const STATUS = { pending: "pendiente", approved: "aprobado", rejected: "rechazado" } as const;
const d = (s: string) => fmt(fromIso(s), { day: "numeric", month: "short", year: "numeric" });

/** Informe imprimible (o en PDF) de un círculo entre dos fechas */
export default function InformePage() {
  const { family, members, carers, children, care, nameOf, userId } = useFamily();
  const [from, setFrom] = useState(iso(addDays(today(), -90)));
  const [to, setTo] = useState(iso(today()));
  const [events, setEvents] = useState<Occurrence[]>([]);
  const [changes, setChanges] = useState<CustodyChange[]>([]);
  const [turns, setTurns] = useState<TurnChange[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const who = (uid: string) => [...members, ...carers].find((m) => m.user_id === uid)?.display_name ?? "—";

  useEffect(() => {
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    Promise.all([
      fetchOccurrences(family.id, from, to),
      supabase.from("custody_changes").select("*").eq("family_id", family.id).lte("start_date", to).gte("end_date", from).order("start_date"),
      supabase.from("turn_changes").select("*").eq("family_id", family.id).lte("start_date", to).gte("end_date", from).order("start_date"),
      supabase.from("expenses").select("*").eq("family_id", family.id).gte("date", from).lte("date", to).order("date"),
    ]).then(([ev, ch, tc, ex]) => {
      if (!alive) return;
      setEvents(ev);
      setChanges((ch.data ?? []) as CustodyChange[]);
      setTurns((tc.error ? [] : tc.data ?? []) as TurnChange[]);
      setExpenses((ex.data ?? []) as Expense[]);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [family.id, from, to]);

  // Días con cada progenitor en el periodo (custodia + cambios aprobados)
  const custodyDays = { mama: 0, papa: 0 };
  if (!care && family.custody_type !== "none") {
    for (let x = fromIso(from); iso(x) <= to; x = addDays(x, 1)) {
      const g = guardianOn(family, changes.filter((c) => c.status === "approved"), x);
      if (g) custodyDays[g]++;
    }
  }
  const approved = expenses.filter((e) => e.status === "approved" && !e.is_settlement);
  const total = approved.reduce((s, e) => s + Number(e.amount), 0);
  const byPayer = new Map<string, number>();
  for (const e of approved) byPayer.set(e.paid_by, (byPayer.get(e.paid_by) ?? 0) + Number(e.amount));
  const childName = (id: string | null) => children.find((c) => c.id === id)?.name;

  return (
    <>
      <div className="flex items-center justify-between print:hidden">
        <Link href="/ajustes" className="py-2 text-[13px] font-bold text-mama">‹ Ajustes</Link>
      </div>
      <Card className="flex flex-col gap-3 print:hidden">
        <h1 className="text-xl font-extrabold">Informe de «{family.name}»</h1>
        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
          <Field label="Desde"><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="Hasta"><Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
        <Button onClick={() => window.print()} disabled={loading}>🖨️ Imprimir o guardar en PDF</Button>
        <p className="text-xs text-muted">En el iPhone: pulsa el botón, luego «Compartir» → «Guardar en Archivos» para tener el PDF.</p>
      </Card>

      {/* Lo que sale en el PDF */}
      <article className="flex flex-col gap-4 rounded-[20px] bg-white p-5 text-[13.5px] print:rounded-none print:p-0 [&_h2]:border-b [&_h2]:border-[#EEF0F3] [&_h2]:pb-1 [&_h2]:text-base [&_h2]:font-extrabold [&_td]:py-1 [&_td]:pr-2 [&_td]:align-top">
        <header>
          <p className="text-xs font-bold text-muted uppercase">{appConfig.name} · informe</p>
          <h1 className="text-xl font-extrabold">{family.name}</h1>
          <p className="text-muted">
            Del {d(from)} al {d(to)} · {children.map((c) => c.name).join(", ")} · Generado el {fmt(new Date(), { day: "numeric", month: "long", year: "numeric" })} por {who(userId)}
          </p>
          <p className="text-muted">Personas: {members.map((m) => `${m.display_name} (${m.label || m.role})`).join(", ")}</p>
        </header>

        {loading ? <p className="text-muted">Cargando…</p> : (
          <>
            {!care && family.custody_type !== "none" && (
              <section>
                <h2>Custodia</h2>
                <p className="mt-1">Días con {nameOf("mama")}: <b>{custodyDays.mama}</b> · con {nameOf("papa")}: <b>{custodyDays.papa}</b></p>
                {changes.length > 0 && (
                  <table className="mt-2 w-full"><tbody>
                    {changes.map((c) => (
                      <tr key={c.id}>
                        <td className="whitespace-nowrap">{d(c.start_date)}{c.end_date !== c.start_date ? ` – ${d(c.end_date)}` : ""}</td>
                        <td>Con {nameOf(c.guardian)}{c.reason ? ` · ${c.reason}` : ""}</td>
                        <td>Pedido por {who(c.requested_by)} · <b>{STATUS[c.status]}</b></td>
                      </tr>
                    ))}
                  </tbody></table>
                )}
              </section>
            )}

            {care && turns.length > 0 && (
              <section>
                <h2>Cambios de turno</h2>
                <table className="mt-2 w-full"><tbody>
                  {turns.map((c) => (
                    <tr key={c.id}>
                      <td className="whitespace-nowrap">{d(c.start_date)}{c.end_date !== c.start_date ? ` – ${d(c.end_date)}` : ""}</td>
                      <td>Cuida {who(c.covered_by)}{c.reason ? ` · ${c.reason}` : ""}</td>
                      <td>Pedido por {who(c.requested_by)} · <b>{STATUS[c.status]}</b></td>
                    </tr>
                  ))}
                </tbody></table>
              </section>
            )}

            <section>
              <h2>Calendario ({events.length})</h2>
              {events.length === 0 ? <p className="mt-1 text-muted">Nada en estas fechas.</p> : (
                <table className="mt-2 w-full"><tbody>
                  {events.map((e) => (
                    <tr key={e.id + e.on}>
                      <td className="whitespace-nowrap">{d(e.on)}{e.time ? ` ${e.time}` : ""}</td>
                      <td>{childName(e.child_id) ? `${childName(e.child_id)}: ` : ""}{e.title}{e.changed?.note ? ` (${e.changed.note})` : ""}</td>
                      <td className="text-muted">{[categoryOf(e.category).label, e.assigned_to && `lleva ${e.assigned_to}`, e.pickup_by && `recoge ${e.pickup_by}`].filter(Boolean).join(" · ")}</td>
                    </tr>
                  ))}
                </tbody></table>
              )}
            </section>

            <section>
              <h2>Gastos</h2>
              <p className="mt-1">Total aprobado: <b>{euro(total)}</b>{[...byPayer].map(([u, v]) => ` · ${who(u)}: ${euro(v)}`).join("")}</p>
              {expenses.length > 0 && (
                <table className="mt-2 w-full"><tbody>
                  {expenses.map((e) => (
                    <tr key={e.id}>
                      <td className="whitespace-nowrap">{d(e.date)}</td>
                      <td>{e.is_settlement ? "Pago para saldar" : e.concept}</td>
                      <td className="whitespace-nowrap">{euro(Number(e.amount))}</td>
                      <td>Pagó {who(e.paid_by)} · <b>{STATUS[e.status]}</b></td>
                    </tr>
                  ))}
                </tbody></table>
              )}
            </section>
            <p className="text-[11px] text-muted">Los mensajes y los cambios aprobados quedan guardados en la app y no se pueden editar ni borrar.</p>
          </>
        )}
      </article>
    </>
  );
}
