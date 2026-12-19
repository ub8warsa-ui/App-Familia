"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ChildSheet } from "@/components/ChildSheet";
import { useFamily } from "@/components/FamilyProvider";
import { Avatar, Button, Card, Empty, ErrorText, Field, Input, Sheet } from "@/components/ui";
import { ageFrom, fmt, fromIso, iso, relativeDay, today } from "@/lib/dates";
import { categoryOf } from "@/lib/events";
import { errorMessage, supabase } from "@/lib/supabase";
import type { DocumentRow, FamilyEvent, HealthRecord } from "@/lib/types";

export default function FichaPage() {
  return (
    <Suspense fallback={<Empty>Cargando…</Empty>}>
      <Ficha />
    </Suspense>
  );
}

const shortDate = (s: string | null) => (s ? fmt(fromIso(s), { day: "numeric", month: "short", year: "numeric" }) : "");

function Ficha() {
  const id = useSearchParams().get("id");
  const router = useRouter();
  const { family, children } = useFamily();
  const child = children.find((c) => c.id === id);
  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [events, setEvents] = useState<FamilyEvent[]>([]);
  const [sheet, setSheet] = useState<"edit" | "vacuna" | "medicacion" | "doc" | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const [r, d, e] = await Promise.all([
      supabase.from("health_records").select("*").eq("child_id", id).order("date", { ascending: false, nullsFirst: false }),
      supabase.from("documents").select("*").eq("child_id", id).order("created_at", { ascending: false }),
      supabase.from("events").select("*").eq("child_id", id).gte("date", iso(today())).order("date").limit(5),
    ]);
    setRecords((r.data ?? []) as HealthRecord[]);
    setDocs((d.data ?? []) as DocumentRow[]);
    setEvents((e.data ?? []) as FamilyEvent[]);
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  if (!child)
    return (
      <Card className="flex flex-col gap-3 text-center">
        <p className="font-bold">No se ha encontrado esta ficha.</p>
        <Link href="/familia" className="text-sm font-bold text-mama">Volver a Familia</Link>
      </Card>
    );

  const age = ageFrom(child.birthdate);
  const vaccines = records.filter((r) => r.kind === "vacuna");
  const meds = records.filter((r) => r.kind === "medicacion");
  const todayKey = iso(today());
  const isActive = (m: HealthRecord) => (!m.date || m.date <= todayKey) && (!m.end_date || m.end_date >= todayKey);

  async function removeRecord(r: HealthRecord) {
    if (!confirm(`¿Borrar «${r.title}»?`)) return;
    await supabase.from("health_records").delete().eq("id", r.id);
    load();
  }

  async function openDoc(d: DocumentRow) {
    const { data, error } = await supabase.storage.from("documents").createSignedUrl(d.path, 120);
    if (error || !data) return alert("No se ha podido abrir el documento.");
    window.open(data.signedUrl, "_blank");
  }

  async function removeDoc(d: DocumentRow) {
    if (!confirm(`¿Borrar «${d.title}»?`)) return;
    await supabase.storage.from("documents").remove([d.path]);
    await supabase.from("documents").delete().eq("id", d.id);
    load();
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <Link href="/familia" className="py-2 text-[13px] font-bold text-mama">‹ Familia</Link>
        <button onClick={() => setSheet("edit")} className="py-2 text-[13px] font-bold text-mama">Editar ficha</button>
      </div>

      <header className="flex items-center gap-4">
        <Avatar name={child.name} tone="mama" size={64} />
        <div>
          <h1 className="text-[26px] leading-tight font-extrabold tracking-tight">{child.name}</h1>
          <p className="text-sm text-muted">
            {age !== null ? `${age} años · ${shortDate(child.birthdate)}` : "Añade su fecha de nacimiento"}
          </p>
        </div>
      </header>

      {child.allergies && (
        <p className="rounded-xl bg-alert-soft px-3 py-2.5 text-[13px] font-bold text-alert-ink">⚠ Alergias: {child.allergies}</p>
      )}

      <Card className="flex flex-col gap-2.5">
        <h2 className="text-base font-extrabold">Salud</h2>
        <InfoGrid
          items={[
            ["Pediatra", child.pediatrician],
            ["Teléfono", child.pediatrician_phone && <a className="text-mama underline" href={`tel:${child.pediatrician_phone}`}>{child.pediatrician_phone}</a>],
            ["Centro de salud", child.health_center],
            ["Grupo sanguíneo", child.blood_type],
            ["Tarjeta sanitaria", child.health_card],
          ]}
          onEmpty={() => setSheet("edit")}
        />
      </Card>

      <Card className="flex flex-col gap-2.5">
        <h2 className="text-base font-extrabold">Colegio</h2>
        <InfoGrid
          items={[
            ["Centro", child.school],
            ["Curso", child.school_course],
            ["Tutor/a", child.tutor],
            ["Teléfono", child.school_phone && <a className="text-mama underline" href={`tel:${child.school_phone}`}>{child.school_phone}</a>],
          ]}
          onEmpty={() => setSheet("edit")}
        />
        {child.notes && <p className="border-t border-[#EEF0F3] pt-2 text-sm"><span className="text-xs font-bold text-muted">Notas · </span>{child.notes}</p>}
      </Card>

      <Card className="flex flex-col">
        <SectionHead title="Medicación" onAdd={() => setSheet("medicacion")} />
        {meds.length === 0 ? (
          <Empty>Sin medicación apuntada.</Empty>
        ) : (
          meds.map((m) => (
            <RecordRow key={m.id} onRemove={() => removeRecord(m)}>
              <p className="text-sm font-bold">
                {m.title}
                {isActive(m) && <span className="ml-2 rounded-md bg-pet-soft px-1.5 py-0.5 text-[11px] font-bold text-pet-ink">En curso</span>}
              </p>
              <p className="text-xs text-muted">
                {[m.dose, m.schedule, m.date && `desde ${shortDate(m.date)}`, m.end_date && `hasta ${shortDate(m.end_date)}`].filter(Boolean).join(" · ")}
              </p>
            </RecordRow>
          ))
        )}
      </Card>

      <Card className="flex flex-col">
        <SectionHead title="Vacunas" onAdd={() => setSheet("vacuna")} />
        {vaccines.length === 0 ? (
          <Empty>Apunta las vacunas para tenerlas siempre a mano.</Empty>
        ) : (
          vaccines.map((v) => (
            <RecordRow key={v.id} onRemove={() => removeRecord(v)}>
              <p className="text-sm font-bold">{v.title}</p>
              <p className="text-xs text-muted">{[shortDate(v.date), v.notes].filter(Boolean).join(" · ")}</p>
            </RecordRow>
          ))
        )}
      </Card>

      <Card className="flex flex-col">
        <SectionHead title="Documentos" onAdd={() => setSheet("doc")} addLabel="+ Subir" />
        {docs.length === 0 ? (
          <Empty>DNI, tarjeta sanitaria, informes médicos, notas del cole… Sube fotos o PDF.</Empty>
        ) : (
          docs.map((d) => (
            <RecordRow key={d.id} onRemove={() => removeDoc(d)}>
              <button onClick={() => openDoc(d)} className="text-left">
                <p className="text-sm font-bold text-mama underline">{d.title}</p>
                <p className="text-xs text-muted">{fmt(new Date(d.created_at), { day: "numeric", month: "short", year: "numeric" })}{d.size ? ` · ${(d.size / 1024 / 1024).toFixed(1)} MB` : ""}</p>
              </button>
            </RecordRow>
          ))
        )}
      </Card>

      <Card className="flex flex-col gap-2">
        <h2 className="text-base font-extrabold">Próximas citas</h2>
        {events.length === 0 ? (
          <Empty>Nada apuntado para {child.name}.</Empty>
        ) : (
          events.map((e) => (
            <div key={e.id} className="flex items-center gap-3">
              <div className={`h-9 w-1 shrink-0 rounded ${categoryOf(e.category).dot}`} />
              <div>
                <p className="text-sm font-bold">{e.title}</p>
                <p className="text-xs text-muted">{relativeDay(fromIso(e.date))}{e.time ? ` ${e.time}` : ""} · {categoryOf(e.category).label}</p>
              </div>
            </div>
          ))
        )}
      </Card>

      {sheet === "edit" && <ChildSheet item={child} onClose={() => setSheet(null)} onDeleted={() => router.replace("/familia")} />}
      {(sheet === "vacuna" || sheet === "medicacion") && (
        <HealthSheet kind={sheet} childId={child.id} familyId={family.id} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); load(); }} />
      )}
      {sheet === "doc" && (
        <DocSheet childId={child.id} familyId={family.id} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); load(); }} />
      )}
    </>
  );
}

