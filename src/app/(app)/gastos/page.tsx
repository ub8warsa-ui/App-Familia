import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { ExpensesView } from "./ExpensesView";

export const metadata: Metadata = { title: "Gastos" };

export default function GastosPage() {
  return (
    <>
      <PageHeader
        title="Gastos"
        action={<button className="h-10 rounded-full bg-ink px-3.5 text-[13px] font-bold text-white">+ Subir ticket</button>}
      />
      <ExpensesView />
    </>
  );
}
