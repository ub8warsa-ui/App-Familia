"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Button, Card, ErrorText, Field, Input, Select, Sheet } from "./ui";
import { setActiveFamily } from "@/lib/activeFamily";
import { ageFrom, fmt, today } from "@/lib/dates";
import { describe, inviteLink, loadNetwork, type Network, type Person, type Relation } from "@/lib/people";
import { errorMessage, supabase } from "@/lib/supabase";

type Circle = { id: string; name: string; kind: "kids" | "care" };

/** Tu círculo: tú en el centro y alrededor tu gente. Se usa en el alta (/personas) y dentro de la app (/circulo) */
export function PeopleCircle({ inApp = false, extra, below, greeting }: { inApp?: boolean; extra?: ReactNode; below?: ReactNode; greeting?: boolean }) {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [net, setNet] = useState<Network | null>(null);
  const [circles, setCircles] = useState<Circle[]>([]);
  const [adding, setAdding] = useState<AddKind | "choose" | null>(null);
  const [open, setOpen] = useState<Person | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (uid: string) => {
    try {
      const [n, m] = await Promise.all([
        loadNetwork(uid),
        supabase.from("family_members").select("family_id, families(name, kind)").eq("user_id", uid),
      ]);
      if (!n.me) return router.replace("/bienvenida");
      setNet(n);
      setCircles(
        (m.data ?? []).map((x) => {
          const f = x.families as unknown as { name: string; kind: "kids" | "care" } | null;
          return { id: x.family_id as string, name: f?.name ?? "Círculo", kind: f?.kind ?? "kids" };
        }),
      );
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

  if (error) return <p className="p-6 text-center text-sm">{error}</p>;
  if (!net || !userId || !net.me) return <p className="py-20 text-center text-sm font-semibold text-muted">Cargando…</p>;

  const reload = () => load(userId);
  const goCircle = (id: string) => {
    setActiveFamily(id);
    // Recarga completa a propósito: así toda la app cambia de círculo limpia
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/hoy");
  };

  return (
    <>
      <header className="flex items-start justify-between gap-3">
        <div>
          {greeting && <p className="text-[13px] font-semibold text-muted first-letter:uppercase">{fmt(today(), { weekday: "long", day: "numeric", month: "long" })}</p>}
          <h1 className="text-[26px] font-extrabold tracking-tight">{greeting ? `Hola, ${net.me.name}` : "Tu círculo"}</h1>
          <p className="text-sm text-muted">Toca a una persona para ver lo suyo{greeting ? "" : ", o un «+» para añadir"}.</p>
        </div>
        {inApp && (
          <Link href="/ajustes" className="flex h-10 shrink-0 items-center rounded-full bg-white px-3.5 text-[13px] font-bold">
            Ajustes
          </Link>
        )}
        {!inApp && circles.length > 0 && (
          <Link href="/" className="flex h-10 shrink-0 items-center rounded-full bg-white px-3.5 text-[13px] font-bold">
            Ir a la app
          </Link>
        )}
      </header>

      <CircleDiagram net={net} onOpen={setOpen} onAdd={setAdding} />

      {below}

      <Button variant={below ? "secondary" : "primary"} onClick={() => setAdding("choose")}>+ Añadir una persona</Button>


      {circles.length > 0 && !below && (
        <Card className="flex flex-col">
          <h2 className="mb-1 text-base font-extrabold">Lo que organizáis</h2>
          {circles.map((c) => (
            <button key={c.id} onClick={() => goCircle(c.id)} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2.5 text-left">
              <span className={`flex h-10 w-10 items-center justify-center rounded-full text-lg ${c.kind === "care" ? "bg-[#EEE8FA]" : "bg-mama-soft"}`} aria-hidden="true">
                {c.kind === "care" ? "🧓" : "👶"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-extrabold">{c.name}</span>
                <span className="block text-xs text-muted">{c.kind === "care" ? "Turnos, médicos, diario y gastos" : "Calendario, colegio, salud y gastos"}</span>
              </span>
              <span className="text-muted" aria-hidden="true">›</span>
            </button>
          ))}
        </Card>
      )}

      {extra}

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
      {open && (
        <PersonSheet person={open} net={net} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); reload(); }} onCircle={goCircle} />
      )}
    </>
  );
}

// ---------- El dibujo del círculo ----------

