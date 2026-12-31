"use client";
/* eslint-disable @next/next/no-img-element -- fotos con enlaces temporales de Supabase */

import { usePersonPhoto } from "@/lib/photos";

/** Cara de una persona: su foto si la tiene, si no su inicial */
export function PersonFace({ personId, name, className }: { personId?: string | null; name: string; className: string }) {
  const url = usePersonPhoto(personId);
  return (
    <span className={`overflow-hidden ${className}`}>
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
