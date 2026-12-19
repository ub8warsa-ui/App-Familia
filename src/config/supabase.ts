/**
 * Conexión con la base de datos (Supabase).
 *
 * Estos dos valores son públicos por diseño: van dentro de la app que se
 * descarga el navegador. La seguridad la ponen las reglas de la base de
 * datos (ver supabase/schema.sql). Nunca pongas aquí la clave secreta
 * (service_role / secret key).
 */
export const supabaseConfig = {
  url: "",
  publishableKey: "",
};