const GROUPS = {
  parent: { color: "#6B4FB8", soft: "#F1ECFB" },
  partner: { color: "#C9447A", soft: "#FBEAF1" },
  sibling: { color: "#2E8F63", soft: "#E6F4EC" },
  child: { color: "#2F6FDB", soft: "#E8F0FC" },
  grandchild: { color: "#1F8FA3", soft: "#E3F3F6" },
  helper: { color: "#A8740A", soft: "#FBF1D9" },
} as const;
type Group = keyof typeof GROUPS;
type Node = {
  key: string; person: Person; group: Group; x: number; y: number; r: number; sub: string;
  dashed?: boolean; from?: { x: number; y: number }; small?: boolean;
};

const C = 200;
const NODE = 34;
const rad = (deg: number) => (deg * Math.PI) / 180;
const spread = (n: number, center: number, step: number) => Array.from({ length: n }, (_, i) => center + step * (i - (n - 1) / 2));
const short = (s: string, n = 11) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function CircleDiagram({ net, onOpen, onAdd }: { net: Network; onOpen: (p: Person) => void; onAdd: (k: AddKind) => void }) {
  const me = net.me!;
  const d = describe(net);
  const P = (id: string) => net.people.get(id);
  const nodes: Node[] = [];
  const angleOf = new Map<string, number>();

  const wordOf = (a: string, b: string) => net.relations.find((r) => r.kind === "parent" && r.a === a && r.b === b)?.word;
  const partnerStatus = (id: string) => d.partners.find((x) => x.id === id)?.rel.status;
  const childSub = (p: Person) => {
    const age = ageFrom(p.birthdate);
    return age !== null ? `${age} años` : "Hijo/a";
  };

  // Todos en un mismo anillo, a la misma distancia unos de otros, por grupos en el sentido del reloj:
  // padres arriba, hermanos a la derecha, hijos abajo y parejas a la izquierda.
  // Un grupo vacío deja un hueco con «+» para añadir.
  type Slot = { group: Group; id?: string; empty?: { kind: AddKind; label: string } };
  const slots: Slot[] = [];
  const add = (ids: string[], group: Group, kind: AddKind, label: string) => {
    if (ids.length) ids.forEach((id) => slots.push({ group, id }));
    else slots.push({ group, empty: { kind, label } });
  };
  add(d.myParents, "parent", "parent", "Padres");
  add(d.siblings, "sibling", "sibling", "Hermanos");
  add(d.myChildren, "child", "child", "Hijos");
  add(d.partners.map((x) => x.id), "partner", "partner", "Pareja");
  const n = slots.length;
  const step = 360 / n;
  // Separación mínima entre vecinos (círculo + su nombre debajo): si no cabe, el anillo crece
  // Con mucha gente el anillo crece; el texto crece con él para que se siga leyendo igual en el móvil
  const k = Math.min(1.45, Math.max(1, (58 / Math.sin(Math.PI / n) / 118) ** 0.75));
  const R = Math.max(118, (58 * k) / Math.sin(Math.PI / n));
  const parentsCount = Math.max(1, d.myParents.length);
  const start = -90 - ((parentsCount - 1) / 2) * step;
  const ring = (deg: number, r = R) => ({ x: C + r * Math.cos(rad(deg)), y: C + r * Math.sin(rad(deg)) });
  const empties: { kind: AddKind; x: number; y: number; label: string }[] = [];
  slots.forEach((slot, i) => {
    const deg = start + i * step;
    const pos = ring(deg);
    if (slot.empty) return empties.push({ ...slot.empty, ...pos });
    const p = P(slot.id!);
    if (!p) return;
    angleOf.set(p.id, deg);
    const sub =
      slot.group === "parent" ? cap(wordOf(p.id, me.id) ?? "Padre/madre")
      : slot.group === "partner" ? (partnerStatus(p.id) === "separated" ? "Expareja" : "Pareja")
      : slot.group === "sibling" ? "Hermano/a"
      : childSub(p);
    nodes.push({ key: `${slot.group}-${p.id}`, person: p, group: slot.group, r: NODE * k, ...pos, sub, dashed: slot.group === "partner" && partnerStatus(p.id) === "separated" });
  });
  // Nietos: por fuera, en la dirección de su padre o madre
  for (const c of d.myChildren) {
    const parent = nodes.find((x) => x.person.id === c && x.group === "child");
    const kids = d.childrenOf(c);
    spread(kids.length, angleOf.get(c) ?? 90, Math.min(24, step * 0.8)).forEach((deg, i) => {
      const p = P(kids[i]);
      if (p && parent) nodes.push({ key: `gc-${p.id}`, person: p, group: "grandchild", r: 27 * k, ...ring(deg, R + 92 * k), sub: "Nieto/a", from: { x: parent.x, y: parent.y } });
    });
  }

  // Quien os ayuda: un círculo pequeño por fuera de la persona a la que ayuda, en un hueco libre
  // (se comprueba contra los círculos y también contra los nombres que van debajo)
  type Box = { x0: number; x1: number; y0: number; y1: number };
  const boxOf = (x: number, y: number, r: number, small: boolean): Box => ({
    x0: x - Math.max(r, (small ? 40 : 54) * k), x1: x + Math.max(r, (small ? 40 : 54) * k), y0: y - r - 4, y1: y + r + (small ? 30 : 38) * k,
  });
  const hit = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const taken = (): Box[] => [{ x0: C - 46 * k, x1: C + 46 * k, y0: C - 46 * k, y1: C + 46 * k }, ...nodes.map((n) => boxOf(n.x, n.y, n.r, Boolean(n.small)))];
  for (const rel of d.others) {
    const p = P(rel.a);
    if (!p) continue;
    const host = nodes.find((n) => n.person.id === rel.b && !n.small) ?? { x: C, y: C, r: 40 };
    const out = Math.atan2(host.y - C, host.x - C) * (180 / Math.PI);
    const base = rel.b === me.id ? 45 : out;
    const r = 20 * k;
    let spot = null as { x: number; y: number } | null;
    const busy = taken();
    search: for (const extra of [14, 40, 70]) {
      for (const off of [0, 35, -35, 70, -70, 105, -105, 140, -140, 180]) {
        const a = rad(base + off);
        const dist = host.r + r + extra;
        const x = host.x + dist * Math.cos(a);
        const y = host.y + dist * Math.sin(a);
        if (!busy.some((bx) => hit(bx, boxOf(x, y, r, true)))) {
          spot = { x, y };
          break search;
        }
      }
    }
    if (!spot) {
      const a = rad(base);
      spot = { x: host.x + (host.r + 90) * Math.cos(a), y: host.y + (host.r + 90) * Math.sin(a) };
    }
    nodes.push({ key: `h-${rel.id}`, person: p, group: "helper", r, ...spot, sub: rel.label ?? "Ayuda", from: { x: host.x, y: host.y }, small: true });
  }

  // El dibujo se ajusta a lo que hay
  const boxes = [
    ...nodes.map((n) => ({ x0: n.x - Math.max(n.r, 42 * k), x1: n.x + Math.max(n.r, 42 * k), y0: n.y - n.r - 6, y1: n.y + n.r + (n.small ? 30 : 38) * k })),
    ...empties.map((e) => ({ x0: e.x - 40, x1: e.x + 40, y0: e.y - 30, y1: e.y + 52 })),
    { x0: C - 50, x1: C + 50, y0: C - 50, y1: C + 50 },
  ];
  const x0 = Math.min(...boxes.map((b) => b.x0));
  const x1 = Math.max(...boxes.map((b) => b.x1));
  const y0 = Math.min(...boxes.map((b) => b.y0));
  const y1 = Math.max(...boxes.map((b) => b.y1));

  return (
    <div className="rounded-[24px] bg-white px-1 py-2">
      <svg viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`} className="w-full" role="group" aria-label="Tu círculo de personas">
        {nodes.map((n) => (
          <line key={`l-${n.key}`} x1={n.from?.x ?? C} y1={n.from?.y ?? C} x2={n.x} y2={n.y}
            stroke={n.small ? "#EBD9AE" : "#E4E7EC"} strokeWidth={n.small ? 1.5 : 2} strokeDasharray={n.dashed ? "6 6" : n.small ? "3 3" : undefined} />
        ))}

        {empties.map((e) => {
          const p = e;
          return (
            <g key={e.kind} role="button" tabIndex={0} aria-label={`Añadir ${e.label.toLowerCase()}`} onClick={() => onAdd(e.kind)}
              onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && onAdd(e.kind)} className="cursor-pointer">
              <circle cx={p.x} cy={p.y} r="27" fill="#F6F7F9" stroke="#D5D8DE" strokeWidth="1.5" strokeDasharray="4 4" />
              <text x={p.x} y={p.y + 8} textAnchor="middle" fontSize="24" fontWeight="600" fill="#9AA0AC">+</text>
              <text x={p.x} y={p.y + 47} textAnchor="middle" fontSize="13.5" fontWeight="600" fill="#9AA0AC">{e.label}</text>
            </g>
          );
        })}

        <circle cx={C} cy={C} r={40 * k} fill="#1B1F2A" />
        <text x={C} y={C} textAnchor="middle" fontSize={21 * k} fontWeight="800" fill="#fff">{me.name.trim().charAt(0).toUpperCase()}</text>
        <text x={C} y={C + 17 * k} textAnchor="middle" fontSize={11 * k} fontWeight="700" fill="#C9CDD6">TÚ</text>

        {nodes.map((n) => {
          const g = GROUPS[n.group];
          return (
            <g key={n.key} role="button" tabIndex={0} onClick={() => onOpen(n.person)}
              onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && onOpen(n.person)}
              aria-label={`${n.person.name}, ${n.sub}${n.person.user_id ? ", usa la app" : ""}${n.person.needs_care ? ", necesita cuidados" : ""}`}
              className="cursor-pointer">
              <circle cx={n.x} cy={n.y} r={n.r} fill={g.soft} stroke={n.dashed ? "#C9CDD6" : n.small ? "#fff" : "none"} strokeWidth={n.small ? 3 : 1.5} strokeDasharray={n.dashed ? "4 3" : undefined} />
              <text x={n.x} y={n.y + n.r * 0.34} textAnchor="middle" fontSize={n.r * 0.92} fontWeight="800" fill={n.dashed ? "#8A90A0" : g.color}>
                {n.person.name.trim().charAt(0).toUpperCase()}
              </text>
              <text x={n.x} y={n.y + n.r + (n.small ? 14 : 18) * k} textAnchor="middle" fontSize={(n.small ? 12.5 : 15.5) * k} fontWeight="700" fill="#1B1F2A">
                {short(n.person.name, n.small ? 10 : 11)}
              </text>
              <text x={n.x} y={n.y + n.r + (n.small ? 27 : 34) * k} textAnchor="middle" fontSize={(n.small ? 11 : 12.5) * k} fill="#8A90A0">{short(n.sub, 14)}</text>
              {n.person.user_id && <circle cx={n.x + n.r * 0.74} cy={n.y + n.r * 0.74} r={n.small ? 4.5 : 6} fill="#2E9E6B" stroke="#fff" strokeWidth="2.5" />}
              {n.person.needs_care && (
                <g>
                  <circle cx={n.x + n.r * 0.74} cy={n.y - n.r * 0.74} r="9" fill="#fff" />
                  <text x={n.x + n.r * 0.74} y={n.y - n.r * 0.74 + 5} textAnchor="middle" fontSize="13" fill="#C0392B">♥</text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 pt-1 text-[11px] font-semibold text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2E9E6B]" />Usa la app</span>
        <span className="flex items-center gap-1.5"><span className="text-[13px] text-[#C0392B]">♥</span>Necesita cuidados</span>
        {d.others.length > 0 && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#E8C36B]" />Os ayudan</span>}
      </p>
    </div>
  );
}

type AddKind = "child" | "partner" | "parent" | "sibling" | "other";
const ADD_OPTIONS: { kind: AddKind; icon: string; title: string; help: string }[] = [
  { kind: "child", icon: "👶", title: "Un hijo o hija", help: "Su calendario, colegio, salud…" },
  { kind: "partner", icon: "💑", title: "Mi pareja o expareja", help: "Para compartir a los hijos" },
  { kind: "parent", icon: "🧓", title: "Mi padre o mi madre", help: "Abuelos de tus hijos, o para cuidarle" },
  { kind: "sibling", icon: "🧑‍🤝‍🧑", title: "Un hermano o hermana", help: "Para turnaros cuidando a vuestros padres" },
  { kind: "other", icon: "🤝", title: "Otra persona", help: "Tía, niñera, cuidadora, vecina…" },
];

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
function PersonSheet({ person, net, onClose, onChanged, onCircle }: { person: Person; net: Network; onClose: () => void; onChanged: () => void; onCircle: (id: string) => void }) {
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
  // Los círculos de esta persona (el suyo de niño, o su cuidado) donde tú estás
  const [itsCircles, setItsCircles] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    supabase
      .from("children")
      .select("family_id, families(name)")
      .eq("person_id", person.id)
      .then(({ data }) =>
        setItsCircles((data ?? []).map((x) => ({ id: x.family_id as string, name: (x.families as unknown as { name: string } | null)?.name ?? person.name }))),
      );
  }, [person.id, person.name]);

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
        {itsCircles.map((c) => (
          <Button key={c.id} onClick={() => onCircle(c.id)}>Abrir «{c.name}» ›</Button>
        ))}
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
