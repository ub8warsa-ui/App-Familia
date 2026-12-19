/** Recuerda en este dispositivo qué familia se está viendo */
const KEY = "familia-activa";

export function getActiveFamily(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setActiveFamily(id: string) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* sin almacenamiento: se usará la primera familia */
  }
}
