/**
 * Visor con zoom: rueda / pellizco / doble toque / botones, y arrastrar para mover.
 * Funciona igual en PC y celular.
 */
let capa: HTMLElement | null = null;

export function abrirZoom(origen: HTMLImageElement | string, alt = '') {
  if (capa) return;
  const src = typeof origen === 'string' ? origen : origen.currentSrc || origen.src;

  const raiz = document.createElement('div');
  raiz.className = 'fixed inset-0 z-[80] overflow-hidden bg-black/95 touch-none select-none';
  raiz.setAttribute('role', 'dialog');
  raiz.setAttribute('aria-label', 'Imagen ampliada');

  const img = document.createElement('img');
  img.src = src;
  img.alt = alt;
  img.draggable = false;
  img.className = 'absolute top-0 left-0 max-w-none origin-top-left will-change-transform';
  raiz.appendChild(img);

  const barra = document.createElement('div');
  barra.className = 'absolute top-3 right-3 z-10 flex gap-2';
  const mk = (txt: string, label: string, fn: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = txt;
    b.setAttribute('aria-label', label);
    b.className = 'h-11 min-w-11 rounded-full bg-white/15 px-3 text-xl font-bold text-white hover:bg-acento hover:text-black';
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', fn);
    barra.appendChild(b);
  };
  const info = document.createElement('span');
  info.className = 'pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs text-white/70';
  raiz.appendChild(barra);
  raiz.appendChild(info);

  let escala = 1, x = 0, y = 0, base = 1;
  const MAX = 8;

  const limitar = () => {
    const w = img.naturalWidth * escala, h = img.naturalHeight * escala;
    const W = raiz.clientWidth, H = raiz.clientHeight;
    x = w <= W ? (W - w) / 2 : Math.min(0, Math.max(W - w, x));
    y = h <= H ? (H - h) / 2 : Math.min(0, Math.max(H - h, y));
  };
  const aplicar = () => {
    limitar();
    img.style.transform = `translate(${x}px, ${y}px) scale(${escala})`;
    info.textContent = `${Math.round((escala / base) * 100)}%`;
  };
  const ajustar = () => {
    base = Math.min(raiz.clientWidth / img.naturalWidth, raiz.clientHeight / img.naturalHeight, 1) || 1;
    escala = base;
    aplicar();
  };
  const zoomEn = (cx: number, cy: number, nueva: number) => {
    nueva = Math.min(base * MAX, Math.max(base, nueva));
    const k = nueva / escala;
    x = cx - (cx - x) * k;
    y = cy - (cy - y) * k;
    escala = nueva;
    aplicar();
  };
  const centro = () => [raiz.clientWidth / 2, raiz.clientHeight / 2] as const;

  mk('+', 'Acercar', () => zoomEn(...centro(), escala * 1.5));
  mk('−', 'Alejar', () => zoomEn(...centro(), escala / 1.5));
  mk('⤢', 'Restablecer', ajustar);
  mk('✕', 'Cerrar', cerrar);

  // --- Punteros: arrastrar y pellizcar ---
  const punteros = new Map<number, { x: number; y: number }>();
  let distIni = 0, escIni = 1, ultimoToque = 0, movio = false;

  raiz.addEventListener('pointerdown', (e) => {
    raiz.setPointerCapture(e.pointerId);
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    movio = false;
    if (punteros.size === 2) {
      const [a, b] = [...punteros.values()];
      distIni = Math.hypot(a.x - b.x, a.y - b.y);
      escIni = escala;
    }
  });
  raiz.addEventListener('pointermove', (e) => {
    const p = punteros.get(e.pointerId);
    if (!p) return;
    if (punteros.size === 1) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) movio = true;
      x += dx; y += dy;
      p.x = e.clientX; p.y = e.clientY;
      aplicar();
    } else if (punteros.size === 2) {
      p.x = e.clientX; p.y = e.clientY;
      const [a, b] = [...punteros.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      movio = true;
      zoomEn((a.x + b.x) / 2, (a.y + b.y) / 2, escIni * (d / distIni));
    }
  });
  const soltar = (e: PointerEvent) => {
    punteros.delete(e.pointerId);
    if (e.type !== 'pointerup' || movio || punteros.size) return;
    // doble toque / doble clic: alterna entre ajustado y 2.5×
    const ahora = Date.now();
    if (ahora - ultimoToque < 320) {
      if (escala > base * 1.05) ajustar();
      else zoomEn(e.clientX, e.clientY, base * 2.5);
      ultimoToque = 0;
    } else ultimoToque = ahora;
  };
  raiz.addEventListener('pointerup', soltar);
  raiz.addEventListener('pointercancel', soltar);
  raiz.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomEn(e.clientX, e.clientY, escala * Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });

  const teclas = (e: KeyboardEvent) => {
    if (e.key === 'Escape') cerrar();
    else if (e.key === '+' || e.key === '=') zoomEn(...centro(), escala * 1.5);
    else if (e.key === '-') zoomEn(...centro(), escala / 1.5);
    else if (e.key === '0') ajustar();
    else return;
    e.stopPropagation();
  };
  const redim = () => ajustar();

  function cerrar() {
    document.removeEventListener('keydown', teclas, true);
    window.removeEventListener('resize', redim);
    document.body.classList.remove('overflow-hidden');
    raiz.remove();
    capa = null;
  }

  document.addEventListener('keydown', teclas, true);
  window.addEventListener('resize', redim);
  document.body.classList.add('overflow-hidden');
  document.body.appendChild(raiz);
  capa = raiz;
  if (img.complete && img.naturalWidth) ajustar();
  else img.addEventListener('load', ajustar, { once: true });
}

export const zoomAbierto = () => capa !== null;
