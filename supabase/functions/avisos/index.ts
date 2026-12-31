// =====================================================================
// App Familia · función «avisos» (Supabase Edge Function, Deno)
//
// 1) La app la llama después de un mensaje, gasto, cambio o evento nuevo
//    → avisa al resto de la familia.
// 2) Una tarea programada la llama cada tarde → recordatorios de mañana
//    (cambio de casa, cosas para llevar y citas).
//
// Secretos necesarios (Edge Functions → Secrets):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, CRON_SECRET
// =====================================================================

import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
// Clave de servidor: primero las claves nuevas (SUPABASE_SECRET_KEYS, un JSON), si no la antigua
function serverKey() {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const first = keys.default ?? Object.values(keys)[0];
    if (typeof first === "string" && first) return first;
  } catch {
    /* sin claves nuevas */
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}
const SERVICE_KEY = serverKey();
const APP_NAME = Deno.env.get("APP_NAME") ?? "App Familia";
const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

webpush.setVapidDetails(
  `mailto:${Deno.env.get("VAPID_EMAIL") ?? "avisos@trecchi.com"}`,
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Pref = "messages" | "expenses" | "changes" | "calendar" | "reminders" | "meds" | "soon";
type Member = { user_id: string; display_name: string; role: string; access: string; notify_prefs: Record<string, boolean> | null };
type Payload = { title: string; body: string; url: string; tag?: string };

// ---------- Envío ----------

async function membersOf(familyId: string): Promise<Member[]> {
  const { data } = await db
    .from("family_members")
    .select("user_id, display_name, role, access, notify_prefs")
    .eq("family_id", familyId)
    .order("created_at");
  return (data ?? []) as Member[];
}

// Para los turnos: también los hermanos sin app (no reciben avisos, pero el turno es suyo)
async function carersOf(f: { id: string; kind: string }, members: Member[]): Promise<Member[]> {
  if (f.kind !== "care") return members;
  const { data } = await db.rpc("care_helpers", { fam: f.id });
  // deno-lint-ignore no-explicit-any
  const extra = ((data ?? []) as any[])
    .filter((p) => !members.some((m) => m.user_id === p.id))
    .map((p) => ({ user_id: p.id, display_name: p.name, role: "cuida", access: "full", noApp: true }) as unknown as Member);
  return [...members, ...extra];
}

// Nombre de la familia, para que quien está en varias sepa de cuál es el aviso
const familyNames = new Map<string, string>();
async function familyName(familyId: string) {
  if (!familyNames.has(familyId)) {
    const { data } = await db.from("families").select("name").eq("id", familyId).single();
    familyNames.set(familyId, data?.name ?? APP_NAME);
  }
  return familyNames.get(familyId)!;
}

type Sub = { endpoint: string; p256dh: string; auth: string };
type SendError = { host: string; code: number | null; detail: string };

/** Envía a una lista de móviles. Borra los que ya no existen y devuelve los errores */
async function sendSubs(subs: Sub[], payload: Payload) {
  let sent = 0;
  const errors: SendError[] = [];
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 60 * 12, urgency: "high" },
        );
        sent++;
      } catch (e) {
        const err = e as { statusCode?: number; body?: string; message?: string };
        const code = err.statusCode ?? null;
        const host = new URL(s.endpoint).host;
        const detail = String(err.body || err.message || e).slice(0, 300);
        console.error(`Aviso no enviado a ${host}: ${code} ${detail}`);
        errors.push({ host, code, detail });
        if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
      }
    }),
  );
  return { sent, errors };
}

async function sendTo(familyId: string, recipients: Member[], pref: Pref, payload: Payload) {
  const ids = recipients.filter((m) => m.notify_prefs?.[pref] !== false).map((m) => m.user_id);
  if (ids.length === 0) return 0;
  // Los móviles son de la persona: le llegan los avisos de todas sus familias
  const { data: subs } = await db.from("push_subscriptions").select("*").in("user_id", ids);
  payload = { ...payload, title: `${payload.title} · ${await familyName(familyId)}` };
  return (await sendSubs((subs ?? []) as Sub[], payload)).sent;
}

