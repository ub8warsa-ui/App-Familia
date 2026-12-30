"use client";

import Link from "next/link";
import { useFamily } from "@/components/FamilyProvider";
import { PeopleCircle } from "@/components/PeopleCircle";
import { TodayAll } from "@/components/TodayAll";

/** Inicio: tú en el centro, tu gente alrededor y lo que pasa hoy con cada uno */
export default function InicioPage() {
  const { families, isGrandparent } = useFamily();
  return (
    <PeopleCircle
      inApp
      greeting
      below={
        <>
          {isGrandparent && (
            <Link href="/todas" className="flex items-center gap-3 rounded-[20px] bg-[#E3F3F6] p-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-lg font-extrabold text-[#176B7A]" aria-hidden="true">N</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-extrabold">Tus nietos</span>
                <span className="block text-[13px] text-[#176B7A]">Con quién está cada uno y su programa de la semana</span>
              </span>
              <span className="text-[#176B7A]" aria-hidden="true">›</span>
            </Link>
          )}
          <TodayAll />
        </>
      }
      extra={
        families.length > 1 ? (
          <Link href="/todas" className="px-1 py-2 text-[13px] font-bold text-mama">Ver la semana de todos a la vez ›</Link>
        ) : null
      }
    />
  );
}
