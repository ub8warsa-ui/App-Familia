"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Avatar, Button, Card, ErrorText, Field, Input, Select, Sheet } from "@/components/ui";
import { setActiveFamily } from "@/lib/activeFamily";
import { ageFrom } from "@/lib/dates";
import { describe, inviteLink, loadNetwork, type Network, type Person, type Relation } from "@/lib/people";
import { errorMessage, supabase } from "@/lib/supabase";

type AddKind = "child" | "partner" | "parent" | "sibling" | "other";
const ADD_OPTIONS: { kind: AddKind; icon: string; title: string; help: string }[] = [
  { kind: "child", icon: "👶", title: "Un hijo o hija", help: "Su calendario, colegio, salud…" },
  { kind: "partner", icon: "💑", title: "Mi pareja o expareja", help: "Para compartir a los hijos" },
  { kind: "parent", icon: "🧓", title: "Mi padre o mi madre", help: "Abuelos de tus hijos, o para cuidarle" },
  { kind: "sibling", icon: "🧑‍🤝‍🧑", title: "Un hermano o hermana", help: "Para turnaros cuidando a vuestros padres" },
  { kind: "other", icon: "🤝", title: "Otra persona", help: "Tía, niñera, cuidadora, vecina…" },
];

/** Tus personas: tú, tus hijos, tu pareja, tus padres, tus hermanos y quien os ayuda */
export default function PersonasPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [net, setNet] = useState<Network | null>(null);
  const [hasCircles, setHasCircles] = useState(false);
  const [adding, setAdding] = useState<AddKind | "choose" | null>(null);
  const [open, setOpen] = useState<Person | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (uid: string) => {
    try {
      const [n, m] = await Promise.all([loadNetwork(uid), supabase.from("family_members").select("family_id").eq("user_id", uid).limit(1)]);
      if (!n.me) return router.replace("/bienvenida");
      setNet(n);
      setHasCircles((m.data ?? []).length > 0);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [router]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) return router.replace("/login");
      setUserId(data.session.user.id);
      load(data.session.user.id);
    });
  }, [router, load]);

  if (error) return <main className="mx-auto max-w-md p-6 text-center text-sm">{error}</main>;
  if (!net || !userId || !net.me) return <main className="flex min-h-dvh items-center justify-center text-sm font-semibold text-muted">Cargando…</main>;

  const me = net.me;
  const d = describe(net);
  const P = (id: string) => net.people.get(id);
  const reload = () => load(userId);
  const empty = d.myChildren.length + d.partners.length + d.myParents.length + d.siblings.length + d.others.length === 0;

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pt-7 pb-16">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-tight">Tus personas</h1>
          <p className="text-sm text-muted">Hola, {me.name}. Añade a los tuyos y la app organiza lo demás.</p>
        </div>
        {hasCircles && (
          <Link href="/" className="flex h-10 shrink-0 items-center rounded-full bg-white px-3.5 text-[13px] font-bold">
            Ir a la app
          </Link>
        )}
      </header>

      {empty && (
        <Card className="flex flex-col gap-2 border-2 border-mama-soft">
          <h2 className="text-base font-extrabold">Empieza por aquí</h2>
          <p className="text-sm text-muted">
            Añade a tus hijos, a tu pareja o a tus padres. Cada uno entra con su propia cuenta cuando le invitas. La app sabrá sola quién es abuelo, quién cuida de quién y quién ve qué.
          </p>
        </Card>
      )}

      <Button onClick={() => setAdding("choose")}>+ Añadir una persona</Button>

      <Section title="Tus hijos" show={d.myChildren.length > 0}>
        {d.myChildren.map((id) => {
          const c = P(id);
          if (!c) return null;
          const others = d.parentsOf(id).filter((x) => x !== me.id).map((x) => P(x)?.name).filter(Boolean);
          const age = ageFrom(c.birthdate);
          return (
            <PersonRow key={id} p={c} onOpen={() => setOpen(c)}
              sub={[age !== null ? `${age} años` : null, others.length ? `con ${others.join(" y ")}` : "solo tuyo/a por ahora"].filter(Boolean).join(" · ")} />
          );
        })}
      </Section>

      <Section title="Pareja" show={d.partners.length > 0}>
        {d.partners.map(({ id, rel }) => {
          const p = P(id);
          return p ? <PersonRow key={id} p={p} onOpen={() => setOpen(p)} sub={rel.status === "separated" ? "Expareja" : "Pareja"} /> : null;
        })}
      </Section>

      <Section title="Tus padres" show={d.myParents.length > 0}>
        {d.myParents.map((id) => {
          const p = P(id);
          const word = net.relations.find((r) => r.kind === "parent" && r.a === id && r.b === me.id)?.word;
          return p ? <PersonRow key={id} p={p} onOpen={() => setOpen(p)} sub={[word ? word[0].toUpperCase() + word.slice(1) : "Padre/madre", p.needs_care && "necesita cuidados"].filter(Boolean).join(" · ")} /> : null;
        })}
      </Section>

      <Section title="Tus hermanos" show={d.siblings.length > 0}>
        {d.siblings.map((id) => {
          const p = P(id);
          return p ? <PersonRow key={id} p={p} onOpen={() => setOpen(p)} sub="Hermano/a" /> : null;
        })}
      </Section>

      <Section title="Os ayudan" show={d.others.length > 0}>
        {d.others.map((r) => {
          const p = P(r.a);
          return p ? <PersonRow key={r.id} p={p} onOpen={() => setOpen(p)} sub={`${r.label ?? "Ayuda"} de ${r.b === me.id ? "ti" : P(r.b)?.name ?? ""}`} /> : null;
        })}
      </Section>

      <Section title="Tus nietos" show={d.grandchildren.length > 0}>
        {d.grandchildren.map((id) => {
          const p = P(id);
          return p ? <PersonRow key={id} p={p} sub={`de ${d.parentsOf(id).filter((x) => d.myChildren.includes(x)).map((x) => P(x)?.name).join(" y ")}`} /> : null;
        })}
      </Section>

      <p className="px-1 text-xs text-muted">
        La app no es un árbol genealógico: solo guarda lo necesario para organizaros. Cada persona ve únicamente los círculos donde está.
      </p>

      {adding === "choose" && (
        <Sheet title="¿A quién añades?" onClose={() => setAdding(null)}>
          <div className="flex flex-col gap-2">
            {ADD_OPTIONS.map((o) => (
              <button key={o.kind} onClick={() => setAdding(o.kind)} className="flex items-center gap-3 rounded-2xl bg-white p-3.5 text-left">
                <span className="text-2xl" aria-hidden="true">{o.icon}</span>
                <span>
                  <span className="block text-[15px] font-extrabold">{o.title}</span>
                  <span className="block text-xs text-muted">{o.help}</span>
                </span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {adding && adding !== "choose" && (
        <AddSheet kind={adding} net={net} onClose={() => setAdding(null)} onSaved={() => { setAdding(null); reload(); }} />
      )}
      {open && <PersonSheet person={open} net={net} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); reload(); }} />}
    </main>
  );
}

