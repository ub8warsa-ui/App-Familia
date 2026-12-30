"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button, ErrorText, Field, Input } from "@/components/ui";
import { takePendingInvite } from "@/lib/people";
import { errorMessage, supabase } from "@/lib/supabase";

/** Alta: solo tu nombre. Después, en «Tus personas», añades a los tuyos */
export default function BienvenidaPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return router.replace("/login");
      const pending = takePendingInvite();
      if (pending) return router.replace(`/invitar?c=${pending}`);
      const { data: me } = await supabase.from("people").select("id").eq("user_id", data.session.user.id).maybeSingle();
      if (me) return router.replace("/personas");
      setReady(true);
    });
  }, [router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc("ensure_me", { p_name: name });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    router.replace("/personas");
  }

  if (!ready) return <div className="flex min-h-dvh items-center justify-center text-sm font-semibold text-muted">Cargando…</div>;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-6 py-10">
      <div>
        <h1 className="text-[28px] font-extrabold tracking-tight">¡Bienvenido! 👋</h1>
        <p className="mt-1 text-sm text-muted">Primero, tú. Luego añades a tus hijos, tu pareja o tus padres, y la app lo organiza sola.</p>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-4 rounded-[20px] bg-white p-5">
        <Field label="¿Cómo te llamas?">
          <Input required autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Ej. Umberto" />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy || !name.trim()}>{busy ? "Un momento…" : "Empezar"}</Button>
      </form>

      <div className="flex flex-col gap-2 rounded-[20px] bg-white p-5">
        <p className="text-sm font-bold">¿Te han invitado?</p>
        <p className="-mt-1 text-xs text-muted">Abre el enlace que te enviaron, o escribe aquí el código.</p>
        <div className="flex gap-2">
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="Ej. 4F7A2C9B" maxLength={8} className="tracking-[0.2em] uppercase" aria-label="Código de invitación" />
          <Button type="button" variant="secondary" disabled={code.length < 6} onClick={() => router.push(`/invitar?c=${code}`)}>Seguir</Button>
        </div>
      </div>
    </main>
  );
}
