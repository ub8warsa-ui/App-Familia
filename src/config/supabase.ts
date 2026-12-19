/**
 * Conexión con la base de datos (Supabase).
 *
 * Estos dos valores son públicos por diseño: van dentro de la app que se
 * descarga el navegador. La seguridad la ponen las reglas de la base de
 * datos (ver supabase/schema.sql). Nunca pongas aquí la clave secreta
 * (service_role / secret key).
 */
export const supabaseConfig = {
  url: "https://qgkutueakhfffvucoeju.supabase.co",
  publishableKey: "sb_publishable__iUmpV9Yjf5MlLz4RmsfPQ_-2e6oN-9",
};