function Section({ title, show, children }: { title: string; show: boolean; children: ReactNode }) {
  if (!show) return null;
  return (
    <Card className="flex flex-col">
      <h2 className="mb-1 text-base font-extrabold">{title}</h2>
      {children}
    </Card>
  );
}

function PersonRow({ p, sub, onOpen }: { p: Person; sub: string; onOpen?: () => void }) {
  const body = (
    <>
      <Avatar name={p.name} tone={p.is_child ? "mama" : "purple"} size={40} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-extrabold">{p.name}</span>
        <span className="block truncate text-xs text-muted">{sub}</span>
      </span>
      {p.user_id ? (
        <span className="text-xs font-bold text-pet-ink">✓ Usa la app</span>
      ) : !p.is_child ? (
        <span className="text-xs font-bold text-mama">Invitar</span>
      ) : null}
    </>
  );
  return onOpen ? (
    <button onClick={onOpen} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2.5 text-left">{body}</button>
  ) : (
    <div className="flex items-center gap-3 border-t border-[#EEF0F3] py-2.5">{body}</div>
  );
}

const WORDS_PARENT = ["mamá", "papá"];

/** Llama a una función de la base de datos y lanza el error si lo hay */
async function call(fn: string, args: Record<string, unknown>) {
  const { error } = await supabase.rpc(fn, args);
  if (error) throw error;
}

