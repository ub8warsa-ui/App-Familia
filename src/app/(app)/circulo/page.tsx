"use client";

import Link from "next/link";
import { useFamily } from "@/components/FamilyProvider";
import { PeopleCircle } from "@/components/PeopleCircle";

/** Tu círculo dentro de la app, con la barra de abajo */
export default function CirculoPage() {
  const { family, families } = useFamily();
  return (
    <PeopleCircle
      inApp
      extra={
        <div className="flex flex-col gap-1 px-1 text-[13px] font-bold">
          <Link href="/familia" className="py-2 text-mama">Quién ve qué en «{family.name}» ›</Link>
          {families.length > 1 && <Link href="/todas" className="py-2 text-mama">Ver la semana de todos a la vez ›</Link>}
        </div>
      }
    />
  );
}
