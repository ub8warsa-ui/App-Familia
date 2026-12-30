"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useFamily } from "./FamilyProvider";
import { Button, Card, Empty, ErrorText, Input } from "./ui";
import { fmt } from "@/lib/dates";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Measurement } from "@/lib/types";

const KINDS: { value: Measurement["kind"]; label: string; unit: string; placeholder: string }[] = [
  { value: "tension", label: "Tensión", unit: "", placeholder: "13/8" },
  { value: "glucosa", label: "Azúcar", unit: "mg/dl", placeholder: "110" },
  { value: "peso", label: "Peso", unit: "kg", placeholder: "72,5" },
  { value: "temperatura", label: "Temperatura", unit: "°C", placeholder: "36,8" },
  { value: "saturacion", label: "Oxígeno", unit: "%", placeholder: "96" },
];

/** Mediciones rápidas (tensión, azúcar…) con su historial, para enseñárselas al médico */
export function MeasurementsCard({ childId }: { childId: string }) {
  const { family, members, userId } = useFamily();
  const [list, setList] = useState<Measurement[] | null>(null);
  const [kind, setKind] = useState<Measurement["kind"]>("tension");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const k = KINDS.find((x) => x.value === kind)!;

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("measurements")
      .select("*")
      .eq("child_id", childId)
      .order("measured_at", { ascending: false })
      .limit(60);
    setList(error ? [] : ((data ?? []) as Measurement[]));
  }, [childId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("measurements").insert({ family_id: family.id, child_id: childId, kind, value: value.trim() });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    setValue("");
    setError(null);
    load();
  }

  async function remove(m: Measurement) {
    if (!confirm("¿Borrar esta medición?")) return;
    await supabase.from("measurements").delete().eq("id", m.id);
    load();
  }

  const shown = (list ?? []).filter((m) => m.kind === kind);
  const who = (uid: string) => (uid === userId ? "tú" : members.find((m) => m.user_id === uid)?.display_name ?? "");

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-base font-extrabold">Mediciones</h2>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1" role="tablist" aria-label="Tipo de medición">
        {KINDS.map((x) => (
          <button
            key={x.value}
            role="tab"
            aria-selected={kind === x.value}
            onClick={() => setKind(x.value)}
            className={`h-9 shrink-0 rounded-full px-3.5 text-[13px] font-bold ${kind === x.value ? "bg-ink text-white" : "bg-bg"}`}
          >
            {x.label}
          </button>
        ))}
      </div>
      <form onSubmit={save} className="flex gap-2">
        <Input
          inputMode={kind === "tension" ? "text" : "decimal"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={`${k.placeholder}${k.unit ? ` ${k.unit}` : ""}`}
          aria-label={`${k.label} de ahora`}
          maxLength={20}
        />
        <Button type="submit" disabled={busy || !value.trim()}>Apuntar</Button>
      </form>
      <ErrorText>{error}</ErrorText>
      {list && shown.length === 0 && <Empty>Sin mediciones de {k.label.toLowerCase()} todavía.</Empty>}
      {(showAll ? shown : shown.slice(0, 5)).map((m) => (
        <div key={m.id} className="flex items-center gap-3 border-t border-[#EEF0F3] py-1.5">
          <p className="w-20 text-[15px] font-extrabold">
            {m.value}
            {k.unit && <span className="text-xs font-semibold text-muted"> {k.unit}</span>}
          </p>
          <p className="flex-1 text-xs text-muted">
            {fmt(new Date(m.measured_at), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            {who(m.author) ? ` · ${who(m.author)}` : ""}
          </p>
          {m.author === userId && (
            <button onClick={() => remove(m)} aria-label="Borrar medición" className="h-9 w-8 text-lg text-muted">×</button>
          )}
        </div>
      ))}
      {shown.length > 5 && (
        <button onClick={() => setShowAll(!showAll)} className="self-start py-1 text-xs font-bold text-mama">
          {showAll ? "Ver menos" : `Ver las ${shown.length}`}
        </button>
      )}
    </Card>
  );
}
