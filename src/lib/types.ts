export type Role = "mama" | "papa" | "cuida" | "otro";
export type Guardian = "mama" | "papa";

export type CustodyType = "alternate_weeks" | "alternate_weekends" | "2-2-3" | "2-2-5-5" | "sole" | "custom" | "none";

export type Family = {
  id: string;
  name: string;
  custody_type: CustodyType;
  custody_anchor: string | null;
  custody_first: Guardian | null;
  custody_cycle: string | null;
  handover_time: string | null;
  region: string | null;
  join_code: string;
  expense_split_mama: number;
  /** kids = hijos · care = cuidar de un mayor */
  kind: "kids" | "care";
  /** Orden de los turnos (ids); vacío = orden de llegada */
  care_rotation: string[] | null;
  /** Días de cada turno; vacío = sin turnos */
  care_turn_days: number | null;
  /** Lunes en que empezó el primer turno */
  care_anchor: string | null;
  /** Círculo automático (calculado a partir de las personas); vacío = familia antigua hecha a mano */
  key: string | null;
};

export type CareNote = {
  id: string;
  family_id: string;
  child_id: string | null;
  author: string;
  body: string;
  mood: "bien" | "regular" | "mal" | null;
  created_at: string;
};

export type Member = {
  family_id: string;
  user_id: string;
  display_name: string;
  role: Role;
  access: Access;
  notify_prefs: Record<string, boolean> | null;
  related_to: string | null;
  /** Cómo le llaman en la familia, si no es «mamá/papá» (ej. Mamá en una familia de dos mamás, Abuela tutora) */
  label: string | null;
  /** Está por sus relaciones (padre, abuelo…), no añadido a mano */
  auto: boolean;
  /** Hermano/a que aún no usa la app: entra en los turnos, pero no recibe avisos */
  noApp?: boolean;
};

export type TurnChange = {
  id: string;
  family_id: string;
  start_date: string;
  end_date: string;
  covered_by: string;
  reason: string | null;
  status: "pending" | "approved" | "rejected";
  requested_by: string;
};

export type Contact = {
  id: string;
  family_id: string;
  name: string;
  kind: "medico" | "urgencias" | "cuidadora" | "farmacia" | "colegio" | "familia" | "otro";
  phone: string | null;
  notes: string | null;
};

export type Measurement = {
  id: string;
  family_id: string;
  child_id: string;
  kind: "tension" | "glucosa" | "peso" | "temperatura" | "saturacion";
  value: string;
  measured_at: string;
  notes: string | null;
  author: string;
};

/** full = todo · care = calendario y fichas · calendar = solo calendario · pets = solo mascotas */
export type Access = "full" | "care" | "calendar" | "pets";

export type Child = {
  id: string;
  family_id: string;
  name: string;
  birthdate: string | null;
  allergies: string | null;
  notes: string | null;
  blood_type: string | null;
  health_card: string | null;
  pediatrician: string | null;
  pediatrician_phone: string | null;
  health_center: string | null;
  school: string | null;
  school_course: string | null;
  tutor: string | null;
  school_phone: string | null;
  parent_side: "both" | Guardian;
  /** La persona de verdad (con su nombre y relaciones) */
  person_id: string | null;
  school_schedule: Record<string, { out?: string; pickup?: string }> | null;
};

export type Pet = {
  id: string;
  family_id: string;
  name: string;
  kind: string | null;
  notes: string | null;
  birthdate: string | null;
  chip: string | null;
  vet: string | null;
  vet_phone: string | null;
  food: string | null;
  keeper: "children" | Guardian;
};

export type EventCategory = "general" | "medico" | "dentista" | "colegio" | "extraescolar" | "cumple" | "recogida" | "vacaciones";

export type FamilyEvent = {
  id: string;
  family_id: string;
  title: string;
  date: string;
  time: string | null;
  child_id: string | null;
  notes: string | null;
  category: EventCategory;
  assigned_to: string | null;
  created_by: string;
  end_time: string | null;
  pickup_by: string | null;
  return_to: string | null;
  repeat_weekdays: number[] | null;
  repeat_until: string | null;
  /** Horario propio de cada día de la semana (1 = lunes) */
  repeat_times?: Record<string, { time?: string | null; end?: string | null; lleva?: string | null; recoge?: string | null }> | null;
  location?: string | null;
  /** Cambios de un solo día: cancelado, otra hora, otro sitio… */
  exceptions?: Record<string, EventException> | null;
  source_uid?: string | null;
};

export type EventException = { cancel?: boolean; time?: string | null; end?: string | null; location?: string | null; note?: string | null; lleva?: string | null; recoge?: string | null };

/** Un evento en un día concreto (los que se repiten aparecen una vez por día) */
export type Occurrence = FamilyEvent & { on: string; changed?: EventException };

export type Expense = {
  id: string;
  family_id: string;
  concept: string;
  amount: number;
  paid_by: string;
  for_who: string | null;
  date: string;
  status: "pending" | "approved" | "rejected";
  created_by: string;
  category: ExpenseCategory;
  receipt_path: string | null;
  split_mama: number | null;
  is_settlement: boolean;
  /** En un pago entre hermanos: quién lo recibe */
  paid_to: string | null;
};

export type ExpenseCategory = "ropa" | "colegio" | "comedor" | "extraescolares" | "salud" | "ocio" | "mascotas" | "cuidados" | "hogar" | "otros";

export type CustodyChange = {
  id: string;
  family_id: string;
  start_date: string;
  end_date: string;
  guardian: Guardian;
  reason: string | null;
  status: "pending" | "approved" | "rejected";
  requested_by: string;
};

export type Task = {
  id: string;
  family_id: string;
  kind: "task" | "pack" | "homework";
  title: string;
  done: boolean;
  due_date: string | null;
  child_id: string | null;
  assigned_to: string | null;
};

export type HealthRecord = {
  id: string;
  family_id: string;
  child_id: string | null;
  pet_id: string | null;
  kind: "vacuna" | "medicacion" | "consulta" | "desparasitacion";
  title: string;
  date: string | null;
  end_date: string | null;
  dose: string | null;
  schedule: string | null;
  notes: string | null;
  /** Horas de cada toma, para avisar (ej. ["08:00", "20:00"]) */
  times: string[] | null;
};

export type DocumentRow = {
  id: string;
  family_id: string;
  child_id: string | null;
  pet_id: string | null;
  title: string;
  path: string;
  mime: string | null;
  size: number | null;
  created_at: string;
};

export type Message = {
  id: string;
  family_id: string;
  sender: string;
  body: string;
  attachment_path: string | null;
  attachment_mime: string | null;
  created_at: string;
};
