"use client";

import Link from "next/link";
import { useState } from "react";
import { CustodyEditor, type CustodyDraft } from "@/components/CustodyEditor";
import { useFamily } from "@/components/FamilyProvider";
import { MyFamiliesCard } from "@/components/MyFamiliesCard";
import { NotificationsCard } from "@/components/NotificationsCard";
import { Button, Card, ErrorText, Field, Input, PageHeader } from "@/components/ui";
import { defaultAnchor, presetFor } from "@/lib/custody";
import { today } from "@/lib/dates";
import { errorMessage, supabase } from "@/lib/supabase";

export default function AjustesPage() {
  const { family, me, userId, reload, isParent } = useFamily();
  const [familyName, setFamilyName] = useState(family.name);
  const [myName, setMyName] = useState(me.display_name);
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
    const [a, b] = await Promise.all([
      isParent ? supabase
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
      supabase.from("family_members").update({ display_name: myName }).eq("family_id", family.id).eq("user_id", userId),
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
          <Link href="/familia" className="py-2 text-[13px] font-bold text-mama">
            Volver
          </Link>
        }
      />

      <Card className="flex flex-col gap-4">
        {isParent && (
          <Field label="Nombre de la familia">
            <Input value={familyName} onChange={(e) => setFamilyName(e.target.value)} />
          </Field>
        )}
        <Field label="Tu nombre">
          <Input value={myName} onChange={(e) => setMyName(e.target.value)} />
        </Field>
      </Card>

      <MyFamiliesCard />

      <NotificationsCard />

      {isParent && (
      <Card className="flex flex-col gap-3">
        <h2 className="text-base font-extrabold">Custodia y festivos</h2>
        <CustodyEditor value={draft} onChange={setDraft} />
        <p className="text-xs text-muted">
          Para vacaciones o cambios de días concretos, usa «Pedir cambio» en el calendario: no hace falta cambiar el modelo.
        </p>
      </Card>
      )}

      <ErrorText>{error}</ErrorText>
      {saved && <p className="text-center text-sm font-bold text-pet-ink">✓ Cambios guardados</p>}
      <Button onClick={save} disabled={busy}>
        {busy ? "Guardando…" : "Guardar cambios"}
      </Button>

      <Button variant="secondary" onClick={() => supabase.auth.signOut()}>
        Cerrar sesión
      </Button>
      <p className="text-center text-xs text-muted">Versión {process.env.NEXT_PUBLIC_APP_VERSION}</p>
    </>
  );
}
