"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { ChildSheet } from "@/components/ChildSheet";
import { useFamily } from "@/components/FamilyProvider";
import { DocSheet, HealthSheet, MedTimesSheet } from "@/components/HealthSheets";
import { InfoGrid, RecordRow, SectionHead } from "@/components/ProfileParts";
import { MeasurementsCard } from "@/components/MeasurementsCard";
import { SchoolSheet } from "@/components/SchoolSheet";
import { PersonFace } from "@/components/PersonFace";
import { Card, Empty } from "@/components/ui";
import { addDays, ageFrom, fmt, fromIso, iso, relativeDay, today } from "@/lib/dates";
import { categoryOf } from "@/lib/events";
import { supabase } from "@/lib/supabase";
import { WEEKDAYS, fetchOccurrences } from "@/lib/occurrences";
import type { DocumentRow, HealthRecord, Occurrence } from "@/lib/types";

export default function FichaPage() {
  return (
    <Suspense fallback={<Empty>Cargando…</Empty>}>
      <Ficha />
    </Suspense>
  );
}

const shortDate = (s: string | null) => (s ? fmt(fromIso(s), { day: "numeric", month: "short", year: "numeric" }) : "");

function Ficha() {
  const params = useSearchParams();
  const id = params.get("id");
  const router = useRouter();
  const { family, children, care } = useFamily();
  const child = children.find((c) => c.id === id);
  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [events, setEvents] = useState<Occurrence[]>([]);
  const [timesFor, setTimesFor] = useState<HealthRecord | null>(null);
  // Desde «+ Medicación» se abre directamente el formulario
  const [sheet, setSheet] = useState<"edit" | "vacuna" | "medicacion" | "doc" | "school" | null>(params.get("nueva") === "medicacion" ? "medicacion" : null);

  const load = useCallback(async () => {
    if (!id) return;
    const [r, d, e] = await Promise.all([
      supabase.from("health_records").select("*").eq("child_id", id).order("date", { ascending: false, nullsFirst: false }),
      supabase.from("documents").select("*").eq("child_id", id).order("created_at", { ascending: false }),
      fetchOccurrences(children.find((c) => c.id === id)?.family_id ?? "", iso(today()), iso(addDays(today(), 60)), { childId: id }),
    ]);
    setRecords((r.data ?? []) as HealthRecord[]);
    setDocs((d.data ?? []) as DocumentRow[]);
    setEvents(e.filter((x) => x.child_id === id).slice(0, 6));
  }, [id, children]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  if (!child)
    return (
      <Card className="flex flex-col gap-3 text-center">
        <p className="font-bold">No se ha encontrado esta ficha.</p>
        <Link href="/circulo" className="text-sm font-bold text-mama">Volver</Link>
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
        <Link href="/hoy" className="py-2 text-[13px] font-bold text-mama">‹ {care ? "Su cuidado" : "Su día"}</Link>
        <div className="flex gap-4">
          <Link href={`/emergencia?id=${child.id}`} className="py-2 text-[13px] font-bold text-[#B3261E]">🆘 Emergencia</Link>
          <button onClick={() => setSheet("edit")} className="py-2 text-[13px] font-bold text-mama">Editar ficha</button>
        </div>
      </div>

      <header className="flex items-center gap-4">
        <PersonFace personId={child.person_id} name={child.name} className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-mama-soft text-2xl font-extrabold text-mama-ink" />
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
            [care ? "Médico de cabecera" : "Pediatra", child.pediatrician],
            ["Teléfono", child.pediatrician_phone && <a className="text-mama underline" href={`tel:${child.pediatrician_phone}`}>{child.pediatrician_phone}</a>],
            ["Centro de salud", child.health_center],
            ["Grupo sanguíneo", child.blood_type],
            ["Tarjeta sanitaria", child.health_card],
          ]}
          onEmpty={() => setSheet("edit")}
        />
      </Card>

      {care ? (
        <Card className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold">Notas</h2>
            <button onClick={() => setSheet("edit")} className="py-1 text-xs font-bold text-mama">{child.notes ? "Cambiar" : "+ Añadir"}</button>
          </div>
          {child.notes ? <p className="text-sm whitespace-pre-line">{child.notes}</p> : <p className="text-sm text-muted">Rutinas, comidas, movilidad, contactos…</p>}
        </Card>
      ) : (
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
        <div className="border-t border-[#EEF0F3] pt-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-muted">Horario de salida</p>
            <button onClick={() => setSheet("school")} className="py-1 text-xs font-bold text-mama">
              {child.school_schedule ? "Cambiar" : "+ Añadir"}
            </button>
          </div>
          {child.school_schedule && (
            <div className="mt-1 grid grid-cols-5 gap-1 text-center text-[11px]">
              {WEEKDAYS.slice(0, 5).map((w) => {
                const d = child.school_schedule?.[w.n];
                return (
                  <div key={w.n} className="rounded-lg bg-bg px-1 py-1.5">
                    <p className="font-bold text-muted">{w.short}</p>
                    <p className="font-extrabold">{d?.out ?? "—"}</p>
                    {d?.pickup && <p className="truncate text-muted">{d.pickup}</p>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Card>
      )}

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
                {[m.dose, m.schedule, m.times?.length && `🔔 ${m.times.join(", ")}`, m.date && `desde ${shortDate(m.date)}`, m.end_date && `hasta ${shortDate(m.end_date)}`].filter(Boolean).join(" · ")}
              </p>
              {isActive(m) && (
                <button onClick={() => setTimesFor(m)} className="py-1 text-xs font-bold text-mama">
                  {m.times?.length ? "Cambiar horas de aviso" : "🔔 Avisar a sus horas"}
                </button>
              )}
            </RecordRow>
          ))
        )}
      </Card>

      {care && <MeasurementsCard childId={child.id} />}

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
            <div key={e.id + e.on} className="flex items-center gap-3">
              <div className={`h-9 w-1 shrink-0 rounded ${categoryOf(e.category).dot}`} />
              <div>
                <p className="text-sm font-bold">{e.title}</p>
                <p className="text-xs text-muted">{relativeDay(fromIso(e.on))}{e.time ? ` ${e.time}` : ""} · {categoryOf(e.category).label}</p>
              </div>
            </div>
          ))
        )}
      </Card>

      {timesFor && <MedTimesSheet record={timesFor} onClose={() => setTimesFor(null)} onSaved={() => { setTimesFor(null); load(); }} />}
      {sheet === "school" && <SchoolSheet child={child} onClose={() => setSheet(null)} />}
      {sheet === "edit" && <ChildSheet item={child} onClose={() => setSheet(null)} onDeleted={() => router.replace("/")} />}
      {(sheet === "vacuna" || sheet === "medicacion") && (
        <HealthSheet kind={sheet} owner={{ childId: child.id }} familyId={family.id} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); load(); }} />
      )}
      {sheet === "doc" && (
        <DocSheet owner={{ childId: child.id }} familyId={family.id} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); load(); }} />
      )}
    </>
  );
}

