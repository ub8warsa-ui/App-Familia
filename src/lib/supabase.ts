import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/config/supabase";

export const supabaseReady = Boolean(supabaseConfig.url && supabaseConfig.publishableKey);

export const supabase = createClient(
  supabaseConfig.url || "https://placeholder.supabase.co",
  supabaseConfig.publishableKey || "placeholder",
  { auth: { persistSession: true, autoRefreshToken: true } },
);

/** Traduce los errores más habituales al español */
export function errorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : String(err);
  const map: Record<string, string> = {
    "Invalid login credentials": "Email o contraseña incorrectos.",
    "User already registered": "Ya existe una cuenta con ese email. Inicia sesión.",
    "Email not confirmed": "Tienes que confirmar tu email. Revisa tu bandeja de entrada.",
    "Password should be at least 6 characters.": "La contraseña debe tener al menos 6 caracteres.",
  };
  for (const [k, v] of Object.entries(map)) if (msg.includes(k)) return v;
  return msg;
}
