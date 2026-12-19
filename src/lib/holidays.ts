"use client";

import { useEffect, useState } from "react";

/** Comunidades y ciudades autónomas (códigos ISO 3166-2) */
export const REGIONS: { code: string; name: string }[] = [
  { code: "ES-AN", name: "Andalucía" },
  { code: "ES-AR", name: "Aragón" },
  { code: "ES-AS", name: "Asturias" },
  { code: "ES-IB", name: "Illes Balears" },
  { code: "ES-CN", name: "Canarias" },
  { code: "ES-CB", name: "Cantabria" },
  { code: "ES-CL", name: "Castilla y León" },
  { code: "ES-CM", name: "Castilla-La Mancha" },
  { code: "ES-CT", name: "Cataluña" },
  { code: "ES-VC", name: "Comunitat Valenciana" },
  { code: "ES-EX", name: "Extremadura" },
  { code: "ES-GA", name: "Galicia" },
  { code: "ES-MD", name: "Comunidad de Madrid" },
  { code: "ES-MC", name: "Región de Murcia" },
  { code: "ES-NC", name: "Navarra" },
  { code: "ES-PV", name: "País Vasco" },
  { code: "ES-RI", name: "La Rioja" },
  { code: "ES-CE", name: "Ceuta" },
  { code: "ES-ML", name: "Melilla" },
];

/** Festivos nacionales de respaldo, por si no hay conexión con el servicio de festivos */
const FALLBACK: Record<string, string> = {
  "2026-01-01": "Año Nuevo", "2026-01-06": "Reyes", "2026-04-03": "Viernes Santo", "2026-05-01": "Día del Trabajo",
  "2026-08-15": "Asunción", "2026-10-12": "Fiesta Nacional", "2026-11-01": "Todos los Santos", "2026-12-08": "Inmaculada",
  "2026-12-25": "Navidad",
  "2027-01-01": "Año Nuevo", "2027-01-06": "Reyes", "2027-03-26": "Viernes Santo", "2027-05-01": "Día del Trabajo",
  "2027-08-15": "Asunción", "2027-10-12": "Fiesta Nacional", "2027-11-01": "Todos los Santos", "2027-12-06": "Constitución",
  "2027-12-08": "Inmaculada", "2027-12-25": "Navidad",
};

type ApiHoliday = { date: string; localName: string; global: boolean; counties: string[] | null };

const cache = new Map<string, Promise<ApiHoliday[]>>();

function fetchYear(year: number): Promise<ApiHoliday[]> {
  const key = String(year);
  if (!cache.has(key)) {
    cache.set(
      key,
      fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/ES`)
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => []),
    );
  }
  return cache.get(key)!;
}

/** Devuelve { "AAAA-MM-DD": "nombre" } con los festivos nacionales y de la comunidad elegida */
export function useHolidays(years: number[], region: string | null) {
  const [map, setMap] = useState<Record<string, string>>(FALLBACK);
  const yearsKey = years.join(",");

  useEffect(() => {
    let alive = true;
    Promise.all(yearsKey.split(",").map((y) => fetchYear(Number(y)))).then((lists) => {
      if (!alive) return;
      const all = lists.flat();
      if (all.length === 0) return;
      const out: Record<string, string> = {};
      for (const h of all) {
        if (h.global || (region && h.counties?.includes(region))) out[h.date] = h.localName;
      }
      setMap(out);
    });
    return () => {
      alive = false;
    };
  }, [yearsKey, region]);

  return map;
}
