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

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex h-9 max-w-full items-center gap-1.5 self-start rounded-full bg-white px-3.5 text-[13px] font-bold"
        aria-label={`Familia: ${family.name}. Cambiar de familia`}
      >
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
          ¿Tienes hijos de otra relación, o eres abuelo/a de varios nietos? Cada grupo puede ser una familia distinta, con su propio calendario, gastos y personas.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Link href="/bienvenida?modo=crear" className="flex h-11 items-center justify-center rounded-xl bg-ink text-sm font-bold text-white">
            + Crear otra
          </Link>
          <Link href="/bienvenida?modo=unirme" className="flex h-11 items-center justify-center rounded-xl border border-[#D5D8DE] bg-white text-sm font-bold">
            Unirme con código
          </Link>
        </div>
      </div>
    </Sheet>
  );
}
