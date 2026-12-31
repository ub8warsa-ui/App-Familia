"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { iso, today } from "@/lib/dates";
import { supabase } from "@/lib/supabase";
import type { HealthRecord } from "@/lib/types";
import { useFamily } from "./FamilyProvider";
import { Card } from "./ui";

type Log = { id: string; record_id: string; slot: string; done_by: string; done_at: string };

/** Medicación de hoy, hora a hora: la que toca ahora resaltada y un botón «Hecho» */
export function MedsToday({ meds, owner, add }: { meds: HealthRecord[]; owner?: (m: HealthRecord) => string | undefined; add?: { id: string; name: string }[] }) {
  const { family, members, carers, userId, access } = useFamily();
  const [log, setLog] = useState<Log[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const day = iso(today());
  const canMark = access === "full" || access === "care";

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("med_log").select("*").eq("family_id", family.id).eq("day", day);
    if (!error) setLog((data ?? []) as Log[]);
  }, [family.id, day]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  // Una fila por toma (medicina × hora); las que no tienen hora, al final
  const rows = meds
    .flatMap((m) => (m.times?.length ? m.times : [""]).map((slot) => ({ m, slot, done: log.find((l) => l.record_id === m.id && l.slot === slot) })))
    .sort((a, b) => (a.slot || "99").localeCompare(b.slot || "99"));
  const nextIdx = rows.findIndex((r) => !r.done && r.slot && r.slot >= addMin(hhmm, -60));
  const doneCount = rows.filter((r) => r.done).length;
  const who = (uid: string) => (uid === userId ? "ti" : [...members, ...carers].find((x) => x.user_id === uid)?.display_name ?? "alguien");

  async function toggle(m: HealthRecord, slot: string, done?: Log) {
    setBusy(m.id + slot);
    if (done) await supabase.from("med_log").delete().eq("id", done.id);
    else await supabase.from("med_log").insert({ family_id: family.id, record_id: m.id, day, slot });
    setBusy(null);
    load();
  }

  const canAdd = canMark && add && add.length > 0;
  if (rows.length === 0 && !canAdd) return null;
  return (
    <Card className="flex flex-col">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="text-base font-extrabold">💊 Medicación de hoy</h2>
        {rows.some((r) => r.slot) && <span className="text-xs font-extrabold text-[#2E8F63]">{doneCount} de {rows.length}</span>}
      </div>
      {rows.length === 0 && <p className="text-sm text-muted">No hay medicación apuntada. Apúntala con sus horas y la app avisará a quien le toque.</p>}
      {rows.map((r, i) => {
        const isNext = i === nextIdx;
        const late = !r.done && r.slot && r.slot < addMin(hhmm, -60);
        return (
          <div key={r.m.id + r.slot}
            className={`flex items-center gap-3 border-t border-[#EEF0F3] py-2.5 ${isNext ? "-mx-4 border-t-0 bg-[#FFF8EC] px-4" : ""}`}>
            <span className={`w-12 shrink-0 text-[13px] font-extrabold ${r.done ? "text-muted" : ""}`}>{r.slot || "—"}</span>
            <Link href={`/ficha?id=${r.m.child_id}`} className="min-w-0 flex-1">
              <p className={`text-sm font-extrabold ${r.done ? "text-muted line-through" : ""}`}>
                {owner?.(r.m) ? `${owner(r.m)} · ` : ""}{r.m.title}{r.m.dose ? ` ${r.m.dose}` : ""}
              </p>
              <p className={`text-xs font-semibold ${r.done ? "text-[#2E8F63]" : late ? "text-alert-ink" : isNext ? "text-[#9A5A1E]" : "text-muted"}`}>
                {r.done
                  ? `✓ Dada por ${who(r.done.done_by)} a las ${new Date(r.done.done_at).toTimeString().slice(0, 5)}`
                  : late ? "Pendiente de antes" : isNext ? "La próxima" : r.m.schedule || (r.slot ? "" : "Sin hora fija")}
              </p>
            </Link>
            {canMark && (
              <button disabled={busy === r.m.id + r.slot} onClick={() => toggle(r.m, r.slot, r.done)}
                className={`h-9 shrink-0 rounded-full px-3.5 text-[13px] font-extrabold ${r.done ? "bg-bg text-muted" : "bg-ink text-white"}`}>
                {r.done ? "Deshacer" : "Hecho"}
              </button>
            )}
          </div>
        );
      })}
      {canAdd && (
        <div className="mt-2 flex flex-wrap gap-2 border-t border-[#EEF0F3] pt-3">
          {add!.map((c) => (
            <Link key={c.id} href={`/ficha?id=${c.id}&nueva=medicacion`} className="flex h-10 items-center rounded-full bg-bg px-4 text-[13px] font-bold">
              + Medicación{add!.length > 1 ? ` de ${c.name}` : ""}
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
}

function addMin(hhmm: string, n: number) {
  const [h, m] = hhmm.split(":").map(Number);
  const t = Math.max(0, h * 60 + m + n);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
