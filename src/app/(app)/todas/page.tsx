"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { Avatar, Card, Empty, PageHeader } from "@/components/ui";
import { guardianOn, nextHandover } from "@/lib/custody";
import { addDays, fmt, fromIso, iso, relativeDay, today } from "@/lib/dates";
import { categoryOf } from "@/lib/events";
import { fetchOccurrences } from "@/lib/occurrences";
import { supabase } from "@/lib/supabase";
import type { Child, CustodyChange, Family, Guardian, Member, Occurrence } from "@/lib/types";

/** Un color por familia, distinto del azul/naranja de mamá/papá */
const FAMILY_COLORS = ["#8E5BD9", "#2E9E6B", "#C98A00", "#D6457A", "#1F8FA3", "#6B7A2E"];

type Loaded = {
  family: Family;
  color: string;
  children: Child[];
  members: Member[];
  me: Member;
  changes: CustodyChange[];
  occ: Occurrence[];
};
type Kid = { child: Child; l: Loaded };
type Group = { key: string; title: string; kids: Kid[]; others: Kid[] };

const DAYS = 7;

export default function TodasPage() {
  const { families, userId } = useFamily();
  const [data, setData] = useState<Loaded[] | null>(null);
  const todayKey = iso(today());
  const t = useMemo(() => fromIso(todayKey), [todayKey]);
  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => addDays(t, i)), [t]);
  const key = families.map((f) => f.id).join(",");
  const kidsCircles = families.filter((f) => f.kind !== "care");
  const grandparent = kidsCircles.length > 0 && kidsCircles.every((f) => f.grandparent || f.role === "otro");

  const load = useCallback(async () => {
    const to = iso(addDays(t, 13));
    const list = await Promise.all(
      key.split(",").map(async (fid, i) => {
        const [fam, kids, mem, chg, occ] = await Promise.all([
          supabase.from("families").select("*").eq("id", fid).single(),
          supabase.from("children").select("*").eq("family_id", fid).order("birthdate", { ascending: true, nullsFirst: false }),
          supabase.from("family_members").select("*").eq("family_id", fid),
          supabase.from("custody_changes").select("*").eq("family_id", fid).eq("status", "approved"),
          fetchOccurrences(fid, iso(t), to),
        ]);
        const members = (mem.data ?? []) as Member[];
        const me = members.find((m) => m.user_id === userId);
        // Las familias de cuidado de un mayor no tienen niños que mostrar aquí
        if (!fam.data || !me || (fam.data as Family).kind === "care") return null;
        return {
          family: fam.data as Family,
          color: FAMILY_COLORS[i % FAMILY_COLORS.length],
          children: (kids.data ?? []) as Child[],
          members,
          me,
          changes: (chg.data ?? []) as CustodyChange[],
          occ,
        } satisfies Loaded;
      }),
    );
    setData(list.filter(Boolean) as Loaded[]);
  }, [key, t, userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Agrupa a los niños por el hijo/a del abuelo (o «Tus hijos» si eres padre/madre)
  const groups = useMemo<Group[]>(() => {
    const map = new Map<string, Group>();
    for (const l of data ?? []) {
      const relative = l.me.role === "otro" ? l.members.find((m) => m.user_id === l.me.related_to) : l.me;
      const gKey = relative ? relative.user_id : `family-${l.family.id}`;
      const title = !relative ? l.family.name : relative.user_id === userId ? "Tus hijos" : `Hijos de ${relative.display_name}`;
      const side = relative?.role === "mama" || relative?.role === "papa" ? relative.role : null;
      const g = map.get(gKey) ?? { key: gKey, title, kids: [], others: [] };
      for (const child of l.children) {
        const mine = !side || child.parent_side === "both" || child.parent_side === side;
        (mine ? g.kids : g.others).push({ child, l });
      }
      map.set(gKey, g);
    }
    return [...map.values()];
  }, [data, userId]);

  const pending = (data ?? []).filter((l) => l.me.role === "otro" && !l.me.related_to);
  const nameIn = (l: Loaded, g: Guardian) => l.members.find((m) => m.role === g)?.display_name ?? (g === "mama" ? "mamá" : "papá");
  const allKids = groups.flatMap((g) => g.kids);
  const kidIds = new Set(allKids.map((k) => k.child.id));
  const upcoming = (data ?? [])
    .flatMap((l) => l.occ.filter((o) => !o.child_id || kidIds.has(o.child_id)).map((o) => ({ o, l })))
    .sort((a, b) => (a.o.on + (a.o.time ?? "")).localeCompare(b.o.on + (b.o.time ?? "")))
    .slice(0, 12);

  async function setRelative(l: Loaded, related: string) {
    await supabase.from("family_members").update({ related_to: related }).eq("family_id", l.family.id).eq("user_id", userId);
    load();
  }

  return (
    <>
      <PageHeader title={grandparent ? "Tus nietos" : "Todas"} />
      <p className="-mt-2 text-sm text-muted">
        {data === null
          ? "Cargando…"
          : `${allKids.length} ${grandparent ? (allKids.length === 1 ? "nieto" : "nietos") : allKids.length === 1 ? "niño" : "niños"}${groups.length > 1 ? ` · ${groups.length} ${grandparent ? "hijos" : "grupos"}` : ""}. Toca un nombre para ver su día.`}
      </p>

      {pending.map((l) => {
        const parents = l.members.filter((m) => m.role !== "otro");
        return (
          <Card key={l.family.id} className="flex flex-col gap-2.5 border-2 border-mama-soft">
            <p className="text-sm font-extrabold">En «{l.family.name}», ¿quién es tu hijo/a?</p>
            <p className="-mt-1.5 text-xs text-muted">Así agrupamos a tus nietos por cada uno de tus hijos.</p>
            {parents.length === 0 ? (
              <p className="text-xs text-muted">Aún no hay padres en esta familia.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {parents.map((p) => (
                  <button key={p.user_id} onClick={() => setRelative(l, p.user_id)} className="h-10 rounded-full bg-ink px-4 text-sm font-bold text-white">
                    {p.display_name}
                  </button>
                ))}
              </div>
            )}
          </Card>
        );
      })}

      {data === null && <Empty>Cargando…</Empty>}

      {groups.map((g) => (
        <Card key={g.key} className="flex flex-col">
          <h2 className="mb-1 text-base font-extrabold">{g.title}</h2>
          {g.kids.length === 0 && <Empty>Todavía no hay niños añadidos.</Empty>}
          {g.kids.map(({ child, l }) => {
            const gd = guardianOn(l.family, l.changes, t);
            const h = nextHandover(l.family, l.changes, t);
            const todayItems = l.occ.filter((o) => o.on === todayKey && (!o.child_id || o.child_id === child.id));
            return (
              <Link key={child.id} href={`/agenda?f=${l.family.id}&c=${child.id}`} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2.5">
                <div className="relative">
                  <Avatar name={child.name} tone={gd === "papa" ? "papa" : "mama"} size={44} />
                  <span className="absolute -right-0.5 -bottom-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-white" style={{ background: l.color }} aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-extrabold">
                    {child.name}
                    {gd && <span className="font-semibold text-muted"> · con {nameIn(l, gd)}</span>}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {todayItems.length > 0
                      ? `Hoy: ${todayItems.map((o) => `${o.time ? `${o.time} ` : ""}${o.title}`).join(", ")}`
                      : h
                        ? `Cambia ${relativeDay(h.date).toLowerCase()}${l.family.handover_time ? ` ${l.family.handover_time}` : ""} → ${nameIn(l, h.to)}`
                        : l.family.name}
                  </p>
                </div>
                <span className="text-muted" aria-hidden="true">›</span>
              </Link>
            );
          })}
          {g.others.length > 0 && (
            <p className="border-t border-[#EEF0F3] pt-2 text-xs text-muted">
              También en casa:{" "}
              {g.others.map(({ child, l }, i) => (
                <span key={child.id}>
                  {i > 0 && ", "}
                  <Link href={`/agenda?f=${l.family.id}&c=${child.id}`} className="font-bold underline">
                    {child.name}
                  </Link>{" "}
                  (hijo/a de {nameIn(l, child.parent_side as Guardian)})
                </span>
              ))}
            </p>
          )}
        </Card>
      ))}

      {allKids.length > 0 && (
        <Card className="flex flex-col gap-2 px-3">
          <h2 className="px-1 text-base font-extrabold">Esta semana</h2>
          <div className="grid grid-cols-[72px_repeat(7,minmax(0,1fr))] gap-1 text-center text-[10px] font-bold text-muted">
            <span />
            {days.map((d) => (
              <span key={iso(d)} className={iso(d) === todayKey ? "text-ink" : ""}>
                {fmt(d, { weekday: "narrow" })}
                <br />
                {d.getDate()}
              </span>
            ))}
          </div>
          {allKids.map(({ child, l }) => (
            <Link key={child.id} href={`/agenda?f=${l.family.id}&c=${child.id}`} className="grid grid-cols-[72px_repeat(7,minmax(0,1fr))] items-center gap-1">
              <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: l.color }} aria-hidden="true" />
                <span className="truncate">{child.name}</span>
              </span>
              {days.map((d) => {
                const gd = guardianOn(l.family, l.changes, d);
                const hasEvent = l.occ.some((o) => o.on === iso(d) && (!o.child_id || o.child_id === child.id));
                return (
                  <span
                    key={iso(d)}
                    className={`relative flex h-8 items-center justify-center rounded-md text-[10px] font-extrabold ${
                      gd === "mama" ? "bg-mama-soft text-mama-ink" : gd === "papa" ? "bg-papa-soft text-papa-ink" : "bg-bg text-muted"
                    } ${iso(d) === todayKey ? "ring-2 ring-ink" : ""}`}
                  >
                    {gd ? nameIn(l, gd).charAt(0).toUpperCase() : "·"}
                    {hasEvent && <span className="absolute right-0.5 bottom-0.5 h-1.5 w-1.5 rounded-full bg-ink" />}
                  </span>
                );
              })}
            </Link>
          ))}
          <p className="px-1 pt-1 text-[11px] text-muted">Inicial de con quién está cada día · el punto indica que hay algo apuntado.</p>
        </Card>
      )}

      <Card className="flex flex-col gap-2.5">
        <h2 className="text-base font-extrabold">Próximamente</h2>
        {data && upcoming.length === 0 && <Empty>Nada apuntado en las próximas dos semanas.</Empty>}
        {upcoming.map(({ o, l }) => {
          const child = l.children.find((c) => c.id === o.child_id);
          return (
            <div key={o.id + o.on} className="flex items-center gap-3">
              <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: l.color }} aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">
                  {o.title}
                  {child ? ` · ${child.name}` : ""}
                </p>
                <p className="text-xs text-muted">
                  {relativeDay(fromIso(o.on))}
                  {o.time ? ` ${o.time}` : ""} · {categoryOf(o.category).label}
                  {o.assigned_to ? ` · lleva ${o.assigned_to}` : ""}
                </p>
              </div>
            </div>
          );
        })}
      </Card>
    </>
  );
}
