"use client";

import { FamilySwitcher } from "@/components/FamilySwitcher";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useFamily } from "@/components/FamilyProvider";
import { Button, Card, Empty, ErrorText, Field, Input, PageHeader, Select, Sheet } from "@/components/ui";
import { euro, fmt, fromIso, iso, today } from "@/lib/dates";
import { CARE_CATEGORIES, EXPENSE_CATEGORIES, balanceFor, expenseCategory } from "@/lib/expenses";
import { careBalances } from "@/lib/turns";
import { notify } from "@/lib/push";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Expense, ExpenseCategory } from "@/lib/types";

const monthKey = (d: Date) => iso(d).slice(0, 7);

export default function GastosPage() {
  const { family, members, userId, access, care } = useFamily();
  const [list, setList] = useState<Expense[] | null>(null);
  const [sheet, setSheet] = useState<"add" | "settle" | "split" | null>(null);
  const [month, setMonth] = useState(() => {
    const t = today();
    return new Date(t.getFullYear(), t.getMonth(), 1);
  });

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("expenses")
      .select("*")
      .eq("family_id", family.id)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false });
    setList(((data ?? []) as Expense[]).map((e) => ({ ...e, amount: Number(e.amount) })));
  }, [family.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const parents = members.filter((m) => m.role !== "otro" && m.access === "full");
  const other = parents.find((m) => m.user_id !== userId);
  const nets = care ? careBalances(list ?? [], parents) : null;
  const [payTo, setPayTo] = useState<{ to: string; amount: number } | null>(null);
  const nameOf = (uid: string) => (uid === userId ? "ti" : members.find((m) => m.user_id === uid)?.display_name ?? "otro");
  const balance = balanceFor(userId, list ?? [], members, family.expense_split_mama);

  // Un pago a un hermano concreto solo lo confirma quien lo recibe
  const toApprove = (list ?? []).filter((e) => e.status === "pending" && e.created_by !== userId && (!e.paid_to || e.paid_to === userId));
  const waiting = (list ?? []).filter((e) => e.status === "pending" && e.created_by === userId);
  const inMonth = (list ?? []).filter((e) => e.status !== "pending" && e.date.slice(0, 7) === monthKey(month));

  const summary = useMemo(() => {
    const m = new Map<ExpenseCategory, number>();
    for (const e of inMonth) if (e.status === "approved" && !e.is_settlement) m.set(e.category, (m.get(e.category) ?? 0) + e.amount);
    const total = [...m.values()].reduce((s, v) => s + v, 0);
    return { rows: [...m.entries()].sort((a, b) => b[1] - a[1]), total };
  }, [inMonth]);

  if (access !== "full") return <Empty>No tienes acceso a los gastos.</Empty>;

  async function setStatus(id: string, status: Expense["status"]) {
    await supabase.from("expenses").update({ status }).eq("id", id);
    notify("expense_answer", id);
    load();
  }

  async function remove(e: Expense) {
    if (!confirm(`¿Borrar «${e.concept}»?`)) return;
    if (e.receipt_path) await supabase.storage.from("documents").remove([e.receipt_path]);
    await supabase.from("expenses").delete().eq("id", e.id);
    load();
  }

  async function openReceipt(path: string) {
    const { data } = await supabase.storage.from("documents").createSignedUrl(path, 120);
    if (data) window.open(data.signedUrl, "_blank");
  }

  const split = family.expense_split_mama;
  const splitLabel = `${split} / ${100 - split}`;

  return (
    <>
      <PageHeader
        title="Gastos"
        action={
          <button onClick={() => setSheet("add")} className="h-10 rounded-full bg-ink px-3.5 text-[13px] font-bold text-white print:hidden">
            + Añadir gasto
          </button>
        }
      />
      <FamilySwitcher always />

      {care && nets && (
        <section className="flex flex-col gap-2 rounded-[22px] bg-ink p-[18px] text-white">
          <p className="text-xs font-bold tracking-wider text-[#C9CDD6] uppercase">Cuentas entre hermanos · a partes iguales</p>
          {parents.length < 2 ? (
            <p className="text-[13px] text-[#C9CDD6]">Cuando tus hermanos se unan, aquí verás lo que ha puesto cada uno y quién debe a quién.</p>
          ) : (
            parents.map((p) => {
              const v = nets.get(p.user_id) ?? 0;
              const me = p.user_id === userId;
              const myNet = nets.get(userId) ?? 0;
              return (
                <div key={p.user_id} className="flex items-center justify-between gap-2 border-t border-white/15 pt-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{me ? "Tú" : p.display_name}</p>
                    <p className="text-xs text-[#C9CDD6]">{Math.abs(v) < 0.005 ? "Está al día" : v > 0 ? "Ha puesto de más" : "Le falta poner"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <p className={`text-base font-extrabold ${v < -0.005 ? "text-[#FFB4A8]" : ""}`}>{Math.abs(v) < 0.005 ? "0 €" : `${v > 0 ? "+" : "−"}${euro(Math.abs(v))}`}</p>
                    {!me && v > 0.005 && myNet < -0.005 && (
                      <button
                        onClick={() => setPayTo({ to: p.user_id, amount: Math.min(v, -myNet) })}
                        className="h-8 rounded-full bg-white px-3 text-xs font-bold text-ink print:hidden"
                      >
                        Pagarle
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}

      {!care && <section className="flex flex-col gap-1.5 rounded-[22px] bg-ink p-[18px] text-white">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold tracking-wider text-[#C9CDD6] uppercase">Balance · mamá / papá {splitLabel}</p>
          <button onClick={() => setSheet("split")} className="text-xs font-bold text-[#C9CDD6] underline print:hidden">Cambiar</button>
        </div>
        {other ? (
          <>
            <p className="text-3xl font-extrabold tracking-tight">{euro(Math.abs(balance))}</p>
            <p className="text-[13px] text-[#C9CDD6]">
              {Math.abs(balance) < 0.005 ? "Estáis en paz" : balance > 0 ? `${other.display_name} te debe esta cantidad` : `Le debes esta cantidad a ${other.display_name}`}
            </p>
            {Math.abs(balance) >= 0.005 && (
              <button onClick={() => setSheet("settle")} className="mt-1.5 h-9 self-start rounded-full bg-white px-3.5 text-[13px] font-bold text-ink print:hidden">
                Registrar un pago
              </button>
            )}
          </>
        ) : (
          <p className="text-[13px] text-[#C9CDD6]">Cuando el otro progenitor se una con el código de invitación, aquí verás quién debe a quién.</p>
        )}
      </section>}

      {toApprove.map((e) => (
        <Card key={e.id} className="flex flex-col gap-2.5 border-2 border-papa-soft print:hidden">
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0">
              <p className="text-xs font-bold text-papa-ink">{e.is_settlement ? "Confirma que has recibido este pago" : "Pendiente de tu aprobación"}</p>
              <p className="text-[15px] font-extrabold">{e.concept}</p>
              <p className="text-xs text-muted">
                {e.is_settlement ? (e.paid_to && e.paid_to !== userId ? `Pago de ${nameOf(e.paid_by)} a ${nameOf(e.paid_to)}` : `Te lo envía ${nameOf(e.paid_by)}`) : `Pagó ${nameOf(e.paid_by)} · ${expenseCategory(e.category).label}${e.for_who ? ` · ${e.for_who}` : ""}`}
              </p>
              {e.receipt_path && (
                <button onClick={() => openReceipt(e.receipt_path!)} className="mt-1 text-xs font-bold text-mama underline">Ver ticket</button>
              )}
            </div>
            <p className="text-[17px] font-extrabold">{euro(e.amount)}</p>
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => setStatus(e.id, "approved")}>{e.is_settlement ? "Recibido" : "Aprobar"}</Button>
            <Button variant="secondary" className="flex-1" onClick={() => setStatus(e.id, "rejected")}>{e.is_settlement ? "No lo he recibido" : "Rechazar"}</Button>
          </div>
        </Card>
      ))}

      {waiting.length > 0 && (
        <Card className="flex flex-col print:hidden">
          <h2 className="mb-1 text-base font-extrabold">Esperando respuesta</h2>
          {waiting.map((e) => (
            <ExpenseRow key={e.id} e={e} paidBy={nameOf(e.paid_by)} onRemove={() => remove(e)} onReceipt={openReceipt} />
          ))}
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <button aria-label="Mes anterior" className="h-10 w-10 text-xl text-muted print:hidden" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button>
          <h2 className="text-base font-extrabold first-letter:uppercase">{fmt(month, { month: "long", year: "numeric" })}</h2>
          <button aria-label="Mes siguiente" className="h-10 w-10 text-xl text-muted print:hidden" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button>
        </div>
        {summary.total > 0 ? (
          <>
            <div className="flex h-3 overflow-hidden rounded-full bg-bg" aria-hidden="true">
              {summary.rows.map(([c, v]) => (
                <div key={c} style={{ width: `${(v / summary.total) * 100}%`, background: expenseCategory(c).color }} />
              ))}
            </div>
            <dl className="flex flex-col gap-1.5 text-sm">
              {summary.rows.map(([c, v]) => (
                <div key={c} className="flex items-center justify-between gap-2">
                  <dt className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: expenseCategory(c).color }} />
                    {expenseCategory(c).label}
                  </dt>
                  <dd className="font-bold">{euro(v)}</dd>
                </div>
              ))}
              <div className="flex justify-between border-t border-[#EEF0F3] pt-1.5 font-extrabold">
                <dt>Total del mes</dt>
                <dd>{euro(summary.total)}</dd>
              </div>
            </dl>
          </>
        ) : (
          <Empty>Sin gastos aprobados este mes.</Empty>
        )}
      </Card>

      <Card className="flex flex-col">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-base font-extrabold">Movimientos del mes</h2>
          {inMonth.length > 0 && (
            <button onClick={() => window.print()} className="py-2 text-[13px] font-bold text-mama print:hidden">Imprimir / PDF</button>
          )}
        </div>
        {list === null ? (
          <Empty>Cargando…</Empty>
        ) : inMonth.length === 0 ? (
          <Empty>{care ? "Nada este mes. Apunta lo que pagas (farmacia, cuidadora…) y el reparto entre hermanos se calcula solo." : "Nada este mes. Apunta lo que pagas por los niños y el reparto se calcula solo."}</Empty>
        ) : (
          inMonth.map((e) => <ExpenseRow key={e.id} e={e} paidBy={nameOf(e.paid_by)} onRemove={() => remove(e)} onReceipt={openReceipt} />)
        )}
      </Card>

      {sheet === "add" && <AddExpenseSheet needsApproval={Boolean(other)} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); load(); }} />}
      {payTo && (
        <SettleSheet
          amount={payTo.amount}
          payer={userId}
          payTo={payTo.to}
          receiverName={members.find((m) => m.user_id === payTo.to)?.display_name ?? ""}
          payerName="tú"
          onClose={() => setPayTo(null)}
          onSaved={() => { setPayTo(null); load(); }}
        />
      )}
      {sheet === "settle" && other && (
        <SettleSheet
          amount={Math.abs(balance)}
          payer={balance > 0 ? other.user_id : userId}
          receiverName={balance > 0 ? "ti" : other.display_name}
          payerName={balance > 0 ? other.display_name : "tú"}
          onClose={() => setSheet(null)}
          onSaved={() => { setSheet(null); load(); }}
        />
      )}
      {sheet === "split" && <SplitSheet onClose={() => setSheet(null)} />}
    </>
  );
}

function ExpenseRow({ e, paidBy, onRemove, onReceipt }: { e: Expense; paidBy: string; onRemove: () => void; onReceipt: (p: string) => void }) {
  const { members, userId } = useFamily();
  const toName = (uid: string) => (uid === userId ? "ti" : members.find((m) => m.user_id === uid)?.display_name);
  const rejected = e.status === "rejected";
  const cat = expenseCategory(e.category);
  return (
    <div className="flex items-center gap-3 border-t border-[#EEF0F3] py-2.5">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: e.is_settlement ? "#1B1F2A" : cat.color }} />
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-bold ${rejected ? "text-muted line-through" : ""}`}>{e.concept}</p>
        <p className="text-xs text-muted">
          {fmt(fromIso(e.date), { day: "numeric", month: "short" })} · {e.is_settlement ? `Pago de ${paidBy}${e.paid_to ? ` a ${toName(e.paid_to) ?? ""}` : ""}` : `Pagó ${paidBy} · ${cat.label}`}
          {e.for_who ? ` · ${e.for_who}` : ""}
          {e.split_mama != null && !e.is_settlement ? ` · reparto ${e.split_mama}/${100 - e.split_mama}` : ""}
          {rejected ? " · rechazado" : ""}
        </p>
        {e.receipt_path && (
          <button onClick={() => onReceipt(e.receipt_path!)} className="text-xs font-bold text-mama underline print:hidden">Ver ticket</button>
        )}
      </div>
      <p className={`text-sm font-extrabold ${rejected ? "text-muted line-through" : ""}`}>{euro(e.amount)}</p>
      <button onClick={onRemove} aria-label={`Borrar ${e.concept}`} className="h-11 w-8 text-lg text-muted print:hidden">×</button>
    </div>
  );
}

function AddExpenseSheet({ needsApproval, onClose, onSaved }: { needsApproval: boolean; onClose: () => void; onSaved: () => void }) {
  const { family, members, children, pets, userId, care } = useFamily();
  const [concept, setConcept] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>(care ? "salud" : "ropa");
  const [date, setDate] = useState(iso(today()));
  const [paidBy, setPaidBy] = useState(userId);
  const [forWho, setForWho] = useState("");
  const [customSplit, setCustomSplit] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    const value = Number(amount.replace(",", "."));
    if (!(value > 0)) return setError("Escribe un importe válido.");
    const split = customSplit === "" ? null : Number(customSplit);
    if (split !== null && !(split >= 0 && split <= 100)) return setError("El reparto debe estar entre 0 y 100.");
    setBusy(true);
    setError(null);
    let receipt_path: string | null = null;
    if (file) {
      if (file.size > 10 * 1024 * 1024) { setBusy(false); return setError("El ticket pesa más de 10 MB."); }
      receipt_path = `${family.id}/expenses/${crypto.randomUUID()}-${file.name.normalize("NFD").replace(/[^\w.-]+/g, "_")}`;
      const up = await supabase.storage.from("documents").upload(receipt_path, file, { contentType: file.type || undefined });
      if (up.error) { setBusy(false); return setError(errorMessage(up.error)); }
    }
    const { data, error } = await supabase.from("expenses").insert({
      family_id: family.id,
      concept,
      amount: value,
      category,
      date,
      paid_by: paidBy,
      for_who: forWho || null,
      split_mama: split,
      receipt_path,
      status: needsApproval ? "pending" : "approved",
    }).select("id").single();
    setBusy(false);
    if (error) return setError(errorMessage(error));
    if (needsApproval) notify("expense", data?.id);
    onSaved();
  }

  return (
    <Sheet title="Nuevo gasto" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Concepto">
          <Input required autoFocus value={concept} onChange={(e) => setConcept(e.target.value)} placeholder={care ? "Ej. Farmacia" : "Ej. Botas de fútbol"} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Importe (€)">
            <Input required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />
          </Field>
          <Field label="Fecha">
            <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Categoría">
          <Select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
            {EXPENSE_CATEGORIES.filter((c) => !care || CARE_CATEGORIES.includes(c.value)).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </Select>
        </Field>
        <div className={care ? "" : "grid grid-cols-2 gap-3"}>
          <Field label="¿Quién lo pagó?">
            <Select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
              {members.filter((m) => m.role !== "otro").map((m) => (
                <option key={m.user_id} value={m.user_id}>{m.user_id === userId ? `Yo (${m.display_name})` : m.display_name}</option>
              ))}
            </Select>
          </Field>
          {!care && (
            <Field label="¿Para quién?">
              <Select value={forWho} onChange={(e) => setForWho(e.target.value)}>
                <option value="">Todos</option>
                {[...children, ...pets].map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </Select>
            </Field>
          )}
        </div>
        {!care && (
          <Field label={`% que paga mamá (vacío = ${family.expense_split_mama}%)`}>
            <Input inputMode="numeric" value={customSplit} onChange={(e) => setCustomSplit(e.target.value.replace(/\D/g, ""))} placeholder={String(family.expense_split_mama)} />
          </Field>
        )}
        <Field label="Foto del ticket (opcional)">
          <input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="text-sm file:mr-3 file:h-10 file:rounded-xl file:border-0 file:bg-ink file:px-4 file:font-bold file:text-white" />
        </Field>
        {needsApproval && <p className="text-xs text-muted">{care ? "Tus hermanos lo verán para aprobarlo. Se reparte a partes iguales." : "El otro progenitor recibirá el gasto para aprobarlo."}</p>}
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar gasto"}</Button>
      </form>
    </Sheet>
  );
}

function SettleSheet({ amount, payer, payTo, payerName, receiverName, onClose, onSaved }: { amount: number; payer: string; payTo?: string; payerName: string; receiverName: string; onClose: () => void; onSaved: () => void }) {
  const { family, userId } = useFamily();
  // Si pagas tú, el otro confirma que lo ha recibido; si te pagan a ti, queda confirmado al apuntarlo
  const iPay = payer === userId;
  const [value, setValue] = useState(amount.toFixed(2).replace(".", ","));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    const v = Number(value.replace(",", "."));
    if (!(v > 0)) return setError("Escribe un importe válido.");
    setBusy(true);
    const { data, error } = await supabase.from("expenses").insert({
      family_id: family.id,
      concept: "Pago para saldar cuentas",
      amount: v,
      category: "otros",
      paid_by: payer,
      paid_to: payTo ?? null,
      is_settlement: true,
      status: iPay ? "pending" : "approved",
    }).select("id").single();
    setBusy(false);
    if (error) return setError(errorMessage(error));
    if (iPay) notify("expense", data?.id);
    onSaved();
  }

  return (
    <Sheet title="Registrar un pago" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Apunta aquí una transferencia o un pago en mano de {payerName} a {receiverName}.{" "}
          {iPay ? "Quien lo recibe tendrá que confirmarlo." : "Como lo recibes tú, quedará confirmado."}
        </p>
        <Field label="Importe (€)">
          <Input required inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Registrar pago"}</Button>
      </form>
    </Sheet>
  );
}

function SplitSheet({ onClose }: { onClose: () => void }) {
  const { family, reload, isParent } = useFamily();
  const [split, setSplit] = useState(family.expense_split_mama);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    const { error } = await supabase.from("families").update({ expense_split_mama: split }).eq("id", family.id);
    setBusy(false);
    if (error) return setError(errorMessage(error));
    await reload();
    onClose();
  }

  return (
    <Sheet title="Reparto de gastos" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">El porcentaje que paga cada uno de los gastos comunes, según vuestro convenio. Se puede cambiar en un gasto concreto al apuntarlo.</p>
        <div className="flex items-center justify-between text-lg font-extrabold">
          <span className="text-mama-ink">Mamá {split}%</span>
          <span className="text-papa-ink">Papá {100 - split}%</span>
        </div>
        <input type="range" min={0} max={100} step={5} value={split} onChange={(e) => setSplit(Number(e.target.value))} aria-label="Porcentaje que paga mamá" className="accent-ink" disabled={!isParent} />
        <ErrorText>{error}</ErrorText>
        <Button onClick={save} disabled={busy || !isParent}>{busy ? "Guardando…" : "Guardar reparto"}</Button>
      </div>
    </Sheet>
  );
}
