"use client";

import { useState } from "react";
import { appConfig } from "@/config/app";
import { useFamily } from "./FamilyProvider";
import { Button, Card } from "./ui";

/** Tarjeta para invitar al otro progenitor (o a abuelos, cuidadores…) con el código de la familia */
export function InviteCard() {
  const { family } = useFamily();
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? window.location.origin : "";
  const text = `Te invito a organizar a los niños conmigo en ${appConfig.name}. Entra en ${url}, crea tu cuenta y elige «Tengo un código»: ${family.join_code}`;

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: appConfig.name, text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      }
    } catch {
      /* el usuario canceló */
    }
  }

  return (
    <Card className="flex flex-col gap-3 border-2 border-mama-soft">
      <div>
        <h2 className="text-base font-extrabold">Invita a tu familia</h2>
        <p className="mt-0.5 text-[13px] text-muted">
          Comparte este código con el otro progenitor, abuelos o cuidadores para que vean lo mismo que tú.
        </p>
      </div>
      <p className="rounded-xl bg-bg py-3 text-center text-2xl font-extrabold tracking-[0.35em]">{family.join_code}</p>
      <Button onClick={share}>{copied ? "¡Copiado!" : "Enviar invitación"}</Button>
    </Card>
  );
}
