"use client";

import { useState } from "react";
import { appConfig } from "@/config/app";
import { useFamily } from "./FamilyProvider";
import { Button, Card } from "./ui";

/** Tarjeta para invitar al otro progenitor (o a abuelos, cuidadores…) con el código de la familia */
export function InviteCard() {
  const { family, care, children } = useFamily();
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? window.location.origin : "";
  const who = children[0]?.name ?? "papá o mamá";
  const text = care
    ? `Te invito a organizar el cuidado de ${who} en ${appConfig.name}: turnos, médicos y gastos entre todos. Entra en ${url}, crea tu cuenta, elige «Tengo un código» y luego «Hijo/a o hermano/a que cuida»: ${family.join_code}`
    : `Te invito a organizar a los niños conmigo en ${appConfig.name}. Entra en ${url}, crea tu cuenta y elige «Tengo un código»: ${family.join_code}`;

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

  // Círculos nuevos: se invita desde «Tus personas», donde se dice quién es cada uno
  if (family.key)
    return (
      <Card className="flex flex-col gap-3 border-2 border-mama-soft">
        <div>
          <h2 className="text-base font-extrabold">{care ? "Invita a tus hermanos" : "Invita a los tuyos"}</h2>
          <p className="mt-0.5 text-[13px] text-muted">
            {care
              ? "Añádelos en «Tus personas» como hermanos y envíales la invitación: entrarán solos en los turnos."
              : "Añade al otro progenitor, a los abuelos o a la niñera en «Tus personas» y envíales la invitación."}
          </p>
        </div>
        <a href="/personas" className="flex h-11 items-center justify-center rounded-xl bg-ink text-sm font-bold text-white">Tus personas</a>
      </Card>
    );

  return (
    <Card className="flex flex-col gap-3 border-2 border-mama-soft">
      <div>
        <h2 className="text-base font-extrabold">{care ? "Invita a tus hermanos" : "Invita a tu familia"}</h2>
        <p className="mt-0.5 text-[13px] text-muted">
          {care
            ? "Comparte este código con tus hermanos para repartir los turnos, y con la cuidadora si la hay."
            : "Comparte este código con el otro progenitor, abuelos o cuidadores para que vean lo mismo que tú."}
        </p>
      </div>
      <p className="rounded-xl bg-bg py-3 text-center text-2xl font-extrabold tracking-[0.35em]">{family.join_code}</p>
      <Button onClick={share}>{copied ? "¡Copiado!" : "Enviar invitación"}</Button>
    </Card>
  );
}
