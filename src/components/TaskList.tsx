"use client";

import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { fromIso, iso, relativeDay, today } from "@/lib/dates";
import type { Task } from "@/lib/types";
import { useFamily } from "./FamilyProvider";

/** Lista con casillas: tareas pendientes o cosas para llevar de una casa a otra */
export function TaskList({ kind, tasks, onChange, placeholder, withDate }: { kind: Task["kind"]; tasks: Task[]; onChange: () => void; placeholder: string; withDate?: boolean }) {
  const { family } = useFamily();
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const done = tasks.filter((t) => t.done);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    await supabase.from("tasks").insert({ family_id: family.id, kind, title: text.trim(), due_date: withDate && due ? due : null });
    setText("");
    setDue("");
    setBusy(false);
    onChange();
  }

  async function toggle(t: Task) {
    await supabase.from("tasks").update({ done: !t.done }).eq("id", t.id);
    onChange();
  }

  async function clearDone() {
    await supabase.from("tasks").delete().in("id", done.map((t) => t.id));
    onChange();
  }

  return (
    <div className="flex flex-col">
      {tasks.map((t) => (
        <label key={t.id} className="flex min-h-11 items-center gap-3 border-t border-[#EEF0F3] py-1.5 text-sm">
          <input type="checkbox" checked={t.done} onChange={() => toggle(t)} className="h-5 w-5 shrink-0 accent-ink" />
          <span className={`flex-1 ${t.done ? "text-muted line-through" : ""}`}>{t.title}</span>
          {t.due_date && <span className={`shrink-0 text-xs font-bold ${!t.done && t.due_date <= iso(today()) ? "text-alert-ink" : "text-muted"}`}>para {relativeDay(fromIso(t.due_date)).toLowerCase()}</span>}
        </label>
      ))}
      <form onSubmit={add} className="mt-1 flex gap-2 border-t border-[#EEF0F3] pt-2.5">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-10 min-w-0 flex-1 rounded-xl bg-bg px-3 text-[16px] outline-none focus:ring-2 focus:ring-mama-soft"
        />
        {withDate && (
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Para cuándo"
            className="h-10 w-[118px] shrink-0 rounded-xl bg-bg px-2 text-[14px] outline-none" />
        )}
        <button disabled={busy || !text.trim()} className="h-10 rounded-xl bg-ink px-4 text-sm font-bold text-white disabled:opacity-40">
          Añadir
        </button>
      </form>
      {done.length > 0 && (
        <button onClick={clearDone} className="mt-2 self-start py-1 text-xs font-bold text-muted">
          Quitar las marcadas ({done.length})
        </button>
      )}
    </div>
  );
}
