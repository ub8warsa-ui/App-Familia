"use client";

import Link from "next/link";
import { useFamily } from "@/components/FamilyProvider";
import { PeopleCircle } from "@/components/PeopleCircle";
import { TodayAll } from "@/components/TodayAll";

/** Inicio: tú en el centro, tu gente alrededor y lo que pasa hoy con cada uno */
export default function InicioPage() {
  const { families } = useFamily();
  return (
    <PeopleCircle
      inApp
      greeting
      below={<TodayAll />}
      extra={
        families.length > 1 ? (
          <Link href="/todas" className="px-1 py-2 text-[13px] font-bold text-mama">Ver la semana de todos a la vez ›</Link>
        ) : null
      }
    />
  );
}
