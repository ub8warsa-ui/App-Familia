"use client";

import Link from "next/link";
import { useState } from "react";
import { CustodyEditor, type CustodyDraft } from "@/components/CustodyEditor";
import { useFamily } from "@/components/FamilyProvider";
import { AccountCard } from "@/components/AccountCard";
import { NotificationsCard } from "@/components/NotificationsCard";
import { TurnsEditor, type TurnsDraft } from "@/components/TurnsEditor";
import { Button, Card, ErrorText, Field, Input, PageHeader } from "@/components/ui";
import { defaultAnchor, presetFor } from "@/lib/custody";
import { iso, mondayOf, today } from "@/lib/dates";
import { rotation } from "@/lib/turns";
import { errorMessage, supabase } from "@/lib/supabase";

export default function AjustesPage() {
  const { family, me, userId, reload, isParent, care , carers } = useFamily();
  const people = rotation(family, carers);
  const [turns, setTurns] = useState<TurnsDraft>({ days: family.care_turn_days, order: people.map((p) => p.user_id) });
  const [familyName, setFamilyName] = useState(family.name);
  const [myName, setMyName] = useState(me.display_name);
  const [myLabel, setMyLabel] = useState(me.label ?? "");
  const [draft, setDraft] = useState<CustodyDraft>({
    custody_type: family.custody_type,
    custody_cycle: family.custody_cycle || presetFor(family.custody_type).cycle,
    custody_anchor: family.custody_anchor || defaultAnchor(today()),
    custody_first: family.custody_first || "mama",
    handover_time: family.handover_time || "18:00",
    region: family.region || "",
  });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    const none = draft.custody_type === "none";
    // Si cambian los turnos, el primero de la lista empieza ahora (este lunes, o hoy si son por días)
    const turnsChanged = turns.days !== family.care_turn_days || turns.order.join() !== people.map((p) => p.user_id).join();
    const careUpdate = {
      name: familyName,
      care_turn_days: turns.days,
      care_rotation: turns.order,
      ...(turnsChanged ? { care_anchor: iso(turns.days && turns.days % 7 === 0 ? mondayOf(today()) : today()) } : {}),
    };
    // Tu nombre es el mismo en todos tus círculos
    if (myName.trim() && myName !== me.display_name) await supabase.rpc("ensure_me", { p_name: myName });
    const [a, b] = await Promise.all([
      isParent && care
        ? supabase.from("families").update(careUpdate).eq("id", family.id)
        : isParent ? supabase
        .from("families")
        .update({
          name: familyName,
          custody_type: draft.custody_type,
          custody_cycle: none ? null : draft.custody_cycle,
          custody_anchor: none ? null : draft.custody_anchor,
          custody_first: none ? null : draft.custody_first,
          handover_time: draft.handover_time,
          region: draft.region || null,
        })
        .eq("id", family.id) : Promise.resolve({ error: null }),
      supabase
        .from("family_members")
        .update({ display_name: myName, label: myLabel.trim() || null })
        .eq("family_id", family.id)
        .eq("user_id", userId),
    ]);
    setBusy(false);
    if (a.error || b.error) return setError(errorMessage(a.error || b.error));
    await reload();
    setSaved(true);
  }

  return (
    <>
      <PageHeader
        title="Ajustes"
        action={
          <Link href="/hoy" className="py-2 text-[13px] font-bold text-mama">
            Volver
          </Link>
        }
      />

      {/* ---------- Este círculo ---------- */}
      <h2 className="-mb-1 px-1 text-xs font-extrabold tracking-wider text-muted uppercase">Este círculo · {family.name}</h2>
      <Card className="flex flex-col gap-4">
        {isParent && (
          <Field label={care ? "Nombre del grupo" : "Nombre del círculo"}>
            <Input value={familyName} onChange={(e) => setFamilyName(e.target.value)} />
          </Field>
        )}
        <Field label="¿Cómo te llaman aquí? (opcional)">
          <Input value={myLabel} onChange={(e) => setMyLabel(e.target.value)} maxLength={30} placeholder="Ej. Mamá, Abuelo, Tutora" />
        </Field>
      </Card>

      {isParent && care && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-base font-extrabold">Turnos</h2>
          <TurnsEditor value={turns} onChange={setTurns} people={people} />
        </Card>
      )}

      {isParent && !care && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-base font-extrabold">Custodia y festivos</h2>
          <CustodyEditor value={draft} onChange={setDraft} />
          <p className="text-xs text-muted">
            Para vacaciones o cambios de días concretos, usa «Pedir cambio» en el calendario: no hace falta cambiar el modelo.
          </p>
        </Card>
      )}

      <Link href="/informe" className="flex items-center gap-3 rounded-[20px] bg-white p-4">
        <span className="text-2xl" aria-hidden="true">📄</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-extrabold">Informe en PDF</span>
          <span className="block text-xs text-muted">Calendario, cambios y gastos entre dos fechas, para un mediador o abogado</span>
        </span>
        <span className="text-muted" aria-hidden="true">›</span>
      </Link>

      <ErrorText>{error}</ErrorText>
      {saved && <p className="text-center text-sm font-bold text-pet-ink">✓ Cambios guardados</p>}
      <Button onClick={save} disabled={busy}>
        {busy ? "Guardando…" : "Guardar cambios"}
      </Button>

      {/* ---------- Mi cuenta ---------- */}
      <h2 className="-mb-1 mt-3 px-1 text-xs font-extrabold tracking-wider text-muted uppercase">Mi cuenta</h2>
      <Card className="flex flex-col gap-3">
        <Field label="Tu nombre (en todos tus círculos)">
          <Input value={myName} onChange={(e) => setMyName(e.target.value)} />
        </Field>
        {myName.trim() && myName !== me.display_name && (
          <Button onClick={save} disabled={busy}>Guardar nombre</Button>
        )}
      </Card>

      <NotificationsCard />

      <AccountCard />

      <Button variant="secondary" onClick={() => supabase.auth.signOut()}>
        Cerrar sesión
      </Button>
      <p className="text-center text-xs text-muted">
        <Link href="/privacidad" className="underline">Privacidad</Link> · <Link href="/condiciones" className="underline">Condiciones</Link> · Versión {process.env.NEXT_PUBLIC_APP_VERSION}
      </p>
    </>
  );
}