/** Aviso de prueba a un móvil concreto de quien lo pide */
async function testPush(userId: string, endpoint: string) {
  const { data: subs } = await db.from("push_subscriptions").select("*").eq("user_id", userId).eq("endpoint", endpoint);
  if (!subs || subs.length === 0) return json({ sent: 0, registered: false, errors: [] });
  const r = await sendSubs(subs as Sub[], {
    title: "Aviso de prueba",
    body: "Si ves esto, los avisos funcionan en este móvil.",
    url: "/ajustes",
    tag: "prueba",
  });
  return json({ ...r, registered: true });
}

// ---------- Fechas (hora de Madrid) ----------

const todayMadrid = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
const utc = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const addDays = (s: string, n: number) => new Date(utc(s) + n * 86400000).toISOString().slice(0, 10);
const nice = (s: string) =>
  new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(utc(s));
const euro = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);

const PRESETS: Record<string, string> = {
  alternate_weeks: "AAAAAAABBBBBBB",
  alternate_weekends: "AAAABBBAAAAAAA",
  "2-2-3": "AABBAAABBAABBB",
  "2-2-5-5": "AABBAAAAABBBBB",
  sole: "AAAAAAAAAAAAAA",
};

// Cuidado de un mayor: quién tiene el turno un día (mismo cálculo que la app)
// deno-lint-ignore no-explicit-any
function turnOn(f: any, members: Member[], day: string, changes: any[] = []): Member | null {
  if (f.kind !== "care" || !f.care_turn_days || !f.care_anchor) return null;
  const ch = changes.find((c) => c.status === "approved" && c.start_date <= day && day <= c.end_date);
  const cover = ch && members.find((m) => m.user_id === ch.covered_by);
  if (cover) return cover;
  const carers = members.filter((m) => m.role !== "otro" && m.access === "full");
  const order: string[] = f.care_rotation ?? [];
  const list = [
    ...(order.map((id) => carers.find((m) => m.user_id === id)).filter(Boolean) as Member[]),
    ...carers.filter((m) => !order.includes(m.user_id)),
  ];
  if (list.length === 0) return null;
  const diff = Math.round((utc(day) - utc(f.care_anchor)) / 86400000);
  const k = Math.floor(diff / f.care_turn_days);
  return list[((k % list.length) + list.length) % list.length];
}

// deno-lint-ignore no-explicit-any
function guardianOn(f: any, changes: any[], day: string): string | null {
  const ch = changes.find((c) => c.start_date <= day && day <= c.end_date);
  if (ch) return ch.guardian;
  if (f.custody_type === "none" || !f.custody_anchor || !f.custody_first) return null;
  const cycle = f.custody_cycle || PRESETS[f.custody_type];
  if (!cycle || cycle.length !== 14) return null;
  const diff = Math.round((utc(day) - utc(f.custody_anchor)) / 86400000);
  const idx = ((diff % 14) + 14) % 14;
  return cycle[idx] === "A" ? f.custody_first : f.custody_first === "mama" ? "papa" : "mama";
}

// ---------- Avisos al momento ----------

