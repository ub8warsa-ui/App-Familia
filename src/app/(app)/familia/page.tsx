"use client";

import Link from "next/link";
import { useState } from "react";
import { ChildSheet } from "@/components/ChildSheet";
import { ContactsCard } from "@/components/ContactsCard";
import { FamilySwitcher } from "@/components/FamilySwitcher";
import { useFamily } from "@/components/FamilyProvider";
import { InviteCard } from "@/components/InviteCard";
import { PetSheet } from "@/components/PetSheet";
import { Avatar, Button, Card, Empty, ErrorText, Field, Input, PageHeader, Select, Sheet, memberRole } from "@/components/ui";
import { ageFrom } from "@/lib/dates";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Access, Member } from "@/lib/types";

const ACCESS_LEVELS: { value: Access; label: string; help: string }[] = [
  { value: "full", label: "Todo", help: "Calendario, fichas, gastos y mensajes. Para los padres o los hermanos que cuidan." },
  { value: "care", label: "Cuidador", help: "Calendario, tareas, fichas de salud y diario. Sin gastos ni mensajes." },
  { value: "calendar", label: "Solo calendario", help: "Ve el calendario, las recogidas y las tareas." },
  { value: "pets", label: "Solo mascotas", help: "Ve únicamente las fichas de las mascotas." },
];
const accessLabel = (a: Access) => ACCESS_LEVELS.find((x) => x.value === a)?.label ?? a;

export default function FamiliaPage() {
  const { family, members, children, pets, userId, access, isParent, care } = useFamily();
  const [sheet, setSheet] = useState<"child" | "pet" | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const canSeeProfiles = access === "full" || access === "care";

  return (
    <>
      <PageHeader
        title={family.name}
        action={
          <div className="flex gap-2">
            <Link href="/personas" className="flex h-10 shrink-0 items-center rounded-full bg-ink px-3.5 text-[13px] font-bold text-white">
              Tus personas
            </Link>
            <Link href="/ajustes" className="flex h-10 shrink-0 items-center rounded-full bg-white px-3.5 text-[13px] font-bold">
              Ajustes
            </Link>
          </div>
        }
      />

      <FamilySwitcher />

      {access !== "pets" && (
        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold">{care ? "A quién cuidáis" : "Hijos"}</h2>
            {canSeeProfiles && !family.key && <button onClick={() => setSheet("child")} className="py-2 text-[13px] font-bold text-mama">+ Añadir</button>}
            {isParent && family.key && <Link href="/personas" className="py-2 text-[13px] font-bold text-mama">+ Añadir</Link>}
          </div>
          {children.length === 0 && <Empty>{care ? "Añade a la persona que cuidáis." : "Todavía no hay ningún hijo añadido."}</Empty>}
          {children.map((c, i) => {
            const age = ageFrom(c.birthdate);
            const body = (
              <>
                <Avatar name={c.name} tone={i % 2 === 0 ? "mama" : "papa"} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-extrabold">{c.name}</p>
                  <p className="text-xs text-muted">{age !== null ? `${age} años` : "Sin fecha de nacimiento"}</p>
                  {c.allergies && <p className="mt-1 inline-block rounded-lg bg-alert-soft px-2 py-0.5 text-xs font-bold text-alert-ink">⚠ {c.allergies}</p>}
                </div>
              </>
            );
            return canSeeProfiles ? (
              <Link key={c.id} href={`/ficha?id=${c.id}`} className="flex items-center gap-3 border-t border-[#EEF0F3] pt-3">
                {body}
                <span className="text-muted" aria-hidden="true">›</span>
              </Link>
            ) : (
              <div key={c.id} className="flex items-center gap-3 border-t border-[#EEF0F3] pt-3">{body}</div>
            );
          })}
        </Card>
      )}

      {(!care || pets.length > 0) && <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold">Mascotas</h2>
          <button onClick={() => setSheet("pet")} className="py-2 text-[13px] font-bold text-mama">+ Añadir</button>
        </div>
        {pets.length === 0 && <Empty>Sin mascotas por ahora.</Empty>}
        {pets.map((p) => (
          <Link key={p.id} href={`/mascota?id=${p.id}`} className="flex items-center gap-3 border-t border-[#EEF0F3] pt-3">
            <Avatar name={p.name} tone="pet" size={44} />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-extrabold">{p.name}</p>
              <p className="text-xs text-muted">{p.kind || "Mascota"}</p>
            </div>
            <span className="text-muted" aria-hidden="true">›</span>
          </Link>
        ))}
      </Card>}

      <Card className="flex flex-col">
        <h2 className="text-base font-extrabold">Personas en la familia</h2>
        {isParent && <p className="mb-1 text-xs text-muted">Toca a alguien para decidir qué puede ver.</p>}
        {members.map((m) => {
          const editable = isParent && m.user_id !== userId;
          const body = (
            <>
              <Avatar name={m.display_name} tone={m.role === "mama" ? "mama" : m.role === "papa" ? "papa" : "purple"} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{m.display_name}{m.user_id === userId ? " (tú)" : ""}</p>
                <p className="text-xs text-muted">{memberRole(m).replace(/^./, (c) => c.toUpperCase())} · Ve: {accessLabel(m.access)}</p>
              </div>
            </>
          );
          return editable ? (
            <button key={m.user_id} onClick={() => setMember(m)} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2.5 text-left">
              {body}
              <span className="text-muted" aria-hidden="true">›</span>
            </button>
          ) : (
            <div key={m.user_id} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2.5">{body}</div>
          );
        })}
      </Card>

      <ContactsCard />

      {isParent && <InviteCard />}

      {sheet === "child" && <ChildSheet onClose={() => setSheet(null)} />}
      {sheet === "pet" && <PetSheet onClose={() => setSheet(null)} />}
      {member && <MemberSheet member={member} onClose={() => setMember(null)} />}
    </>
  );
}

