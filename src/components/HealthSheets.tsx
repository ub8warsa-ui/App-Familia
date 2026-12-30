"use client";

import { useState, type FormEvent } from "react";
import { iso, today } from "@/lib/dates";
import { errorMessage, supabase } from "@/lib/supabase";
import { Button, ErrorText, Field, Input, Sheet } from "./ui";

export type Owner = { childId?: string; petId?: string };

export function HealthSheet({ kind, owner, familyId, onClose, onSaved }: { kind: "vacuna" | "medicacion" | "desparasitacion"; owner: Owner; familyId: string; onClose: () => void; onSaved: () => void }) {
  const isMed = kind === "medicacion";
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(isMed ? iso(today()) : "");
  const [endDate, setEndDate] = useState("");
  const [dose, setDose] = useState("");
  const [schedule, setSchedule] = useState("");
  const [notes, setNotes] = useState("");
  const [times, setTimes] = useState<string[]>([]);
  const [newTime, setNewTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const allTimes = newTime && !times.includes(newTime) ? [...times, newTime].sort() : times;
    const { error } = await supabase.from("health_records").insert({
      family_id: familyId,
      child_id: owner.childId ?? null,
      pet_id: owner.petId ?? null,
      kind,
      title,
      date: date || null,
      end_date: endDate || null,
      dose: dose || null,
      schedule: schedule || null,
      notes: notes || null,
      ...(isMed && allTimes.length ? { times: allTimes } : {}),
    });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    onSaved();
  }

  return (
    <Sheet title={isMed ? "Añadir medicación" : kind === "desparasitacion" ? "Añadir desparasitación" : "Añadir vacuna"} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label={isMed ? "Medicamento" : kind === "desparasitacion" ? "Producto" : "Vacuna"}>
          <Input required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={isMed ? "Ej. Apiretal" : kind === "desparasitacion" ? "Ej. Pipeta, pastilla…" : owner.petId ? "Ej. Rabia" : "Ej. Triple vírica (2ª dosis)"} />
        </Field>
        {isMed ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Dosis">
                <Input value={dose} onChange={(e) => setDose(e.target.value)} placeholder="Ej. 5 ml" />
              </Field>
              <Field label="Cada cuánto">
                <Input value={schedule} onChange={(e) => setSchedule(e.target.value)} placeholder="Ej. cada 8 h" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Desde">
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="Hasta (vacío = sin fin)">
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </Field>
            </div>
            <TimesInput times={times} onChange={setTimes} pending={newTime} onPending={setNewTime} />
            <p className="-mt-2 text-xs text-muted">Copia la dosis de la receta o del prospecto. Mientras esté en curso, aparecerá en la pantalla Hoy y, si pones horas, quien le tenga ese día recibirá un aviso en cada toma.</p>
          </>
        ) : (
          <Field label="Fecha">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        )}
        <Field label="Notas (opcional)">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={isMed ? "Ej. con comida" : "Ej. lote, centro de salud…"} />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</Button>
      </form>
    </Sheet>
  );
}

/** Horas de las tomas: se tocan para quitarlas, y se añaden con el reloj */
function TimesInput({ times, onChange, pending, onPending }: { times: string[]; onChange: (t: string[]) => void; pending: string; onPending: (t: string) => void }) {
  function add() {
    if (!pending || times.includes(pending)) return;
    onChange([...times, pending].sort());
    onPending("");
  }
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-xs font-bold text-muted">Avisar a estas horas (opcional)</legend>
      {times.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {times.map((t) => (
            <button key={t} type="button" onClick={() => onChange(times.filter((y) => y !== t))} aria-label={`Quitar ${t}`} className="h-9 rounded-full bg-ink px-3 text-sm font-bold text-white">
              {t} ×
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Input type="time" value={pending} onChange={(e) => onPending(e.target.value)} aria-label="Hora de la toma" />
        <Button type="button" variant="secondary" onClick={add} disabled={!pending}>Añadir</Button>
      </div>
    </fieldset>
  );
}

/** Cambiar las horas de aviso de una medicación ya apuntada */
export function MedTimesSheet({ record, onClose, onSaved }: { record: { id: string; title: string; times: string[] | null }; onClose: () => void; onSaved: () => void }) {
  const [times, setTimes] = useState<string[]>(record.times ?? []);
  const [pending, setPending] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    const all = pending && !times.includes(pending) ? [...times, pending].sort() : times;
    const { error } = await supabase.from("health_records").update({ times: all.length ? all : null }).eq("id", record.id);
    setBusy(false);
    if (error) return setError(errorMessage(error));
    onSaved();
  }

  return (
    <Sheet title={`Avisos de ${record.title}`} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <TimesInput times={times} onChange={setTimes} pending={pending} onPending={setPending} />
        <p className="-mt-2 text-xs text-muted">A cada hora, recibe el aviso quien le tenga ese día (y la cuidadora, si la hay).</p>
        <ErrorText>{error}</ErrorText>
        <Button onClick={save} disabled={busy}>{busy ? "Guardando…" : "Guardar"}</Button>
      </div>
    </Sheet>
  );
}

const MAX_MB = 10;

export function DocSheet({ owner, familyId, onClose, onSaved }: { owner: Owner; familyId: string; onClose: () => void; onSaved: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!file) return setError("Elige un archivo.");
    if (file.size > MAX_MB * 1024 * 1024) return setError(`El archivo pesa más de ${MAX_MB} MB.`);
    setBusy(true);
    setError(null);
    const safe = file.name.normalize("NFD").replace(/[^\w.-]+/g, "_");
    const folder = owner.petId ? `pets/${owner.petId}` : owner.childId;
    const path = `${familyId}/${folder}/${crypto.randomUUID()}-${safe}`;
    const up = await supabase.storage.from("documents").upload(path, file, { contentType: file.type || undefined });
    if (up.error) {
      setBusy(false);
      return setError(errorMessage(up.error));
    }
    const { error } = await supabase.from("documents").insert({
      family_id: familyId,
      child_id: owner.childId ?? null,
      pet_id: owner.petId ?? null,
      title: title || file.name,
      path,
      mime: file.type || null,
      size: file.size,
    });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    onSaved();
  }

  return (
    <Sheet title="Subir documento" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Archivo (foto o PDF)">
          <input
            type="file"
            accept="image/*,application/pdf"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
              if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, ""));
            }}
            className="text-sm file:mr-3 file:h-10 file:rounded-xl file:border-0 file:bg-ink file:px-4 file:font-bold file:text-white"
          />
        </Field>
        <Field label="Nombre">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej. Tarjeta sanitaria" />
        </Field>
        <p className="text-xs text-muted">Solo lo verán las personas de tu familia en la app. Máximo {MAX_MB} MB.</p>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy || !file}>{busy ? "Subiendo…" : "Subir"}</Button>
      </form>
    </Sheet>
  );
}
