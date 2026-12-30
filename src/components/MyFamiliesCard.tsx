"use client";

import Link from "next/link";
import { useState } from "react";
import { setActiveFamily } from "@/lib/activeFamily";
import { errorMessage, supabase } from "@/lib/supabase";
import { useFamily } from "./FamilyProvider";
import { FamilyList } from "./FamilySwitcher";
import { Button, Card, ErrorText } from "./ui";

/** En Ajustes: ver tus familias, añadir otra o salir de la actual */
export function MyFamiliesCard() {
  const { family, families, members, userId, isParent, me } = useFamily();
  const automatic = Boolean(family.key) && me.auto;
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const otherParents = members.filter((m) => m.user_id !== userId && m.role !== "otro" && m.access === "full");

  async function leave() {
    const warn =
      isParent && otherParents.length === 0
        ? `Eres el único padre o madre con acceso completo a «${family.name}». Si sales, nadie podrá gestionarla. ¿Seguro?`
        : `¿Salir de «${family.name}»? Dejarás de ver sus datos. Podrás volver si te invitan de nuevo.`;
    if (!confirm(warn)) return;
    const { error } = await supabase.from("family_members").delete().eq("family_id", family.id).eq("user_id", userId);
    if (error) return setError(errorMessage(error));
    const next = families.find((f) => f.id !== family.id);
    if (next) setActiveFamily(next.id);
    // Recarga completa a propósito: así toda la app cambia de familia limpia
    window.location.href = next ? "/" : "/personas";
  }

  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="text-base font-extrabold">Tus círculos</h2>
        <p className="text-xs text-muted">
          {families.length > 1
            ? `Estás en ${families.length} círculos. Ahora ves «${family.name}».`
            : "Cada hijo (con su otro progenitor) o cada mayor que cuidáis tiene su propio círculo. Se crean solos al añadir a tus personas."}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => setOpen(true)} disabled={families.length < 2}>Cambiar</Button>
        <Link href="/personas" className="flex h-11 items-center justify-center rounded-xl border border-[#D5D8DE] bg-white text-sm font-bold">Tus personas</Link>
      </div>
      {automatic ? (
        <p className="text-xs text-muted">Estás en «{family.name}» por tu relación con sus personas. Para salir, cambia esa relación en «Tus personas».</p>
      ) : (
        <button onClick={leave} className="self-start py-1 text-xs font-bold text-alert-ink">Salir de «{family.name}»</button>
      )}
      <ErrorText>{error}</ErrorText>
      {open && <FamilyList onClose={() => setOpen(false)} />}
    </Card>
  );
}
