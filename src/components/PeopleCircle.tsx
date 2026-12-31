"use client";
/* eslint-disable @next/next/no-img-element -- fotos con enlaces temporales de Supabase */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Button, Card, ErrorText, Field, Input, Select, Sheet } from "./ui";
import { setActiveFamily } from "@/lib/activeFamily";
import { ageFrom, fmt, today } from "@/lib/dates";
import { describe, inviteLink, loadNetwork, type Network, type Person, type Relation } from "@/lib/people";
import { errorMessage, supabase } from "@/lib/supabase";
import { removePhoto, uploadPhoto, usePhoto } from "@/lib/photos";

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

      <ViewSwitch net={net} onOpen={setOpen} onAdd={setAdding} />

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

      <CodeEntry />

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
  // Los «+» solo al principio (con poca gente); después se añade con el botón, para no ensuciar
  const few = d.myParents.length + d.siblings.length + d.myChildren.length + d.partners.length < 3;
  const add = (ids: string[], group: Group, kind: AddKind, label: string) => {
    if (ids.length) ids.forEach((id) => slots.push({ group, id }));
    else if (few) slots.push({ group, empty: { kind, label } });
  };
  add(d.myParents, "parent", "parent", "Padres");
  add(d.siblings, "sibling", "sibling", "Hermanos");
  add(d.myChildren, "child", "child", "Hijos");
  add(d.partners.map((x) => x.id), "partner", "partner", "Pareja");
  // Hijos de tu pareja, junto a ella
  d.stepKids.forEach((id) => slots.push({ group: "child", id }));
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
      : d.stepKids.includes(p.id) ? `Hijo/a de ${P(d.parentsOf(p.id).find((x) => d.partners.some((y) => y.id === x)) ?? "")?.name ?? "tu pareja"}`
      : childSub(p);
    nodes.push({ key: `${slot.group}-${p.id}`, person: p, group: slot.group, r: NODE * k, ...pos, sub, dashed: (slot.group === "partner" && partnerStatus(p.id) === "separated") || d.stepKids.includes(p.id) });
  });
  // Nietos: por fuera, en la dirección de su padre o madre
  for (const c of d.myChildren) {
    const parent = nodes.find((x) => x.person.id === c && x.group === "child");
    const kids = d.childrenOf(c);
    // Separación entre nietos según la distancia, para que no se toquen sus nombres
    const r2 = R + 116 * k;
    const gstep = Math.max(24, (2 * Math.asin(Math.min(1, (52 * k) / r2)) * 180) / Math.PI);
    spread(kids.length, angleOf.get(c) ?? 90, gstep).forEach((deg, i) => {
      const p = P(kids[i]);
      if (p && parent) nodes.push({ key: `gc-${p.id}`, person: p, group: "grandchild", r: 27 * k, ...ring(deg, r2), sub: "Nieto/a", from: { x: parent.x, y: parent.y } });
    });
  }

  // Quien os ayuda: un círculo pequeño por fuera de la persona a la que ayuda, en un hueco libre
  // (se comprueba contra los círculos y también contra los nombres que van debajo)
  type Box = { x0: number; x1: number; y0: number; y1: number };
  const boxOf = (x: number, y: number, r: number, small: boolean): Box => ({
    x0: x - Math.max(r, (small ? 40 : 54) * k), x1: x + Math.max(r, (small ? 40 : 54) * k), y0: y - r - 4, y1: y + r + (small ? 30 : 38) * k,
  });
  const hit = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const taken = (): Box[] => [{ x0: C - 46 * k, x1: C + 46 * k, y0: C - 46 * k, y1: C + 46 * k },
    ...empties.map((e) => ({ x0: e.x - 44, x1: e.x + 44, y0: e.y - 32, y1: e.y + 56 })), ...nodes.map((n) => boxOf(n.x, n.y, n.r, Boolean(n.small)))];
  for (const rel of d.others) {
    const p = P(rel.a);
    if (!p) continue;
    const host = nodes.find((n) => n.person.id === rel.b && !n.small) ?? { x: C, y: C, r: 40 };
    const out = Math.atan2(host.y - C, host.x - C) * (180 / Math.PI);
    const base = rel.b === me.id ? 45 : out;
    const r = 20 * k;
    let spot = null as { x: number; y: number } | null;
    const busy = taken();
    const offsets = [0, ...Array.from({ length: 17 }, (_, i) => [(i + 1) * 20, -(i + 1) * 20]).flat()].filter((o) => Math.abs(o) <= 180);
    search: for (const extra of [14, 40, 70, 110, 150, 200]) {
      for (const off of offsets) {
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
        <SvgPhoto id="me" x={C} y={C} r={40 * k} path={me.photo} />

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
              <SvgPhoto id={n.key} x={n.x} y={n.y} r={n.r} path={n.person.photo} />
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

/** Para quien ya tiene cuenta y le han invitado: escribir el código */
function CodeEntry() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="self-center py-2 text-[13px] font-bold text-mama">
        Tengo un código de invitación
      </button>
    );
  return (
    <Card className="flex flex-col gap-2">
      <p className="text-sm font-bold">¿Te han invitado?</p>
      <p className="-mt-1 text-xs text-muted">Escribe el código que te han enviado (8 letras y números).</p>
      <form onSubmit={(e) => { e.preventDefault(); router.push(`/invitar?c=${code.trim()}`); }} className="flex gap-2">
        <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="Ej. 4F7A2C9B"
          maxLength={8} autoCapitalize="characters" autoComplete="off" className="tracking-[0.2em] uppercase" aria-label="Código de invitación" />
        <Button type="submit" variant="secondary" disabled={code.trim().length < 6}>Seguir</Button>
      </form>
    </Card>
  );
}

// ---------- Círculo o ramas ----------

const VIEW_KEY = "vista-circulo";
type View = "auto" | "circle" | "branches";

/** Hasta 8 personas, el círculo; con más, por ramas. Se puede elegir a mano */
function ViewSwitch({ net, onOpen, onAdd }: { net: Network; onOpen: (p: Person) => void; onAdd: (k: AddKind) => void }) {
  const [view, setView] = useState<View>(() => {
    try {
      return (localStorage.getItem(VIEW_KEY) as View) || "auto";
    } catch {
      return "auto";
    }
  });
  const d = describe(net);
  const count = d.myParents.length + d.partners.length + d.siblings.length + d.myChildren.length;
  const branches = view === "branches" || (view === "auto" && (count > 8 || d.grandchildren.length > 0));
  const choose = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* sin almacenamiento */
    }
  };
  return (
    <>
      {count >= 4 && (
        <div className="-mb-1 flex w-max gap-1 self-start rounded-full bg-white p-1" role="group" aria-label="Vista">
          {([["circle", "Círculo"], ["branches", "Por ramas"]] as const).map(([v, label]) => (
            <button key={v} onClick={() => choose(v)} aria-pressed={(v === "branches") === branches}
              className={`h-9 rounded-full px-4 text-[13px] font-bold ${(v === "branches") === branches ? "bg-ink text-white" : "text-muted"}`}>
              {label}
            </button>
          ))}
        </div>
      )}
      {branches ? <BranchesView net={net} onOpen={onOpen} /> : <CircleDiagram net={net} onOpen={onOpen} onAdd={onAdd} />}
    </>
  );
}

