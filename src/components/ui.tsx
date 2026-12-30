import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-[20px] bg-white p-4 ${className}`}>{children}</section>;
}

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="flex items-center justify-between gap-3">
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

export function Avatar({ name, tone, size = 36 }: { name: string; tone: Tone; size?: number }) {
  return (
    <div
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className={`flex shrink-0 items-center justify-center rounded-full font-extrabold ${tones[tone]}`}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </div>
  );
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  const styles = {
    primary: "bg-ink text-white",
    secondary: "border border-[#D5D8DE] bg-white text-ink",
    ghost: "bg-transparent text-mama",
    danger: "border border-[#F3C7C1] bg-white text-alert-ink",
  }[variant];
  return (
    <button
      {...props}
      className={`h-11 rounded-xl px-4 text-sm font-bold transition-opacity disabled:opacity-50 ${styles} ${className}`}
    />
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-bold text-muted">{label}</span>
      {children}
    </label>
  );
}

const inputCls =
  "h-11 w-full rounded-xl border border-[#D5D8DE] bg-white px-3 text-[16px] outline-none focus:border-mama focus:ring-2 focus:ring-mama-soft";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputCls} ${props.className ?? ""}`} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${inputCls} ${props.className ?? ""}`} />;
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-xl bg-alert-soft px-3 py-2 text-[13px] font-semibold text-alert-ink">
      {children}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-2 text-sm text-muted">{children}</p>;
}

/** Ventana inferior para formularios */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/30" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-bg p-5 pb-[calc(20px+env(safe-area-inset-bottom))]"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button onClick={onClose} aria-label="Cerrar" className="h-11 w-11 rounded-full bg-white text-xl leading-none">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function PlusIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export const roleLabel = { mama: "mamá", papa: "papá", cuida: "familiar que cuida", otro: "familiar" } as const;

/** Cómo se presenta a alguien: su papel propio si lo tiene (Mamá, Abuela tutora…) o el genérico */
export const memberRole = (m: { role: keyof typeof roleLabel; label?: string | null }) => m.label?.trim() || roleLabel[m.role];