/** Añadir una persona según quién es para ti */
function AddSheet({ kind, net, onClose, onSaved }: { kind: AddKind; net: Network; onClose: () => void; onSaved: () => void }) {
  const me = net.me!;
  const d = describe(net);
  const [name, setName] = useState("");
  const [birthdate, setBirthdate] = useState("");
  const [myWord, setMyWord] = useState("papá");
  const [word, setWord] = useState(kind === "parent" ? "papá" : "mamá");
  const [otherParent, setOtherParent] = useState<string>(d.partners[0]?.id ?? "new");
  const [newOther, setNewOther] = useState("");
  const [together, setTogether] = useState(true);
  const [needsCare, setNeedsCare] = useState(false);
  const [label, setLabel] = useState("Niñera");
  const [forWhom, setForWhom] = useState<string>(d.myChildren[0] ?? d.myParents[0] ?? me.id);
  const [access, setAccess] = useState<"calendar" | "care" | "full">("care");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    // Personas creadas en este intento: si algo falla a mitad, se borran para no dejar restos
    const created: string[] = [];
    const rpc = async (fn: string, args: Record<string, unknown>) => {
      const { data, error } = await supabase.rpc(fn, args);
      if (error) throw error;
      if (fn === "create_person") created.push(data as string);
      return data as string;
    };
    const rel = (p_kind: string, p_a: string, p_b: string, extra: Record<string, unknown> = {}) =>
      rpc("add_relation", { p_kind, p_a, p_b, ...extra });

    setBusy(true);
    setError(null);
    try {
      if (kind === "child") {
        const child = await rpc("create_person", { p_name: name, p_birthdate: birthdate || null, p_is_child: true });
        await rel("parent", me.id, child, { p_word: myWord });
        let other = otherParent;
        if (other === "new" && newOther.trim()) {
          other = await rpc("create_person", { p_name: newOther, p_birthdate: null, p_is_child: false });
          await rel("partner", me.id, other, { p_status: "together" });
        }
        if (other && other !== "new" && other !== "none") await rel("parent", other, child, { p_word: myWord === "papá" ? "mamá" : "papá" });
      } else if (kind === "partner") {
        const p = await rpc("create_person", { p_name: name, p_birthdate: null, p_is_child: false });
        await rel("partner", me.id, p, { p_status: together ? "together" : "separated" });
      } else if (kind === "parent") {
        const p = await rpc("create_person", { p_name: name, p_birthdate: birthdate || null, p_is_child: false });
        await rel("parent", p, me.id, { p_word: word });
        // Tus hermanos también son sus hijos
        for (const s of d.siblings) await rel("parent", p, s, { p_word: word }).catch(() => null);
        if (needsCare) await rpc("set_needs_care", { p_person: p, p_value: true });
      } else if (kind === "sibling") {
        const p = await rpc("create_person", { p_name: name, p_birthdate: null, p_is_child: false });
        await rel("sibling", me.id, p);
        // Hijo/a también de tus padres: así entra en los turnos si alguno necesita cuidados
        for (const par of d.myParents) {
          const w = net.relations.find((r) => r.kind === "parent" && r.a === par && r.b === me.id)?.word ?? null;
          await rel("parent", par, p, { p_word: w });
        }
      } else {
        const p = await rpc("create_person", { p_name: name, p_birthdate: null, p_is_child: false });
        await rel("other", p, forWhom, { p_label: label, p_access: access });
      }
      onSaved();
    } catch (err) {
      for (const id of created) await supabase.rpc("delete_person", { p_person: id });
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<AddKind, string> = {
    child: "Añadir un hijo o hija",
    partner: "Añadir pareja o expareja",
    parent: "Añadir a tu padre o madre",
    sibling: "Añadir un hermano o hermana",
    other: "Añadir otra persona",
  };
  const forOptions = [...d.myChildren, ...d.myParents].map((id) => net.people.get(id)).filter(Boolean) as Person[];

  return (
    <Sheet title={titles[kind]} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Nombre">
          <Input required autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60}
            placeholder={kind === "child" ? "Ej. Valentina" : kind === "parent" ? "Ej. Aldo" : kind === "other" ? "Ej. Rosa" : "Ej. Irene"} />
        </Field>

        {kind === "child" && (
          <>
            <Field label="Fecha de nacimiento (opcional)">
              <Input type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} />
            </Field>
            <Field label="Tú eres su…">
              <Select value={myWord} onChange={(e) => setMyWord(e.target.value)}>
                {WORDS_PARENT.map((w) => <option key={w} value={w}>{w}</option>)}
              </Select>
            </Field>
            <Field label="Su otro progenitor">
              <Select value={otherParent} onChange={(e) => setOtherParent(e.target.value)}>
                {d.partners.map(({ id, rel }) => (
                  <option key={id} value={id}>{net.people.get(id)?.name}{rel.status === "separated" ? " (expareja)" : ""}</option>
                ))}
                <option value="new">Otra persona…</option>
                <option value="none">Nadie / prefiero no ponerlo</option>
              </Select>
            </Field>
            {otherParent === "new" && (
              <Field label="¿Cómo se llama?">
                <Input value={newOther} onChange={(e) => setNewOther(e.target.value)} placeholder="Ej. Irene" />
              </Field>
            )}
            <p className="-mt-2 text-xs text-muted">Después podrás invitar a su otro progenitor para que lo vea todo contigo.</p>
          </>
        )}

        {kind === "partner" && (
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Situación">
            {[true, false].map((v) => (
              <button key={String(v)} type="button" aria-pressed={together === v} onClick={() => setTogether(v)}
                className={`h-11 rounded-xl text-sm font-bold ${together === v ? "bg-ink text-white" : "bg-white"}`}>
                {v ? "Estamos juntos" : "Expareja"}
              </button>
            ))}
          </div>
        )}

        {kind === "parent" && (
          <>
            <Field label="Es tu…">
              <Select value={word} onChange={(e) => setWord(e.target.value)}>
                {WORDS_PARENT.map((w) => <option key={w} value={w}>{w}</option>)}
              </Select>
            </Field>
            <Field label="Fecha de nacimiento (opcional)">
              <Input type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} />
            </Field>
            <label className="flex min-h-11 items-center gap-3 rounded-xl bg-white px-3">
              <input type="checkbox" checked={needsCare} onChange={(e) => setNeedsCare(e.target.checked)} className="h-5 w-5 accent-ink" />
              <span className="text-sm font-bold">Necesita cuidados (organizar turnos, médicos, residencia…)</span>
            </label>
            <p className="-mt-2 text-xs text-muted">Será abuelo/a de tus hijos automáticamente{d.siblings.length ? ", y también padre/madre de tus hermanos" : ""}.</p>
          </>
        )}

        {kind === "sibling" && d.myParents.length === 0 && (
          <p className="-mt-2 text-xs text-muted">Consejo: añade también a vuestros padres para que la app sepa que sois hermanos de los mismos padres.</p>
        )}

        {kind === "other" && (
          <>
            <Field label="¿Qué es?">
              <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={30} placeholder="Ej. Tía, Niñera, Cuidadora, Vecina" />
            </Field>
            <Field label="¿De quién?">
              <Select value={forWhom} onChange={(e) => setForWhom(e.target.value)}>
                {forOptions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                <option value={me.id}>De mí</option>
              </Select>
            </Field>
            <Field label="¿Qué puede ver?">
              <Select value={access} onChange={(e) => setAccess(e.target.value as typeof access)}>
                <option value="calendar">Solo el calendario</option>
                <option value="care">Calendario, salud y diario (sin gastos ni mensajes)</option>
                <option value="full">Todo</option>
              </Select>
            </Field>
          </>
        )}

        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy || !name.trim()}>{busy ? "Guardando…" : "Añadir"}</Button>
      </form>
    </Sheet>
  );
}

