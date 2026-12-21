/** Preferencias del lector guardadas en el navegador (si está disponible). */
export function leer(clave: string): string | null {
  try {
    return localStorage.getItem(`lector:${clave}`);
  } catch {
    return null;
  }
}

export function guardar(clave: string, valor: string) {
  try {
    localStorage.setItem(`lector:${clave}`, valor);
  } catch {
    /* modo privado o almacenamiento bloqueado */
  }
}
