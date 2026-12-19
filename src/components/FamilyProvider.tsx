"use client";

import type { Session } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase, supabaseReady } from "@/lib/supabase";
import type { Child, Family, Member, Pet } from "@/lib/types";

type FamilyState = {
  session: Session;
  userId: string;
  family: Family;
  members: Member[];
  me: Member;
  children: Child[];
  pets: Pet[];
  reload: () => Promise<void>;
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
    const { data: mine, error: e1 } = await supabase
      .from("family_members")
      .select("*")
      .eq("user_id", userId)
      .limit(1);
    if (e1) return setError(e1.message);
    if (!mine || mine.length === 0) {
      router.replace("/bienvenida");
      return;
    }
    const fid = mine[0].family_id as string;
    const [fam, mem, kids, pets] = await Promise.all([
      supabase.from("families").select("*").eq("id", fid).single(),
      supabase.from("family_members").select("*").eq("family_id", fid).order("created_at"),
      supabase.from("children").select("*").eq("family_id", fid).order("birthdate", { ascending: true, nullsFirst: false }),
      supabase.from("pets").select("*").eq("family_id", fid).order("created_at"),
    ]);
    const firstError = fam.error || mem.error || kids.error || pets.error;
    if (firstError) return setError(firstError.message);
    const members = (mem.data ?? []) as Member[];
    setState({
      session,
      userId,
      family: fam.data as Family,
      members,
      me: members.find((m) => m.user_id === userId)!,
      children: (kids.data ?? []) as Child[],
      pets: (pets.data ?? []) as Pet[],
      reload: load,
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