async function onEvent(callerId: string, type: string, id: string) {
  const tables: Record<string, string> = {
    message: "messages",
    expense: "expenses",
    expense_answer: "expenses",
    change: "custody_changes",
    change_answer: "custody_changes",
    event: "events",
    turn_change: "turn_changes",
    turn_change_answer: "turn_changes",
  };
  const table = tables[type];
  if (!table) return json({ error: "Tipo desconocido" }, 400);
  const { data: row } = await db.from(table).select("*").eq("id", id).single();
  if (!row) return json({ error: "No encontrado" }, 404);

  const members = await membersOf(row.family_id);
  const caller = members.find((m) => m.user_id === callerId);
  if (!caller) return json({ error: "No perteneces a esta familia" }, 403);

  const others = members.filter((m) => m.user_id !== callerId);
  const parents = others.filter((m) => m.role !== "otro" && m.access === "full");
  const nameOf = (uid: string) => members.find((m) => m.user_id === uid)?.display_name ?? "Alguien";
  const guardianName = (g: string) => members.find((m) => m.role === g)?.display_name ?? (g === "mama" ? "mamá" : "papá");
  let sent = 0;

  if (type === "message" && row.sender === callerId) {
    sent = await sendTo(row.family_id, others.filter((m) => m.access === "full"), "messages", {
      title: caller.display_name,
      body: row.body || "📷 Foto",
      url: "/mensajes",
      tag: `msg-${row.family_id}`,
    });
  } else if (type === "expense" && row.created_by === callerId && row.status === "pending") {
    sent = await sendTo(row.family_id, parents, "expenses", {
      title: row.is_settlement ? "Confirma un pago" : "Gasto por aprobar",
      body: row.is_settlement ? `${caller.display_name} te ha enviado ${euro(Number(row.amount))}` : `${row.concept} · ${euro(Number(row.amount))} · pagó ${nameOf(row.paid_by)}`,
      url: "/gastos",
    });
  } else if (type === "expense_answer" && row.created_by !== callerId && row.status !== "pending") {
    const ok = row.status === "approved";
    sent = await sendTo(row.family_id, members.filter((m) => m.user_id === row.created_by), "expenses", {
      title: row.is_settlement ? (ok ? "Pago confirmado" : "Pago no recibido") : ok ? "Gasto aprobado" : "Gasto rechazado",
      body: `${row.concept} · ${euro(Number(row.amount))} · por ${caller.display_name}`,
      url: "/gastos",
    });
  } else if (type === "change" && row.requested_by === callerId && row.status === "pending") {
    const range = row.start_date === row.end_date ? nice(row.start_date) : `${nice(row.start_date)} – ${nice(row.end_date)}`;
    sent = await sendTo(row.family_id, parents, "changes", {
      title: "Propuesta de cambio de custodia",
      body: `${caller.display_name} propone: ${range} con ${guardianName(row.guardian)}${row.reason ? ` (${row.reason})` : ""}`,
      url: "/calendario",
    });
  } else if (type === "change_answer" && row.requested_by !== callerId && row.status !== "pending") {
    sent = await sendTo(row.family_id, members.filter((m) => m.user_id === row.requested_by), "changes", {
      title: row.status === "approved" ? "Cambio aceptado" : "Cambio rechazado",
      body: `${caller.display_name} ha ${row.status === "approved" ? "aceptado" : "rechazado"} el cambio del ${nice(row.start_date)}`,
      url: "/calendario",
    });
  } else if (type === "turn_change" && row.requested_by === callerId && row.status === "pending") {
    sent = await sendTo(row.family_id, parents, "changes", {
      title: "Cambio de turno",
      body: `${caller.display_name} pide que ${row.covered_by === callerId ? "cuide él/ella" : nameOf(row.covered_by)} ${row.start_date === row.end_date ? `el ${nice(row.start_date)}` : `del ${nice(row.start_date)} al ${nice(row.end_date)}`}${row.reason ? ` · ${row.reason}` : ""}`,
      url: "/calendario",
    });
  } else if (type === "turn_change_answer" && row.requested_by !== callerId && row.status !== "pending") {
    sent = await sendTo(row.family_id, members.filter((m) => m.user_id === row.requested_by), "changes", {
      title: row.status === "approved" ? "Cambio de turno aceptado" : "Cambio de turno rechazado",
      body: `${caller.display_name} ha dicho ${row.status === "approved" ? "que sí" : "que no puede"} al cambio del ${nice(row.start_date)}`,
      url: "/calendario",
    });
  } else if (type === "event" && row.created_by === callerId) {
    sent = await sendTo(row.family_id, others.filter((m) => ["full", "care", "calendar"].includes(m.access)), "calendar", {
      title: "Nuevo en el calendario",
      body: `${row.title} · ${nice(row.date)}${row.time ? ` ${row.time}` : ""}`,
      url: "/calendario",
    });
  }
  return json({ sent });
}

