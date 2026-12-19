import { BottomNav } from "@/components/BottomNav";
import { FamilyProvider } from "@/components/FamilyProvider";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <FamilyProvider>
      <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pt-7 pb-[calc(110px+env(safe-area-inset-bottom))]">
        {children}
      </main>
      <BottomNav />
    </FamilyProvider>
  );
}
