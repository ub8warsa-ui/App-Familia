"use client";

import { useState } from "react";
import { appConfig } from "@/config/app";
import { iso, today } from "@/lib/dates";
import { errorMessage, supabase } from "@/lib/supabase";
import { Button, Card, ErrorText, Input, Sheet } from "./ui";

// Todo lo que puedes ver en la app (lo que no puedes ver, la base de datos no te lo da)
const TABLES = [
  "people", "relations", "families", "family_members", "children", "events", "custody_changes", "turn_changes",
  "expenses", "tasks", "health_records", "med_log", "care_notes", "contacts", "measurements", "messages", "pets", "documents",
];

/** Descargar mis datos y borrar mi cuenta */
export function AccountCard() {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [word, setWord] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    const out: Record<string, unknown> = { app: appConfig.name, exported_at: new Date().toISOString() };
    const { data: user } = await supabase.auth.getUser();
    out.account = { email: user.user?.email, created_at: user.user?.created_at };
    for (const t of TABLES) {
      const { data, error } = await supabase.from(t).select("*");
      if (!error) out[t] = data;
    }
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `mis-datos-${iso(today())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setBusy(false);
  }

  async function remove() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc("delete_my_account");
    if (error) {
      setBusy(false);
      return setError(errorMessage(error));
    }
    await supabase.auth.signOut();
    window.location.replace("/login");
  }

  return (
    <Card className="flex flex-col gap-2">
      <h2 className="text-base font-extrabold">Tus datos</h2>
      <p className="text-xs text-muted">Puedes llevarte una copia de todo lo que ves en la app, o borrar tu cuenta.</p>
      <Button variant="secondary" disabled={busy} onClick={download}>⬇️ Descargar mis datos</Button>
      <button onClick={() => setAsking(true)} className="h-11 rounded-xl text-sm font-bold text-alert-ink">Borrar mi cuenta</button>
      {asking && (
        <Sheet title="Borrar mi cuenta" onClose={() => setAsking(false)}>
          <div className="flex flex-col gap-3">
            <p className="text-sm">
              Se borran tu acceso, tu correo y tus avisos, y sales de todos tus círculos. Lo que compartiste con otros (citas, gastos, mensajes) se queda para ellos, sin tu nombre de cuenta.
            </p>
            <p className="text-sm font-bold">No se puede deshacer. Escribe BORRAR para confirmar.</p>
            <Input value={word} onChange={(e) => setWord(e.target.value)} placeholder="BORRAR" autoCapitalize="characters" />
            <ErrorText>{error}</ErrorText>
            <Button variant="danger" disabled={busy || word.trim().toUpperCase() !== "BORRAR"} onClick={remove}>
              {busy ? "Borrando…" : "Borrar mi cuenta para siempre"}
            </Button>
          </div>
        </Sheet>
      )}
    </Card>
  );
}