/** Ficha de una persona: invitar, editar, necesita cuidados, pareja/expareja, quitar */
function PersonSheet({ person, net, onClose, onChanged }: { person: Person; net: Network; onClose: () => void; onChanged: () => void }) {
  const me = net.me!;
  const d = describe(net);
  const [name, setName] = useState(person.name);
  const [birthdate, setBirthdate] = useState(person.birthdate ?? "");
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const partnerRel = d.partners.find((x) => x.id === person.id)?.rel;
  const isMyParent = d.myParents.includes(person.id);
  const isMyChild = d.myChildren.includes(person.id);
  const mine = net.relations.filter((r) => (r.a === person.id && r.b === me.id) || (r.b === person.id && r.a === me.id) || (r.kind === "other" && r.a === person.id));
  const sharedKids = partnerRel ? d.myChildren.filter((c) => d.parentsOf(c).includes(person.id)) : [];
  const canEdit = !person.user_id;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  async function invite() {
    setBusy(true);
    const { data, error } = await supabase.rpc("create_invite", { p_person: person.id });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    const url = inviteLink(data as string);
    setLink(url);
    const relText = isMyChild ? `${person.name}` : partnerRel ? "nuestros hijos" : isMyParent ? "la familia" : "la familia";
    const text = `${me.name} te ha añadido en App Familia para organizar ${relText}. Entra aquí, crea tu cuenta y confirma: ${url}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      }
    } catch {
      /* cancelado */
    }
  }

  async function openCircleCustody() {
    // El círculo de los hijos en común: se abre y se va a la custodia
    const { data } = await supabase.from("children").select("family_id, person_id").in("person_id", sharedKids).limit(1);
    const fid = data?.[0]?.family_id;
    if (!fid) return;
    setActiveFamily(fid);
    router.push("/ajustes");
  }

  return (
    <Sheet title={person.name} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {canEdit && (
          <form onSubmit={(e) => { e.preventDefault(); run(() => call("update_person", { p_person: person.id, p_name: name, p_birthdate: birthdate || null })); }} className="flex flex-col gap-3">
            <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></Field>
            <Field label="Fecha de nacimiento"><Input type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} /></Field>
            {(name !== person.name || birthdate !== (person.birthdate ?? "")) && <Button type="submit" disabled={busy}>Guardar</Button>}
          </form>
        )}

        {!person.user_id && !person.is_child && (
          <Card className="flex flex-col gap-2">
            <p className="text-sm font-bold">¿{person.name} usa el móvil?</p>
            <p className="-mt-1 text-xs text-muted">Invítale: entrará ya colocado en su sitio y verá lo que le toca.</p>
            <Button onClick={invite} disabled={busy}>{copied ? "¡Enlace copiado!" : "Enviar invitación"}</Button>
            {link && <p className="break-all text-xs text-muted">{link}</p>}
          </Card>
        )}
        {person.user_id && <p className="text-sm font-bold text-pet-ink">✓ {person.name} ya usa la app</p>}

        {partnerRel && (
          <Card className="flex flex-col gap-2">
            <p className="text-sm font-bold">Vuestra situación</p>
            <div className="grid grid-cols-2 gap-2">
              {(["together", "separated"] as const).map((s) => (
                <button key={s} disabled={busy} aria-pressed={partnerRel.status === s}
                  onClick={() => run(() => call("set_partner_status", { p_id: partnerRel.id, p_status: s }))}
                  className={`h-11 rounded-xl text-sm font-bold ${partnerRel.status === s ? "bg-ink text-white" : "bg-bg"}`}>
                  {s === "together" ? "Juntos" : "Expareja"}
                </button>
              ))}
            </div>
            {partnerRel.status === "separated" && sharedKids.length > 0 && (
              <button onClick={openCircleCustody} className="rounded-xl bg-papa-soft px-3 py-2.5 text-left text-[13px] font-bold text-papa-ink">
                Poner la custodia de {sharedKids.map((k) => net.people.get(k)?.name).join(" y ")} ›
              </button>
            )}
          </Card>
        )}

        {isMyParent && (
          <label className="flex min-h-11 items-center gap-3 rounded-xl bg-white px-3">
            <input type="checkbox" checked={person.needs_care} disabled={busy}
              onChange={(e) => run(() => call("set_needs_care", { p_person: person.id, p_value: e.target.checked }))}
              className="h-5 w-5 accent-ink" />
            <span className="text-sm font-bold">Necesita cuidados</span>
          </label>
        )}

        <ErrorText>{error}</ErrorText>

        {canEdit ? (
          <Button variant="danger" disabled={busy} onClick={() => { if (confirm(`¿Borrar a ${person.name}? Se perderá su ficha.`)) run(() => call("delete_person", { p_person: person.id })); }}>
            Borrar a {person.name}
          </Button>
        ) : (
          mine.map((r: Relation) => (
            <Button key={r.id} variant="secondary" disabled={busy}
              onClick={() => { if (confirm(`¿Quitar esta relación con ${person.name}?`)) run(() => call("remove_relation", { p_id: r.id })); }}>
              Quitar relación ({r.kind === "partner" ? "pareja" : r.kind === "parent" ? "padre/madre" : r.kind === "sibling" ? "hermano/a" : r.label ?? "otra"})
            </Button>
          ))
        )}
      </div>
    </Sheet>
  );
}
