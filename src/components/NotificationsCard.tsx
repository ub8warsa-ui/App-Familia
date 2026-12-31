"use client";

import { useEffect, useState } from "react";
import { disablePush, enablePush, pushState, testPush, type PushState } from "@/lib/push";
import { errorMessage, supabase } from "@/lib/supabase";
import { useFamily } from "./FamilyProvider";
import { Button, Card, ErrorText } from "./ui";

const PREFS: { key: string; label: string; help: string; onlyFull?: boolean; onlyCare?: boolean }[] = [
  { key: "reminders", label: "Recordatorios de mañana", help: "Cambio de casa, cosas para llevar, citas y deberes (cada tarde)." },
  { key: "soon", label: "Media hora antes", help: "Antes de cada actividad: dónde es y quién lleva y recoge." },
  { key: "calendar", label: "Novedades del calendario", help: "Cuando alguien apunta algo nuevo." },
  { key: "meds", label: "Tomas de medicación", help: "A la hora de cada toma, si le tienes tú ese día.", onlyCare: true },
  { key: "messages", label: "Mensajes", help: "Cada mensaje nuevo.", onlyFull: true },
  { key: "expenses", label: "Gastos", help: "Gastos por aprobar y respuestas.", onlyFull: true },
  { key: "changes", label: "Cambios de custodia o de turno", help: "Propuestas y respuestas.", onlyFull: true },
];

export function NotificationsCard() {
  const { family, me, userId, access, reload, care } = useFamily();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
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

  async function runTest() {
    setBusy(true);
    setTest(null);
    try {
      const r = await testPush();
      if (r.sent > 0) {
        setTest({ ok: true, text: "Enviado. Debería llegarte en unos segundos. Si no aparece, el móvil está bloqueando los avisos (mira abajo)." });
      } else if (!r.registered) {
        // Este móvil no estaba guardado: lo volvemos a apuntar
        await enablePush(family.id);
        const again = await testPush();
        setTest(
          again.sent > 0
            ? { ok: true, text: "Este móvil no estaba bien apuntado. Ya está arreglado: debería llegarte el aviso ahora." }
            : { ok: false, text: `No se ha podido enviar (${again.errors[0]?.code ?? "sin registro"}).` },
        );
      } else {
        const e = r.errors[0];
        setTest({ ok: false, text: `El servicio de avisos (${e?.host}) ha respondido ${e?.code ?? "con un error"}: ${e?.detail ?? ""}` });
      }
    } catch (e) {
      setTest({ ok: false, text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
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
      {state === "on" && (
        <button onClick={runTest} disabled={busy} className="h-11 rounded-xl border border-line text-sm font-bold">
          {busy ? "Enviando…" : "Probar en este móvil"}
        </button>
      )}
      {test && (
        <p className={`rounded-xl p-3 text-[13px] ${test.ok ? "bg-pet-soft text-pet-ink" : "bg-alert-soft text-alert-ink"}`}>{test.text}</p>
      )}
      {(state === "on" || state === "denied") && /Android/i.test(typeof navigator === "undefined" ? "" : navigator.userAgent) && (
        <details className="text-[13px] text-muted">
          <summary className="cursor-pointer py-1 font-bold">¿No te llegan en Android?</summary>
          <ol className="mt-1 list-decimal pl-5">
            <li>Ajustes del móvil → <b>Aplicaciones</b> → <b>Chrome</b> (o la app instalada) → <b>Notificaciones</b>: actívalas todas.</li>
            <li>En esa misma pantalla → <b>Batería</b>: elige <b>Sin restricciones</b>.</li>
            <li>Quita el modo <b>No molestar</b> y el ahorro de batería extremo.</li>
          </ol>
        </details>
      )}
      <ErrorText>{error}</ErrorText>

      <div className="flex flex-col">
        <p className="mb-1 text-xs font-bold text-muted">Qué quieres recibir (en todos tus dispositivos)</p>
        {PREFS.filter((p) => (!p.onlyFull || access === "full") && (!p.onlyCare || access === "full" || access === "care") && true)
          .map((p) => (care && p.key === "reminders" ? { ...p, help: "Cuando cambia el turno y las citas de mañana (cada tarde)." } : p))
          .map((p) => (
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
