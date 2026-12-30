"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useFamily } from "./FamilyProvider";
import { Button, Card, Empty, ErrorText, Field, Input, Select, Sheet } from "./ui";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Contact } from "@/lib/types";

const KINDS: { value: Contact["kind"]; label: string; icon: string }[] = [
  { value: "urgencias", label: "Urgencias", icon: "🚑" },
  { value: "medico", label: "Médico", icon: "🩺" },
  { value: "farmacia", label: "Farmacia", icon: "💊" },
  { value: "cuidadora", label: "Cuidador/a o niñera", icon: "🤝" },
  { value: "colegio", label: "Colegio", icon: "🏫" },
  { value: "familia", label: "Familia o vecino", icon: "🏠" },
  { value: "otro", label: "Otro", icon: "📞" },
];
const kindOf = (k: Contact["kind"]) => KINDS.find((x) => x.value === k) ?? KINDS.at(-1)!;

/** Teléfonos importantes de la familia: se tocan para llamar */
export function ContactsCard({ compact = false }: { compact?: boolean }) {
  const { family, access, care } = useFamily();
  const [list, setList] = useState<Contact[] | null>(null);
  const [open, setOpen] = useState(false);
  const canEdit = access === "full" || access === "care";

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("contacts").select("*").eq("family_id", family.id).order("created_at");
    // Sin el 009 ejecutado no hay tabla: no se muestra la tarjeta
    setList(error ? [] : ((data ?? []) as Contact[]));
  }, [family.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function remove(c: Contact) {
    if (!confirm(`¿Borrar a ${c.name}?`)) return;
    await supabase.from("contacts").delete().eq("id", c.id);
    load();
  }

  if (list === null || access === "pets") return null;
  // En Hoy solo aparece si ya hay teléfonos guardados
  if (compact && list.length === 0) return null;
  const sorted = [...list].sort((a, b) => KINDS.findIndex((k) => k.value === a.kind) - KINDS.findIndex((k) => k.value === b.kind));

  return (
    <Card className="flex flex-col gap-1">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-base font-extrabold">Teléfonos importantes</h2>
        {canEdit && !compact && (
          <button onClick={() => setOpen(true)} className="py-2 text-[13px] font-bold text-mama">+ Añadir</button>
        )}
      </div>
      {sorted.length === 0 && (
        <Empty>{care ? "Médico de cabecera, cuidadora, farmacia, vecino con llave…" : "Pediatra, colegio, niñera, urgencias…"}</Empty>
      )}
      {(compact ? sorted.slice(0, 3) : sorted).map((c) => (
        <div key={c.id} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2">
          <span className="w-6 text-center text-lg" aria-hidden="true">{kindOf(c.kind).icon}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{c.name}</p>
            <p className="truncate text-xs text-muted">{[kindOf(c.kind).label, c.notes].filter(Boolean).join(" · ")}</p>
          </div>
          {c.phone && (
            <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="flex h-10 items-center rounded-full bg-pet-soft px-3.5 text-[13px] font-bold text-pet-ink">
              Llamar
            </a>
          )}
          {canEdit && !compact && (
            <button onClick={() => remove(c)} aria-label={`Borrar ${c.name}`} className="h-11 w-8 text-lg text-muted">×</button>
          )}
        </div>
      ))}
      {open && <ContactSheet onClose={() => setOpen(false)} onSaved={() => { setOpen(false); load(); }} />}
    </Card>
  );
}

function ContactSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { family, care } = useFamily();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Contact["kind"]>("medico");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("contacts").insert({ family_id: family.id, name, kind, phone: phone || null, notes: notes || null });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    onSaved();
  }

  return (
    <Sheet title="Nuevo teléfono" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Nombre">
          <Input required autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={care ? "Ej. Dr. Gómez" : "Ej. Dra. Ruiz (pediatra)"} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tipo">
            <Select value={kind} onChange={(e) => setKind(e.target.value as Contact["kind"])}>
              {KINDS.filter((k) => !care || k.value !== "colegio").map((k) => (
                <option key={k.value} value={k.value}>{k.label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Teléfono">
            <Input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="600 000 000" />
          </Field>
        </div>
        <Field label="Nota (opcional)">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={care ? "Ej. tiene llave de casa" : "Ej. solo por las tardes"} />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</Button>
      </form>
    </Sheet>
  );
}
