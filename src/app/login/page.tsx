"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button, ErrorText, Field, Input } from "@/components/ui";
import { appConfig } from "@/config/app";
import { errorMessage, supabase, supabaseReady } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  async function forgot() {
    setError(null);
    if (!email.includes("@")) return setError("Escribe tu email arriba y vuelve a pulsar.");
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/nueva-clave` });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    setResetSent(true);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) router.replace("/");
    });
  }, [router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (data.session) router.replace("/bienvenida");
        else setSent(true);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace("/");
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 py-10">
      <div className="flex flex-col items-center gap-3 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" width={72} height={72} className="rounded-[18px]" />
        <h1 className="text-[28px] font-extrabold tracking-tight">{appConfig.name}</h1>
        <p className="text-sm text-muted">{appConfig.description}</p>
      </div>

      {!supabaseReady && <ErrorText>La app aún no está conectada a la base de datos.</ErrorText>}

      {sent ? (
        <div className="rounded-[20px] bg-white p-5 text-center">
          <p className="text-lg font-extrabold">Revisa tu email 📬</p>
          <p className="mt-2 text-sm text-muted">
            Te hemos enviado un enlace a <b>{email}</b> para confirmar tu cuenta. Ábrelo desde este mismo móvil.
          </p>
          <Button variant="secondary" className="mt-4 w-full" onClick={() => { setSent(false); setMode("login"); }}>
            Ya lo he confirmado
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4 rounded-[20px] bg-white p-5">
          <div className="grid grid-cols-2 rounded-xl bg-bg p-1 text-sm font-bold">
            {(["signup", "login"] as const).map((m) => (
              <button
                type="button"
                key={m}
                onClick={() => setMode(m)}
                aria-pressed={mode === m}
                className={`h-10 rounded-lg ${mode === m ? "bg-white shadow-sm" : "text-muted"}`}
              >
                {m === "signup" ? "Crear cuenta" : "Entrar"}
              </button>
            ))}
          </div>
          <Field label="Email">
            <Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Contraseña">
            <Input
              type="password"
              required
              minLength={6}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          {mode === "login" && (
            resetSent ? (
              <p className="-mt-2 rounded-xl bg-pet-soft px-3 py-2 text-[13px] font-semibold text-pet-ink">
                Te hemos enviado un email a {email} con un enlace para poner una contraseña nueva.
              </p>
            ) : (
              <button type="button" onClick={forgot} disabled={busy} className="-mt-2 self-start py-1 text-[13px] font-bold text-mama">
                ¿Has olvidado tu contraseña?
              </button>
            )
          )}
          <ErrorText>{error}</ErrorText>
          <Button type="submit" disabled={busy || !supabaseReady}>
            {busy ? "Un momento…" : mode === "signup" ? "Crear cuenta" : "Entrar"}
          </Button>
        </form>
      )}
    </main>
  );
}
