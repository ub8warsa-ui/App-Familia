"use client";

import { useState } from "react";
import { setActiveFamily } from "@/lib/activeFamily";
import { errorMessage, supabase } from "@/lib/supabase";
import { useFamily } from "./FamilyProvider";
import { FamilyList } from "./FamilySwitcher";
import { Button, Card, ErrorText } from "./ui";

/** En Ajustes: ver tus familias, añadir otra o salir de la actual */
export function MyFamiliesCard() {
  const { family, families, members, userId, isParent } = useFamily();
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
    window.location.href = next ? "/" : "/bienvenida";
  }

  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="text-base font-extrabold">Tus familias</h2>
        <p className="text-xs text-muted">
          {families.length > 1
            ? `Estás en ${families.length} familias. Ahora ves «${family.name}».`
            : "Si tienes hijos de otra relación o cuidas de tus padres, puedes llevar cada grupo por separado y cambiar entre ellos."}
        </p>
      </div>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {families.length > 1 ? "Cambiar o añadir familia" : "Añadir otra familia"}
      </Button>
      <button onClick={leave} className="self-start py-1 text-xs font-bold text-alert-ink">Salir de «{family.name}»</button>
      <ErrorText>{error}</ErrorText>
      {open && <FamilyList onClose={() => setOpen(false)} />}
    </Card>
  );
}
