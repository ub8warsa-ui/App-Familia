"use client";

import { useRouter } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { CustodyEditor, defaultDraft } from "@/components/CustodyEditor";
import { Button, ErrorText, Field, Input, Select } from "@/components/ui";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Role } from "@/lib/types";

/** Alta: crear una familia nueva o unirse con un código */
export default function BienvenidaPage() {
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center text-sm font-semibold text-muted">Cargando…</div>}>
      <Bienvenida />
    </Suspense>
  );
}

function Bienvenida() {
  const router = useRouter();
  const [mode, setMode] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("mama");
  const [familyName, setFamilyName] = useState("");
  const [custody, setCustody] = useState(defaultDraft());
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) router.replace("/login");
    });
  }, [router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "create") {
        const none = custody.custody_type === "none";
        const { data: fid, error } = await supabase.rpc("create_family", {
          p_name: familyName || `Familia de ${name}`,
          p_display_name: name,
          p_role: role,
          p_custody_type: custody.custody_type,
          p_custody_anchor: none ? null : custody.custody_anchor,
          p_custody_first: none ? null : custody.custody_first,
          p_handover_time: custody.handover_time,
        });
        if (error) throw error;
        const { error: e2 } = await supabase
          .from("families")
          .update({ custody_cycle: none ? null : custody.custody_cycle, region: custody.region || null })
          .eq("id", fid);
        if (e2) throw e2;
      } else {
        const { error } = await supabase.rpc("join_family", { p_code: code, p_display_name: name, p_role: role });
        if (error) throw error;
      }
      router.replace("/");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-6 py-10">
      <div>
        <h1 className="text-[28px] font-extrabold tracking-tight">¡Bienvenido! 👋</h1>
        <p className="mt-1 text-sm text-muted">Vamos a preparar tu familia en un minuto.</p>
      </div>

      <div className="grid grid-cols-2 rounded-xl bg-white p-1 text-sm font-bold">
        {(["create", "join"] as const).map((m) => (
          <button
            type="button"
            key={m}
            onClick={() => setMode(m)}
            aria-pressed={mode === m}
            className={`h-10 rounded-lg ${mode === m ? "bg-ink text-white" : "text-muted"}`}
          >
            {m === "create" ? "Crear mi familia" : "Tengo un código"}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="flex flex-col gap-4 rounded-[20px] bg-white p-5">
        <Field label="Tu nombre">
          <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Laura" />
        </Field>
        <Field label="¿Quién eres en la familia?">
          <Select value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="mama">Mamá</option>
            <option value="papa">Papá</option>
            <option value="otro">Otro (abuelo/a, cuidador/a…)</option>
          </Select>
        </Field>

        {mode === "create" ? (
          <>
            <Field label="Nombre de la familia (opcional)">
              <Input value={familyName} onChange={(e) => setFamilyName(e.target.value)} placeholder="Ej. Familia García" />
            </Field>
            <CustodyEditor value={custody} onChange={setCustody} />
          </>
        ) : (
          <Field label="Código de invitación">
            <Input
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Ej. 4F7A2C"
              className="tracking-[0.3em] uppercase"
              maxLength={6}
            />
          </Field>
        )}

        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>
          {busy ? "Un momento…" : mode === "create" ? "Crear familia" : "Unirme a la familia"}
        </Button>
      </form>
    </main>
  );
}
