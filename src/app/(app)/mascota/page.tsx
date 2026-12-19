"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { DocSheet, HealthSheet } from "@/components/HealthSheets";
import { PetSheet } from "@/components/PetSheet";
import { InfoGrid, RecordRow, SectionHead } from "@/components/ProfileParts";
import { Avatar, Card, Empty } from "@/components/ui";
import { ageFrom, fmt, fromIso, iso, today } from "@/lib/dates";
import { supabase } from "@/lib/supabase";
import type { DocumentRow, HealthRecord } from "@/lib/types";

export default function MascotaPage() {
  return (
    <Suspense fallback={<Empty>Cargando…</Empty>}>
      <Mascota />
    </Suspense>
  );
}

const shortDate = (s: string | null) => (s ? fmt(fromIso(s), { day: "numeric", month: "short", year: "numeric" }) : "");
type SheetKind = "edit" | "vacuna" | "desparasitacion" | "medicacion" | "doc" | null;

function Mascota() {
  const id = useSearchParams().get("id");
  const router = useRouter();
  const { family, pets, guardian, nameOf } = useFamily();
  const pet = pets.find((p) => p.id === id);
  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [sheet, setSheet] = useState<SheetKind>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const [r, d] = await Promise.all([
      supabase.from("health_records").select("*").eq("pet_id", id).order("date", { ascending: false, nullsFirst: false }),
      supabase.from("documents").select("*").eq("pet_id", id).order("created_at", { ascending: false }),
    ]);
    setRecords((r.data ?? []) as HealthRecord[]);
    setDocs((d.data ?? []) as DocumentRow[]);
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  if (!pet)
    return (
      <Card className="flex flex-col gap-3 text-center">
        <p className="font-bold">No se ha encontrado esta mascota.</p>
        <Link href="/familia" className="text-sm font-bold text-mama">Volver a Familia</Link>
      </Card>
    );

  const age = ageFrom(pet.birthdate);
  const todayKey = iso(today());
  const g = pet.keeper === "children" ? guardian(today()) : pet.keeper;
  const where = g ? `Ahora está con ${nameOf(g)}` : "Va con los niños";

  async function removeRecord(r: HealthRecord) {
    if (!confirm(`¿Borrar «${r.title}»?`)) return;
    await supabase.from("health_records").delete().eq("id", r.id);
    load();
  }
  async function openDoc(d: DocumentRow) {
    const { data } = await supabase.storage.from("documents").createSignedUrl(d.path, 120);
    if (data) window.open(data.signedUrl, "_blank");
  }
  async function removeDoc(d: DocumentRow) {
    if (!confirm(`¿Borrar «${d.title}»?`)) return;
    await supabase.storage.from("documents").remove([d.path]);
    await supabase.from("documents").delete().eq("id", d.id);
    load();
  }

  const sections: { kind: "vacuna" | "desparasitacion" | "medicacion"; title: string; empty: string }[] = [
    { kind: "vacuna", title: "Vacunas", empty: "Apunta sus vacunas para no perder la cartilla." },
    { kind: "desparasitacion", title: "Desparasitaciones", empty: "Pipetas, pastillas, collares…" },
    { kind: "medicacion", title: "Medicación", empty: "Sin medicación apuntada." },
  ];

  return (
    <>
      <div className="flex items-center justify-between">
        <Link href="/familia" className="py-2 text-[13px] font-bold text-mama">‹ Familia</Link>
        <button onClick={() => setSheet("edit")} className="py-2 text-[13px] font-bold text-mama">Editar ficha</button>
      </div>

      <header className="flex items-center gap-4">
        <Avatar name={pet.name} tone="pet" size={64} />
        <div>
          <h1 className="text-[26px] leading-tight font-extrabold tracking-tight">{pet.name}</h1>
          <p className="text-sm text-muted">{[pet.kind, age !== null && `${age} años`].filter(Boolean).join(" · ") || "Mascota"}</p>
        </div>
      </header>

      <p className="rounded-xl bg-pet-soft px-3 py-2.5 text-[13px] font-bold text-pet-ink">{where}</p>

      <Card className="flex flex-col gap-2.5">
        <h2 className="text-base font-extrabold">Datos</h2>
        <InfoGrid
          items={[
            ["Veterinario/a", pet.vet],
            ["Teléfono", pet.vet_phone && <a className="text-mama underline" href={`tel:${pet.vet_phone}`}>{pet.vet_phone}</a>],
            ["Nº de chip", pet.chip],
            ["Nacimiento", shortDate(pet.birthdate)],
            ["Comida", pet.food],
          ]}
          onEmpty={() => setSheet("edit")}
        />
        {pet.notes && <p className="border-t border-[#EEF0F3] pt-2 text-sm"><span className="text-xs font-bold text-muted">Notas · </span>{pet.notes}</p>}
      </Card>

      {sections.map((s) => {
        const rows = records.filter((r) => r.kind === s.kind);
        return (
          <Card key={s.kind} className="flex flex-col">
            <SectionHead title={s.title} onAdd={() => setSheet(s.kind)} />
            {rows.length === 0 ? (
              <Empty>{s.empty}</Empty>
            ) : (
              rows.map((r) => (
                <RecordRow key={r.id} onRemove={() => removeRecord(r)}>
                  <p className="text-sm font-bold">
                    {r.title}
                    {s.kind === "medicacion" && (!r.date || r.date <= todayKey) && (!r.end_date || r.end_date >= todayKey) && (
                      <span className="ml-2 rounded-md bg-pet-soft px-1.5 py-0.5 text-[11px] font-bold text-pet-ink">En curso</span>
                    )}
                  </p>
                  <p className="text-xs text-muted">{[r.dose, r.schedule, shortDate(r.date), r.end_date && `hasta ${shortDate(r.end_date)}`, r.notes].filter(Boolean).join(" · ")}</p>
                </RecordRow>
              ))
            )}
          </Card>
        );
      })}

      <Card className="flex flex-col">
        <SectionHead title="Documentos" onAdd={() => setSheet("doc")} addLabel="+ Subir" />
        {docs.length === 0 ? (
          <Empty>Cartilla, seguro, informes del veterinario…</Empty>
        ) : (
          docs.map((d) => (
            <RecordRow key={d.id} onRemove={() => removeDoc(d)}>
              <button onClick={() => openDoc(d)} className="text-left">
                <p className="text-sm font-bold text-mama underline">{d.title}</p>
                <p className="text-xs text-muted">{fmt(new Date(d.created_at), { day: "numeric", month: "short", year: "numeric" })}</p>
              </button>
            </RecordRow>
          ))
        )}
      </Card>

      {sheet === "edit" && <PetSheet item={pet} onClose={() => setSheet(null)} onDeleted={() => router.replace("/familia")} />}
      {(sheet === "vacuna" || sheet === "desparasitacion" || sheet === "medicacion") && (
        <HealthSheet kind={sheet} owner={{ petId: pet.id }} familyId={family.id} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); load(); }} />
      )}
      {sheet === "doc" && (
        <DocSheet owner={{ petId: pet.id }} familyId={family.id} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); load(); }} />
      )}
    </>
  );
}
