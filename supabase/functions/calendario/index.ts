// =====================================================================
// App Familia · función «calendario» (Supabase Edge Function, Deno)
//
// Enlace secreto para ver tus círculos en Google Calendar o en el
// calendario del iPhone:  …/functions/v1/calendario?t=TU_ENLACE
// Al crearla: desactivar «Verify JWT» (los calendarios no inician sesión;
// la seguridad es el enlace secreto, que se puede cambiar desde la app).
// =====================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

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
const db = createClient(Deno.env.get("SUPABASE_URL")!, serverKey(), { auth: { persistSession: false } });
const APP_NAME = Deno.env.get("APP_NAME") ?? "App Familia";

const utc = (s: string) => Date.parse(`${s}T00:00:00Z`);
const addDays = (s: string, n: number) => new Date(utc(s) + n * 86400000).toISOString().slice(0, 10);
const todayMadrid = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());

// Texto seguro para .ics
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
// Líneas de 75 caracteres como pide el formato
const fold = (line: string) => {
  const out: string[] = [];
  for (let i = 0; i < line.length; i += 73) out.push((i ? " " : "") + line.slice(i, i + 73));
  return out.join("\r\n");
};
const ymd = (s: string) => s.replaceAll("-", "");
const hm = (t: string) => t.replace(":", "").padEnd(4, "0") + "00";

// deno-lint-ignore no-explicit-any
function occurrences(e: any, from: string, to: string) {
  const out: { day: string; time: string | null; end: string | null; location: string | null; lleva: string | null; recoge: string | null; note: string | null }[] = [];
  const push = (day: string) => {
    const wd = ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
    const ex = e.exceptions?.[day] ?? {};
    if (ex.cancel) return;
    const slot = e.repeat_times?.[String(wd)] ?? {};
    out.push({
      day,
      time: ex.time ?? slot.time ?? e.time,
      end: ex.end ?? slot.end ?? e.end_time,
      location: ex.location ?? e.location,
      lleva: ex.lleva ?? slot.lleva ?? e.assigned_to,
      recoge: ex.recoge ?? slot.recoge ?? e.pickup_by,
      note: ex.note ?? e.notes,
    });
  };
  if (!e.repeat_weekdays?.length) {
    if (e.date >= from && e.date <= to) push(e.date);
    return out;
  }
  const end = e.repeat_until && e.repeat_until < to ? e.repeat_until : to;
  for (let d = e.date > from ? e.date : from; d <= end; d = addDays(d, 1)) {
    const wd = ((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
    if (e.repeat_weekdays.includes(wd)) push(d);
  }
  return out;
}

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get("t") ?? "";
  if (!/^[0-9a-f]{32,64}$/.test(token)) return new Response("Enlace no válido", { status: 404 });
  const { data: tk } = await db.from("calendar_tokens").select("user_id").eq("token", token).maybeSingle();
  if (!tk) return new Response("Enlace no válido o cambiado", { status: 404 });

  const { data: mine } = await db.from("family_members").select("family_id, access").eq("user_id", tk.user_id);
  const fams = (mine ?? []).filter((m) => ["full", "care", "calendar"].includes(m.access)).map((m) => m.family_id);
  const from = addDays(todayMadrid(), -30);
  const to = addDays(todayMadrid(), 400);

  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//${APP_NAME}//ES`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(APP_NAME)}`, "X-WR-TIMEZONE:Europe/Madrid", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H",
  ];
  if (fams.length) {
    const [{ data: families }, { data: kids }, { data: events }] = await Promise.all([
      db.from("families").select("id, name").in("id", fams),
      db.from("children").select("id, name").in("family_id", fams),
      db.from("events").select("*").in("family_id", fams),
    ]);
    const famName = (id: string) => families?.find((f) => f.id === id)?.name ?? "";
    const kid = (id: string | null) => kids?.find((k) => k.id === id)?.name;
    const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    for (const e of events ?? []) {
      for (const o of occurrences(e, from, to)) {
        const who = kid(e.child_id);
        const desc = [o.lleva && `Lleva: ${o.lleva}`, o.recoge && `Recoge: ${o.recoge}`, o.note, `Círculo: ${famName(e.family_id)}`].filter(Boolean).join("\n");
        lines.push("BEGIN:VEVENT", `UID:${e.id}-${o.day}@app-familia`, `DTSTAMP:${stamp}`);
        if (o.time) {
          lines.push(`DTSTART;TZID=Europe/Madrid:${ymd(o.day)}T${hm(o.time)}`);
          lines.push(o.end ? `DTEND;TZID=Europe/Madrid:${ymd(o.day)}T${hm(o.end)}` : "DURATION:PT1H");
        } else {
          lines.push(`DTSTART;VALUE=DATE:${ymd(o.day)}`, `DTEND;VALUE=DATE:${ymd(addDays(o.day, 1))}`);
        }
        lines.push(fold(`SUMMARY:${esc(`${who ? `${who}: ` : ""}${e.title}`)}`));
        if (o.location) lines.push(fold(`LOCATION:${esc(o.location)}`));
        if (desc) lines.push(fold(`DESCRIPTION:${esc(desc)}`));
        lines.push("END:VEVENT");
      }
    }
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "max-age=900" },
  });
});
