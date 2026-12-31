"use client";

import type { Session } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase, supabaseReady } from "@/lib/supabase";
import { getActiveFamily, setActiveFamily } from "@/lib/activeFamily";
import { takePendingInvite } from "@/lib/people";
import { guardianOn } from "@/lib/custody";
import { turnOn, type Turn , withHelpers } from "@/lib/turns";
import type { Access, Child, CustodyChange, Family, Guardian, Member, Pet, TurnChange } from "@/lib/types";

type FamilyState = {
  session: Session;
  userId: string;
  family: Family;
  members: Member[];
  /** Para los turnos de cuidado: los de la app y los hermanos sin app */
  carers: Member[];
  me: Member;
  /** Nivel de acceso de quien usa la app */
  access: Access;
  /** Mamá o papá con acceso completo */
  isParent: boolean;
  children: Child[];
  pets: Pet[];
  changes: CustodyChange[];
  /** Con quién están los niños ese día (ciclo + cambios aprobados) */
  guardian: (d: Date) => Guardian | null;
  /** Familia para cuidar de un mayor (no de hijos) */
  care: boolean;
  /** Es mi propio círculo de cuidado (la persona cuidada soy yo) */
  selfCare: boolean;
  /** Turno de cuidado de ese día (solo familias de cuidado) */
  turn: (d: Date) => Turn | null;
  /** Cambios de turno pedidos o aprobados (solo familias de cuidado) */
  turnChanges: TurnChange[];
  /** Nombre que se muestra para mamá/papá */
  nameOf: (g: Guardian) => string;
  reload: () => Promise<void>;
  /** Todas las familias de esta persona (para cambiar entre ellas) */
  families: { id: string; name: string; role: Member["role"]; kind: "kids" | "care"; grandparent: boolean }[];
  /** Es abuelo/a en algún círculo de nietos */
  isGrandparent: boolean;
  switchFamily: (id: string) => void;
};

const Ctx = createContext<FamilyState | null>(null);

export function useFamily() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useFamily fuera de FamilyProvider");
  return v;
}

/** Carga la sesión y los datos de la familia; si falta algo, manda al login o al alta */
export function FamilyProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<FamilyState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabaseReady) {
      setError("La app aún no está conectada a la base de datos.");
      return;
    }
    const { data: s } = await supabase.auth.getSession();
    const session = s.session;
    if (!session) {
      router.replace("/login");
      return;
    }
    const userId = session.user.id;
    // Venía de abrir una invitación antes de iniciar sesión
    const pending = takePendingInvite();
    if (pending) {
      router.replace(`/invitar?c=${pending}`);
      return;
    }
    const { data: mine, error: e1 } = await supabase
      .from("family_members")
      .select("family_id, role, related_to, created_at, families(name, kind)")
      .eq("user_id", userId)
      .order("created_at");
    if (e1) return setError(e1.message);
    if (!mine || mine.length === 0) {
      // Sin círculos todavía: a «Tus personas» (o al alta, si aún no ha dicho su nombre)
      const { data: me } = await supabase.from("people").select("id").eq("user_id", userId).maybeSingle();
      router.replace(me ? "/personas" : "/bienvenida");
      return;
    }
    const families = mine.map((m) => ({
      id: m.family_id as string,
      role: m.role as Member["role"],
      kind: ((m.families as unknown as { kind?: "kids" | "care" } | null)?.kind ?? "kids") as "kids" | "care",
      grandparent: m.role === "otro" && Boolean(m.related_to) && ((m.families as unknown as { kind?: string } | null)?.kind ?? "kids") === "kids",
      name: ((m.families as unknown as { name: string } | null)?.name ?? "Familia") as string,
    }));
    const wanted = getActiveFamily();
    const fid = families.some((f) => f.id === wanted) ? wanted! : families[0].id;
    setActiveFamily(fid);
    const [fam, mem, kids, pets, chg, tch] = await Promise.all([
      supabase.from("families").select("*").eq("id", fid).single(),
      supabase.from("family_members").select("*").eq("family_id", fid).order("created_at"),
      supabase.from("children").select("*").eq("family_id", fid).order("birthdate", { ascending: true, nullsFirst: false }),
      supabase.from("pets").select("*").eq("family_id", fid).order("created_at"),
      supabase.from("custody_changes").select("*").eq("family_id", fid).neq("status", "rejected").order("start_date"),
      supabase.from("turn_changes").select("*").eq("family_id", fid).neq("status", "rejected").order("start_date"),
    ]);
    const firstError = fam.error || mem.error || kids.error || pets.error || chg.error;
    if (firstError) return setError(firstError.message);
    const members = (mem.data ?? []) as Member[];
    const family = fam.data as Family;
    const changes = (chg.data ?? []) as CustodyChange[];
    // Si aún no se ha ejecutado el 009, no hay tabla de cambios de turno: la app sigue funcionando
    const turnChanges = (tch.error ? [] : tch.data ?? []) as TurnChange[];
    const labels = { mama: "mamá", papa: "papá" } as const;
    const me = members.find((m) => m.user_id === userId)!;
    const kidRows = (kids.data ?? []) as Child[];
    const carers = await withHelpers(family, members);
    const personIds = kidRows.map((c) => c.person_id).filter(Boolean) as string[];
    const selfCare =
      family.kind === "care" && personIds.length > 0
        ? ((await supabase.from("people").select("user_id").in("id", personIds)).data ?? []).some((x) => x.user_id === userId)
        : false;
    setState({
      session,
      userId,
      family,
      members,
      carers,
      me,
      access: me.access ?? "full",
      isParent: me.role !== "otro" && (me.access ?? "full") === "full",
      children: (kids.data ?? []) as Child[],
      pets: (pets.data ?? []) as Pet[],
      changes,
      guardian: (d) => (family.kind === "care" ? null : guardianOn(family, changes, d)),
      care: family.kind === "care",
      selfCare,
      turn: (d) => (family.kind === "care" ? turnOn(family, carers, d, turnChanges) : null),
      turnChanges,
      nameOf: (g) => members.find((m) => m.role === g)?.display_name ?? labels[g],
      reload: load,
      families,
      isGrandparent: families.some((f) => f.grandparent),
      switchFamily: (id) => {
        setActiveFamily(id);
        // Recarga completa a propósito: así toda la app cambia de familia limpia
         
        // En el inicio se va al círculo elegido; en otra pestaña (calendario, gastos…) se queda en ella
        window.location.href = window.location.pathname === "/" ? "/hoy" : window.location.pathname;
      },
    });
  }, [router]);

  useEffect(() => {
    // Carga inicial de datos desde Supabase al montar la app
     
    load();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") router.replace("/login");
    });
    return () => sub.subscription.unsubscribe();
  }, [load, router]);

  if (error)
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <p className="font-bold">No se ha podido cargar la app</p>
        <p className="mt-1 text-sm text-muted">{error}</p>
      </div>
    );
  if (!state)
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm font-semibold text-muted">Cargando…</div>
    );
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}