// ---------- Recordatorios de cada tarde ----------

// ---------- Tomas de medicación (cada 15 minutos) ----------

/** Hora de Madrid ahora, en minutos desde medianoche */
const minutesMadrid = () => {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hour12: false })
    .format(new Date())
    .split(":")
    .map(Number);
  return (h % 24) * 60 + m;
};
const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

/** Quien le tiene hoy (turno o custodia) y los cuidadores; si no se sabe, todos los de casa */
// deno-lint-ignore no-explicit-any
async function whoHasThemToday(f: any, members: Member[], today: string): Promise<Member[]> {
  let holder: Member | null = null;
  if (f.kind === "care") {
    const { data: tch } = await db.from("turn_changes").select("*").eq("family_id", f.id).eq("status", "approved");
    holder = turnOn(f, await carersOf(f, members), today, tch ?? []);
    // Si le toca a alguien sin app, avisa a todos los que cuidan
    if (holder && (holder as { noApp?: boolean }).noApp) holder = null;
  } else {
    const { data: changes } = await db.from("custody_changes").select("*").eq("family_id", f.id).eq("status", "approved");
    const g = guardianOn(f, changes ?? [], today);
    holder = g ? members.find((m) => m.role === g && m.access === "full") ?? null : null;
  }
  const carers = members.filter((m) => m.access === "care");
  return holder ? [holder, ...carers.filter((c) => c.user_id !== holder!.user_id)] : members.filter((m) => m.access === "full" || m.access === "care");
}

/** Lo que hay un día (con lo que se repite, el horario de cada día y los cambios de ese día) */
// deno-lint-ignore no-explicit-any
function eventsOn(all: any[], day: string) {
  const wd = ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1; // 1 = lunes … 7 = domingo
  return all
    .filter((e) =>
      e.repeat_weekdays?.length
        ? e.date <= day && (!e.repeat_until || e.repeat_until >= day) && e.repeat_weekdays.includes(wd) && !e.exceptions?.[day]?.cancel
        : e.date === day,
    )
    .map((e) => {
      const ex = e.exceptions?.[day] ?? {};
      const slot = e.repeat_times?.[String(wd)] ?? {};
      return {
        ...e,
        time: ex.time ?? slot.time ?? e.time,
        location: ex.location ?? e.location,
        assigned_to: ex.lleva ?? slot.lleva ?? e.assigned_to,
        pickup_by: ex.recoge ?? slot.recoge ?? e.pickup_by,
      };
    })
    .sort((x, y) => (x.time ?? "").localeCompare(y.time ?? ""));
}

// ---------- Media hora antes de cada actividad ----------
async function soon(nowMin: number) {
  const today = todayMadrid();
  // Las que empiezan entre 30 y 44 minutos desde este cuarto de hora
  const from = Math.floor(nowMin / 15) * 15 + 30;
  if (from >= 24 * 60) return 0;
  const { data: all } = await db
    .from("events")
    .select("id, family_id, title, time, child_id, date, repeat_weekdays, repeat_until, repeat_times, exceptions, location, assigned_to, pickup_by");
  const due = eventsOn(all ?? [], today).filter((e) => e.time && toMin(e.time) >= from && toMin(e.time) < from + 15);
  let sent = 0;
  for (const e of due) {
    const { data: f } = await db.from("families").select("*").eq("id", e.family_id).single();
    if (!f) continue;
    const members = await membersOf(e.family_id);
    const { data: c } = e.child_id ? await db.from("children").select("name").eq("id", e.child_id).single() : { data: null };
    const recipients = await whoHasThemToday(f, members, today);
    sent += await sendTo(e.family_id, recipients, "soon", {
      title: `⏰ ${e.time} · ${e.title}${c?.name ? ` (${c.name})` : ""}`,
      body: [e.location && `📍 ${e.location}`, e.assigned_to && `Lleva ${e.assigned_to}`, e.pickup_by && `recoge ${e.pickup_by}`].filter(Boolean).join(" · ") || "Empieza en media hora",
      url: "/hoy",
      tag: `soon-${e.id}-${today}`,
    });
  }
  return sent;
}

