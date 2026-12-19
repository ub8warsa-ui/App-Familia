"use client";

import { useEffect, useState } from "react";
import { guardianOn, nextHandover } from "@/lib/custody";
import { relativeDay, today } from "@/lib/dates";
import { supabase } from "@/lib/supabase";
import type { Child, CustodyChange, Family, Guardian, Member } from "@/lib/types";
import { useFamily } from "./FamilyProvider";
import { Card } from "./ui";

type Summary = { id: string; name: string; kids: string; where: string | null; next: string | null; tone: Guardian | null };

/** En la pantalla Hoy: dónde están hoy los niños de tus otras familias */
export function OtherFamilies() {
  const { family, families, switchFamily } = useFamily();
  const [rows, setRows] = useState<Summary[]>([]);
  const others = families.filter((f) => f.id !== family.id);
  const key = others.map((f) => f.id).join(",");

  useEffect(() => {
    if (!key) return;
    const t = today();
    Promise.all(
      key.split(",").map(async (fid) => {
        const [fam, kids, mem, chg] = await Promise.all([
          supabase.from("families").select("*").eq("id", fid).single(),
          supabase.from("children").select("*").eq("family_id", fid),
          supabase.from("family_members").select("*").eq("family_id", fid),
          supabase.from("custody_changes").select("*").eq("family_id", fid).eq("status", "approved"),
        ]);
        const f = fam.data as Family | null;
        if (!f) return null;
        const children = (kids.data ?? []) as Child[];
        const members = (mem.data ?? []) as Member[];
        const changes = (chg.data ?? []) as CustodyChange[];
        const nameOf = (g: Guardian) => members.find((m) => m.role === g)?.display_name ?? (g === "mama" ? "mamá" : "papá");
        const g = guardianOn(f, changes, t);
        const h = nextHandover(f, changes, t);
        return {
          id: f.id,
          name: f.name,
          kids: children.length ? children.map((c) => c.name).join(" y ") : "Sin hijos añadidos",
          where: g ? `con ${nameOf(g)}` : null,
          next: h ? `${relativeDay(h.date)}${f.handover_time ? ` ${f.handover_time}` : ""} → ${nameOf(h.to)}` : null,
          tone: g,
        } satisfies Summary;
      }),
    ).then((list) => setRows(list.filter(Boolean) as Summary[]));
  }, [key]);

  if (others.length === 0 || rows.length === 0) return null;

  return (
    <Card className="flex flex-col gap-1">
      <h2 className="mb-1 text-base font-extrabold">Tus otras familias</h2>
      {rows.map((r) => (
        <button key={r.id} onClick={() => switchFamily(r.id)} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2.5 text-left">
          <span className={`h-9 w-1 shrink-0 rounded ${r.tone === "mama" ? "bg-mama" : r.tone === "papa" ? "bg-papa" : "bg-[#C9CDD6]"}`} />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-muted">{r.name}</span>
            <span className="block text-sm font-bold">{r.kids}{r.where ? `, ${r.where}` : ""}</span>
            {r.next && <span className="block text-xs text-muted">Próximo cambio: {r.next}</span>}
          </span>
          <span className="text-muted" aria-hidden="true">›</span>
        </button>
      ))}
    </Card>
  );
}
