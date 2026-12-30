"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { CustodyEditor, defaultDraft } from "@/components/CustodyEditor";
import { Button, ErrorText, Field, Input, Select } from "@/components/ui";
import { setActiveFamily } from "@/lib/activeFamily";
import { TURN_OPTIONS } from "@/lib/turns";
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
  const params = useSearchParams();
  const extra = params.has("modo");
  const [mode, setMode] = useState<"create" | "join">(params.get("modo") === "unirme" ? "join" : "create");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("mama");
  const [familyName, setFamilyName] = useState("");
  const [custody, setCustody] = useState(defaultDraft());
  const [kind, setKind] = useState<"kids" | "care">(params.get("tipo") === "cuidado" ? "care" : "kids");
  const [person, setPerson] = useState("");
  const [turnDays, setTurnDays] = useState<number | null>(7);
  const care = mode === "create" && kind === "care";
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) return router.replace("/login");
      // Reutiliza el nombre que ya usas en otra familia
      supabase
        .from("family_members")
        .select("display_name")
        .eq("user_id", data.session.user.id)
        .limit(1)
        .then(({ data: rows }) => {
          if (rows?.[0]?.display_name) setName((n) => n || rows[0].display_name);
        });
    });
  }, [router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (care) {
        const { data: fid, error } = await supabase.rpc("create_care_family", {
          p_name: familyName,
          p_display_name: name,
          p_person: person,
          p_turn_days: turnDays,
        });
        if (error) throw error;
        setActiveFamily(fid as string);
      } else if (mode === "create") {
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
        setActiveFamily(fid as string);
      } else {
        const { data: fid, error } = await supabase.rpc("join_family", { p_code: code, p_display_name: name, p_role: role });
        if (error) throw error;
        setActiveFamily(fid as string);
      }
      // Recarga completa a propósito: así toda la app cambia de familia limpia
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/";
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-6 py-10">
      {extra && (
        <Link href="/" className="-mb-2 self-start py-2 text-[13px] font-bold text-mama">‹ Volver</Link>
      )}
      <div>
        <h1 className="text-[28px] font-extrabold tracking-tight">{extra ? "Otra familia" : "¡Bienvenido! 👋"}</h1>
        <p className="mt-1 text-sm text-muted">
          {extra
            ? "Por ejemplo, para tus hijos de otra relación o para cuidar de tus padres con tus hermanos. Tendrá su propio calendario, gastos y personas, y podrás cambiar entre ellas cuando quieras."
            : "Vamos a prepararlo en un minuto."}
        </p>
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
            {m === "create" ? (extra ? "Crear otra familia" : "Crear mi familia") : "Tengo un código"}
          </button>
        ))}
      </div>

      {mode === "create" && (
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ["kids", "👨‍👩‍👧", "Mis hijos", "Custodia, colegio, actividades"],
              ["care", "🧓", "Cuidar de un mayor", "Turnos entre hermanos, médicos"],
            ] as const
          ).map(([k, icon, title, help]) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              aria-pressed={kind === k}
              className={`flex flex-col items-start gap-1 rounded-[18px] border-2 bg-white p-3.5 text-left ${kind === k ? "border-ink" : "border-transparent"}`}
            >
              <span className="text-2xl" aria-hidden="true">{icon}</span>
              <span className="text-sm font-extrabold">{title}</span>
              <span className="text-xs text-muted">{help}</span>
            </button>
          ))}
        </div>
      )}

      <form onSubmit={submit} className="flex flex-col gap-4 rounded-[20px] bg-white p-5">
        <Field label="Tu nombre">
          <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Laura" />
        </Field>
        {!care && (
          <Field label={extra ? "¿Quién eres en esta familia?" : "¿Quién eres en la familia?"}>
            <Select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="mama">Mamá</option>
              <option value="papa">Papá</option>
              <option value="cuida">{mode === "join" ? "Hijo/a o hermano/a que cuida · tutor/a legal" : "Tutor/a legal (abuelos que crían, acogida…)"}</option>
              <option value="otro">Otro (abuelo/a, pareja, cuidador/a…)</option>
            </Select>
          </Field>
        )}

        {care ? (
          <>
            <Field label="¿A quién vais a cuidar?">
              <Input required value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Ej. Papá Aldo" />
            </Field>
            <Field label="¿Cómo os turnáis?">
              <Select value={turnDays ?? ""} onChange={(e) => setTurnDays(e.target.value ? Number(e.target.value) : null)}>
                {TURN_OPTIONS.map((o) => (
                  <option key={o.label} value={o.days ?? ""}>{o.label}</option>
                ))}
              </Select>
            </Field>
            <p className="-mt-2 text-xs text-muted">Empiezas tú esta semana. Cuando tus hermanos se unan con el código, entran en los turnos. Podrás cambiar el orden en Ajustes.</p>
            <Field label="Nombre del grupo (opcional)">
              <Input value={familyName} onChange={(e) => setFamilyName(e.target.value)} placeholder={person ? `Cuidado de ${person}` : "Ej. Cuidado de papá"} />
            </Field>
          </>
        ) : mode === "create" ? (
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
          {busy ? "Un momento…" : care ? "Empezar" : mode === "create" ? "Crear familia" : "Unirme a la familia"}
        </Button>
      </form>
    </main>
  );
}
