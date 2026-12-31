import { redirect } from "next/navigation";

/** Pantalla antigua: ahora todo está en la pantalla de cada persona */
export default function FamiliaPage() {
  redirect("/hoy");
}
