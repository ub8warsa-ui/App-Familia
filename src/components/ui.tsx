import type { ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-[20px] bg-white p-4 ${className}`}>{children}</section>;
}

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="flex items-center justify-between">
      <h1 className="text-[26px] font-extrabold tracking-tight">{title}</h1>
      {action}
    </header>
  );
}

const tones = {
  mama: "bg-mama-soft text-mama-ink",
  papa: "bg-papa-soft text-papa-ink",
  pet: "bg-pet-soft text-pet-ink",
  purple: "bg-[#EDE7F6] text-[#5B3E9A]",
  gray: "bg-[#EEF0F3] text-[#3A4150]",
} as const;

export type Tone = keyof typeof tones;

export function Avatar({ initial, tone, size = 36 }: { initial: string; tone: Tone; size?: number }) {
  return (
    <div
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={`flex shrink-0 items-center justify-center rounded-full font-extrabold ${tones[tone]}`}
    >
      {initial}
    </div>
  );
}

export function DemoBanner() {
  return (
    <p className="rounded-xl bg-white/70 px-3 py-2 text-center text-xs font-semibold text-muted">
      Versión de prueba · datos de ejemplo
    </p>
  );
}
