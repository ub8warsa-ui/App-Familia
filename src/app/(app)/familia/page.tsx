"use client";

import { useState, type FormEvent } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { InviteCard } from "@/components/InviteCard";
import { Avatar, Button, Card, Empty, ErrorText, Field, Input, PageHeader, Sheet, roleLabel } from "@/components/ui";
import { ageFrom } from "@/lib/dates";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Child, Pet } from "@/lib/types";

type Editing = { kind: "child"; item?: Child } | { kind: "pet"; item?: Pet } | null;

export default function FamiliaPage() {
  const { family, members, children, pets, userId } = useFamily();
  const [editing, setEditing] = useState<Editing>(null);

  return (
    <>
      <PageHeader title={family.name} />

      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold">Hijos</h2>
          <button onClick={() => setEditing({ kind: "child" })} className="py-2 text-[13px] font-bold text-mama">
            + Añadir
          </button>
        </div>
        {children.length === 0 && <Empty>Todavía no has añadido a ningún hijo.</Empty>}
        {children.map((c, i) => {
          const age = ageFrom(c.birthdate);
          return (
            <button
              key={c.id}
              onClick={() => setEditing({ kind: "child", item: c })}
              className="flex items-center gap-3 border-t border-[#EEF0F3] pt-3 text-left"
            >
              <Avatar name={c.name} tone={i % 2 === 0 ? "mama" : "papa"} size={44} />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-extrabold">{c.name}</p>
                <p className="text-xs text-muted">{age !== null ? `${age} años` : "Sin fecha de nacimiento"}</p>
                {c.allergies && (
                  <p className="mt-1 inline-block rounded-lg bg-alert-soft px-2 py-0.5 text-xs font-bold text-alert-ink">⚠ {c.allergies}</p>
                )}
              </div>
              <span className="text-muted" aria-hidden="true">›</span>
            </button>
          );
        })}
      </Card>

      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold">Mascotas</h2>
          <button onClick={() => setEditing({ kind: "pet" })} className="py-2 text-[13px] font-bold text-mama">
            + Añadir
          </button>
        </div>
        {pets.length === 0 && <Empty>Sin mascotas por ahora.</Empty>}
        {pets.map((p) => (
          <button
            key={p.id}
            onClick={() => setEditing({ kind: "pet", item: p })}
            className="flex items-center gap-3 border-t border-[#EEF0F3] pt-3 text-left"
          >
            <Avatar name={p.name} tone="pet" size={44} />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-extrabold">{p.name}</p>
              <p className="text-xs text-muted">{p.kind || "Mascota"}</p>
            </div>
            <span className="text-muted" aria-hidden="true">›</span>
          </button>
        ))}
      </Card>

      <Card className="flex flex-col">
        <h2 className="mb-1.5 text-base font-extrabold">Personas en la familia</h2>
        {members.map((m) => (
          <div key={m.user_id} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2.5">
            <Avatar name={m.display_name} tone={m.role === "mama" ? "mama" : m.role === "papa" ? "papa" : "purple"} />
            <div className="min-w-0">
              <p className="text-sm font-bold">
                {m.display_name}
                {m.user_id === userId ? " (tú)" : ""}
              </p>
              <p className="text-xs text-muted first-letter:uppercase">{roleLabel[m.role]}</p>
            </div>
          </div>
        ))}
      </Card>

      <InviteCard />

      {editing?.kind === "child" && <ChildSheet item={editing.item} onClose={() => setEditing(null)} />}
      {editing?.kind === "pet" && <PetSheet item={editing.item} onClose={() => setEditing(null)} />}
    </>
  );
}

function ChildSheet({ item, onClose }: { item?: Child; onClose: () => void }) {
  const { family, reload } = useFamily();
  const [name, setName] = useState(item?.name ?? "");
  const [birthdate, setBirthdate] = useState(item?.birthdate ?? "");
  const [allergies, setAllergies] = useState(item?.allergies ?? "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const row = { name, birthdate: birthdate || null, allergies: allergies || null, notes: notes || null };
    const { error } = item
      ? await supabase.from("children").update(row).eq("id", item.id)
      : await supabase.from("children").insert({ ...row, family_id: family.id });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    await reload();
    onClose();
  }

  async function remove() {
    if (!item || !confirm(`¿Borrar a ${item.name}? Se perderán sus datos.`)) return;
    await supabase.from("children").delete().eq("id", item.id);
    await reload();
    onClose();
  }

  return (
    <Sheet title={item ? `Ficha de ${item.name}` : "Añadir hijo/a"} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Nombre">
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Fecha de nacimiento">
          <Input type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} />
        </Field>
        <Field label="Alergias (opcional)">
          <Input value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder="Ej. penicilina, frutos secos" />
        </Field>
        <Field label="Notas: pediatra, colegio, medicación… (opcional)">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</Button>
        {item && <Button type="button" variant="danger" onClick={remove}>Borrar</Button>}
      </form>
    </Sheet>
  );
}

function PetSheet({ item, onClose }: { item?: Pet; onClose: () => void }) {
  const { family, reload } = useFamily();
  const [name, setName] = useState(item?.name ?? "");
  const [kind, setKind] = useState(item?.kind ?? "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const row = { name, kind: kind || null, notes: notes || null };
    const { error } = item
      ? await supabase.from("pets").update(row).eq("id", item.id)
      : await supabase.from("pets").insert({ ...row, family_id: family.id });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    await reload();
    onClose();
  }

  async function remove() {
    if (!item || !confirm(`¿Borrar a ${item.name}?`)) return;
    await supabase.from("pets").delete().eq("id", item.id);
    await reload();
    onClose();
  }

  return (
    <Sheet title={item ? item.name : "Añadir mascota"} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Nombre">
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="¿Qué animal es?">
          <Input value={kind} onChange={(e) => setKind(e.target.value)} placeholder="Ej. Perro, gata…" />
        </Field>
        <Field label="Notas: veterinario, comida, vacunas… (opcional)">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</Button>
        {item && <Button type="button" variant="danger" onClick={remove}>Borrar</Button>}
      </form>
    </Sheet>
  );
}
