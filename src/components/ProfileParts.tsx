"use client";

import type { ReactNode } from "react";

export function SectionHead({ title, onAdd, addLabel = "+ Añadir" }: { title: string; onAdd: () => void; addLabel?: string }) {
  return (
    <div className="mb-1 flex items-center justify-between">
      <h2 className="text-base font-extrabold">{title}</h2>
      <button onClick={onAdd} className="py-2 text-[13px] font-bold text-mama">{addLabel}</button>
    </div>
  );
}

export function RecordRow({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
  return (
    <div className="flex items-center gap-3 border-t border-[#EEF0F3] py-2">
      <div className="min-w-0 flex-1">{children}</div>
      <button onClick={onRemove} aria-label="Borrar" className="h-11 w-8 shrink-0 text-lg text-muted">×</button>
    </div>
  );
}

export function InfoGrid({ items, onEmpty }: { items: [string, ReactNode][]; onEmpty: () => void }) {
  const filled = items.filter(([, v]) => v);
  if (filled.length === 0)
    return (
      <button onClick={onEmpty} className="self-start text-sm font-semibold text-mama">
        + Completar estos datos
      </button>
    );
  return (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-[13px]">
      {filled.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="font-bold break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

