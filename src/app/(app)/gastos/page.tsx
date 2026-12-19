"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { Button, Card, Empty, ErrorText, Field, Input, PageHeader, Select, Sheet } from "@/components/ui";
import { euro, fmt, fromIso, iso, today } from "@/lib/dates";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Expense } from "@/lib/types";

export default function GastosPage() {
  const { family, members, userId } = useFamily();
  const [list, setList] = useState<Expense[] | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("expenses")
      .select("*")
      .eq("family_id", family.id)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100);
    setList(((data ?? []) as Expense[]).map((e) => ({ ...e, amount: Number(e.amount) })));
  }, [family.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const parents = members.filter((m) => m.role !== "otro");
  const other = parents.find((m) => m.user_id !== userId);
  const nameOf = (uid: string) => (uid === userId ? "ti" : members.find((m) => m.user_id === uid)?.display_name ?? "otro");

  // Reparto 50/50 entre los dos progenitores de lo aprobado
  const approved = (list ?? []).filter((e) => e.status === "approved");
  const paidByMe = approved.filter((e) => e.paid_by === userId).reduce((s, e) => s + e.amount, 0);
  const paidByOther = other ? approved.filter((e) => e.paid_by === other.user_id).reduce((s, e) => s + e.amount, 0) : 0;
  const balance = (paidByMe - paidByOther) / 2;

  const toApprove = (list ?? []).filter((e) => e.status === "pending" && e.created_by !== userId);
  const waiting = (list ?? []).filter((e) => e.status === "pending" && e.created_by === userId);
  const history = (list ?? []).filter((e) => e.status !== "pending");

  async function setStatus(id: string, status: Expense["status"]) {
    await supabase.from("expenses").update({ status }).eq("id", id);
    load();
  }

  async function remove(id: string) {
    if (!confirm("¿Borrar este gasto?")) return;
    await supabase.from("expenses").delete().eq("id", id);
    load();
  }

  return (
    <>
      <PageHeader
        title="Gastos"
        action={
          <button onClick={() => setAdding(true)} className="h-10 rounded-full bg-ink px-3.5 text-[13px] font-bold text-white">
            + Añadir gasto
          </button>
        }
      />

      <section className="flex flex-col gap-1.5 rounded-[22px] bg-ink p-[18px] text-white">
        <p className="text-xs font-bold tracking-wider text-[#C9CDD6] uppercase">Balance · reparto 50 / 50</p>
        {other ? (
          <>
            <p className="text-3xl font-extrabold tracking-tight">{euro(Math.abs(balance))}</p>
            <p className="text-[13px] text-[#C9CDD6]">
              {Math.abs(balance) < 0.005
                ? "Estáis en paz"
                : balance > 0
                  ? `${other.display_name} te debe esta cantidad`
                  : `Le debes esta cantidad a ${other.display_name}`}
            </p>
          </>
        ) : (
          <p className="text-[13px] text-[#C9CDD6]">
            Cuando el otro progenitor se una con el código de invitación, aquí verás quién debe a quién.
          </p>
        )}
      </section>

      {toApprove.map((e) => (
        <Card key={e.id} className="flex flex-col gap-2.5 border-2 border-papa-soft">
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0">
              <p className="text-xs font-bold text-papa-ink">Pendiente de tu aprobación</p>
              <p className="text-[15px] font-extrabold">{e.concept}</p>
              <p className="text-xs text-muted">
                Pagó {nameOf(e.paid_by)}
                {e.for_who ? ` · ${e.for_who}` : ""}
              </p>
            </div>
            <p className="text-[17px] font-extrabold">{euro(e.amount)}</p>
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => setStatus(e.id, "approved")}>Aprobar</Button>
            <Button variant="secondary" className="flex-1" onClick={() => setStatus(e.id, "rejected")}>Rechazar</Button>
          </div>
        </Card>
      ))}

      {waiting.length > 0 && (
        <Card className="flex flex-col">
          <h2 className="mb-1 text-base font-extrabold">Esperando aprobación</h2>
          {waiting.map((e) => (
            <ExpenseRow key={e.id} e={e} paidBy={nameOf(e.paid_by)} onRemove={() => remove(e.id)} />
          ))}
        </Card>
      )}

      <Card className="flex flex-col">
        <h2 className="mb-1 text-base font-extrabold">Movimientos</h2>
        {list === null ? (
          <Empty>Cargando…</Empty>
        ) : history.length === 0 ? (
          <Empty>Aún no hay gastos. Apunta lo que pagas por los niños (ropa, colegio, médicos…) y el reparto se calcula solo.</Empty>
        ) : (
          history.map((e) => <ExpenseRow key={e.id} e={e} paidBy={nameOf(e.paid_by)} onRemove={() => remove(e.id)} />)
        )}
      </Card>

      {adding && (
        <AddExpenseSheet
          needsApproval={Boolean(other)}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            load();
          }}
        />
      )}
    </>
  );
}

function ExpenseRow({ e, paidBy, onRemove }: { e: Expense; paidBy: string; onRemove: () => void }) {
  const rejected = e.status === "rejected";
  return (
    <div className="flex items-center gap-3 border-t border-[#EEF0F3] py-2.5">
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-bold ${rejected ? "text-muted line-through" : ""}`}>{e.concept}</p>
        <p className="text-xs text-muted">
          {fmt(fromIso(e.date), { day: "numeric", month: "short" })} · Pagó {paidBy}
          {e.for_who ? ` · ${e.for_who}` : ""}
          {rejected ? " · rechazado" : ""}
        </p>
      </div>
      <p className={`text-sm font-extrabold ${rejected ? "text-muted line-through" : ""}`}>{euro(e.amount)}</p>
      <button onClick={onRemove} aria-label={`Borrar ${e.concept}`} className="h-11 w-8 text-lg text-muted">
        ×
      </button>
    </div>
  );
}

function AddExpenseSheet({ needsApproval, onClose, onSaved }: { needsApproval: boolean; onClose: () => void; onSaved: () => void }) {
  const { family, members, children, pets, userId } = useFamily();
  const [concept, setConcept] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(iso(today()));
  const [paidBy, setPaidBy] = useState(userId);
  const [forWho, setForWho] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    const value = Number(amount.replace(",", "."));
    if (!(value > 0)) return setError("Escribe un importe válido.");
    setBusy(true);
    const { error } = await supabase.from("expenses").insert({
      family_id: family.id,
      concept,
      amount: value,
      date,
      paid_by: paidBy,
      for_who: forWho || null,
      status: needsApproval ? "pending" : "approved",
    });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    onSaved();
  }

  return (
    <Sheet title="Nuevo gasto" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Concepto">
          <Input required autoFocus value={concept} onChange={(e) => setConcept(e.target.value)} placeholder="Ej. Botas de fútbol" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Importe (€)">
            <Input required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />
          </Field>
          <Field label="Fecha">
            <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Field label="¿Quién lo pagó?">
          <Select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {members
              .filter((m) => m.role !== "otro")
              .map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.user_id === userId ? `Yo (${m.display_name})` : m.display_name}
                </option>
              ))}
          </Select>
        </Field>
        {children.length + pets.length > 0 && (
          <Field label="¿Para quién?">
            <Select value={forWho} onChange={(e) => setForWho(e.target.value)}>
              <option value="">Todos</option>
              {[...children, ...pets].map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {needsApproval && <p className="text-xs text-muted">El otro progenitor recibirá el gasto para aprobarlo.</p>}
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar gasto"}</Button>
      </form>
    </Sheet>
  );
}