function SectionHead({ title, onAdd, addLabel = "+ Añadir" }: { title: string; onAdd: () => void; addLabel?: string }) {
  return (
    <div className="mb-1 flex items-center justify-between">
      <h2 className="text-base font-extrabold">{title}</h2>
      <button onClick={onAdd} className="py-2 text-[13px] font-bold text-mama">{addLabel}</button>
    </div>
  );
}

function RecordRow({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
  return (
    <div className="flex items-center gap-3 border-t border-[#EEF0F3] py-2">
      <div className="min-w-0 flex-1">{children}</div>
      <button onClick={onRemove} aria-label="Borrar" className="h-11 w-8 shrink-0 text-lg text-muted">×</button>
    </div>
  );
}

function InfoGrid({ items, onEmpty }: { items: [string, ReactNode][]; onEmpty: () => void }) {
  const filled = items.filter(([, v]) => v);
  if (filled.length === 0)
    return (
      <button onClick={onEmpty} className="self-start text-sm font-semibold text-mama">
        + Completar estos datos
      </button>
    );
  return (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-[13px]">
      {filled.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="font-bold break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function HealthSheet({ kind, childId, familyId, onClose, onSaved }: { kind: "vacuna" | "medicacion"; childId: string; familyId: string; onClose: () => void; onSaved: () => void }) {
  const isMed = kind === "medicacion";
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(isMed ? iso(today()) : "");
  const [endDate, setEndDate] = useState("");
  const [dose, setDose] = useState("");
  const [schedule, setSchedule] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("health_records").insert({
      family_id: familyId,
      child_id: childId,
      kind,
      title,
      date: date || null,
      end_date: endDate || null,
      dose: dose || null,
      schedule: schedule || null,
      notes: notes || null,
    });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    onSaved();
  }

  return (
    <Sheet title={isMed ? "Añadir medicación" : "Añadir vacuna"} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label={isMed ? "Medicamento" : "Vacuna"}>
          <Input required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={isMed ? "Ej. Apiretal" : "Ej. Triple vírica (2ª dosis)"} />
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
            <p className="-mt-2 text-xs text-muted">Copia la dosis de la receta o del prospecto. Mientras esté en curso, aparecerá en la pantalla Hoy.</p>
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

const MAX_MB = 10;

function DocSheet({ childId, familyId, onClose, onSaved }: { childId: string; familyId: string; onClose: () => void; onSaved: () => void }) {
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
    const path = `${familyId}/${childId}/${crypto.randomUUID()}-${safe}`;
    const up = await supabase.storage.from("documents").upload(path, file, { contentType: file.type || undefined });
    if (up.error) {
      setBusy(false);
      return setError(errorMessage(up.error));
    }
    const { error } = await supabase.from("documents").insert({
      family_id: familyId,
      child_id: childId,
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
