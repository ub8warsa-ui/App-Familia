"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabase";

// Enlaces temporales a las fotos (privadas), guardados mientras la app está abierta
const cache = new Map<string, Promise<string | null>>();

function signed(path: string) {
  if (!cache.has(path)) {
    cache.set(
      path,
      supabase.storage.from("fotos").createSignedUrl(path, 60 * 60 * 6).then(({ data }) => data?.signedUrl ?? null),
    );
  }
  return cache.get(path)!;
}

/** El enlace de una foto de perfil (o null si no tiene) */
export function usePhoto(path: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!path) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUrl(null);
      return;
    }
    signed(path).then((u) => alive && setUrl(u));
    return () => { alive = false; };
  }, [path]);
  return url;
}

/** La foto de una persona a partir de su id (para pantallas que no tienen la red cargada) */
export function usePersonPhoto(personId: string | null | undefined) {
  const [path, setPath] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!personId) return;
    supabase.from("people").select("photo").eq("id", personId).maybeSingle()
      .then(({ data, error }) => alive && !error && setPath((data?.photo as string | null) ?? null));
    return () => { alive = false; };
  }, [personId]);
  return usePhoto(path);
}

/** Reduce la foto a 600 px (pesa poco y carga rápido) */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const size = Math.min(600, side);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  // Recorte cuadrado del centro
  canvas.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
  return new Promise((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error("No se pudo leer la foto"))), "image/jpeg", 0.85));
}

/** Sube la foto de una persona y borra la anterior */
export async function uploadPhoto(personId: string, file: File, oldPath?: string | null) {
  const blob = await shrink(file);
  const path = `${personId}/${Date.now()}.jpg`;
  const up = await supabase.storage.from("fotos").upload(path, blob, { contentType: "image/jpeg" });
  if (up.error) throw up.error;
  const { error } = await supabase.rpc("set_person_photo", { p_person: personId, p_path: path });
  if (error) throw error;
  if (oldPath) await supabase.storage.from("fotos").remove([oldPath]);
  return path;
}

export async function removePhoto(personId: string, oldPath: string) {
  const { error } = await supabase.rpc("set_person_photo", { p_person: personId, p_path: null });
  if (error) throw error;
  await supabase.storage.from("fotos").remove([oldPath]);
}
