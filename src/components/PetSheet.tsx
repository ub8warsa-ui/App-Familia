"use client";

import { useState, type FormEvent } from "react";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Pet } from "@/lib/types";
import { useFamily } from "./FamilyProvider";
import { Button, ErrorText, Field, Input, Select, Sheet } from "./ui";

/** Crear o editar la ficha de una mascota */
export function PetSheet({ item, onClose, onDeleted }: { item?: Pet; onClose: () => void; onDeleted?: () => void }) {
  const { family, reload, nameOf } = useFamily();
  const [v, setV] = useState({
    name: item?.name ?? "",
    kind: item?.kind ?? "",
    birthdate: item?.birthdate ?? "",
    chip: item?.chip ?? "",
    vet: item?.vet ?? "",
    vet_phone: item?.vet_phone ?? "",
    food: item?.food ?? "",
    notes: item?.notes ?? "",
    keeper: item?.keeper ?? "children",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const row = Object.fromEntries(Object.entries(v).map(([k, val]) => [k, typeof val === "string" && val.trim() === "" && k !== "keeper" ? null : val]));
    const { error } = item
      ? await supabase.from("pets").update(row).eq("id", item.id)
      : await supabase.from("pets").insert({ ...row, family_id: family.id });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    await reload();
    onClose();
  }

  async function remove() {
    if (!item || !confirm(`¿Borrar a ${item.name}? Se perderán su ficha y documentos.`)) return;
    await supabase.from("pets").delete().eq("id", item.id);
    await reload();
    onDeleted?.();
    onClose();
  }

  return (
    <Sheet title={item ? `Editar ficha de ${item.name}` : "Añadir mascota"} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nombre"><Input required value={v.name} onChange={set("name")} /></Field>
          <Field label="Animal"><Input value={v.kind} onChange={set("kind")} placeholder="Ej. Perra" /></Field>
        </div>
        <Field label="¿Con quién está?">
          <Select value={v.keeper} onChange={set("keeper")}>
            <option value="children">Va con los niños</option>
            <option value="mama">Siempre con {nameOf("mama")}</option>
            <option value="papa">Siempre con {nameOf("papa")}</option>
          </Select>
        </Field>
        {item && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Nacimiento"><Input type="date" value={v.birthdate} onChange={set("birthdate")} /></Field>
              <Field label="Nº de chip"><Input value={v.chip} onChange={set("chip")} /></Field>
            </div>
            <Field label="Veterinario/a o clínica"><Input value={v.vet} onChange={set("vet")} /></Field>
            <Field label="Teléfono del veterinario"><Input type="tel" value={v.vet_phone} onChange={set("vet_phone")} /></Field>
            <Field label="Comida"><Input value={v.food} onChange={set("food")} placeholder="Ej. pienso light, 2 tomas al día" /></Field>
            <Field label="Otras notas"><Input value={v.notes} onChange={set("notes")} placeholder="Paseos, manías, alergias…" /></Field>
          </>
        )}
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</Button>
        {item && <Button type="button" variant="danger" onClick={remove}>Borrar a {item.name}</Button>}
      </form>
    </Sheet>
  );
}