function MemberSheet({ member, onClose }: { member: Member; onClose: () => void }) {
  const { family, reload, care } = useFamily();
  const [access, setAccess] = useState<Access>(member.access);
  const [label, setLabel] = useState(member.label ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isGuardian = member.role !== "otro";

  async function save() {
    setBusy(true);
    const { error } = await supabase
      .from("family_members")
      .update({ access, label: label.trim() || null })
      .eq("family_id", family.id)
      .eq("user_id", member.user_id);
    setBusy(false);
    if (error) return setError(errorMessage(error));
    await reload();
    onClose();
  }

  async function remove() {
    if (!confirm(`¿Quitar a ${member.display_name} de la familia? Dejará de ver todos los datos.`)) return;
    const { error } = await supabase.from("family_members").delete().eq("family_id", family.id).eq("user_id", member.user_id);
    if (error) return setError(errorMessage(error));
    await reload();
    onClose();
  }

  return (
    <Sheet title={member.display_name} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <Field label="¿Cómo le llamáis? (opcional)">
          <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={30} placeholder="Ej. Abuela, Tía, Mamá Marta, Niñera" />
        </Field>
        <Field label="¿Qué puede ver?">
          <Select value={access} onChange={(e) => setAccess(e.target.value as Access)}>
            {ACCESS_LEVELS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </Select>
        </Field>
        <p className="-mt-2 text-xs text-muted">{ACCESS_LEVELS.find((a) => a.value === access)?.help}</p>
        {isGuardian && access !== "full" && (
          <p className="rounded-xl bg-papa-soft px-3 py-2 text-xs font-semibold text-papa-ink">
            Ojo: es {memberRole(member)}. Con menos acceso no podrá aprobar gastos{care ? " ni entrará en los turnos" : " ni cambios"}.
          </p>
        )}
        <ErrorText>{error}</ErrorText>
        <Button onClick={save} disabled={busy}>{busy ? "Guardando…" : "Guardar"}</Button>
        {member.auto ? (
          <p className="text-xs text-muted">Está aquí por su relación ({memberRole(member)}). Para quitarle, cambia esa relación en «Tus personas».</p>
        ) : (
          <Button variant="danger" onClick={remove}>Quitar de la familia</Button>
        )}
      </div>
    </Sheet>
  );
}
