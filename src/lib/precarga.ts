/**
 * Descarga y decodifica imágenes ANTES de mostrarlas.
 * Devuelve los mismos elementos <img> ya cargados: al insertarlos en la página
 * aparecen completos, sin volver a pedirse al servidor.
 */

const SIMULTANEAS = 4;
const INTENTOS = 3;
const ESPERA_MAXIMA = 60_000; // ms por intento

function cargarUna(url: string, señal?: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    if (señal?.aborted) return rechazar(new Error('cancelado'));

    const img = new Image();
    img.decoding = 'async';

    const terminar = () => {
      clearTimeout(reloj);
      señal?.removeEventListener('abort', cancelar);
      img.onload = img.onerror = null;
    };
    const fallar = (motivo: string) => {
      terminar();
      img.src = '';
      rechazar(new Error(motivo));
    };
    const cancelar = () => fallar('cancelado');
    const reloj = setTimeout(() => fallar('tiempo agotado'), ESPERA_MAXIMA);

    señal?.addEventListener('abort', cancelar);
    img.onload = async () => {
      terminar();
      // decode() evita el "pintado por franjas". Si falla (imágenes enormes), igual está descargada.
      await img.decode().catch(() => {});
      resolver(img);
    };
    img.onerror = () => fallar('error');
    img.src = url;
  });
}

export async function cargarConReintentos(url: string, señal?: AbortSignal) {
  for (let intento = 1; ; intento++) {
    try {
      return await cargarUna(url, señal);
    } catch (e) {
      if (señal?.aborted || intento >= INTENTOS) throw e;
      await new Promise((r) => setTimeout(r, 800 * intento));
    }
  }
}

/** Carga una lista. Las que fallen quedan como `null` en el resultado. */
export async function precargar(
  urls: string[],
  alProgresar: (hechas: number, total: number) => void,
  señal?: AbortSignal,
): Promise<(HTMLImageElement | null)[]> {
  const resultado: (HTMLImageElement | null)[] = urls.map(() => null);
  let siguiente = 0;
  let hechas = 0;
  alProgresar(0, urls.length);

  async function trabajador() {
    while (siguiente < urls.length && !señal?.aborted) {
      const i = siguiente++;
      try {
        resultado[i] = await cargarConReintentos(urls[i], señal);
      } catch {
        /* queda en null */
      }
      if (!señal?.aborted) alProgresar(++hechas, urls.length);
    }
  }

  await Promise.all(Array.from({ length: Math.min(SIMULTANEAS, urls.length) }, trabajador));
  return resultado;
}
