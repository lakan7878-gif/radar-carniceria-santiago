// Piezas que comparten las súper ofertas y la comparación por corte.

import { detalleFormato } from './comparar.js';
import { fechaCorta } from './fechas.js';
import { el } from './dom.js';

export function enlaceTienda(clase, precio, texto) {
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

/** Lo que conviene saber antes de ir: cuánto hay que llevar, condiciones y fecha. */
export function detalles(precio) {
  return [detalleFormato(precio), ...precio.notas, precio.fecha && `Precio del ${fechaCorta(precio.fecha)}`].filter(Boolean);
}
