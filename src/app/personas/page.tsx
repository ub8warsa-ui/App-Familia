import { PeopleCircle } from "@/components/PeopleCircle";

/** Tu círculo, antes de tener nada organizado (alta) o fuera de la app */
export default function PersonasPage() {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pt-7 pb-16">
      <PeopleCircle />
    </main>
  );
}
