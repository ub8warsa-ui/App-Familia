"use client";

import { useEffect, useState } from "react";
import { useFamily } from "./FamilyProvider";
import { Card } from "./ui";
import { setActiveFamily } from "@/lib/activeFamily";
import { guardianOn, nextHandover } from "@/lib/custody";
import { iso, relativeDay, today } from "@/lib/dates";
import { fetchOccurrences, isoWeekday, returnLabel } from "@/lib/occurrences";
import { supabase } from "@/lib/supabase";
import { turnOn , withHelpers } from "@/lib/turns";
import type { Child, CustodyChange, Family, Guardian, Member, TurnChange } from "@/lib/types";

type Line = { time?: string; text: string; who?: string; warn?: boolean };
type Block = { id: string; care: boolean; title: string; initials: string[]; status: string | null; mine: boolean; lines: Line[] };

/** En el inicio: qué pasa hoy con cada persona de tu círculo y quién lo hace */
export function TodayAll() {
  const { families, userId } = useFamily();
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const key = families.map((f) => f.id).join(",");

  useEffect(() => {
    const t = today();
    const day = iso(t);
    Promise.all(
      key.split(",").filter(Boolean).map(async (fid) => {
        const [fam, kids, mem, chg, tch, occ] = await Promise.all([
          supabase.from("families").select("*").eq("id", fid).single(),
          supabase.from("children").select("*").eq("family_id", fid),
          supabase.from("family_members").select("*").eq("family_id", fid),
          supabase.from("custody_changes").select("*").eq("family_id", fid).eq("status", "approved"),
          supabase.from("turn_changes").select("*").eq("family_id", fid).eq("status", "approved"),
          fetchOccurrences(fid, day, day),
        ]);
        const f = fam.data as Family | null;
        if (!f) return null;
        const children = (kids.data ?? []) as Child[];
        // Círculo sin nadie dentro (restos antiguos): no se enseña
        if (children.length === 0) return null;
        // ¿Es mi propio círculo de cuidado? (la persona cuidada soy yo)
        const personIds = children.map((c) => c.person_id).filter(Boolean) as string[];
        const { data: ppl } = personIds.length
          ? await supabase.from("people").select("user_id").in("id", personIds)
          : { data: [] };
        const itsMe = (ppl ?? []).some((x) => x.user_id === userId);
        const members = (mem.data ?? []) as Member[];
        const nameOf = (g: Guardian) => {
          const m = members.find((x) => x.role === g);
          return m ? (m.user_id === userId ? "ti" : m.display_name) : g === "mama" ? "mamá" : "papá";
        };
        const lines: Line[] = [];
        let status: string | null = null;
        let mine = false;
        const care = f.kind === "care";

        if (care) {
          const turn = turnOn(f, await withHelpers(f, members), t, (tch.error ? [] : tch.data ?? []) as TurnChange[]);
          if (turn) {
            mine = turn.member.user_id === userId;
            status = itsMe ? `Hoy te cuida ${turn.member.display_name}` : mine ? "Hoy le cuidas tú" : `Hoy le cuida ${turn.member.display_name}`;
          }
        } else {
          const changes = (chg.data ?? []) as CustodyChange[];
          const g = guardianOn(f, changes, t);
          if (g) {
            mine = members.find((m) => m.role === g)?.user_id === userId;
            status = mine ? "Hoy está contigo" : `Hoy está con ${nameOf(g)}`;
            const h = nextHandover(f, changes, t);
            if (h && iso(h.date) === day) lines.push({ time: f.handover_time ?? undefined, text: `Cambio de casa: pasa con ${nameOf(h.to)}` });
          }
          // Salida del cole de cada niño (si hay horario)
          const wd = isoWeekday(t);
          for (const c of children) {
            const s = wd <= 5 ? c.school_schedule?.[wd] : undefined;
            if (s?.out) lines.push({ time: s.out, text: `${children.length > 1 ? `${c.name} sale` : "Sale"} del cole`, who: s.pickup ? `recoge ${s.pickup}` : undefined, warn: !s.pickup });
          }
        }

        for (const e of occ) {
          const who = e.assigned_to ? `${care ? "le acompaña" : e.category === "recogida" ? "recoge" : "lleva"} ${e.assigned_to}` : undefined;
          const after = !care && e.return_to ? ` · vuelve ${returnLabel(e.return_to, (g) => nameOf(g))}` : "";
          const kid = children.length > 1 ? children.find((c) => c.id === e.child_id)?.name : undefined;
          lines.push({
            time: e.time ?? undefined,
            text: `${kid ? `${kid}: ` : ""}${e.title}${e.location ? ` · ${e.location}` : ""}`,
            who: who ? who + after : care ? "¿quién le acompaña?" : undefined,
            warn: care && !e.assigned_to,
          });
        }
        lines.sort((a, b) => (a.time ?? "00:00").localeCompare(b.time ?? "00:00"));
        return {
          id: f.id,
          care,
          title: care ? (itsMe ? "Tu cuidado" : children.map((c) => c.name).join(" y ") || f.name) : f.name,
          initials: children.slice(0, 3).map((c) => c.name.trim().charAt(0).toUpperCase()),
          status,
          mine,
          lines,
        } satisfies Block;
      }),
    ).then((l) => setBlocks(l.filter(Boolean) as Block[]));
  }, [key, userId]);

  function open(id: string) {
    setActiveFamily(id);
    // Recarga completa a propósito: así toda la app cambia de círculo limpia
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/hoy");
  }

  if (!blocks) return <Card><p className="text-sm text-muted">Cargando lo de hoy…</p></Card>;
  if (blocks.length === 0) return null;

  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="px-1 text-lg font-extrabold first-letter:uppercase">{relativeDay(today())} en tu círculo</h2>
      {blocks.map((b) => (
        <button key={b.id} onClick={() => open(b.id)} className="flex flex-col gap-2 rounded-[20px] bg-white p-4 text-left">
          <span className="flex items-center gap-3">
            <span className="flex shrink-0">
              {(b.initials.length ? b.initials : [b.care ? "🧓" : "👶"]).map((x, i) => (
                <span key={i} className={`flex h-10 w-10 items-center justify-center rounded-full text-[17px] font-extrabold ring-[3px] ring-white ${i > 0 ? "-ml-3" : ""} ${b.care ? "bg-[#F1ECFB] text-[#6B4FB8]" : "bg-mama-soft text-mama-ink"}`}>
                  {x}
                </span>
              ))}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-extrabold">{b.title}</span>
              {b.status && (
                <span className={`block text-[13px] font-bold ${b.mine ? "text-[#6B4FB8]" : "text-muted"}`}>{b.status}</span>
              )}
            </span>
            <span className="text-muted" aria-hidden="true">›</span>
          </span>
          {b.lines.length === 0 ? (
            <span className="pl-[52px] text-[13px] text-muted">Nada apuntado para hoy</span>
          ) : (
            <span className="flex flex-col gap-1.5 pl-[52px]">
              {b.lines.map((l, i) => (
                <span key={i} className="flex gap-2 text-[13px] leading-snug">
                  <span className="w-11 shrink-0 font-bold text-muted">{l.time ?? "Hoy"}</span>
                  <span className="min-w-0">
                    <span className="font-bold">{l.text}</span>
                    {l.who && <span className={l.warn ? "font-bold text-alert-ink" : "text-muted"}> · {l.who}</span>}
                  </span>
                </span>
              ))}
            </span>
          )}
        </button>
      ))}
    </section>
  );
}
