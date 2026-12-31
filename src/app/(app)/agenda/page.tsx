"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { Avatar, Card, Empty } from "@/components/ui";
import { guardianOn } from "@/lib/custody";
import { addDays, fmt, fromIso, iso, today } from "@/lib/dates";
import { categoryOf } from "@/lib/events";
import { useHolidays } from "@/lib/holidays";
import { fetchOccurrences, isoWeekday, returnLabel } from "@/lib/occurrences";
import { supabase } from "@/lib/supabase";
import type { Child, CustodyChange, Family, Guardian, Member, Occurrence } from "@/lib/types";

export default function AgendaPage() {
  return (
    <Suspense fallback={<Empty>Cargando…</Empty>}>
      <Agenda />
    </Suspense>
  );
}

type Data = { family: Family; child: Child; members: Member[]; changes: CustodyChange[]; occ: Occurrence[] };
type Item = { time: string; sort: string; title: string; lines: (string | null | false)[]; color: string; strong?: boolean };

const RANGE = 14;

function Agenda() {
  const params = useSearchParams();
  const router = useRouter();
  const fid = params.get("f") ?? "";
  const cid = params.get("c") ?? "";
  const todayKey = iso(today());
  const [day, setDay] = useState(() => {
    const d = params.get("d");
    return d && d >= todayKey ? d : todayKey;
  });
  const [data, setData] = useState<Data | null | "missing">(null);
  const days = useMemo(() => Array.from({ length: RANGE }, (_, i) => addDays(fromIso(todayKey), i)), [todayKey]);

  useEffect(() => {
    const to = iso(addDays(fromIso(todayKey), RANGE - 1));
    Promise.all([
      supabase.from("families").select("*").eq("id", fid).single(),
      supabase.from("children").select("*").eq("id", cid).single(),
      supabase.from("family_members").select("*").eq("family_id", fid),
      supabase.from("custody_changes").select("*").eq("family_id", fid).eq("status", "approved"),
      fetchOccurrences(fid, todayKey, to, { childId: cid }),
    ]).then(([f, c, m, ch, occ]) => {
      if (!f.data || !c.data) return setData("missing");
      setData({ family: f.data as Family, child: c.data as Child, members: (m.data ?? []) as Member[], changes: (ch.data ?? []) as CustodyChange[], occ });
    });
  }, [fid, cid, todayKey]);

  const year = Number(day.slice(0, 4));
  const holidays = useHolidays([year], data && data !== "missing" ? data.family.region : null);

  if (data === null) return <Empty>Cargando…</Empty>;
  if (data === "missing")
    return (
      <Card className="flex flex-col gap-3 text-center">
        <p className="font-bold">No se ha encontrado este niño.</p>
        <Link href="/" className="text-sm font-bold text-mama">Volver</Link>
      </Card>
    );

  const { family, child, members, changes, occ } = data;
  const nameOf = (g: Guardian) => members.find((m) => m.role === g)?.display_name ?? (g === "mama" ? "mamá" : "papá");
  const d = fromIso(day);
  const g = guardianOn(family, changes, d);
  const gBefore = guardianOn(family, changes, addDays(d, -1));
  const handover = g && gBefore && g !== gBefore;
  const wd = isoWeekday(d);
  const holiday = holidays[day];
  const dayOcc = occ.filter((o) => o.on === day);

  // Construye la línea de tiempo del día
  const items: Item[] = [];
  const pickupEvents = dayOcc.filter((o) => o.category === "recogida");
  const school = wd <= 5 && !holiday ? child.school_schedule?.[wd] : undefined;
  if (school?.out) {
    const override = pickupEvents[0];
    const who = override?.assigned_to || school.pickup || (g ? `${nameOf(handover && gBefore ? gBefore : g)} (le toca ese día)` : null);
    items.push({
      time: school.out,
      sort: school.out,
      title: "Sale del cole",
      lines: [who && `Recoge: ${who}`, override?.notes, override?.return_to && `Después ${returnLabel(override.return_to, nameOf)}`],
      color: "#2F6FDB",
      strong: true,
    });
  }
  for (const o of dayOcc) {
    if (school?.out && o === pickupEvents[0]) continue;
    items.push({
      time: o.time ? `${o.time}${o.end_time ? `–${o.end_time}` : ""}` : "Todo el día",
      sort: o.time ?? "00:00",
      title: o.title,
      lines: [
        categoryOf(o.category).label,
        o.assigned_to && `${o.category === "recogida" ? "Recoge" : "Lleva"}: ${o.assigned_to}`,
        o.pickup_by && `${o.category === "recogida" ? "Entrega" : "Recoge"}: ${o.pickup_by}`,
        o.location ? `📍 ${o.location}` : null,
        o.return_to && `Después vuelve ${returnLabel(o.return_to, nameOf)}`,
        o.notes,
      ],
      color: categoryOf(o.category).hex,
    });
  }
  if (handover && g) {
    const time = family.handover_time ?? "";
    items.push({
      time: time || "—",
      sort: time || "23:00",
      title: `Cambio de casa`,
      lines: [`Pasa de casa de ${nameOf(gBefore!)} a casa de ${nameOf(g)}`],
      color: g === "mama" ? "#2F6FDB" : "#D9692A",
      strong: true,
    });
  }
  items.sort((a, b) => a.sort.localeCompare(b.sort));

  return (
    <>
      <button
        onClick={() => (window.history.length > 1 ? window.history.back() : router.push("/"))}
        className="-mb-2 self-start py-2 text-[13px] font-bold text-mama"
      >
        ‹ Volver
      </button>

      <header className="flex items-center gap-4">
        <Avatar name={child.name} tone={g === "papa" ? "papa" : "mama"} size={56} />
        <div className="min-w-0">
          <h1 className="text-[26px] leading-tight font-extrabold tracking-tight">El día de {child.name}</h1>
          <p className="truncate text-sm text-muted">{family.name}</p>
        </div>
      </header>

      {/* Selector de días */}
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1" role="tablist" aria-label="Elegir día">
        {days.map((x) => {
          const key = iso(x);
          const xg = guardianOn(family, changes, x);
          const sel = key === day;
          return (
            <button
              key={key}
              role="tab"
              aria-selected={sel}
              onClick={() => setDay(key)}
              className={`flex w-12 shrink-0 flex-col items-center gap-0.5 rounded-2xl py-2 text-xs font-bold ${
                sel ? "bg-ink text-white" : xg === "mama" ? "bg-mama-soft text-mama-ink" : xg === "papa" ? "bg-papa-soft text-papa-ink" : "bg-white text-muted"
              }`}
            >
              <span className="uppercase opacity-80">{fmt(x, { weekday: "short" }).slice(0, 2)}</span>
              <span className="text-base font-extrabold">{x.getDate()}</span>
              {occ.some((o) => o.on === key) && <span className={`h-1 w-1 rounded-full ${sel ? "bg-white" : "bg-ink"}`} />}
            </button>
          );
        })}
      </div>

      {/* Con quién está */}
      {g && (
        <section className={`rounded-[22px] p-[18px] text-white ${g === "mama" ? "bg-mama" : "bg-papa"}`}>
          <p className="text-xs font-bold tracking-wider uppercase opacity-90">
            {day === todayKey ? "Hoy" : fmt(d, { weekday: "long", day: "numeric", month: "long" })}
          </p>
          <p className="mt-1 text-xl font-extrabold">
            {handover ? `Con ${nameOf(gBefore!)} y después con ${nameOf(g)}` : `Está con ${nameOf(g)}`}
          </p>
          <p className="mt-0.5 text-[13px] opacity-90">Esta noche duerme en casa de {nameOf(g)}</p>
        </section>
      )}
      {holiday && <p className="rounded-xl bg-alert-soft px-3 py-2 text-[13px] font-bold text-alert-ink">Festivo: {holiday} · no hay cole</p>}

      {/* Línea de tiempo */}
      <Card className="flex flex-col">
        <h2 className="mb-1 text-base font-extrabold">Programa del día</h2>
        {items.length === 0 ? (
          <Empty>
            Nada apuntado.{" "}
            {!child.school_schedule && "Los padres pueden añadir el horario del cole en su ficha y las extraescolares en el calendario."}
          </Empty>
        ) : (
          items.map((it, i) => (
            <TimelineRow key={i} time={it.time} color={it.color} strong={it.strong}>
              <p className="text-[15px] font-extrabold">{it.title}</p>
              {it.lines.filter(Boolean).map((l, j) => (
                <p key={j} className="text-[13px] text-muted">{l}</p>
              ))}
            </TimelineRow>
          ))
        )}
        {g && (
          <TimelineRow time="Noche" color={g === "mama" ? "#2F6FDB" : "#D9692A"}>
            <p className="text-[15px] font-extrabold">Duerme en casa de {nameOf(g)}</p>
          </TimelineRow>
        )}
      </Card>
    </>
  );
}

function TimelineRow({ time, color, strong, children }: { time: string; color: string; strong?: boolean; children: ReactNode }) {
  return (
    <div className="flex gap-3 border-t border-[#EEF0F3] py-2.5">
      <div className={`w-[74px] shrink-0 pt-0.5 text-[13px] ${strong ? "font-extrabold" : "font-bold text-muted"}`}>{time}</div>
      <span className="w-1 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
