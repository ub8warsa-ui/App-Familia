import type { Metadata } from "next";
import { Avatar, Card, PageHeader } from "@/components/ui";
import { family, martinaProfile, members } from "@/lib/demo-data";

export const metadata: Metadata = { title: "Familia" };

export default function FamiliaPage() {
  return (
    <>
      <PageHeader
        title="Mi familia"
        action={<button className="h-10 rounded-full bg-ink px-3.5 text-[13px] font-bold text-white">+ Invitar</button>}
      />

      <div className="grid grid-cols-3 gap-2.5">
        {family.kids.map((k, i) => (
          <div
            key={k.id}
            className={`flex flex-col items-center gap-1.5 rounded-[18px] bg-white p-3 ${i === 0 ? "ring-2 ring-mama" : ""}`}
          >
            <Avatar initial={k.initial} tone={i === 0 ? "mama" : "papa"} size={48} />
            <p className="text-sm font-extrabold">{k.name}</p>
            <p className="text-xs text-muted">{k.age} años</p>
          </div>
        ))}
        {family.pets.map((p) => (
          <div key={p.id} className="flex flex-col items-center gap-1.5 rounded-[18px] bg-white p-3">
            <Avatar initial={p.name[0]} tone="pet" size={48} />
            <p className="text-sm font-extrabold">{p.name}</p>
            <p className="text-xs text-muted">
              {p.kind} · {p.age} años
            </p>
          </div>
        ))}
      </div>

      <Card className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold">Ficha de Martina</h2>
          <button className="text-xs font-bold text-mama">Editar</button>
        </div>
        <p className="rounded-xl bg-alert-soft px-3 py-2.5 text-[13px] font-bold text-alert-ink">⚠ {martinaProfile.allergy}</p>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-[13px]">
          {martinaProfile.fields.map((f) => (
            <div key={f.label}>
              <dt className="text-xs text-muted">{f.label}</dt>
              <dd className="font-bold">{f.value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card className="flex flex-col">
        <h2 className="mb-1.5 text-base font-extrabold">Quién ve qué</h2>
        {members.map((m) => (
          <div key={m.name} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2">
            <Avatar initial={m.initial} tone={m.tone} />
            <div className="min-w-0">
              <p className="text-sm font-bold">{m.name}</p>
              <p className="text-xs text-muted">{m.sees}</p>
            </div>
          </div>
        ))}
      </Card>
    </>
  );
}
