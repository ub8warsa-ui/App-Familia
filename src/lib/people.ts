"use client";

import { supabase } from "./supabase";

export type Person = {
  id: string;
  user_id: string | null;
  name: string;
  birthdate: string | null;
  needs_care: boolean;
  is_child: boolean;
  created_by: string;
  /** Ruta de su foto de perfil (almacén «fotos») */
  photo?: string | null;
};

export type Relation = {
  id: string;
  kind: "parent" | "partner" | "sibling" | "other";
  a: string;
  b: string;
  word: string | null;
  status: "together" | "separated" | null;
  label: string | null;
  access: "full" | "care" | "calendar" | "pets" | null;
};

export type Network = { me: Person | null; people: Map<string, Person>; relations: Relation[] };

const PENDING = "invitacion-pendiente";

/** Guarda una invitación para seguir con ella después de iniciar sesión */
export function savePendingInvite(code: string) {
  try {
    localStorage.setItem(PENDING, code);
  } catch {
    /* sin almacenamiento */
  }
}
export function takePendingInvite() {
  try {
    const c = localStorage.getItem(PENDING);
    if (c) localStorage.removeItem(PENDING);
    return c;
  } catch {
    return null;
  }
}
export function peekPendingInvite() {
  try {
    return localStorage.getItem(PENDING);
  } catch {
    return null;
  }
}

/** Todas las personas y relaciones que puedo ver */
export async function loadNetwork(userId: string): Promise<Network> {
  const [p, r] = await Promise.all([
    supabase.from("people").select("*").order("created_at"),
    supabase.from("relations").select("*").order("created_at"),
  ]);
  if (p.error) throw p.error;
  const people = new Map(((p.data ?? []) as Person[]).map((x) => [x.id, x]));
  const me = [...people.values()].find((x) => x.user_id === userId) ?? null;
  return { me, people, relations: (r.data ?? []) as Relation[] };
}

/** Lo que una persona es para mí, en palabras */
export function describe(net: Network) {
  const me = net.me?.id;
  const rel = net.relations;
  const parentsOf = (id: string) => rel.filter((r) => r.kind === "parent" && r.b === id).map((r) => r.a);
  const childrenOf = (id: string) => rel.filter((r) => r.kind === "parent" && r.a === id).map((r) => r.b);
  const myChildren = me ? childrenOf(me) : [];
  const myParents = me ? parentsOf(me) : [];
  const partners = me
    ? rel.filter((r) => r.kind === "partner" && (r.a === me || r.b === me)).map((r) => ({ id: r.a === me ? r.b : r.a, rel: r }))
    : [];
  const siblingIds = new Set<string>();
  if (me) {
    for (const r of rel) if (r.kind === "sibling" && (r.a === me || r.b === me)) siblingIds.add(r.a === me ? r.b : r.a);
    for (const p of myParents) for (const c of childrenOf(p)) if (c !== me) siblingIds.add(c);
  }
  const grandchildren = myChildren.flatMap(childrenOf);
  // Otras personas (niñera, tía…) de mis hijos o de mis padres
  const around = new Set([...(me ? [me] : []), ...myChildren, ...myParents]);
  const others = rel.filter((r) => r.kind === "other" && around.has(r.b));
  // Hijos de mi pareja (o expareja) que no son míos
  const stepKidsOf = (partnerId: string) => childrenOf(partnerId).filter((c) => !myChildren.includes(c) && c !== me);
  const stepKids = partners.flatMap((x) => stepKidsOf(x.id));
  return { parentsOf, childrenOf, myChildren, myParents, partners, siblings: [...siblingIds], grandchildren, others, stepKidsOf, stepKids };
}

/** Enlace de invitación para compartir */
export function inviteLink(code: string) {
  return `${window.location.origin}/invitar?c=${code}`;
}
