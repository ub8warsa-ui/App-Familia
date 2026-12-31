import Link from "next/link";
import type { ReactNode } from "react";

/** Página de texto legal, legible en el móvil */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-5 py-8 text-[15px] leading-relaxed [&_h2]:mt-3 [&_h2]:text-lg [&_h2]:font-extrabold [&_li]:ml-5 [&_li]:list-disc">
      <Link href="/ajustes" className="text-[13px] font-bold text-mama">‹ Volver</Link>
      <h1 className="text-[26px] font-extrabold tracking-tight">{title}</h1>
      <p className="rounded-xl bg-papa-soft px-3 py-2 text-[13px] font-semibold text-papa-ink">
        Borrador pendiente de revisión legal. Antes de abrir la app al público hay que completar los datos del responsable.
      </p>
      {children}
    </main>
  );
}