async function meds(nowMin = minutesMadrid()) {
  const today = todayMadrid();
  // Ventana de este cuarto de hora: de :00 a :14, de :15 a :29…
  const from = Math.floor(nowMin / 15) * 15;
  const { data: records } = await db
    .from("health_records")
    .select("id, family_id, child_id, pet_id, title, dose, times, date, end_date")
    .eq("kind", "medicacion")
    .not("times", "is", null);
  const due = (records ?? []).filter(
    (r) =>
      (!r.date || r.date <= today) &&
      (!r.end_date || r.end_date >= today) &&
      (r.times ?? []).some((t: string) => toMin(t) >= from && toMin(t) < from + 15),
  );
  let sent = 0;
  for (const r of due) {
    const { data: f } = await db.from("families").select("*").eq("id", r.family_id).single();
    if (!f) continue;
    const members = await membersOf(r.family_id);
    const recipients = await whoHasThemToday(f, members, today);
    let who = "";
    if (r.child_id) {
      const { data: c } = await db.from("children").select("name").eq("id", r.child_id).single();
      who = c?.name ?? "";
    } else if (r.pet_id) {
      const { data: p } = await db.from("pets").select("name").eq("id", r.pet_id).single();
      who = p?.name ?? "";
    }
    const time = (r.times as string[]).find((t) => toMin(t) >= from && toMin(t) < from + 15);
    sent += await sendTo(r.family_id, recipients, "meds", {
      title: `💊 ${time} · ${who || "Medicación"}`,
      body: `${r.title}${r.dose ? `, ${r.dose}` : ""}`,
      url: r.pet_id ? `/mascota?id=${r.pet_id}` : `/ficha?id=${r.child_id}`,
      tag: `med-${r.id}-${time}`,
    });
  }
  sent += await soon(nowMin);
  return json({ sent, due: due.length, window: `${String(Math.floor(from / 60)).padStart(2, "0")}:${String(from % 60).padStart(2, "0")}` });
}

