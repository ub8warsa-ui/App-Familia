"use client";

import { useState, type FormEvent } from "react";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Child } from "@/lib/types";
import { useFamily } from "./FamilyProvider";
import { Button, ErrorText, Field, Input, Select, Sheet } from "./ui";

const ALL_FIELDS: { key: keyof Child; label: string; placeholder?: string; type?: string; section: string }[] = [
  { key: "name", label: "Nombre", section: "Datos" },
  { key: "birthdate", label: "Fecha de nacimiento", type: "date", section: "Datos" },
  { key: "allergies", label: "Alergias", placeholder: "Ej. penicilina, frutos secos", section: "Salud" },
  { key: "blood_type", label: "Grupo sanguíneo", placeholder: "Ej. A+", section: "Salud" },
  { key: "health_card", label: "Nº tarjeta sanitaria", section: "Salud" },
  { key: "health_center", label: "Centro de salud", section: "Salud" },
  { key: "pediatrician", label: "Pediatra", placeholder: "Ej. Dra. Ruiz", section: "Salud" },
  { key: "pediatrician_phone", label: "Teléfono del pediatra / centro", type: "tel", section: "Salud" },
  { key: "school", label: "Colegio / escuela infantil", section: "Colegio" },
  { key: "school_course", label: "Curso", placeholder: "Ej. 3º de Primaria", section: "Colegio" },
  { key: "tutor", label: "Tutor/a", section: "Colegio" },
  { key: "school_phone", label: "Teléfono del colegio", type: "tel", section: "Colegio" },
  { key: "notes", label: "Otras notas", placeholder: "Talla de ropa, comidas, rutinas…", section: "Notas" },
];

/** Crear o editar la ficha de un hijo/a */
export function ChildSheet({ item, onClose, onDeleted }: { item?: Child; onClose: () => void; onDeleted?: () => void }) {
  const { family, reload, nameOf, care } = useFamily();
  // En el cuidado de un mayor no hay colegio y el médico es el de cabecera
  const FIELDS = care
    ? ALL_FIELDS.filter((f) => f.section !== "Colegio").map((f) =>
        f.key === "pediatrician"
          ? { ...f, label: "Médico de cabecera", placeholder: "Ej. Dr. Gómez" }
          : f.key === "pediatrician_phone"
            ? { ...f, label: "Teléfono del médico / centro" }
            : f.key === "notes"
              ? { ...f, placeholder: "Rutinas, comidas, movilidad, teléfono de la cuidadora…" }
              : f,
      )
    : ALL_FIELDS;
  const [side, setSide] = useState<Child["parent_side"]>(item?.parent_side ?? "both");
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(FIELDS.map((f) => [f.key, (item?.[f.key] as string | null) ?? ""])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const row: Record<string, string | null> = { ...Object.fromEntries(FIELDS.map((f) => [f.key, values[f.key].trim() || null])), parent_side: care ? "both" : side };
    // Si es una persona del modelo nuevo, su nombre y fecha se guardan en la persona (salen igual en todos sus círculos)
    if (item?.person_id && (row.name !== item.name || row.birthdate !== item.birthdate)) {
      const { error } = await supabase.rpc("update_person", { p_person: item.person_id, p_name: row.name, p_birthdate: row.birthdate });
      if (error) {
        setBusy(false);
        return setError(errorMessage(error));
      }
    }
    const { error } = item
      ? await supabase.from("children").update(row).eq("id", item.id)
      : await supabase.from("children").insert({ ...row, family_id: family.id });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    await reload();
    onClose();
  }

  async function remove() {
    if (!item || !confirm(`¿Borrar a ${item.name}? Se perderán su ficha, vacunas, medicación y documentos.`)) return;
    if (item.person_id) await supabase.rpc("delete_person", { p_person: item.person_id });
    else await supabase.from("children").delete().eq("id", item.id);
    await reload();
    onDeleted?.();
    onClose();
  }

  const sections = [...new Set(FIELDS.map((f) => f.section))];
  // Al crear, solo lo básico; el resto se completa luego desde la ficha
  const visible = item ? FIELDS : FIELDS.filter((f) => ["name", "birthdate", "allergies"].includes(f.key));

  return (
    <Sheet title={item ? `Editar ficha de ${item.name}` : care ? "Añadir persona" : "Añadir hijo/a"} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        {sections.map((s) => {
          const fields = visible.filter((f) => f.section === s);
          if (fields.length === 0) return null;
          return (
            <fieldset key={s} className="flex flex-col gap-3">
              {item && <legend className="mb-1 text-sm font-extrabold">{s}</legend>}
              {fields.map((f) => (
                <Field key={f.key} label={f.label}>
                  <Input
                    type={f.type ?? "text"}
                    required={f.key === "name"}
                    value={values[f.key]}
                    placeholder={f.placeholder}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                </Field>
              ))}
            </fieldset>
          );
        })}
        {!care && (family.custody_type !== "none" || item) ? (
          <Field label="¿De quién es hijo/a?">
            <Select value={side} onChange={(e) => setSide(e.target.value as Child["parent_side"])}>
              <option value="both">De los dos</option>
              <option value="mama">Solo de {nameOf("mama")}</option>
              <option value="papa">Solo de {nameOf("papa")}</option>
            </Select>
          </Field>
        ) : null}
        {!item && (
          <p className="text-xs text-muted">
            {care ? "Médico, medicación o documentos los puedes añadir después desde su ficha." : "Pediatra, colegio, vacunas o documentos los puedes añadir después desde su ficha."}
          </p>
        )}
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</Button>
        {item && <Button type="button" variant="danger" onClick={remove}>Borrar a {item.name}</Button>}
      </form>
    </Sheet>
  );
}
