// Sección "¿Dónde está más barata la carne?".

import { CORTES } from './cortes.js';
import { CORTES_HABITUALES, compararCortes, detalleFormato, enPesos, prepararPrecios } from './comparar.js';
import { fechaCorta, hoyEnSantiago, momentoLegible } from './fechas.js';
import { sinTildes } from './locales.js';
import { el } from './dom.js';

const URL_DATOS = 'data/precios.json';
const CLAVE = 'radar-carnicero:cortes';

const $ = (id) => document.getElementById(id);

const elegidos = new Set(leerElegidos());
let precios = [];

function leerElegidos() {
  try {
    const guardados = JSON.parse(localStorage.getItem(CLAVE));
    if (Array.isArray(guardados)) return guardados.filter((id) => CORTES.some((c) => c.id === id));
  } catch {
    // Sin almacenamiento o con datos rotos: se parte de los habituales.
  }
  return CORTES_HABITUALES;
}

function guardarElegidos() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify([...elegidos]));
  } catch {
    // Modo privado: la selección dura hasta cerrar la página.
  }
}

function ficha(corte) {
  return el(
    'label',
    { class: 'ficha' },
    el('input', {
      type: 'checkbox',
      value: corte.id,
      checked: elegidos.has(corte.id),
      onchange: (evento) => {
        if (evento.currentTarget.checked) elegidos.add(corte.id);
        else elegidos.delete(corte.id);
        guardarElegidos();
        pintar();
      },
    }),
    el('span', null, corte.nombre),
  );
}

function pintarFichas() {
  const conPrecio = new Set(precios.map((p) => p.corte));
  const aLaVista = (c) => CORTES_HABITUALES.includes(c.id) || elegidos.has(c.id);
  $('cortes-visibles').replaceChildren(...CORTES.filter(aLaVista).map(ficha));

  const otros = CORTES.filter((c) => !aLaVista(c) && conPrecio.has(c.id));
  const grupo = (titulo, animal) =>
    el(
      'fieldset',
      null,
      el('legend', null, titulo),
      el('div', { class: 'fichas' }, otros.filter((c) => c.animal === animal).map(ficha)),
    );
  $('cortes-otros').replaceChildren(grupo('Vacuno', 'vacuno'), grupo('Cerdo', 'cerdo'));
}

function enlaceTienda(clase, precio, texto) {
  return el(
    'a',
    {
      class: clase,
      href: precio.url,
      target: '_blank',
      rel: 'noopener noreferrer',
      'aria-label': `${texto}: ${precio.producto} en ${precio.tienda} (se abre en otra pestaña)`,
    },
    texto,
  );
}

function detalles(precio) {
  return [detalleFormato(precio), ...precio.notas, precio.fecha && `Precio del ${fechaCorta(precio.fecha)}`].filter(Boolean);
}

/** El nombre del producto, salvo que solo repita el del corte. */
function lineaProducto({ producto }, corte) {
  return sinTildes(corte.nombre).startsWith(sinTildes(producto).trim()) ? null : el('p', null, producto);
}

function cartelGanador({ corte, precio }) {
  return el(
    'p',
    { class: 'ganador' },
    el('span', { class: 'ganador-titulo' }, 'Lo más barato de tu lista'),
    el('strong', null, enPesos(precio.kilo), el('small', null, ' el kilo')),
    el('span', { class: 'ganador-donde' }, `${corte.nombre} en ${precio.tienda}`),
  );
}

function filaTienda(precio, masBarato, corte) {
  const diferencia = precio.kilo - masBarato;
  return el(
    'li',
    null,
    el(
      'div',
      null,
      enlaceTienda('fila-tienda', precio, precio.tienda),
      lineaProducto(precio, corte),
      detalles(precio).map((texto) => el('p', null, texto)),
    ),
    el(
      'p',
      { class: 'fila-precio' },
      el('strong', null, enPesos(precio.kilo)),
      diferencia > 0 && el('span', null, `+${enPesos(diferencia)}`),
    ),
  );
}

