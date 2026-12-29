import { hoyEnSantiago, momentoLegible } from './js/fechas.js';
import { COMUNAS } from './js/comunas.js';
import { contar, filtrar, ordenar, prepararLocal } from './js/locales.js';
import { crearMarcas } from './js/marcas.js';
import { crearDial } from './js/dial.js';
import { crearTarjeta } from './js/tarjeta.js';
import { el } from './js/dom.js';
import { cargarPrecios } from './js/precios.js';

const URL_DATOS = 'data/aperturas.json';
const MINUTOS_PARA_RECARGAR = 10;

const $ = (id) => document.getElementById(id);
const formulario = $('filtros');
const lista = $('lista');

const marcas = crearMarcas();
const dial = crearDial($('dial'), irALocal);

let registros = [];
let locales = [];
let cargadoEn = 0;

function leerFiltros() {
  const datos = new FormData(formulario);
  return {
    texto: datos.get('texto').trim(),
    comuna: datos.get('comuna'),
    estado: datos.get('estado'),
    orden: datos.get('orden'),
    conLink: datos.has('conLink'),
    favoritos: datos.has('favoritos'),
  };
}

function hayFiltros({ texto, comuna, estado, conLink, favoritos }) {
  return Boolean(texto || comuna || estado || conLink || favoritos);
}

function irALocal(id) {
  const tarjeta = $(`local-${id}`);
  if (!tarjeta) return;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  tarjeta.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'center' });
  tarjeta.focus({ preventScroll: true });
}

function aviso(titulo, detalle, boton) {
  return el('div', { class: 'aviso' }, el('h2', null, titulo), el('p', null, detalle), boton);
}

function avisoVacio(filtros) {
  if (hayFiltros(filtros)) {
    return aviso(
      'Ningún local coincide con estos filtros',
      'Prueba con otra comuna o quita los filtros para ver todo.',
      el(
        'button',
        {
          class: 'boton boton-borde',
          type: 'button',
          onclick: () => {
            formulario.reset();
            pintar();
          },
        },
        'Quitar filtros',
      ),
    );
  }
  return aviso(
    'No hay aperturas dentro de los 30 días',
    'La búsqueda automática corre todos los días cerca de las 09:00. Cuando encuentre una apertura, aparecerá aquí.',
  );
}

function pintarComunas() {
  const selector = $('comuna');
  const elegida = selector.value;
  const cantidades = new Map();
  for (const { comuna } of locales) {
    if (comuna) cantidades.set(comuna, (cantidades.get(comuna) ?? 0) + 1);
  }
  const alfabetico = [...COMUNAS].sort((a, b) => a.localeCompare(b, 'es'));
  const opcion = (comuna) => {
    const cantidad = cantidades.get(comuna);
    return el('option', { value: comuna }, cantidad ? `${comuna} (${cantidad})` : comuna);
  };
  const con = alfabetico.filter((c) => cantidades.has(c));
  const sin = alfabetico.filter((c) => !cantidades.has(c));
  selector.replaceChildren(
    el('option', { value: '' }, 'Todas'),
    ...(con.length ? [el('optgroup', { label: 'Con aperturas' }, con.map(opcion))] : []),
    el('optgroup', { label: 'Sin aperturas por ahora' }, sin.map(opcion)),
  );
  selector.value = elegida;
}

function pintarResumen() {
  const { proximas, recientes, verificadas } = contar(locales);
  $('n-proximas').textContent = proximas;
  $('n-recientes').textContent = recientes;
  $('n-verificadas').textContent = verificadas;
  $('aviso-ejemplos').hidden = !locales.some((l) => l.esEjemplo);
}

function pintar() {
  const filtros = leerFiltros();
  const visibles = ordenar(filtrar(locales, filtros, marcas), filtros.orden);
  $('total').textContent = visibles.length === 1 ? '1 local' : `${visibles.length} locales`;
  lista.replaceChildren(
    ...(visibles.length
      ? visibles.map((local) => crearTarjeta(local, marcas, alMarcar))
      : [avisoVacio(filtros)]),
  );
  dial.dibujar(locales, visibles);
}

function alMarcar(tipo, id, activa) {
  if (tipo === 'visitado') $(`local-${id}`)?.classList.toggle('visitada', activa);
  if (tipo === 'favorito' && !activa && leerFiltros().favoritos) pintar();
}

/** Recalcula los días contra la fecha de hoy y vuelve a dibujar todo. */
function actualizar() {
  const hoy = hoyEnSantiago();
  locales = registros.map((r) => prepararLocal(r, hoy)).filter(Boolean);
  pintarComunas();
  pintarResumen();
  pintar();
}

async function cargar() {
  try {
    const respuesta = await fetch(URL_DATOS, { cache: 'no-cache' });
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    const datos = await respuesta.json();
    registros = Array.isArray(datos.aperturas) ? datos.aperturas : [];
    cargadoEn = Date.now();

    const momento = momentoLegible(datos.ultima_actualizacion);
    $('actualizado').textContent = momento
      ? `Última actualización automática: ${momento}`
      : 'La búsqueda automática aún no corre por primera vez';
    actualizar();
  } catch (error) {
    // Sin señal en la calle: si ya había datos en pantalla, se quedan.
    if (registros.length) return;
    $('actualizado').textContent = 'Sin datos';
    lista.replaceChildren(
      aviso(
        'No se pudieron cargar las aperturas',
        `Revisa tu conexión y vuelve a intentar. (${error.message})`,
        el('button', { class: 'boton boton-borde', type: 'button', onclick: cargar }, 'Reintentar'),
      ),
    );
  } finally {
    lista.setAttribute('aria-busy', 'false');
  }
}

formulario.addEventListener('input', pintar);
formulario.addEventListener('submit', (evento) => {
  evento.preventDefault();
  document.activeElement?.blur(); // cierra el teclado del celular
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (Date.now() - cargadoEn > MINUTOS_PARA_RECARGAR * 60_000) {
    cargar();
    cargarPrecios();
  }
});

cargar();
cargarPrecios();
