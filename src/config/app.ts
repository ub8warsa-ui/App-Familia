/**
 * Configuración de marca de la app.
 *
 * Para cambiar el nombre de la app (por ejemplo, a «Órbita»),
 * basta con modificar este archivo: se actualiza en toda la app,
 * en la pestaña del navegador y en el icono instalado en el móvil.
 */
export const appConfig = {
  /** Nombre completo que ve el usuario */
  name: "App Familia",
  /** Nombre corto bajo el icono del móvil (máx. ~12 caracteres) */
  shortName: "App Familia",
  /** Frase que describe la app */
  description: "Una familia, varias casas, una sola organización.",
  /** Color principal (barra del navegador, icono) */
  themeColor: "#2F6FDB",
  /** Color de fondo de la app */
  backgroundColor: "#F4F5F7",
  /** Idioma principal */
  locale: "es",
} as const;