function tarjetaCorte({ corte, precios: lista }) {
  if (lista.length === 0) {
    return el(
      'article',
      { class: 'corte' },
      el('h3', null, corte.nombre),
      el('p', { class: 'corte-vacio' }, 'Hoy ninguna de las tiendas comparadas publica su precio por kilo.'),
    );
  }
  const [mejor] = lista;
  return el(
    'article',
    { class: 'corte' },
    el('h3', null, corte.nombre),
    el(
      'p',
      { class: 'corte-precio' },
      el('strong', null, enPesos(mejor.kilo)),
      el('span', null, 'el kilo'),
      mejor.antes && el('span', { class: 'corte-antes' }, 'Oferta, antes ', el('s', null, enPesos(mejor.antes))),
    ),
    el(
      'div',
      { class: 'corte-datos' },
      el('p', { class: 'corte-tienda' }, mejor.tienda),
      lineaProducto(mejor, corte),
      detalles(mejor).map((texto) => el('p', null, texto)),
    ),
    enlaceTienda('boton boton-lleno', mejor, 'Ver en la tienda'),
    lista.length > 1
      ? el(
          'details',
          { 'data-corte': corte.id },
          el('summary', null, `Comparar las ${lista.length} tiendas`),
          el('ol', { class: 'comparacion' }, lista.map((precio) => filaTienda(precio, mejor.kilo, corte))),
        )
      : el('p', { class: 'corte-unico' }, 'Es la única tienda con precio publicado.'),
  );
}

function pintar() {
  const resultado = $('precios-resultado');
  const abiertos = new Set([...resultado.querySelectorAll('details[open]')].map((d) => d.dataset.corte));
  const { grupos, ganador } = compararCortes(precios, elegidos, { mayorista: $('mayorista').checked });
  if (grupos.length === 0) {
    resultado.replaceChildren(el('p', { class: 'aviso' }, 'Elige al menos un corte para comparar.'));
    return;
  }
  resultado.replaceChildren(
    ...(ganador && grupos.length > 1 ? [cartelGanador(ganador)] : []),
    el('div', { class: 'lista-cortes' }, grupos.map(tarjetaCorte)),
  );
  for (const d of resultado.querySelectorAll('details')) d.open = abiertos.has(d.dataset.corte);
}

function pintarNota(tiendas) {
  $('precios-nota').replaceChildren(
    el(
      'details',
      { class: 'precios-nota' },
      el('summary', null, 'Qué se compara y qué queda fuera'),
      el(
        'p',
        null,
        'Es el precio por kilo que cada tienda publica en su web, con IVA y sin despacho. En el local puede ser otro. ' +
          'No se cuentan los precios que exigen una tarjeta ni los cortes adobados o ahumados. ' +
          'Los precios de socio del Club Unimarc sí se cuentan, y llevan el aviso.',
      ),
      el('p', null, `Tiendas con precio hoy: ${tiendas.join(', ')}.`),
      el('p', null, 'Tottus no permite la lectura automática de sus precios, así que no aparece.'),
    ),
  );
}

export async function cargarPrecios() {
  try {
    const respuesta = await fetch(URL_DATOS, { cache: 'no-cache' });
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    const datos = await respuesta.json();
    precios = prepararPrecios(datos, hoyEnSantiago());
    const tiendas = [...new Set(precios.map((p) => p.tienda))].sort((a, b) => a.localeCompare(b, 'es'));
    if (tiendas.length === 0) {
      $('precios-resumen').textContent = 'No hay precios de los últimos 7 días. Se vuelven a leer todos los días a las 09:00.';
      $('cortes').hidden = true;
      $('precios-resultado').replaceChildren();
      $('precios-nota').replaceChildren();
      return;
    }
    const momento = momentoLegible(datos.ultima_actualizacion);
    $('precios-resumen').textContent =
      `Precio por kilo en ${tiendas.length} tiendas que venden en Santiago${momento ? `, leído el ${momento}` : ''}.`;
    $('cortes').hidden = false;
    pintarFichas();
    pintar();
    pintarNota(tiendas);
  } catch (error) {
    // Si ya había precios en pantalla, se quedan.
    if (precios.length) return;
    $('precios-resumen').textContent = `No se pudieron cargar los precios. Revisa tu conexión y vuelve a intentar. (${error.message})`;
    $('precios-resultado').replaceChildren(
      el('button', { class: 'boton boton-borde', type: 'button', onclick: cargarPrecios }, 'Reintentar'),
    );
  }
}

$('mayorista').addEventListener('change', pintar);
$('cortes').addEventListener('submit', (evento) => evento.preventDefault());
