// Sección "Súper ofertas de hoy". La regla está en superOfertas (comparar.js).

import { MENOS_QUE_LAS_DEMAS, enPesos, superOfertas } from './comparar.js';
import { detalles, enlaceTienda } from './producto.js';
import { el } from './dom.js';

const $ = (id) => document.getElementById(id);

const enLista = new Intl.ListFormat('es', { type: 'conjunction' });

/** "Santa Isabel y Unimarc (precio del Club Unimarc)" */
function tambienEn(iguales) {
  const nombres = iguales.map(({ tienda, notas }) => {
    if (notas.length === 0) return tienda;
    const condiciones = notas.join(', ');
    return `${tienda} (${condiciones[0].toLowerCase()}${condiciones.slice(1)})`;
  });
  return `Al mismo precio en ${enLista.format(nombres)}`;
}

/** Fuera de la lista por animal, "Lomo centro" no dice que es de cerdo. */
const nombreCompleto = ({ nombre, animal }) => (animal === 'cerdo' && !/cerdo/i.test(nombre) ? `${nombre} de cerdo` : nombre);

function cartel({ corte, precio, tipico, tiendas, menos, iguales }) {
  return el(
    'li',
    { class: 'cartel' },
    el('h3', null, nombreCompleto(corte)),
    el('p', { class: 'cartel-estrella' }, el('strong', null, `${menos}%`), ' menos'),
    el('p', { class: 'cartel-precio' }, el('strong', null, enPesos(precio.kilo)), ' el kilo'),
    el('p', { class: 'cartel-tipico' }, `Típico en otras ${tiendas} tiendas: ${enPesos(tipico)}`),
    el(
      'div',
      { class: 'cartel-datos' },
      el('p', { class: 'cartel-tienda' }, precio.tienda),
      detalles(precio).map((texto) => el('p', null, texto)),
      el('p', null, `Antes, según la tienda: ${enPesos(precio.antes)}`),
      iguales.length > 0 && el('p', null, tambienEn(iguales)),
    ),
    enlaceTienda('boton boton-lleno', precio, 'Ver en la tienda'),
  );
}

/** Primero los cortes elegidos; dentro de cada grupo, la mayor diferencia con las otras tiendas. */
export function pintarOfertas(precios, elegidos) {
  const ofertas = superOfertas(precios).sort((a, b) => elegidos.has(b.corte.id) - elegidos.has(a.corte.id));
  const cuantas = ofertas.length === 1 ? '1 corte rebajado' : `${ofertas.length} cortes rebajados`;
  $('ofertas-resumen').textContent = ofertas.length
    ? `${cuantas} por su tienda y al menos ${MENOS_QUE_LAS_DEMAS}% bajo el precio típico de las demás. Primero van los que tienes elegidos.`
    : `Ahora ningún corte está rebajado y además cuesta ${MENOS_QUE_LAS_DEMAS}% menos que en las otras tiendas. Se revisa todos los días.`;
  $('ofertas-lista').hidden = ofertas.length === 0;
  $('ofertas-lista').replaceChildren(...ofertas.map(cartel));
}

export function avisarSinOfertas() {
  $('ofertas-resumen').textContent = 'No se pudieron cargar las ofertas.';
}
