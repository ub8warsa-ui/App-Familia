"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button, ErrorText, Field, Input, Select } from "@/components/ui";
import { iso, mondayOf, today } from "@/lib/dates";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Guardian, Role } from "@/lib/types";

/** Alta: crear una familia nueva o unirse con un código */
export default function BienvenidaPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("mama");
  const [familyName, setFamilyName] = useState("");
  const [custody, setCustody] = useState<"alternate_weeks" | "none">("alternate_weeks");
  const [thisWeek, setThisWeek] = useState<Guardian>("mama");
  const [handover, setHandover] = useState("18:00");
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
        const { error } = await supabase.rpc("create_family", {
          p_name: familyName || `Familia de ${name}`,
          p_display_name: name,
          p_role: role,
          p_custody_type: custody,
          p_custody_anchor: custody === "alternate_weeks" ? iso(mondayOf(today())) : null,
          p_custody_first: custody === "alternate_weeks" ? thisWeek : null,
          p_handover_time: handover,
        });
        if (error) throw error;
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
            <Field label="¿Cómo se organiza la custodia?">
              <Select value={custody} onChange={(e) => setCustody(e.target.value as "alternate_weeks" | "none")}>
                <option value="alternate_weeks">Semanas alternas (lunes a domingo)</option>
                <option value="none">Vivimos juntos / no aplica</option>
              </Select>
            </Field>
            {custody === "alternate_weeks" && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Esta semana están con">
                  <Select value={thisWeek} onChange={(e) => setThisWeek(e.target.value as Guardian)}>
                    <option value="mama">Mamá</option>
                    <option value="papa">Papá</option>
                  </Select>
                </Field>
                <Field label="Hora del cambio (domingo)">
                  <Input type="time" value={handover} onChange={(e) => setHandover(e.target.value)} />
                </Field>
              </div>
            )}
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
