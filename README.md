# App Familia

Una familia, varias casas, una sola organización.

Web app (PWA) para organizar la vida de los hijos entre varias casas: custodia, calendario, fichas, mascotas y gastos compartidos.

> Nombre provisional. Para cambiarlo, edita `src/config/app.ts`.

## Estado

Fase 1 · esqueleto con datos de ejemplo:

- **Hoy:** dónde están los niños, quién recoge, lo próximo y lo pendiente.
- **Calendario:** el mes coloreado por custodia, con festivos y propuestas de cambio.
- **Familia:** fichas de hijos y mascotas, y permisos por persona.
- **Gastos:** balance 50/50 y aprobación de gastos.

Próximo paso: login y base de datos (Supabase, región UE).

## Tecnología

- [Next.js](https://nextjs.org) + TypeScript + Tailwind CSS
- Instalable en el móvil como PWA (`src/app/manifest.ts`)
- Alojamiento: Vercel

## Desarrollo

```bash
npm install
npm run dev
```

Abre http://localhost:3000.

## Dónde está cada cosa

| Qué | Dónde |
|---|---|
| Nombre y colores de la marca | `src/config/app.ts`, `src/app/globals.css` |
| Pantallas | `src/app/(app)/…` |
| Datos de ejemplo | `src/lib/demo-data.ts` |
| Iconos de la app | `public/` |
