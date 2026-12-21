import { precargar } from './precarga';

/**
 * Muestra la pantalla de carga hasta que todas las imágenes estén listas.
 * Si alguna falla, permite reintentar o continuar.
 * Devuelve `null` si el usuario cancela.
 */
export async function cargarConPantalla(
  urls: string[],
  titulo: string,
  cancelable = false,
): Promise<(HTMLImageElement | null)[] | null> {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const capa = $('carga');
  const barra = $('carga-barra');
  const detalle = $('carga-detalle');
  const spinner = $('carga-spinner');
  const reintentar = $<HTMLButtonElement>('carga-reintentar');
  const continuar = $<HTMLButtonElement>('carga-continuar');
  const cancelar = $<HTMLButtonElement>('carga-cancelar');

  const control = new AbortController();
  const resultado: (HTMLImageElement | null)[] = urls.map(() => null);

  const ver = (el: HTMLElement, visible: boolean) => el.classList.toggle('hidden', !visible);
  $('carga-titulo').textContent = titulo;
  ver(capa, true);
  capa.classList.add('flex');
  ver(cancelar, cancelable);

  let alCancelar = () => {};
  const cancelado = new Promise<'cancelar'>((r) => (alCancelar = () => r('cancelar')));
  cancelar.onclick = () => {
    control.abort();
    alCancelar();
  };

  try {
    for (;;) {
      const pendientes = urls.map((_, i) => i).filter((i) => !resultado[i]);
      const listas = urls.length - pendientes.length;
      ver(spinner, true);
      ver(reintentar, false);
      ver(continuar, false);

      const nuevas = await precargar(
        pendientes.map((i) => urls[i]),
        (hechas) => {
          const n = listas + hechas;
          barra.style.width = `${(n / urls.length) * 100}%`;
          detalle.textContent = `${n} de ${urls.length} imágenes`;
        },
        control.signal,
      );
      if (control.signal.aborted) return null;
      nuevas.forEach((img, k) => (resultado[pendientes[k]] = img));

      const fallidas = resultado.filter((r) => !r).length;
      if (!fallidas) return resultado;

      ver(spinner, false);
      detalle.textContent = `${fallidas} ${fallidas === 1 ? 'imagen no se pudo cargar' : 'imágenes no se pudieron cargar'}.`;
      ver(reintentar, true);
      ver(continuar, true);

      const eleccion = await Promise.race([
        new Promise<'reintentar' | 'continuar'>((r) => {
          reintentar.onclick = () => r('reintentar');
          continuar.onclick = () => r('continuar');
        }),
        cancelado,
      ]);
      if (eleccion === 'cancelar') return null;
      if (eleccion === 'continuar') return resultado;
    }
  } finally {
    ver(capa, false);
    capa.classList.remove('flex');
  }
}
