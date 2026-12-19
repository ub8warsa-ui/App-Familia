"use client";

import { useEffect, useMemo, useState } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { Card, Empty, PageHeader } from "@/components/ui";
import { guardianOn, nextHandover } from "@/lib/custody";
import { addDays, fmt, fromIso, iso, relativeDay, today } from "@/lib/dates";
import { categoryOf } from "@/lib/events";
import { supabase } from "@/lib/supabase";
import type { Child, CustodyChange, Family, FamilyEvent, Guardian, Member } from "@/lib/types";

/** Un color por familia, distinto del azul/naranja de mamá/papá */
const FAMILY_COLORS = ["#8E5BD9", "#2E9E6B", "#C98A00", "#D6457A", "#1F8FA3", "#6B7A2E"];

type Loaded = {
  family: Family;
  color: string;
  children: Child[];
  members: Member[];
  changes: CustodyChange[];
  events: FamilyEvent[];
};

const DAYS = 7;

export default function TodasPage() {
  const { families, switchFamily } = useFamily();
  const [data, setData] = useState<Loaded[] | null>(null);
  const todayKey = iso(today());
  const t = useMemo(() => fromIso(todayKey), [todayKey]);
  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => addDays(t, i)), [t]);
  const key = families.map((f) => f.id).join(",");

  useEffect(() => {
    const from = iso(t);
    const to = iso(addDays(t, 13));
    Promise.all(
      key.split(",").map(async (fid, i) => {
        const [fam, kids, mem, chg, ev] = await Promise.all([
          supabase.from("families").select("*").eq("id", fid).single(),
          supabase.from("children").select("*").eq("family_id", fid).order("birthdate", { ascending: true, nullsFirst: false }),
          supabase.from("family_members").select("*").eq("family_id", fid),
          supabase.from("custody_changes").select("*").eq("family_id", fid).eq("status", "approved"),
          supabase.from("events").select("*").eq("family_id", fid).gte("date", from).lte("date", to).order("date").order("time", { nullsFirst: true }),
        ]);
        if (!fam.data) return null;
        return {
          family: fam.data as Family,
          color: FAMILY_COLORS[i % FAMILY_COLORS.length],
          children: (kids.data ?? []) as Child[],
          members: (mem.data ?? []) as Member[],
          changes: (chg.data ?? []) as CustodyChange[],
          events: (ev.data ?? []) as FamilyEvent[],
        } satisfies Loaded;
      }),
    ).then((list) => setData(list.filter(Boolean) as Loaded[]));
  }, [key, t]);

  const nameIn = (l: Loaded, g: Guardian) => l.members.find((m) => m.role === g)?.display_name ?? (g === "mama" ? "mamá" : "papá");
  const allEvents = (data ?? [])
    .flatMap((l) => l.events.map((e) => ({ e, l })))
    .sort((a, b) => (a.e.date + (a.e.time ?? "")).localeCompare(b.e.date + (b.e.time ?? "")))
    .slice(0, 12);
  const totalKids = (data ?? []).reduce((n, l) => n + l.children.length, 0);

  return (
    <>
      <PageHeader title="Todas" />
      <p className="-mt-2 text-sm text-muted">
        {data ? `${totalKids} ${totalKids === 1 ? "niño" : "niños"} en ${data.length} familias, de un vistazo.` : "Cargando…"}
      </p>

      {data && (
        <div className="flex flex-wrap gap-2">
          {data.map((l) => (
            <button
              key={l.family.id}
              onClick={() => switchFamily(l.family.id)}
              className="flex h-9 items-center gap-2 rounded-full bg-white px-3 text-[13px] font-bold"
              aria-label={`Abrir ${l.family.name}`}
            >
              <span className="h-3 w-3 rounded-full" style={{ background: l.color }} />
              {l.family.name}
            </button>
          ))}
        </div>
      )}

      {/* ¿Dónde están hoy? */}
      <Card className="flex flex-col">
        <h2 className="mb-1 text-base font-extrabold">¿Dónde están hoy?</h2>
        {data === null ? (
          <Empty>Cargando…</Empty>
        ) : totalKids === 0 ? (
          <Empty>Todavía no hay niños en tus familias.</Empty>
        ) : (
          data.map((l) => {
            const g = guardianOn(l.family, l.changes, t);
            const h = nextHandover(l.family, l.changes, t);
            return l.children.map((c) => (
              <div key={c.id} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2.5">
                <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: l.color }} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-extrabold">
                    {c.name}
                    {g && <span className="font-semibold text-muted"> · con {nameIn(l, g)}</span>}
                  </p>
                  <p className="text-xs text-muted">
                    {l.family.name}
                    {h ? ` · ${relativeDay(h.date).toLowerCase()}${l.family.handover_time ? ` ${l.family.handover_time}` : ""} → ${nameIn(l, h.to)}` : ""}
                  </p>
                </div>
                {g && (
                  <span className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold ${g === "mama" ? "bg-mama-soft text-mama-ink" : "bg-papa-soft text-papa-ink"}`}>
                    {g === "mama" ? "Mamá" : "Papá"}
                  </span>
                )}
              </div>
            ));
          })
        )}
      </Card>

      {/* Semana: una fila por niño */}
      {data && totalKids > 0 && (
        <Card className="flex flex-col gap-2 px-3">
          <h2 className="px-1 text-base font-extrabold">Esta semana</h2>
          <div className="grid grid-cols-[72px_repeat(7,minmax(0,1fr))] gap-1 text-center text-[10px] font-bold text-muted">
            <span />
            {days.map((d) => (
              <span key={iso(d)} className={iso(d) === iso(t) ? "text-ink" : ""}>
                {fmt(d, { weekday: "narrow" })}
                <br />
                {d.getDate()}
              </span>
            ))}
          </div>
          {data.map((l) =>
            l.children.map((c) => (
              <div key={c.id} className="grid grid-cols-[72px_repeat(7,minmax(0,1fr))] items-center gap-1">
                <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: l.color }} aria-hidden="true" />
                  <span className="truncate">{c.name}</span>
                </span>
                {days.map((d) => {
                  const g = guardianOn(l.family, l.changes, d);
                  const hasEvent = l.events.some((e) => e.date === iso(d) && (!e.child_id || e.child_id === c.id));
                  return (
                    <span
                      key={iso(d)}
                      title={g ? `Con ${nameIn(l, g)}` : undefined}
                      className={`relative flex h-8 items-center justify-center rounded-md text-[10px] font-extrabold ${
                        g === "mama" ? "bg-mama-soft text-mama-ink" : g === "papa" ? "bg-papa-soft text-papa-ink" : "bg-bg text-muted"
                      } ${iso(d) === iso(t) ? "ring-2 ring-ink" : ""}`}
                    >
                      {g ? nameIn(l, g).charAt(0).toUpperCase() : "·"}
                      {hasEvent && <span className="absolute right-0.5 bottom-0.5 h-1.5 w-1.5 rounded-full bg-ink" />}
                    </span>
                  );
                })}
              </div>
            )),
          )}
          <p className="px-1 pt-1 text-[11px] text-muted">Cada casilla muestra la inicial de con quién está ese día · el punto indica que hay algo apuntado.</p>
        </Card>
      )}

      {/* Próximamente en todas las familias */}
      <Card className="flex flex-col gap-2.5">
        <h2 className="text-base font-extrabold">Próximamente</h2>
        {data && allEvents.length === 0 && <Empty>Nada apuntado en las próximas dos semanas.</Empty>}
        {allEvents.map(({ e, l }) => {
          const child = l.children.find((c) => c.id === e.child_id);
          return (
            <div key={e.id} className="flex items-center gap-3">
              <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: l.color }} aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">
                  {e.title}
                  {child ? ` · ${child.name}` : ""}
                </p>
                <p className="text-xs text-muted">
                  {relativeDay(fromIso(e.date))}
                  {e.time ? ` ${e.time}` : ""} · {categoryOf(e.category).label} · {l.family.name}
                </p>
              </div>
            </div>
          );
        })}
      </Card>
    </>
  );
}
