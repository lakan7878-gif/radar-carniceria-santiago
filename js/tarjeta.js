import { fechaCorta } from './fechas.js';
import { etiquetaEstado, urlMapa } from './locales.js';
import { el, svg } from './dom.js';

const ICONOS = {
  favorito: 'M12 20.5 4.2 12.9a5 5 0 0 1 0-7.1 5 5 0 0 1 7.1 0l.7.7.7-.7a5 5 0 0 1 7.1 7.1Z',
  visitado: 'm4.5 12.5 5 5 10-11',
};

function enlaceExterno(clase, url, texto, nombre) {
  return el(
    'a',
    {
      class: clase,
      href: url,
      target: '_blank',
      rel: 'noopener noreferrer',
      'aria-label': `${texto}: ${nombre} (se abre en otra pestaña)`,
    },
    texto,
  );
}

function botonRedSocial(local) {
  if (local.urlRedSocial) {
    return enlaceExterno('boton boton-lleno', local.urlRedSocial, 'Ver oferta en red social', local.nombre);
  }
  if (local.urlFuente) {
    return enlaceExterno('boton boton-lleno', local.urlFuente, 'Ver la noticia', local.nombre);
  }
  return el('button', { class: 'boton boton-lleno', type: 'button', disabled: true }, 'Sin link todavía');
}

function botonMarca(tipo, texto, local, marcas, alMarcar) {
  return el(
    'button',
    {
      class: `marca marca-${tipo}`,
      type: 'button',
      'aria-pressed': String(marcas.tiene(tipo, local.id)),
      'aria-label': `${texto}: ${local.nombre}`,
      onclick: (evento) => {
        const activa = marcas.alternar(tipo, local.id);
        evento.currentTarget.setAttribute('aria-pressed', String(activa));
        alMarcar(tipo, local.id, activa);
      },
    },
    svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: ICONOS[tipo] })),
    texto,
  );
}

function detalleFecha(local) {
  if (local.precision === 'sin_fecha') return 'Día por confirmar';
  if (local.precision === 'estimada') return 'Fecha estimada';
  return fechaCorta(local.fecha);
}

function bloqueOferta(local) {
  if (!local.oferta) {
    return el('p', { class: 'motivo' }, local.motivo ?? 'Todavía no publica ofertas.');
  }
  return el(
    'div',
    { class: 'cartulina' },
    el('p', { class: 'cartulina-texto' }, local.oferta),
    el(
      'p',
      { class: 'cartulina-nota' },
      local.ofertaVerificada ? 'Oferta verificada' : 'Oferta sin verificar',
    ),
  );
}

export function crearTarjeta(local, marcas, alMarcar) {
  const idTitulo = `titulo-${local.id}`;
  return el(
    'article',
    {
      class: `tarjeta es-${local.estado}${marcas.tiene('visitado', local.id) ? ' visitada' : ''}`,
      id: `local-${local.id}`,
      tabindex: '-1',
      'aria-labelledby': idTitulo,
    },
    el(
      'p',
      { class: 'estado' },
      el('strong', null, etiquetaEstado(local.dias, local.precision)),
      el('span', null, detalleFecha(local)),
    ),
    el(
      'div',
      { class: 'cuerpo' },
      el(
        'div',
        null,
        el('h2', { id: idTitulo }, local.nombre),
        local.cadena && el('p', { class: 'cadena' }, `Cadena ${local.cadena}`),
        el(
          'p',
          { class: 'lugar' },
          el('strong', null, local.comuna ?? 'Comuna por confirmar'),
          el('span', null, local.direccion ?? 'Dirección por confirmar'),
        ),
      ),
      bloqueOferta(local),
      el(
        'div',
        { class: 'acciones' },
        botonRedSocial(local),
        enlaceExterno('boton boton-borde', urlMapa(local), 'Cómo llegar', local.nombre),
      ),
      el(
        'div',
        { class: 'marcas' },
        botonMarca('favorito', 'Favorito', local, marcas, alMarcar),
        botonMarca('visitado', 'Ya fui', local, marcas, alMarcar),
        local.esEjemplo && el('span', { class: 'ejemplo' }, 'Ejemplo'),
      ),
    ),
  );
}
