"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { PersonFace } from "@/components/PersonFace";
import { ageFrom, iso, today } from "@/lib/dates";
import { supabase } from "@/lib/supabase";
import type { Contact, HealthRecord } from "@/lib/types";

export default function EmergenciaPage() {
  return (
    <Suspense>
      <Emergencia />
    </Suspense>
  );
}

/** Ficha de emergencia: lo que necesita saber un médico o el 112, grande y en una pantalla */
function Emergencia() {
  const id = useSearchParams().get("id");
  const { family, children, members } = useFamily();
  const child = children.find((c) => c.id === id) ?? children[0] ?? null;
  const [meds, setMeds] = useState<HealthRecord[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const day = iso(today());

  useEffect(() => {
    if (!child) return;
    supabase.from("health_records").select("*").eq("child_id", child.id).eq("kind", "medicacion")
      .or(`end_date.is.null,end_date.gte.${day}`)
      .then(({ data }) => setMeds(((data ?? []) as HealthRecord[]).filter((m) => !m.date || m.date <= day)));
    supabase.from("contacts").select("*").eq("family_id", family.id).order("created_at")
      .then(({ data, error }) => !error && setContacts((data ?? []) as Contact[]));
  }, [child, family.id, day]);

  if (!child) return <p className="text-sm text-muted">No hay ninguna persona en este círculo.</p>;
  const age = ageFrom(child.birthdate);
  const tel = (n: string) => `tel:${n.replace(/[^\d+]/g, "")}`;
  const phones = [
    ...(child.pediatrician_phone ? [{ name: child.pediatrician || "Médico", kind: "Médico", phone: child.pediatrician_phone }] : []),
    ...contacts.filter((c) => c.phone).map((c) => ({ name: c.name, kind: KIND[c.kind] ?? "", phone: c.phone! })),
  ];

  return (
    <>
      <div className="flex items-center justify-between print:hidden">
        <Link href={`/ficha?id=${child.id}`} className="py-2 text-[13px] font-bold text-mama">‹ Su ficha</Link>
        <button onClick={() => window.print()} className="h-9 rounded-full bg-white px-3.5 text-[13px] font-bold">🖨️ Imprimir</button>
      </div>

      <section className="flex flex-col gap-3 rounded-[24px] bg-[#B3261E] p-5 text-white">
        <p className="text-xs font-extrabold tracking-widest uppercase opacity-90">🆘 Ficha de emergencia</p>
        <div className="flex items-center gap-4">
          <PersonFace personId={child.person_id} name={child.name} className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-white text-3xl font-extrabold text-[#B3261E]" />
          <div>
            <h1 className="text-[28px] leading-tight font-extrabold">{child.name}</h1>
            <p className="text-[15px] font-semibold opacity-90">
              {age !== null ? `${age} años` : ""}{child.blood_type ? ` · Grupo ${child.blood_type}` : ""}
            </p>
          </div>
        </div>
        <a href="tel:112" className="flex h-14 items-center justify-center rounded-2xl bg-white text-lg font-extrabold text-[#B3261E]">📞 Llamar al 112</a>
      </section>

      <Block title="⚠️ Alergias" strong>{child.allergies || "Ninguna apuntada"}</Block>

      <Block title="💊 Medicación">
        {meds.length === 0 ? "Ninguna en curso" : (
          <ul className="flex flex-col gap-1.5">
            {meds.map((m) => (
              <li key={m.id}><b>{m.title}</b>{m.dose ? ` · ${m.dose}` : ""}{m.times?.length ? ` · ${m.times.join(", ")}` : m.schedule ? ` · ${m.schedule}` : ""}</li>
            ))}
          </ul>
        )}
      </Block>

      {child.notes && <Block title="📝 A tener en cuenta">{child.notes}</Block>}

      <Block title="🏥 Sanidad">
        <ul className="flex flex-col gap-1">
          {child.health_card && <li>Tarjeta sanitaria: <b>{child.health_card}</b></li>}
          {child.health_center && <li>Centro de salud: <b>{child.health_center}</b></li>}
          {child.pediatrician && <li>Médico: <b>{child.pediatrician}</b></li>}
          {!child.health_card && !child.health_center && !child.pediatrician && <li className="text-muted">Complétalo en su ficha («Salud»).</li>}
        </ul>
      </Block>

      <Block title="📞 A quién llamar">
        <ul className="flex flex-col gap-2">
          {phones.map((p, i) => (
            <li key={i} className="flex items-center justify-between gap-2">
              <span><b>{p.name}</b>{p.kind ? <span className="text-muted"> · {p.kind}</span> : null}</span>
              <a href={tel(p.phone)} className="flex h-10 shrink-0 items-center rounded-full bg-[#E7F4EC] px-4 text-[14px] font-extrabold text-[#1F6B49]">{p.phone}</a>
            </li>
          ))}
          {phones.length === 0 && <li className="text-muted">Añade teléfonos en «Teléfonos importantes».</li>}
          <li className="text-[13px] text-muted">En su círculo: {members.filter((m) => m.access === "full").map((m) => m.display_name).join(", ")}</li>
        </ul>
      </Block>

      <p className="px-1 text-xs text-muted print:hidden">Consejo: haz una captura de esta pantalla y guárdala en favoritos de tus fotos, por si no hay cobertura.</p>
    </>
  );
}

const KIND: Record<string, string> = { medico: "Médico", urgencias: "Urgencias", cuidadora: "Cuidadora", farmacia: "Farmacia", colegio: "Colegio", familia: "Familia", otro: "" };

function Block({ title, children, strong }: { title: string; children: React.ReactNode; strong?: boolean }) {
  return (
    <section className={`rounded-[20px] bg-white p-4 ${strong ? "border-2 border-[#F2B8B5]" : ""}`}>
      <h2 className="mb-1.5 text-[13px] font-extrabold tracking-wide text-muted uppercase">{title}</h2>
      <div className={strong ? "text-[19px] font-extrabold text-[#B3261E]" : "text-[15px]"}>{children}</div>
    </section>
  );
}
