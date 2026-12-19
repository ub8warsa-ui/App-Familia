"use client";

import { useEffect, useState } from "react";
import { disablePush, enablePush, pushState, type PushState } from "@/lib/push";
import { errorMessage, supabase } from "@/lib/supabase";
import { useFamily } from "./FamilyProvider";
import { Button, Card, ErrorText } from "./ui";

const PREFS: { key: string; label: string; help: string; onlyFull?: boolean }[] = [
  { key: "reminders", label: "Recordatorios de mañana", help: "Cambio de casa, cosas para llevar y citas (cada tarde)." },
  { key: "calendar", label: "Novedades del calendario", help: "Cuando alguien apunta algo nuevo." },
  { key: "messages", label: "Mensajes", help: "Cada mensaje nuevo.", onlyFull: true },
  { key: "expenses", label: "Gastos", help: "Gastos por aprobar y respuestas.", onlyFull: true },
  { key: "changes", label: "Cambios de custodia", help: "Propuestas y respuestas.", onlyFull: true },
];

export function NotificationsCard() {
  const { family, me, userId, access, reload } = useFamily();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prefs = me.notify_prefs ?? {};

  useEffect(() => {
    pushState().then(setState);
  }, []);

  async function turnOn() {
    setBusy(true);
    setError(null);
    try {
      await enablePush(family.id);
      setState(await pushState());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    await disablePush();
    setState(await pushState());
    setBusy(false);
  }

  async function toggle(key: string) {
    const next = { ...prefs, [key]: prefs[key] === false };
    await supabase.from("family_members").update({ notify_prefs: next }).eq("family_id", family.id).eq("user_id", userId);
    reload();
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-base font-extrabold">Avisos en este móvil</h2>

      {state === null && <p className="text-sm text-muted">Comprobando…</p>}
      {state === "needs-install" && (
        <div className="rounded-xl bg-mama-soft p-3 text-[13px] text-mama-ink">
          <p className="font-bold">En iPhone, primero instala la app:</p>
          <ol className="mt-1 list-decimal pl-5">
            <li>En Safari, toca el botón <b>Compartir</b> (el cuadrado con la flecha).</li>
            <li>Elige <b>Añadir a pantalla de inicio</b>.</li>
            <li>Abre la app desde el icono nuevo y vuelve aquí.</li>
          </ol>
        </div>
      )}
      {state === "unsupported" && <p className="text-sm text-muted">Este navegador no admite avisos. Prueba con Chrome o Safari actualizados.</p>}
      {state === "denied" && (
        <p className="text-sm text-muted">Has bloqueado los avisos. Actívalos en los ajustes del móvil (Notificaciones) para esta app y vuelve aquí.</p>
      )}
      {state === "off" && (
        <Button onClick={turnOn} disabled={busy}>{busy ? "Activando…" : "Activar avisos"}</Button>
      )}
      {state === "on" && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-bold text-pet-ink">✓ Avisos activados</p>
          <button onClick={turnOff} disabled={busy} className="py-2 text-[13px] font-bold text-muted">Desactivar</button>
        </div>
      )}
      <ErrorText>{error}</ErrorText>

      <div className="flex flex-col">
        <p className="mb-1 text-xs font-bold text-muted">Qué quieres recibir (en todos tus dispositivos)</p>
        {PREFS.filter((p) => !p.onlyFull || access === "full").map((p) => (
          <label key={p.key} className="flex min-h-11 items-center gap-3 border-t border-[#EEF0F3] py-2">
            <input type="checkbox" checked={prefs[p.key] !== false} onChange={() => toggle(p.key)} className="h-5 w-5 shrink-0 accent-ink" />
            <span>
              <span className="block text-sm font-bold">{p.label}</span>
              <span className="block text-xs text-muted">{p.help}</span>
            </span>
          </label>
        ))}
      </div>
    </Card>
  );
}
