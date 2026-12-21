"use client";

import { vapidPublicKey } from "@/config/push";
import { supabase } from "./supabase";

export type PushState = "unsupported" | "needs-install" | "denied" | "off" | "on";

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

function keyToBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.register("/sw.js");
}

/** Estado de los avisos en este dispositivo */
export async function pushState(): Promise<PushState> {
  if (typeof window === "undefined") return "unsupported";
  if (isIOS() && !isStandalone()) return "needs-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** Pide permiso y guarda la suscripción de este dispositivo */
export async function enablePush(familyId: string) {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("No has dado permiso para los avisos.");
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(vapidPublicKey) }));
  const j = sub.toJSON();
  const { error } = await supabase
    .from("push_subscriptions")
    .upsert({ endpoint: sub.endpoint, family_id: familyId, p256dh: j.keys!.p256dh, auth: j.keys!.auth });
  if (error) throw error;
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

export type NotifyType = "message" | "expense" | "expense_answer" | "change" | "change_answer" | "event";

/** Avisa al resto de la familia (en segundo plano; si falla, no molesta) */
export function notify(type: NotifyType, id: string | undefined | null) {
  if (!id) return;
  supabase.functions.invoke("avisos", { body: { type, id } }).catch(() => {});
}

export type TestResult = { sent: number; registered: boolean; errors: { host: string; code: number | null; detail: string }[] };

/** Manda un aviso de prueba solo a este móvil y devuelve qué ha pasado */
export async function testPush(): Promise<TestResult> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return { sent: 0, registered: false, errors: [] };
  const { data, error } = await supabase.functions.invoke("avisos", { body: { type: "test", endpoint: sub.endpoint } });
  if (error) throw error;
  return data as TestResult;
}
