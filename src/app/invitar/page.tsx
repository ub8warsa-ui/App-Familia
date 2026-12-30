"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Button, Card, ErrorText, Field, Input } from "@/components/ui";
import { appConfig } from "@/config/app";
import { setActiveFamily } from "@/lib/activeFamily";
import { savePendingInvite } from "@/lib/people";
import { errorMessage, supabase } from "@/lib/supabase";

type Info = { name: string; by: string; used: boolean; relations: string[] };

export default function InvitarPage() {
  return (
    <Suspense fallback={<main className="flex min-h-dvh items-center justify-center text-sm font-semibold text-muted">Cargando…</main>}>
      <Invitar />
    </Suspense>
  );
}

/** «Umberto dice que eres la mamá de Valentina. ¿Es correcto?» */
function Invitar() {
  const router = useRouter();
  const code = (useSearchParams().get("c") ?? "").toUpperCase();
  const [info, setInfo] = useState<Info | null | "none">(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        // Primero crea la cuenta o entra; luego se vuelve aquí solo
        savePendingInvite(code);
        return router.replace("/login");
      }
      const { data: i, error } = await supabase.rpc("invite_info", { p_code: code });
      if (error || !i) return setInfo("none");
      setInfo(i as Info);
      setName((i as Info).name);
    });
  }, [code, router]);

  async function accept() {
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc("accept_invite", { p_code: code, p_name: name });
    if (error) {
      setBusy(false);
      return setError(errorMessage(error));
    }
    // Abre el primer círculo donde ha entrado
    const { data: s } = await supabase.auth.getSession();
    const { data: m } = await supabase.from("family_members").select("family_id").eq("user_id", s.session?.user.id ?? "").limit(1);
    if (m?.[0]) setActiveFamily(m[0].family_id);
    // Recarga completa a propósito: así la app carga los círculos nuevos
    window.location.href = m?.[0] ? "/" : "/personas";
  }

  if (info === null) return <main className="flex min-h-dvh items-center justify-center text-sm font-semibold text-muted">Cargando…</main>;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-6 py-10">
      <h1 className="text-[28px] font-extrabold tracking-tight">Te han invitado 👋</h1>
      {info === "none" ? (
        <Card className="flex flex-col gap-3">
          <p className="font-bold">Esta invitación no existe.</p>
          <p className="text-sm text-muted">Pide a quien te la envió que te mande el enlace otra vez.</p>
          <Button onClick={() => router.replace("/personas")}>Ir a la app</Button>
        </Card>
      ) : info.used ? (
        <Card className="flex flex-col gap-3">
          <p className="font-bold">Esta invitación ya se ha usado.</p>
          <Button onClick={() => router.replace("/")}>Ir a la app</Button>
        </Card>
      ) : (
        <Card className="flex flex-col gap-4">
          <p className="text-[15px]">
            <b>{info.by}</b> te ha añadido en {appConfig.name} como:
          </p>
          <ul className="flex flex-col gap-1.5">
            {info.relations.map((r) => (
              <li key={r} className="rounded-xl bg-bg px-3 py-2.5 text-sm font-bold first-letter:uppercase">{r}</li>
            ))}
          </ul>
          <Field label="Tu nombre">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </Field>
          <ErrorText>{error}</ErrorText>
          <Button onClick={accept} disabled={busy || !name.trim()}>{busy ? "Un momento…" : "Sí, soy yo"}</Button>
          <p className="text-xs text-muted">Si algo no es correcto, entra igualmente y díselo a {info.by}: podrá cambiarlo.</p>
        </Card>
      )}
    </main>
  );
}
