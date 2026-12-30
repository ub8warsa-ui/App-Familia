"use client";

import Link from "next/link";
import { useState } from "react";
import { useFamily } from "./FamilyProvider";
import { Sheet, roleLabel } from "./ui";

/** Botón con el nombre de la familia activa; abre la lista para cambiar o añadir otra */
export function FamilySwitcher({ always = false }: { always?: boolean }) {
  const { family, families } = useFamily();
  const [open, setOpen] = useState(false);
  if (families.length < 2 && !always) return null;
  if (families.length < 2)
    return (
      <p className="-mt-2 flex h-9 items-center self-start rounded-full bg-white px-3.5 text-[13px] font-bold">
        <span className="mr-1.5 font-semibold text-muted">De:</span>
        {family.name}
      </p>
    );

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex h-9 max-w-full items-center gap-1.5 self-start rounded-full bg-white px-3.5 text-[13px] font-bold"
        aria-label={`Círculo: ${family.name}. Cambiar de círculo`}
      >
        <span className="font-semibold text-muted">De:</span>
        <span className="truncate">{family.name}</span>
        <span aria-hidden="true" className="text-muted">▾</span>
      </button>
      {open && <FamilyList onClose={() => setOpen(false)} />}
    </>
  );
}

export function FamilyList({ onClose }: { onClose: () => void }) {
  const { family, families, switchFamily } = useFamily();
  return (
    <Sheet title="Tus familias" onClose={onClose}>
      <div className="flex flex-col gap-2">
        {families.map((f) => {
          const active = f.id === family.id;
          return (
            <button
              key={f.id}
              onClick={() => (active ? onClose() : switchFamily(f.id))}
              aria-current={active ? "true" : undefined}
              className={`flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-left ${active ? "ring-2 ring-ink" : ""}`}
            >
              <span>
                <span className="block text-[15px] font-extrabold">{f.name}</span>
                <span className="block text-xs text-muted first-letter:uppercase">Aquí eres {roleLabel[f.role]}</span>
              </span>
              {active && <span className="text-sm font-bold text-pet-ink">✓ Activa</span>}
            </button>
          );
        })}
        <p className="mt-2 text-xs text-muted">
          Cada hijo con su otro progenitor, o cada mayor que cuidáis, tiene su propio círculo. Se crean solos al añadir a tus personas.
        </p>
        <Link href="/personas" className="flex h-11 items-center justify-center rounded-xl bg-ink text-sm font-bold text-white">
          Tus personas
        </Link>
      </div>
    </Sheet>
  );
}