async function daily() {
  const today = todayMadrid();
  const tomorrow = addDays(today, 1);
  const { data: families } = await db.from("families").select("*");
  let sent = 0;

  for (const f of families ?? []) {
    const members = await membersOf(f.id);
    const people = members.filter((m) => ["full", "care", "calendar"].includes(m.access));
    if (people.length === 0) continue;
    const guardianName = (g: string) => members.find((m) => m.role === g)?.display_name ?? (g === "mama" ? "mamá" : "papá");

    // Cuidado de un mayor: ¿mañana cambia el turno?
    if (f.kind === "care") {
      const { data: tch } = await db.from("turn_changes").select("*").eq("family_id", f.id).eq("status", "approved");
      const carers = await carersOf(f, members);
      const now = turnOn(f, carers, today, tch ?? []);
      const next = turnOn(f, carers, tomorrow, tch ?? []);
      if (now && next && now.user_id !== next.user_id) {
        const { data: kids } = await db.from("children").select("name").eq("family_id", f.id);
        const person = (kids ?? []).map((k) => k.name).join(" y ") || "la persona que cuidáis";
        sent += await sendTo(f.id, [next], "reminders", {
          title: "Mañana empieza tu turno",
          body: `Te toca cuidar de ${person}${f.care_turn_days > 1 ? ` durante ${f.care_turn_days === 7 ? "una semana" : `${f.care_turn_days} días`}` : ""}.`,
          url: "/",
          tag: `turn-${f.id}`,
        });
        sent += await sendTo(f.id, [now], "reminders", {
          title: "Mañana termina tu turno",
          body: `Le toca a ${next.display_name}. Si hay algo que contarle, déjalo en el diario.`,
          url: "/",
          tag: `turn-${f.id}`,
        });
      }
    }

    // ¿Mañana cambian de casa?
    const { data: changes } = await db.from("custody_changes").select("*").eq("family_id", f.id).eq("status", "approved");
    const gToday = guardianOn(f, changes ?? [], today);
    const gTomorrow = guardianOn(f, changes ?? [], tomorrow);
    if (gToday && gTomorrow && gToday !== gTomorrow) {
      const { data: pack } = await db.from("tasks").select("title").eq("family_id", f.id).eq("kind", "pack").eq("done", false);
      const items = (pack ?? []).map((p) => p.title);
      sent += await sendTo(f.id, people, "reminders", {
        title: "Mañana, cambio de casa",
        body: `Pasan con ${guardianName(gTomorrow)}${f.handover_time ? ` a las ${f.handover_time}` : ""}.${items.length ? ` Para llevar: ${items.slice(0, 5).join(", ")}.` : ""}`,
        url: "/",
        tag: `handover-${f.id}`,
      });
    }

    // Citas y planes de mañana
    // (incluye las que se repiten cada semana, como las extraescolares)
    const { data: allEvents } = await db
      .from("events")
      .select("title, time, child_id, date, repeat_weekdays, repeat_until, repeat_times, exceptions, location, assigned_to, pickup_by")
      .eq("family_id", f.id);
    const events = eventsOn(allEvents ?? [], tomorrow);

    // Deberes para mañana sin hacer
    const { data: hw } = await db.from("tasks").select("title").eq("family_id", f.id).eq("kind", "homework").eq("done", false).eq("due_date", tomorrow);
    if (hw?.length) {
      sent += await sendTo(f.id, members.filter((m) => m.access === "full" || m.access === "care"), "reminders", {
        title: `📚 Deberes para mañana`,
        body: hw.map((h) => h.title).slice(0, 5).join(" · "),
        url: "/hoy",
        tag: `hw-${f.id}-${tomorrow}`,
      });
    }
    if (events.length > 0) {
      const { data: kids } = await db.from("children").select("id, name").eq("family_id", f.id);
      const kid = (id: string | null) => kids?.find((k) => k.id === id)?.name;
      const lines = events.slice(0, 4).map((e) => `${e.time ? `${e.time} ` : ""}${e.title}${kid(e.child_id) ? ` (${kid(e.child_id)})` : ""}${e.location ? ` · ${e.location}` : ""}`);
      sent += await sendTo(f.id, people, "reminders", {
        title: events.length === 1 ? "Mañana tenéis…" : `Mañana: ${events.length} cosas`,
        body: lines.join(" · ") + (events.length > 4 ? " …" : ""),
        url: "/calendario",
        tag: `tomorrow-${f.id}`,
      });
    }
  }
  return json({ sent, today, tomorrow });
}

// ---------- Entrada ----------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!SERVICE_KEY) return json({ error: "Falta la clave de servicio en la función" }, 500);
  try {
    const body = await req.json().catch(() => ({}));

    if (body.type === "meds") {
      if (req.headers.get("x-cron-secret") !== Deno.env.get("CRON_SECRET")) return json({ error: "No autorizado" }, 401);
      return await meds();
    }
    if (body.type === "daily") {
      if (req.headers.get("x-cron-secret") !== Deno.env.get("CRON_SECRET")) return json({ error: "No autorizado" }, 401);
      return await daily();
    }

    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: auth, error: authError } = await db.auth.getUser(token);
    if (!auth?.user) {
      console.error(`Llamada sin sesión válida (${body.type}): ${authError?.message ?? "sin token"}`);
      return json({ error: "No autorizado" }, 401);
    }
    if (body.type === "test") return await testPush(auth.user.id, String(body.endpoint ?? ""));
    return await onEvent(auth.user.id, String(body.type), String(body.id));
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
