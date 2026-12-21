import { cargarConPantalla } from './pantallaCarga';
import { guardar, leer } from './preferencias';
import { miniatura } from './ui';

export type Pagina = { og: string; tr: string | null };
type Version = 'og' | 'tr';
type Modo = 'comic' | 'cascada';

export async function iniciarLector(coleccionId: number, titulo: string, paginas: Pagina[]) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

  const raiz = $('lector-raiz');
  const lector = $('lector');
  const comic = $('comic');
  const escenario = $('escenario');
  const cascada = $('paginas');
  const deslizador = $<HTMLInputElement>('deslizador');
  const tira = $('miniaturas');
  const arriba = $('btn-arriba');
  const hayTr = paginas.some((p) => p.tr);
  const total = paginas.length;

  let version: Version = 'og';
  let modo: Modo = leer('modo') === 'cascada' ? 'cascada' : 'comic';
  let doble = leer('doble') === 'si';
  let ancho = leer('ancho') === 'si';
  let actual = 0; // índice de la página que se está leyendo
  let ocupado = false;

  // Imágenes ya cargadas de cada versión.
  const cache: Partial<Record<Version, HTMLElement[]>> = {};

  function falta(n: number) {
    const div = document.createElement('div');
    div.className = 'm-auto flex min-h-60 items-center justify-center p-6 text-white/50';
    div.textContent = `No se pudo cargar la página ${n + 1}. Recarga para reintentar.`;
    return div;
  }

  /** Carga (una sola vez) todas las imágenes de una versión. false = cancelado. */
  async function preparar(v: Version, cancelable: boolean): Promise<boolean> {
    if (cache[v]) return true;

    // En TR, las páginas sin traducción reutilizan el original ya cargado.
    const indices = paginas.map((_, i) => i).filter((i) => v === 'og' || paginas[i].tr);
    const urls = indices.map((i) => (v === 'og' ? paginas[i].og : paginas[i].tr!));
    const cargadas = await cargarConPantalla(
      urls,
      v === 'og' ? 'Cargando colección…' : 'Cargando traducción…',
      cancelable,
    );
    if (!cargadas) return false;

    const lista: HTMLElement[] = v === 'tr' ? [...cache.og!] : paginas.map((_, i) => falta(i));
    cargadas.forEach((img, k) => {
      if (!img) return;
      const n = indices[k];
      img.alt = `${titulo} – página ${n + 1}`;
      img.draggable = false;
      lista[n] = img;
    });
    // Si quedó algo sin cargar, no se guarda: al volver a pulsar se reintenta.
    cache[v] = lista;
    if (v === 'tr' && cargadas.some((img) => !img)) incompleta = true;
    return true;
  }
  let incompleta = false;

  // ---------- Vistas (pliegos) del modo cómic ----------
  const esApaisada = (el: HTMLElement) => el instanceof HTMLImageElement && el.naturalWidth > el.naturalHeight;
  const cabenDos = () => doble && window.matchMedia('(min-width: 768px)').matches;

  /** Portada sola; después de dos en dos. Las páginas apaisadas van solas. */
  function pliegos(): number[][] {
    const lista = cache[version]!;
    if (!cabenDos()) return lista.map((_, i) => [i]);
    const res: number[][] = [[0]];
    for (let i = 1; i < total; i++) {
      if (i + 1 < total && !esApaisada(lista[i]) && !esApaisada(lista[i + 1])) res.push([i, ++i]);
      else res.push([i]);
    }
    return res;
  }

  const pliegoActual = (p: number[][]) => Math.max(0, p.findIndex((g) => g.includes(actual)));

  // ---------- Pintado ----------
  function marcarProgreso(visibles: number[]) {
    guardar(`pagina:${coleccionId}`, String(actual));
    deslizador.value = String(actual + 1);
    $('contador').textContent = `${visibles.map((i) => i + 1).join('-')} / ${total}`;
    [...tira.children].forEach((b, i) => {
      const activa = visibles.includes(i);
      b.classList.toggle('border-acento', activa);
      b.classList.toggle('border-transparent', !activa);
    });
    const mini = tira.children[actual] as HTMLElement | undefined;
    if (mini) tira.scrollLeft = mini.offsetLeft - tira.offsetLeft - tira.clientWidth / 2 + mini.clientWidth / 2;
  }

  function pintarComic() {
    const p = pliegos();
    const k = pliegoActual(p);
    const visibles = p[k];
    actual = visibles[0];

    const elementos = visibles.map((i) => cache[version]![i]);
    elementos.forEach((el) => {
      if (!(el instanceof HTMLImageElement)) return;
      el.className = ancho
        ? `h-auto min-w-0 ${visibles.length === 2 ? 'w-1/2' : 'w-full'}`
        : `h-auto w-auto max-h-full min-w-0 object-contain ${visibles.length === 2 ? 'max-w-[50%]' : 'max-w-full'}`;
    });
    // Los márgenes automáticos centran sin recortar cuando la página es más alta que el visor.
    const hoja = document.createElement('div');
    hoja.className = ancho
      ? 'm-auto flex w-full items-start justify-center'
      : 'flex h-full w-full items-center justify-center';
    hoja.append(...elementos);
    escenario.replaceChildren(hoja);
    escenario.scrollTop = 0;

    $<HTMLButtonElement>('ant').disabled = k === 0;
    $<HTMLButtonElement>('sig').disabled = k === p.length - 1;
    marcarProgreso(visibles);
  }

  function pintarCascada() {
    const elementos = cache[version]!;
    elementos.forEach((el) => {
      if (el instanceof HTMLImageElement) el.className = 'block h-auto w-full';
    });
    cascada.replaceChildren(...elementos);
    marcarProgreso([actual]);
  }

  function pintar() {
    const enComic = modo === 'comic';
    comic.classList.toggle('hidden', !enComic);
    cascada.classList.toggle('hidden', enComic);
    cascada.classList.toggle('flex', !enComic);
    $('progreso-comic').classList.toggle('hidden', !enComic);
    $('progreso-comic').classList.toggle('flex', enComic);
    $('btn-doble').classList.toggle('hidden', !enComic);
    $('btn-ajuste').classList.toggle('hidden', !enComic);

    const pulsado = (id: string, v: boolean) => $(id).setAttribute('aria-pressed', String(v));
    pulsado('modo-comic', enComic);
    pulsado('modo-cascada', !enComic);
    pulsado('btn-doble', doble);
    pulsado('btn-ajuste', ancho);
    pulsado('btn-og', version === 'og');
    pulsado('btn-tr', version === 'tr');

    if (enComic) pintarComic();
    else pintarCascada();
    actualizarArriba();
  }

  // ---------- Acciones ----------
  function irA(i: number) {
    actual = Math.min(total - 1, Math.max(0, i));
    if (modo === 'comic') pintarComic();
    else {
      cache[version]![actual].scrollIntoView({ block: 'start' });
      marcarProgreso([actual]);
    }
  }

  function pasar(paso: 1 | -1) {
    const p = pliegos();
    const destino = p[pliegoActual(p) + paso];
    if (!destino) return;
    irA(destino[0]);
    // Deja la página completa a la vista.
    if (raiz.dataset.completa !== 'si') lector.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function cambiarModo(m: Modo) {
    if (modo === m) return;
    modo = m;
    guardar('modo', m);
    pintar();
    if (m === 'cascada') irA(actual);
  }

  async function cambiarVersion(v: Version) {
    if (ocupado || v === version || (v === 'tr' && !hayTr)) return;
    ocupado = true;
    try {
      if (v === 'tr' && incompleta) {
        delete cache.tr;
        incompleta = false;
      }
      if (!(await preparar(v, true))) return;
      version = v;
      guardar('version', v);
      pintar();
      if (modo === 'cascada') irA(actual);
    } finally {
      ocupado = false;
    }
  }

  function alternarPantalla() {
    const activa = raiz.dataset.completa !== 'si';
    fijarPantalla(activa);
    // En iPhone no existe la API: queda el modo de ventana completa por CSS.
    if (activa) raiz.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  function fijarPantalla(activa: boolean) {
    raiz.dataset.completa = activa ? 'si' : 'no';
    ['fixed', 'inset-0', 'z-[60]', 'bg-fondo', 'overflow-auto', 'px-3'].forEach((c) =>
      raiz.classList.toggle(c, activa),
    );
    lector.classList.toggle('mt-6', !activa);
    document.body.classList.toggle('overflow-hidden', activa);
    $('btn-pantalla').textContent = activa ? 'Salir de pantalla completa' : 'Pantalla completa';
    if (modo === 'cascada') irA(actual);
  }

  function actualizarArriba() {
    const desplazado = raiz.dataset.completa === 'si' ? raiz.scrollTop : window.scrollY;
    arriba.classList.toggle('hidden', modo !== 'cascada' || desplazado < 800);
  }

  // ---------- Carga inicial ----------
  await preparar('og', false);
  lector.classList.remove('hidden');

  if (hayTr) {
    $('selector-version').classList.remove('hidden');
    if (leer('version') === 'tr' && (await preparar('tr', true))) version = 'tr';
  }

  deslizador.max = String(total);
  tira.replaceChildren(
    ...paginas.map((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'relative h-24 w-16 shrink-0 overflow-hidden rounded-md border-2 border-transparent bg-panel';
      b.setAttribute('aria-label', `Ir a la página ${i + 1}`);
      const img = document.createElement('img');
      img.src = miniatura(p.og, 160);
      img.loading = 'lazy';
      img.alt = '';
      img.className = 'h-full w-full object-cover';
      // Si el servicio de miniaturas falla, usa la imagen original.
      img.onerror = () => {
        img.onerror = null;
        img.src = p.og;
      };
      const n = document.createElement('span');
      n.textContent = String(i + 1);
      n.className = 'absolute right-0 bottom-0 bg-black/70 px-1 text-xs';
      b.append(img, n);
      b.addEventListener('click', () => irA(i));
      return b;
    }),
  );

  // Continuar donde se quedó
  const guardada = Number(leer(`pagina:${coleccionId}`));
  if (Number.isInteger(guardada) && guardada > 0 && guardada < total) actual = guardada;
  const reanudar = actual;
  pintar();
  if (reanudar > 0) {
    if (modo === 'cascada') irA(reanudar);
    const aviso = $('aviso');
    const ocultar = () => {
      aviso.classList.add('hidden');
      aviso.classList.remove('flex');
    };
    $('aviso-texto').textContent = `Continúas en la página ${reanudar + 1}`;
    aviso.classList.remove('hidden');
    aviso.classList.add('flex');
    $('aviso-inicio').onclick = () => {
      irA(0);
      ocultar();
    };
    setTimeout(ocultar, 6000);
  }

  // ---------- Eventos ----------
  $('btn-og').addEventListener('click', () => cambiarVersion('og'));
  $('btn-tr').addEventListener('click', () => cambiarVersion('tr'));
  $('modo-comic').addEventListener('click', () => cambiarModo('comic'));
  $('modo-cascada').addEventListener('click', () => cambiarModo('cascada'));
  $('btn-doble').addEventListener('click', () => {
    doble = !doble;
    guardar('doble', doble ? 'si' : 'no');
    pintar();
  });
  $('btn-ajuste').addEventListener('click', () => {
    ancho = !ancho;
    guardar('ancho', ancho ? 'si' : 'no');
    pintar();
  });
  $('btn-miniaturas').addEventListener('click', () => {
    const visible = tira.classList.toggle('flex');
    tira.classList.toggle('hidden', !visible);
    $('btn-miniaturas').setAttribute('aria-pressed', String(visible));
    if (visible) {
      marcarProgreso(modo === 'comic' ? pliegos()[pliegoActual(pliegos())] : [actual]);
      tira.scrollIntoView({ block: 'nearest' });
    }
  });
  $('btn-pantalla').addEventListener('click', alternarPantalla);
  $('ant').addEventListener('click', () => pasar(-1));
  $('sig').addEventListener('click', () => pasar(1));
  deslizador.addEventListener('input', () => irA(Number(deslizador.value) - 1));
  arriba.addEventListener('click', () => irA(0));
  window.addEventListener('resize', () => modo === 'comic' && pintarComic());
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && raiz.dataset.completa === 'si') fijarPantalla(false);
  });

  // Clic en la mitad derecha avanza, en la izquierda retrocede.
  let inicioX = 0;
  let inicioY = 0;
  let deslizo = false;
  escenario.addEventListener('pointerdown', (e) => {
    inicioX = e.clientX;
    inicioY = e.clientY;
    deslizo = false;
  });
  escenario.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') return;
    const dx = e.clientX - inicioX;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - inicioY)) {
      deslizo = true;
      pasar(dx < 0 ? 1 : -1);
    }
  });
  escenario.addEventListener('click', (e) => {
    if (deslizo) return;
    const r = escenario.getBoundingClientRect();
    pasar(e.clientX > r.left + r.width / 2 ? 1 : -1);
  });

  // En cascada, sigue qué página se está viendo.
  let pendiente = false;
  const alDesplazar = () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => {
      pendiente = false;
      actualizarArriba();
      if (modo !== 'cascada') return;
      const medio = window.innerHeight / 2;
      const i = cache[version]!.findIndex((el) => el.getBoundingClientRect().bottom > medio);
      if (i >= 0 && i !== actual) {
        actual = i;
        marcarProgreso([actual]);
      }
    });
  };
  window.addEventListener('scroll', alDesplazar, { passive: true });
  raiz.addEventListener('scroll', alDesplazar, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || ocupado) return;
    if (e.target instanceof HTMLInputElement) return;
    const tecla = e.key.toLowerCase();
    if (tecla === 'f') alternarPantalla();
    else if (tecla === 't') cambiarVersion(version === 'og' ? 'tr' : 'og');
    else if (tecla === 'm') cambiarModo(modo === 'comic' ? 'cascada' : 'comic');
    else if (tecla === 'escape' && raiz.dataset.completa === 'si') alternarPantalla();
    else if (modo !== 'comic') return;
    else if (tecla === 'arrowright' || (tecla === ' ' && !(e.target instanceof HTMLButtonElement))) {
      e.preventDefault();
      pasar(1);
    } else if (tecla === 'arrowleft') pasar(-1);
    else if (tecla === 'home') irA(0);
    else if (tecla === 'end') irA(total - 1);
  });
}
