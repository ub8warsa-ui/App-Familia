import type { EventCategory } from "./types";

export const CATEGORIES: { value: EventCategory; label: string; dot: string }[] = [
  { value: "general", label: "General", dot: "bg-[#8A90A0]" },
  { value: "medico", label: "Médico", dot: "bg-[#C0392B]" },
  { value: "colegio", label: "Colegio", dot: "bg-mama" },
  { value: "extraescolar", label: "Extraescolar", dot: "bg-pet" },
  { value: "cumple", label: "Cumpleaños", dot: "bg-[#8E5BD9]" },
  { value: "recogida", label: "Recogida / entrega", dot: "bg-papa" },
  { value: "vacaciones", label: "Vacaciones", dot: "bg-[#E0A800]" },
];

export const categoryOf = (c: EventCategory) => CATEGORIES.find((x) => x.value === c) ?? CATEGORIES[0];
