import type { NextConfig } from "next";

/** Versión visible en Ajustes: fecha y hora de cada publicación (hora de Madrid) */
const buildVersion = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
}).format(new Date());

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_APP_VERSION: buildVersion },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
