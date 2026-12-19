export type Role = "mama" | "papa" | "otro";
export type Guardian = "mama" | "papa";

export type Family = {
  id: string;
  name: string;
  custody_type: "alternate_weeks" | "none";
  custody_anchor: string | null;
  custody_first: Guardian | null;
  handover_time: string | null;
  join_code: string;
};

export type Member = {
  family_id: string;
  user_id: string;
  display_name: string;
  role: Role;
};

export type Child = {
  id: string;
  family_id: string;
  name: string;
  birthdate: string | null;
  allergies: string | null;
  notes: string | null;
};

export type Pet = {
  id: string;
  family_id: string;
  name: string;
  kind: string | null;
  notes: string | null;
};

export type FamilyEvent = {
  id: string;
  family_id: string;
  title: string;
  date: string;
  time: string | null;
  child_id: string | null;
  notes: string | null;
  created_by: string;
};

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
};
