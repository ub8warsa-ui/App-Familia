"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button, ErrorText, Field, Input } from "@/components/ui";
import { errorMessage, supabase } from "@/lib/supabase";

/** Llegas aquí desde el email de «He olvidado mi contraseña» */
export default function NuevaClavePage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    // El enlace del email abre una sesión temporal para poder cambiar la contraseña
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    supabase.auth.getSession().then(({ data: d }) => d.session && setReady(true));
    return () => data.subscription.unsubscribe();
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (password !== repeat) return setError("Las dos contraseñas no coinciden.");
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    setDone(true);
    setTimeout(() => router.replace("/"), 1500);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-6 py-10">
      <h1 className="text-[26px] font-extrabold tracking-tight">Contraseña nueva</h1>
      {done ? (
        <p className="rounded-[20px] bg-white p-5 text-center font-bold">✓ Contraseña cambiada. Entrando…</p>
      ) : !ready ? (
        <p className="rounded-[20px] bg-white p-5 text-sm text-muted">
          Abre esta página desde el enlace del email. Si ha caducado, vuelve a «Entrar» y pulsa «¿Has olvidado tu contraseña?».
        </p>
      ) : (
        <form onSubmit={save} className="flex flex-col gap-4 rounded-[20px] bg-white p-5">
          <Field label="Contraseña nueva">
            <Input type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Repítela">
            <Input type="password" required minLength={6} autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
          </Field>
          <ErrorText>{error}</ErrorText>
          <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar contraseña"}</Button>
        </form>
      )}
    </main>
  );
}
