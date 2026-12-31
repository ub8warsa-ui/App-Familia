import type { EventCategory } from "./types";

export const CATEGORIES: { value: EventCategory; label: string; dot: string; hex: string }[] = [
  { value: "general", hex: "#8A90A0", label: "General", dot: "bg-[#8A90A0]" },
  { value: "medico", hex: "#C0392B", label: "Médico", dot: "bg-[#C0392B]" },
  { value: "dentista", hex: "#1F8FA3", label: "Dentista / ortodoncia", dot: "bg-[#1F8FA3]" },
  { value: "colegio", hex: "#2F6FDB", label: "Colegio", dot: "bg-mama" },
  { value: "extraescolar", hex: "#2E9E6B", label: "Extraescolar", dot: "bg-pet" },
  { value: "cumple", hex: "#8E5BD9", label: "Cumpleaños", dot: "bg-[#8E5BD9]" },
  { value: "recogida", hex: "#D9692A", label: "Recogida / entrega", dot: "bg-papa" },
  { value: "vacaciones", hex: "#E0A800", label: "Vacaciones", dot: "bg-[#E0A800]" },
];

export const categoryOf = (c: EventCategory) => CATEGORIES.find((x) => x.value === c) ?? CATEGORIES[0];
