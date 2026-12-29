// Reglas de los locales: estado según la fecha, filtros, orden y enlaces.

import { VENTANA_DIAS, diasEntre, esFechaISO } from './fechas.js';

/** Texto en minúsculas y sin tildes, para comparar. */
export function sinTildes(texto) {
  return String(texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Solo acepta enlaces http(s): los datos vienen de la web y no son de confianza. */
export function urlSegura(valor) {
  try {
    const url = new URL(valor);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Enlace gratuito de Google Maps, sin API key. */
export function urlMapa({ nombre, direccion, comuna }) {
  const consulta = [nombre, direccion, comuna, 'Santiago Chile'].filter(Boolean).join(' ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consulta)}`;
}

export function etiquetaEstado(dias, precision) {
  if (dias === null) return 'Abre pronto';
  if (precision === 'estimada' && dias >= -1) return 'Abierta hace poco';
  if (dias === 0) return 'Abre hoy';
  if (dias === 1) return 'Abre mañana';
  if (dias > 1) return `Abre en ${dias} días`;
  if (dias === -1) return 'Abrió ayer';
  return `Abierta hace ${precision === 'estimada' ? '~' : ''}${-dias} días`;
}

/**
 * Convierte un registro del JSON en un local listo para mostrar.
 * Devuelve null si está incompleto o fuera de la ventana de ±30 días.
 */
export function prepararLocal(registro, hoy) {
  if (!registro?.id || !registro.nombre) return null;

  const base = {
    id: String(registro.id),
    nombre: registro.nombre,
    cadena: registro.cadena || null,
    comuna: registro.comuna || null,
    direccion: registro.direccion || null,
    oferta: registro.oferta || null,
    ofertaVerificada: Boolean(registro.oferta && registro.oferta_verificada),
    motivo: registro.motivo || null,
    urlRedSocial: urlSegura(registro.url_red_social),
    urlFuente: urlSegura(registro.url_fuente),
    esEjemplo: Boolean(registro.es_ejemplo),
  };

  if (esFechaISO(registro.fecha_apertura)) {
    const dias = diasEntre(hoy, registro.fecha_apertura);
    if (Math.abs(dias) > VENTANA_DIAS) return null;
    return {
      ...base,
      fecha: registro.fecha_apertura,
      dias,
      precision: registro.precision_fecha === 'estimada' ? 'estimada' : 'exacta',
      estado: dias > 0 ? 'proxima' : 'reciente',
    };
  }

  // Anunciada sin día: cuenta como próxima hasta 30 días después del anuncio.
  const anuncio = [registro.fecha_publicacion, registro.detectada_el].find(esFechaISO);
  if (!anuncio || diasEntre(anuncio, hoy) > VENTANA_DIAS) return null;
  return { ...base, fecha: null, dias: null, precision: 'sin_fecha', estado: 'proxima' };
}

export function contar(locales) {
  return {
    proximas: locales.filter((l) => l.estado === 'proxima').length,
    recientes: locales.filter((l) => l.estado === 'reciente').length,
    verificadas: locales.filter((l) => l.ofertaVerificada).length,
  };
}

export function filtrar(locales, filtros, marcas) {
  const palabras = sinTildes(filtros.texto).split(/\s+/).filter(Boolean);
  return locales.filter((local) => {
    if (filtros.comuna && local.comuna !== filtros.comuna) return false;
    if (filtros.estado && local.estado !== filtros.estado) return false;
    if (filtros.conLink && !local.urlRedSocial && !local.ofertaVerificada) return false;
    if (filtros.favoritos && !marcas.tiene('favorito', local.id)) return false;
    if (palabras.length === 0) return true;
    const contenido = sinTildes(
      [local.nombre, local.cadena, local.direccion, local.comuna, local.oferta, local.motivo].join(' '),
    );
    return palabras.every((palabra) => contenido.includes(palabra));
  });
}

function porCercania(a, b) {
  // Las que no tienen día confirmado van al final.
  const distancia = (l) => (l.dias === null ? Infinity : Math.abs(l.dias));
  const da = distancia(a);
  const db = distancia(b);
  if (da !== db) return da - db;
  return (b.dias ?? 0) - (a.dias ?? 0) || a.nombre.localeCompare(b.nombre, 'es');
}

export function ordenar(locales, orden) {
  const copia = [...locales];
  if (orden !== 'comuna') return copia.sort(porCercania);
  return copia.sort((a, b) => {
    if (a.comuna !== b.comuna) {
      if (!a.comuna) return 1;
      if (!b.comuna) return -1;
      return a.comuna.localeCompare(b.comuna, 'es');
    }
    return porCercania(a, b);
  });
}
