// El dial de la balanza: 30 días atrás a la izquierda, 30 días adelante a la
// derecha y la aguja en hoy. Cada punto es un local.

import { VENTANA_DIAS } from './fechas.js';
import { svg } from './dom.js';

const CENTRO = { x: 200, y: 204 };
const RADIO = 168;
const CARRILES = [146, 132, 118];

function punto(dias, radio) {
  const angulo = (dias / VENTANA_DIAS) * (Math.PI / 2);
  return {
    x: +(CENTRO.x + radio * Math.sin(angulo)).toFixed(2),
    y: +(CENTRO.y - radio * Math.cos(angulo)).toFixed(2),
  };
}

function caratula() {
  const izquierda = punto(-VENTANA_DIAS, RADIO);
  const derecha = punto(VENTANA_DIAS, RADIO);
  const piezas = [
    svg('path', {
      class: 'dial-cara',
      d: `M${izquierda.x} ${izquierda.y} A${RADIO} ${RADIO} 0 0 1 ${derecha.x} ${derecha.y} Z`,
    }),
  ];
  for (let dia = -VENTANA_DIAS; dia <= VENTANA_DIAS; dia += 1) {
    const largo = dia % 10 === 0 ? 14 : dia % 5 === 0 ? 10 : 6;
    const a = punto(dia, RADIO - 3);
    const b = punto(dia, RADIO - 3 - largo);
    piezas.push(
      svg('line', {
        class: dia % 10 === 0 ? 'dial-marca dial-marca-mayor' : 'dial-marca',
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
      }),
    );
    if (dia % 10 === 0) {
      const n = punto(dia, RADIO + 15);
      piezas.push(
        svg(
          'text',
          { class: 'dial-numero', x: n.x, y: n.y - (Math.abs(dia) === VENTANA_DIAS ? 8 : 0) },
          dia === 0 ? 'Hoy' : String(Math.abs(dia)),
        ),
      );
    }
  }
  return piezas;
}

function aguja() {
  const { x, y } = CENTRO;
  return svg(
    'g',
    { class: 'dial-aguja' },
    svg('path', { d: `M${x - 4.5} ${y} L${x} ${y - 152} L${x + 4.5} ${y} Z` }),
    svg('circle', { cx: x, cy: y, r: 11 }),
  );
}

export function crearDial(contenedor, alElegir) {
  const puntos = svg('g');
  const lienzo = svg(
    'svg',
    { viewBox: '0 0 400 204', role: 'img', 'aria-label': 'Aperturas por fecha' },
    ...caratula(),
    puntos,
    aguja(),
  );
  contenedor.prepend(lienzo);

  return {
    /** Dibuja todos los locales con fecha y atenúa los que el filtro deja fuera. */
    dibujar(locales, visibles) {
      const ids = new Set(visibles.map((l) => l.id));
      const ocupados = [];
      const nodos = locales
        .filter((l) => l.dias !== null)
        .sort((a, b) => a.dias - b.dias)
        .map((local) => {
          // Si dos fechas quedan juntas, el punto baja al siguiente carril.
          let carril = CARRILES.findIndex(
            (_, i) => !ocupados.some((o) => o.carril === i && Math.abs(o.dias - local.dias) < 3),
          );
          if (carril === -1) carril = ocupados.length % CARRILES.length;
          ocupados.push({ carril, dias: local.dias });

          const { x, y } = punto(local.dias, CARRILES[carril]);
          const visible = ids.has(local.id);
          return svg(
            'g',
            {
              class: `dial-punto es-${local.estado}${visible ? '' : ' fuera'}`,
              onclick: visible ? () => alElegir(local.id) : null,
            },
            svg('title', null, local.nombre),
            svg('circle', { class: 'dial-toque', cx: x, cy: y, r: 15 }),
            svg('circle', { cx: x, cy: y, r: 6.5 }),
          );
        });
      puntos.replaceChildren(...nodos);
    },
  };
}
