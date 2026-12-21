"use client";

import { supabase } from "./supabase";

const key = (familyId: string) => `mensajes-leidos-${familyId}`;

/** Marca como leídos los mensajes de esta familia hasta ahora */
export function markMessagesRead(familyId: string) {
  try {
    localStorage.setItem(key(familyId), new Date().toISOString());
  } catch {
    /* sin almacenamiento */
  }
}

/** Mensajes de otros que han llegado desde la última vez que abriste Mensajes */
export async function unreadMessages(familyId: string, userId: string) {
  let since: string | null = null;
  try {
    since = localStorage.getItem(key(familyId));
  } catch {
    return 0;
  }
  if (!since) {
    markMessagesRead(familyId);
    return 0;
  }
  const { count } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("family_id", familyId)
    .neq("sender", userId)
    .gt("created_at", since);
  return count ?? 0;
}

/** Al abrir la app: quita el numerito del icono y los avisos ya vistos */
export async function clearAppBadge() {
  try {
    const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
    await nav.clearAppBadge?.();
    const reg = await navigator.serviceWorker?.getRegistration();
    (await reg?.getNotifications())?.forEach((n) => n.close());
  } catch {
    /* nada que limpiar */
  }
}