// ---------- Vista por ramas (familias grandes) ----------

const SOFT: Record<string, { bg: string; fg: string }> = {
  parent: { bg: "#F1ECFB", fg: "#6B4FB8" },
  partner: { bg: "#FBEAF1", fg: "#C9447A" },
  ex: { bg: "#F6F7F9", fg: "#6B7280" },
  sibling: { bg: "#E6F4EC", fg: "#2E8F63" },
  child: { bg: "#E8F0FC", fg: "#2F6FDB" },
  grandchild: { bg: "#E3F3F6", fg: "#1F8FA3" },
};

function Bubble({ p, tone, size, sub, onOpen, dashed, helpers }: { p: Person; tone: keyof typeof SOFT; size: number; sub: string; onOpen: (p: Person) => void; dashed?: boolean; helpers?: { rel: Relation; person: Person }[] }) {
  const c = SOFT[tone];
  const photo = usePhoto(p.photo);
  return (
    <div className="flex w-[104px] flex-col items-center text-center">
      <button onClick={() => onOpen(p)} aria-label={`${p.name}, ${sub}`} className="flex flex-col items-center">
        <span className="relative flex items-center justify-center rounded-full font-extrabold"
          style={{ width: size, height: size, background: c.bg, color: c.fg, fontSize: size * 0.43, border: dashed ? "1.5px dashed #C9CDD6" : undefined }}>
          {photo ? <img src={photo} alt="" className="h-full w-full rounded-full object-cover" /> : p.name.trim().charAt(0).toUpperCase()}
          {p.needs_care && <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[11px] text-[#C0392B]">♥</span>}
          {p.user_id && <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-[2.5px] border-white bg-[#2E9E6B]" />}
        </span>
        <span className="mt-1.5 max-w-full truncate text-[14px] leading-tight font-bold">{p.name}</span>
        <span className="text-xs leading-snug text-muted">{sub}</span>
      </button>
      {helpers?.map((h) => (
        <button key={h.rel.id} onClick={() => onOpen(h.person)} className="mt-1.5 inline-flex h-7 max-w-full items-center gap-1.5 rounded-full bg-[#FBF1D9] pr-2.5 pl-0.5 text-xs font-bold text-[#7A5408]"
          aria-label={`${h.person.name}, ${h.rel.label ?? "ayuda"}`}>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[#A8740A]">{h.person.name.trim().charAt(0).toUpperCase()}</span>
          <span className="truncate">{h.person.name}</span>
        </button>
      ))}
    </div>
  );
}

const Label = ({ children }: { children: ReactNode }) => (
  <p className="text-[11px] font-extrabold tracking-wider text-muted uppercase">{children}</p>
);

function BranchesView({ net, onOpen }: { net: Network; onOpen: (p: Person) => void }) {
  const me = net.me!;
  const d = describe(net);
  const P = (id: string) => net.people.get(id);
  const helpersOf = (id: string) =>
    d.others.filter((r) => r.b === id).map((rel) => ({ rel, person: P(rel.a) })).filter((x): x is { rel: Relation; person: Person } => Boolean(x.person));
  const wordOf = (a: string, b: string) => net.relations.find((r) => r.kind === "parent" && r.a === a && r.b === b)?.word;

  // Hermanos repartidos a cada lado: uno a la izquierda, otro a la derecha…
  const left = d.siblings.filter((_, i) => i % 2 === 1);
  // (la pareja, en generaciones, se añade a la izquierda más abajo)
  const right = d.siblings.filter((_, i) => i % 2 === 0);

  const childSub = (p: Person) => {
    const age = ageFrom(p.birthdate);
    return age === null ? "Hijo/a" : age === 0 ? "Bebé" : `${age} años`;
  };
  // En generaciones, la pareja va a tu lado como los hermanos
  const sidePartners = d.partners.length <= 1 && d.grandchildren.length > 0 ? d.partners.map((x) => x.id) : [];

  // Ramas: cada pareja (o el otro progenitor) con sus hijos debajo; los que son solo tuyos, aparte
  type Branch = { key: string; head: Person | null; sub: string; dashed: boolean; kids: Person[]; tone?: "child"; steps?: Person[] };
  const branches: Branch[] = [];
  const byKey = new Map<string, Branch>();
  // Con nietos y como mucho una pareja: una columna por hijo, con sus hijos (tus nietos) debajo
  const generations = d.grandchildren.length > 0 && d.partners.length <= 1;
  if (generations) {
    for (const cid of d.myChildren) {
      const c = P(cid);
      if (!c) continue;
      branches.push({ key: cid, head: c, sub: childSub(c), dashed: false, tone: "child", kids: d.childrenOf(cid).map((g) => P(g)).filter(Boolean) as Person[] });
    }
  }
  for (const { id, rel } of generations ? [] : d.partners) {
    const p = P(id);
    if (!p) continue;
    const steps = d.stepKidsOf(id).map((s) => P(s)).filter(Boolean) as Person[];
    const b = { key: id, head: p, sub: rel.status === "separated" ? "Expareja" : "Pareja", dashed: rel.status === "separated", kids: [], steps };
    branches.push(b);
    byKey.set(id, b);
  }
  for (const cid of generations ? [] : d.myChildren) {
    const c = P(cid);
    if (!c) continue;
    const other = d.parentsOf(cid).find((x) => x !== me.id);
    const key = other ?? "solo";
    let b = byKey.get(key);
    if (!b) {
      const head = other ? P(other) ?? null : null;
      b = { key, head, sub: head ? cap(wordOf(other!, cid) ?? "Progenitor") : "", dashed: false, kids: [] };
      branches.push(b);
      byKey.set(key, b);
    }
    b.kids.push(c);
  }
  return (
    <div className="flex flex-col rounded-[24px] bg-white px-3 pt-3.5 pb-4">
      {/* Padres (solo si los hay; se añaden con el botón) */}
      {d.myParents.length > 0 && (
        <>
          <Label>Tus padres</Label>
          <div className="mt-2 flex justify-center gap-3">
            {d.myParents.map((id) => {
              const p = P(id);
              return p ? <Bubble key={id} p={p} tone="parent" size={58} sub={cap(wordOf(id, me.id) ?? "Padre/madre")} onOpen={onOpen} helpers={helpersOf(id)} /> : null;
            })}
          </div>
          <div className="mx-auto mt-2 h-4 w-0.5 bg-[#E4E7EC]" aria-hidden="true" />
        </>
      )}

      {/* Tú, con tus hermanos a cada lado */}
      <div className="flex items-center justify-center gap-2">
        <div className="flex flex-1 flex-col items-end gap-2">
          {sidePartners.map((id) => {
            const p = P(id);
            return p ? <SiblingPill key={id} p={p} onOpen={onOpen} partner /> : null;
          })}
          {left.map((id) => {
            const p = P(id);
            return p ? <SiblingPill key={id} p={p} onOpen={onOpen} /> : null;
          })}
        </div>
        <div className="flex shrink-0 flex-col items-center">
          <span className="flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full bg-ink text-[23px] leading-none font-extrabold text-white">
            {me.name.trim().charAt(0).toUpperCase()}
            <span className="mt-1 text-[10.5px] text-[#C9CDD6]">TÚ</span>
          </span>
          {helpersOf(me.id).map((h) => (
            <button key={h.rel.id} onClick={() => onOpen(h.person)} className="mt-1.5 inline-flex h-7 items-center gap-1.5 rounded-full bg-[#FBF1D9] pr-2.5 pl-0.5 text-xs font-bold text-[#7A5408]">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[#A8740A]">{h.person.name.trim().charAt(0).toUpperCase()}</span>
              {h.person.name}
            </button>
          ))}
        </div>
        <div className="flex flex-1 flex-col items-start gap-2">
          {right.map((id) => {
            const p = P(id);
            return p ? <SiblingPill key={id} p={p} onOpen={onOpen} /> : null;
          })}
        </div>
      </div>
      {(d.siblings.length > 0 || sidePartners.length > 0) && (
        <p className="mt-1 text-center text-[11px] font-bold text-muted">
          a tu lado, {[sidePartners.length ? "tu pareja" : "", d.siblings.length ? "tus hermanos" : ""].filter(Boolean).join(" y ")}
        </p>
      )}

      {/* Parejas e hijos, o hijos y nietos */}
      {branches.length > 0 && (
        <>
          <div className="mx-auto mt-2 h-4 w-0.5 bg-[#E4E7EC]" aria-hidden="true" />
          <div className="mb-1"><Label>{generations ? "Tus hijos y tus nietos" : "Parejas e hijos"}</Label></div>
          <div className="-mx-3 overflow-x-auto px-3">
            <div className="mx-auto flex w-max min-w-full justify-center">
              {branches.map((b, i) => (
                <div key={b.key} className="relative flex flex-col items-center px-0.5 pt-3.5">
                  {branches.length > 1 && (
                    <span className="absolute top-0 h-0.5 bg-[#E4E7EC]" aria-hidden="true"
                      style={{ left: i === 0 ? "50%" : 0, right: i === branches.length - 1 ? "50%" : 0 }} />
                  )}
                  <span className="absolute top-0 left-1/2 h-3.5 w-0.5 -translate-x-1/2 bg-[#E4E7EC]" aria-hidden="true" />
                  {b.head ? (
                    <Bubble p={b.head} tone={b.tone ?? (b.dashed ? "ex" : "partner")} size={54} sub={b.sub} dashed={b.dashed} onOpen={onOpen} helpers={b.tone ? helpersOf(b.head.id) : undefined} />
                  ) : (
                    <div className="flex w-[104px] flex-col items-center text-center">
                      <span className="flex h-[54px] w-[54px] items-center justify-center rounded-full bg-bg text-xs font-bold text-muted">Solo tú</span>
                      <span className="mt-1.5 text-xs text-muted">Hijos solo tuyos</span>
                    </div>
                  )}
                  {b.tone && b.kids.length > 0 ? (
                    // Generaciones: los nietos en etiquetas compactas, bajo su padre o madre
                    <div className="mt-1 flex flex-col items-center gap-1.5">
                      <span className="h-3 w-0.5 bg-[#E4E7EC]" aria-hidden="true" />
                      {b.kids.map((k) => (
                        <button key={k.id} onClick={() => onOpen(k)} aria-label={`${k.name}, nieto/a`}
                          className="inline-flex h-9 w-[114px] items-center gap-1.5 rounded-full bg-[#E3F3F6] pr-2 pl-1 text-[12.5px] font-bold text-[#176B7A]">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[13px] font-extrabold text-[#1F8FA3]">{k.name.trim().charAt(0).toUpperCase()}</span>
                          <span className="truncate">{k.name}</span>
                        </button>
                      ))}
                    </div>
                  ) : b.kids.length > 0 ? (
                    b.kids.map((k) => (
                      <div key={k.id} className="flex flex-col items-center">
                        <span className="h-4 w-0.5 bg-[#E4E7EC]" aria-hidden="true" />
                        <Bubble p={k} tone={b.tone ? "grandchild" : "child"} size={b.tone ? 46 : 50} sub={b.tone ? "Nieto/a" : childSub(k)} onOpen={onOpen} helpers={helpersOf(k.id)} />
                        {(b.tone ? [] : d.childrenOf(k.id)).map((g) => {
                          const gp = P(g);
                          return gp ? (
                            <button key={g} onClick={() => onOpen(gp)} className="mt-1 inline-flex h-7 items-center gap-1.5 rounded-full bg-[#E3F3F6] pr-2.5 pl-0.5 text-xs font-bold text-[#176B7A]">
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[11px] font-extrabold">{gp.name.trim().charAt(0).toUpperCase()}</span>
                              {gp.name} · nieto/a
                            </button>
                          ) : null;
                        })}
                      </div>
                    ))
                  ) : !b.steps?.length ? (
                    <p className="mt-2 w-[100px] text-center text-xs text-muted">{b.tone ? "Sin hijos" : "Sin hijos en común"}</p>
                  ) : null}
                  {/* Hijos solo de tu pareja: con línea de puntos, porque no son tuyos */}
                  {b.steps?.map((k) => (
                    <div key={k.id} className="flex flex-col items-center">
                      <span className="h-4 w-0 border-l-2 border-dashed border-[#E4E7EC]" aria-hidden="true" />
                      <Bubble p={k} tone="child" size={46} sub={`Hijo/a de ${b.head?.name ?? ""}`} dashed onOpen={onOpen} />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <p className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1 border-t border-[#EEF0F3] pt-3 text-[11px] font-semibold text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2E9E6B]" />Usa la app</span>
        <span className="flex items-center gap-1.5"><span className="text-[13px] text-[#C0392B]">♥</span>Necesita cuidados</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#E8C36B]" />Os ayudan</span>
      </p>
    </div>
  );
}

function SiblingPill({ p, onOpen, partner }: { p: Person; onOpen: (p: Person) => void; partner?: boolean }) {
  const photo = usePhoto(p.photo);
  return (
    <button onClick={() => onOpen(p)} aria-label={`${p.name}, ${partner ? "pareja" : "hermano/a"}`}
      className={`inline-flex h-9 max-w-[124px] items-center gap-2 rounded-full pr-3 pl-1 text-[13px] font-bold ${partner ? "bg-[#FBEAF1] text-[#9C2F5C]" : "bg-[#E6F4EC] text-[#1F6B49]"}`}>
      <span className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[13px] font-extrabold ${partner ? "text-[#C9447A]" : "text-[#2E8F63]"}`}>
        {photo ? <img src={photo} alt="" className="h-full w-full rounded-full object-cover" /> : p.name.trim().charAt(0).toUpperCase()}
        {p.user_id && <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#2E9E6B]" />}
      </span>
      <span className="truncate">{p.name}</span>
    </button>
  );
}

type AddKind = "child" | "stepchild" | "partner" | "parent" | "sibling" | "other";
const ADD_OPTIONS: { kind: AddKind; icon: string; title: string; help: string }[] = [
  { kind: "child", icon: "👶", title: "Un hijo o hija", help: "Su calendario, colegio, salud…" },
  { kind: "stepchild", icon: "🧒", title: "Un hijo o hija de mi pareja", help: "No es tuyo, pero lo compartís con su otro padre o madre" },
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
  const [ofPartner, setOfPartner] = useState<string>(d.partners.find((x) => x.rel.status !== "separated")?.id ?? d.partners[0]?.id ?? "");
  const [partnerWord, setPartnerWord] = useState("mamá");
  const [exName, setExName] = useState("");
  const [myLabel, setMyLabel] = useState("");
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
      } else if (kind === "stepchild") {
        if (!ofPartner) throw new Error("Primero añade a tu pareja.");
        const child = await rpc("create_person", { p_name: name, p_birthdate: birthdate || null, p_is_child: true });
        try {
          await rel("parent", ofPartner, child, { p_word: partnerWord });
        } catch {
          const pn = net.people.get(ofPartner)?.name ?? "tu pareja";
          throw new Error(`${pn} ya usa la app: que añada a su hijo desde su móvil y te apunte a ti como «Otra persona». Así lo decide ella.`);
        }
        if (exName.trim()) {
          const ex = await rpc("create_person", { p_name: exName, p_birthdate: null, p_is_child: false });
          await rel("parent", ex, child, { p_word: partnerWord === "mamá" ? "papá" : "mamá" });
        }
        await rel("other", me.id, child, { p_label: myLabel.trim() || `Pareja de ${partnerWord}`, p_access: access });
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
    stepchild: "Hijo o hija de tu pareja",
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
            placeholder={kind === "child" || kind === "stepchild" ? "Ej. Leo" : kind === "parent" ? "Ej. Aldo" : kind === "other" ? "Ej. Rosa" : "Ej. Irene"} />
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

        {kind === "stepchild" && (
          d.partners.length === 0 ? (
            <p className="-mt-2 text-sm text-muted">Primero añade a tu pareja; luego podrás añadir a sus hijos.</p>
          ) : (
            <>
              <Field label="Fecha de nacimiento (opcional)">
                <Input type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} />
              </Field>
              <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                <Field label="Es hijo/a de">
                  <Select value={ofPartner} onChange={(e) => setOfPartner(e.target.value)}>
                    {d.partners.map(({ id }) => <option key={id} value={id}>{net.people.get(id)?.name}</option>)}
                  </Select>
                </Field>
                <Field label="Que es su…">
                  <Select value={partnerWord} onChange={(e) => setPartnerWord(e.target.value)}>
                    {WORDS_PARENT.map((w) => <option key={w} value={w}>{w}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label={`Su ${partnerWord === "mamá" ? "padre" : "madre"} (opcional)`}>
                <Input value={exName} onChange={(e) => setExName(e.target.value)} maxLength={60} placeholder="Ej. Marco" />
              </Field>
              <Field label="Tú eres para él/ella…">
                <Input value={myLabel} onChange={(e) => setMyLabel(e.target.value)} maxLength={30} placeholder={`Pareja de ${partnerWord}`} />
              </Field>
              <Field label="¿Qué puedes ver tú?">
                <Select value={access} onChange={(e) => setAccess(e.target.value as typeof access)}>
                  <option value="full">Todo, como en casa</option>
                  <option value="care">Calendario, salud y diario</option>
                  <option value="calendar">Solo el calendario</option>
                </Select>
              </Field>
              <p className="-mt-2 text-xs text-muted">
                La custodia y los gastos son entre {net.people.get(ofPartner)?.name ?? "tu pareja"} y {exName.trim() || "su otro progenitor"}. Tú lo ves en tu calendario y puedes llevarle o recogerle.
              </p>
            </>
          )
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
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const partnerRel = d.partners.find((x) => x.id === person.id)?.rel;
  const isMyParent = d.myParents.includes(person.id);
  const isMyChild = d.myChildren.includes(person.id);
  // El otro progenitor de un hijo tuyo (se puede cambiar)
  const otherRel = isMyChild ? net.relations.find((r) => r.kind === "parent" && r.b === person.id && r.a !== me.id) : undefined;
  const [otherParent, setOtherParent] = useState<string>(otherRel?.a ?? "none");
  const myWord = net.relations.find((r) => r.kind === "parent" && r.a === me.id && r.b === person.id)?.word ?? "papá";
  const otherOptions = [
    ...d.partners.map((x) => ({ id: x.id, label: `${net.people.get(x.id)?.name ?? ""}${x.rel.status === "separated" ? " (expareja)" : ""}` })),
    ...(otherRel && !d.partners.some((x) => x.id === otherRel.a) ? [{ id: otherRel.a, label: net.people.get(otherRel.a)?.name ?? "" }] : []),
  ];
  async function changeOtherParent() {
    // Primero se quita el anterior y se pone el nuevo; si falla, se vuelve a poner el anterior
    if (otherRel) await call("remove_relation", { p_id: otherRel.id });
    if (otherParent !== "none") {
      try {
        await call("add_relation", { p_kind: "parent", p_a: otherParent, p_b: person.id, p_word: myWord === "papá" ? "mamá" : "papá" });
      } catch (e) {
        if (otherRel) await call("add_relation", { p_kind: "parent", p_a: otherRel.a, p_b: person.id, p_word: otherRel.word });
        throw e;
      }
    }
  }
  const mine = net.relations.filter((r) => (r.a === person.id && r.b === me.id) || (r.b === person.id && r.a === me.id) || (r.kind === "other" && r.a === person.id));
  const sharedKids = partnerRel ? d.myChildren.filter((c) => d.parentsOf(c).includes(person.id)) : [];
  const canEdit = !person.user_id;
  // Los círculos de esta persona (el suyo de niño, o su cuidado) donde tú estás
  const [itsCircles, setItsCircles] = useState<{ id: string; name: string; childId: string; kind: string }[]>([]);
  useEffect(() => {
    supabase
      .from("children")
      .select("id, family_id, families(name, kind)")
      .eq("person_id", person.id)
      .then(({ data }) =>
        setItsCircles(
          (data ?? [])
            .map((x) => {
              const f = x.families as unknown as { name: string; kind: string } | null;
              return { id: x.family_id as string, name: f?.name ?? person.name, childId: x.id as string, kind: f?.kind ?? "kids" };
            })
            // Un solo botón por círculo (aunque esté apuntado dos veces)
            .filter((c, i, all) => all.findIndex((o) => o.id === c.id || (o.kind === c.kind && o.name === c.name)) === i),
        ),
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
    setCode(data as string);
    const relText = isMyChild ? `${person.name}` : partnerRel ? "nuestros hijos" : isMyParent ? "la familia" : "la familia";
    const text = `${me.name} te ha añadido en App Familia para organizar ${relText}. Entra aquí, crea tu cuenta y confirma: ${url}\n\nSi ya tienes cuenta, también puedes escribir este código en la app (Inicio › «Tengo un código»): ${data as string}`;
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
        {(canEdit || person.id === me.id) && <PhotoPicker person={person} onChanged={onChanged} />}
        {itsCircles.map((c) => (
          <div key={c.id} className="flex flex-col gap-2">
            <Button onClick={() => onCircle(c.id)}>{c.kind === "care" ? "Abrir su cuidado" : "Abrir su día y su semana"} ›</Button>
            {/* Recarga completa a propósito: así la app abre la ficha ya dentro de su círculo */}
            {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
            <button onClick={() => { setActiveFamily(c.id); window.location.assign(`/ficha?id=${c.childId}`); }}
              className="flex h-12 items-center justify-center rounded-xl bg-white text-[15px] font-bold">
              Ver su ficha: salud{c.kind === "care" ? ", medicación" : ", cole"}… ›
            </button>
          </div>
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
            {code && (
              <p className="rounded-xl bg-bg py-2.5 text-center text-xl font-extrabold tracking-[0.3em]" aria-label={`Código ${code}`}>{code}</p>
            )}
            {link && <p className="break-all text-xs text-muted">{link}</p>}
          </Card>
        )}
        {person.user_id && <p className="text-sm font-bold text-pet-ink">✓ {person.name} ya usa la app</p>}

        {isMyChild && (
          <Card className="flex flex-col gap-2">
            <p className="text-sm font-bold">Su otro progenitor</p>
            <Select value={otherParent} onChange={(e) => setOtherParent(e.target.value)} aria-label="Su otro progenitor">
              {otherOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              <option value="none">Nadie / sin poner</option>
            </Select>
            {otherParent !== (otherRel?.a ?? "none") && (
              <Button disabled={busy} onClick={() => run(changeOtherParent)}>Guardar</Button>
            )}
            <p className="text-xs text-muted">Para elegir a alguien que no sale, añádelo antes como pareja o expareja.</p>
          </Card>
        )}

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

/** Foto dentro de un círculo del dibujo (si la persona tiene) */
function SvgPhoto({ id, x, y, r, path }: { id: string; x: number; y: number; r: number; path?: string | null }) {
  const url = usePhoto(path);
  if (!url) return null;
  const cid = `ph-${id.replace(/[^a-zA-Z0-9-]/g, "")}`;
  return (
    <>
      <clipPath id={cid}><circle cx={x} cy={y} r={r} /></clipPath>
      <image href={url} x={x - r} y={y - r} width={r * 2} height={r * 2} clipPath={`url(#${cid})`} preserveAspectRatio="xMidYMid slice" />
    </>
  );
}

/** Foto de perfil: verla, ponerla o quitarla */
function PhotoPicker({ person, onChanged }: { person: Person; onChanged: () => void }) {
  const url = usePhoto(person.photo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function pick(file?: File) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await uploadPhoto(person.id, file, person.photo);
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex items-center gap-3.5">
      <span className="flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-mama-soft text-3xl font-extrabold text-mama-ink">
        {url ? <img src={url} alt={`Foto de ${person.name}`} className="h-full w-full object-cover" /> : person.name.trim().charAt(0).toUpperCase()}
      </span>
      <div className="flex flex-col items-start gap-1">
        <label className="flex h-10 cursor-pointer items-center rounded-full bg-white px-4 text-[13px] font-bold">
          {busy ? "Subiendo…" : url ? "Cambiar foto" : "📷 Poner foto"}
          <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {url && !busy && (
          <button onClick={async () => { await removePhoto(person.id, person.photo!); onChanged(); }} className="px-1 text-xs font-bold text-muted">Quitar foto</button>
        )}
        {error && <p className="text-xs font-bold text-alert-ink">{error}</p>}
      </div>
    </div>
  );
}
