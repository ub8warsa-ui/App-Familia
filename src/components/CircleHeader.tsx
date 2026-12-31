"use client";

import Link from "next/link";
import { useState } from "react";
import { useFamily } from "./FamilyProvider";
import { FamilyList } from "./FamilySwitcher";

/** Cabecera de un círculo: deja claro de quién es lo que estás viendo */
export function CircleHeader({ compact }: { compact?: boolean } = {}) {
  const { family, children, care, families , selfCare } = useFamily();
  const [open, setOpen] = useState(false);
  const people = children.slice(0, 3);

  return (
    <>
      <div className="flex items-center justify-between">
        <Link href="/" className="py-2 text-[13px] font-bold text-mama">‹ Tu círculo</Link>
        <div className="flex gap-2">
          {families.length > 1 && (
            <button onClick={() => setOpen(true)} className="h-9 rounded-full bg-white px-3.5 text-[13px] font-bold">Cambiar ▾</button>
          )}
          <Link href="/ajustes" className="flex h-9 items-center rounded-full bg-white px-3.5 text-[13px] font-bold">Ajustes</Link>
        </div>
      </div>
      {!compact && <header className="-mt-1 flex items-center gap-3.5">
        <div className="flex shrink-0">
          {people.length === 0 ? (
            <span className={`flex h-14 w-14 items-center justify-center rounded-full text-2xl ${care ? "bg-[#F1ECFB]" : "bg-mama-soft"}`}>{care ? "🧓" : "👶"}</span>
          ) : (
            people.map((c, i) => (
              <span key={c.id} className={`flex h-14 w-14 items-center justify-center rounded-full text-2xl font-extrabold ring-4 ring-bg ${i > 0 ? "-ml-4" : ""} ${care ? "bg-[#F1ECFB] text-[#6B4FB8]" : "bg-mama-soft text-mama-ink"}`}>
                {c.name.trim().charAt(0).toUpperCase()}
              </span>
            ))
          )}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-wider text-muted uppercase">{care ? "Cuidado" : "Círculo de"}</p>
          <h1 className="truncate text-[26px] leading-tight font-extrabold tracking-tight">{selfCare ? "Tu cuidado" : care ? children.map((c) => c.name).join(" y ") || family.name : family.name}</h1>
        </div>
      </header>}
      {open && <FamilyList onClose={() => setOpen(false)} />}
    </>
  );
}
