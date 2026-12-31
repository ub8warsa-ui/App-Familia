/** Lee un calendario .ics (el que exportan las apps de clubes, Google o Apple) y lo convierte en eventos */

export type IcsEvent = {
  uid: string;
  title: string;
  date: string;
  time: string | null;
  end_time: string | null;
  location: string | null;
  notes: string | null;
  repeat_weekdays: number[] | null;
  repeat_until: string | null;
  exceptions: Record<string, { cancel: true }> | null;
};

const DAYS: Record<string, number> = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 7 };
const pad = (n: number) => String(n).padStart(2, "0");
const unescape = (s: string) => s.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1").trim();

/** 20270112T173000Z / 20270112T173000 / 20270112 → fecha y hora locales */
function parseDate(value: string): { date: string; time: string | null } {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return { date: value.slice(0, 10), time: null };
  const [, y, mo, d, h, mi, , z] = m;
  if (!h) return { date: `${y}-${mo}-${d}`, time: null };
  if (z) {
    // En UTC: se pasa a la hora del móvil
    const dt = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi));
    return { date: `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`, time: `${pad(dt.getHours())}:${pad(dt.getMinutes())}` };
  }
  return { date: `${y}-${mo}-${d}`, time: `${h}:${mi}` };
}

export function parseIcs(text: string): IcsEvent[] {
  // Las líneas largas siguen en la siguiente si empiezan por espacio
  const lines = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const out: IcsEvent[] = [];
  let cur: Record<string, string[]> | null = null;
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line === "BEGIN:VEVENT") cur = {};
    else if (line === "END:VEVENT" && cur) {
      const get = (k: string) => cur![k]?.[0];
      const start = get("DTSTART");
      if (start) {
        const s = parseDate(start);
        const e = get("DTEND") ? parseDate(get("DTEND")!) : null;
        let repeat_weekdays: number[] | null = null;
        let repeat_until: string | null = null;
        const rrule = get("RRULE");
        if (rrule && /FREQ=WEEKLY/.test(rrule)) {
          const by = rrule.match(/BYDAY=([^;]+)/)?.[1];
          const startWd = ((new Date(`${s.date}T12:00:00`).getDay() + 6) % 7) + 1;
          repeat_weekdays = by ? by.split(",").map((x) => DAYS[x.replace(/^[+-]?\d+/, "")]).filter(Boolean) : [startWd];
          const until = rrule.match(/UNTIL=([^;]+)/)?.[1];
          if (until) repeat_until = parseDate(until).date;
        }
        const ex: Record<string, { cancel: true }> = {};
        for (const v of cur["EXDATE"] ?? []) for (const one of v.split(",")) ex[parseDate(one).date] = { cancel: true };
        if (get("STATUS")?.toUpperCase() !== "CANCELLED") {
          out.push({
            uid: get("UID") ?? `${s.date}-${get("SUMMARY") ?? ""}`,
            title: unescape(get("SUMMARY") ?? "Actividad").slice(0, 200),
            date: s.date,
            time: s.time,
            end_time: e?.time ?? null,
            location: get("LOCATION") ? unescape(get("LOCATION")!).slice(0, 200) : null,
            notes: get("DESCRIPTION") ? unescape(get("DESCRIPTION")!).slice(0, 500) : null,
            repeat_weekdays,
            repeat_until,
            exceptions: Object.keys(ex).length ? ex : null,
          });
        }
      }
      cur = null;
    } else if (cur) {
      const i = line.indexOf(":");
      if (i < 0) continue;
      const key = line.slice(0, i).split(";")[0].toUpperCase();
      (cur[key] ??= []).push(line.slice(i + 1));
    }
  }
  return out;
}
