"use client";

import { useState } from "react";
import { Card } from "@/components/ui";
import { balanceForMama, euro, expenses as initial, family } from "@/lib/demo-data";

export function ExpensesView() {
  const [list, setList] = useState(initial);
  const balance = balanceForMama(list);
  const pending = list.filter((e) => e.status === "pending");
  const approved = list.filter((e) => e.status === "approved");

  const approve = (id: string) =>
    setList((l) => l.map((e) => (e.id === id ? { ...e, status: "approved" } : e)));

  return (
    <>
      <section className="flex flex-col gap-1.5 rounded-[22px] bg-ink p-[18px] text-white">
        <p className="text-xs font-bold tracking-wider text-[#C9CDD6] uppercase">Balance del mes · 50 / 50</p>
        <p className="text-3xl font-extrabold tracking-tight">{euro(Math.abs(balance))}</p>
        <p className="text-[13px] text-[#C9CDD6]">
          {balance >= 0 ? `${family.other.name} te debe esta cantidad` : `Le debes esta cantidad a ${family.other.name}`}
        </p>
        <button className="mt-1.5 h-9 self-start rounded-full bg-white px-3.5 text-[13px] font-bold text-ink">
          Pedir liquidación
        </button>
      </section>

      {pending.map((e) => (
        <Card key={e.id} className="flex flex-col gap-2.5 border-2 border-papa-soft">
          <div className="flex items-start justify-between gap-2.5">
            <div>
              <p className="text-xs font-bold text-papa-ink">Pendiente de tu aprobación</p>
              <p className="text-[15px] font-extrabold">
                {e.name} · {e.forWho}
              </p>
              <p className="text-xs text-muted">Pagó {e.paidBy === "papa" ? "Javier" : "Laura"} · ticket adjunto</p>
            </div>
            <p className="text-[17px] font-extrabold">{euro(e.amount)}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => approve(e.id)} className="h-11 flex-1 rounded-xl bg-ink text-sm font-bold text-white">
              Aprobar
            </button>
            <button className="h-11 flex-1 rounded-xl border border-[#D5D8DE] bg-white text-sm font-bold">Comentar</button>
          </div>
        </Card>
      ))}

      <Card className="flex flex-col">
        <h2 className="mb-2 text-base font-extrabold">Movimientos</h2>
        {approved.map((e) => (
          <div key={e.id} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2.5">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${e.paidBy === "mama" ? "bg-mama" : "bg-papa"}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">{e.name}</p>
              <p className="text-xs text-muted">
                Pagó {e.paidBy === "papa" ? "Javier" : "Laura"} · {e.forWho}
              </p>
            </div>
            <p className="text-sm font-extrabold">{euro(e.amount)}</p>
          </div>
        ))}
      </Card>
    </>
  );
}
