// Reglas de la comparación de precios: qué se muestra y en qué orden.

import { CORTES } from './cortes.js';
import { diasEntre, esFechaISO } from './fechas.js';
import { urlSegura } from './locales.js';

/** Un precio más viejo que esto ya no se muestra. */
export const DIAS_VIGENTE = 7;

export const CORTES_HABITUALES = CORTES.filter((c) => c.habitual).map((c) => c.id);

/**
 * Cortes elegidos al abrir la página. Respeta lo guardado y suma los habituales
 * que se agregaron después de guardarlo.
 */
export function elegidosAlAbrir(guardado) {
  // Antes se guardaba solo la lista, y la sobrecostilla aún no era habitual.
  const { elegidos, habituales } = Array.isArray(guardado)
    ? { elegidos: guardado, habituales: CORTES_HABITUALES.filter((id) => id !== 'sobrecostilla') }
    : (guardado ?? {});
  if (!Array.isArray(elegidos) || !Array.isArray(habituales)) return CORTES_HABITUALES;
  const nuevos = CORTES_HABITUALES.filter((id) => !habituales.includes(id));
  return [...new Set([...elegidos, ...nuevos])].filter((id) => CORTES.some((c) => c.id === id));
}

/** Revisa los datos leídos de las tiendas y descarta lo incompleto o vencido. */
export function prepararPrecios(datos, hoy) {
  const tiendas = new Map((datos?.tiendas ?? []).map((t) => [t.id, t]));
  return (datos?.precios ?? []).flatMap((r) => {
    const tienda = tiendas.get(r.tienda);
    const url = urlSegura(r.url);
    if (!tienda || !url || !r.producto || !(r.precio_kilo > 0) || !esFechaISO(r.visto_el)) return [];
    const dias = diasEntre(r.visto_el, hoy);
    if (dias > DIAS_VIGENTE) return [];
    return [
      {
        corte: r.corte,
        tienda: tienda.nombre,
        idTienda: tienda.id,
        notas: [r.nota, tienda.nota].filter(Boolean),
        producto: r.producto,
        kilo: r.precio_kilo,
        antes: r.antes_kilo > r.precio_kilo ? r.antes_kilo : null,
        kilos: r.kilos > 0 ? r.kilos : null,
        formato: r.formato || null,
        mayorista: Boolean(r.mayorista),
        url,
        dias,
        fecha: dias > 0 ? r.visto_el : null,
      },
    ];
  });
}

/** Precios de un corte, del más barato al más caro, con uno por tienda. */
export function compararCorte(precios, corte, { mayorista = false } = {}) {
  const porTienda = new Map();
  for (const precio of precios) {
    if (precio.corte !== corte || (precio.mayorista && !mayorista)) continue;
    const actual = porTienda.get(precio.idTienda);
    if (!actual || precio.kilo < actual.kilo) porTienda.set(precio.idTienda, precio);
  }
  return [...porTienda.values()].sort((a, b) => a.kilo - b.kilo || a.tienda.localeCompare(b.tienda, 'es'));
}

/** Un grupo por corte elegido, en el orden del catálogo, y el más barato de todos. */
export function compararCortes(precios, elegidos, opciones) {
  const grupos = CORTES.filter((c) => elegidos.has(c.id)).map((corte) => ({
    corte,
    precios: compararCorte(precios, corte.id, opciones),
  }));
  let ganador = null;
  for (const { corte, precios: lista } of grupos) {
    if (lista.length && (!ganador || lista[0].kilo < ganador.precio.kilo)) ganador = { corte, precio: lista[0] };
  }
  return { grupos, ganador };
}

/** Una súper oferta cuesta al menos este porcentaje menos que el precio típico de las otras tiendas. */
export const MENOS_QUE_LAS_DEMAS = 20;

/** Y su tienda la rebajó al menos este porcentaje: el "antes" solo no basta, porque puede venir inflado. */
const REBAJA_MINIMA = 10;
const OTRAS_TIENDAS_MINIMAS = 4;
const DIAS_DE_OFERTA = 2;

const porcentajeMenos = (precio, referencia) => Math.floor((1 - precio / referencia) * 100);

function mediana(valores) {
  const orden = [...valores].sort((a, b) => a - b);
  const mitad = Math.floor(orden.length / 2);
  return orden.length % 2 ? orden[mitad] : Math.round((orden[mitad - 1] + orden[mitad]) / 2);
}

/** La mejor rebaja de cada corte, si además es el precio más bajo y le gana lejos a las otras tiendas. */
export function superOfertas(precios) {
  const vigentes = precios.filter((p) => p.dias <= DIAS_DE_OFERTA);
  return CORTES.flatMap((corte) => {
    const lista = compararCorte(vigentes, corte.id);
    const masBaratas = lista.filter((p) => p.kilo === lista[0].kilo);
    // Entre las que empatan se prefiere la que no pone condiciones.
    const [precio] = masBaratas
      .filter((p) => p.antes && porcentajeMenos(p.kilo, p.antes) >= REBAJA_MINIMA)
      .sort((a, b) => a.notas.length - b.notas.length || b.antes - a.antes);
    const otras = lista.filter((p) => p !== precio);
    if (!precio || otras.length < OTRAS_TIENDAS_MINIMAS) return [];
    const tipico = mediana(otras.map((p) => p.kilo));
    const menos = porcentajeMenos(precio.kilo, tipico);
    if (menos < MENOS_QUE_LAS_DEMAS) return [];
    return [{ corte, precio, tipico, tiendas: otras.length, menos, iguales: masBaratas.filter((p) => p !== precio) }];
  }).sort((a, b) => b.menos - a.menos);
}

const formatoPesos = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });

export function enPesos(valor) {
  // Algunos navegadores omiten el punto en los números de cuatro cifras.
  return `$${formatoPesos.format(valor).replace(/^(\d)(\d{3})$/, '$1.$2')}`;
}

/** Cuánto hay que llevar: "Pieza de 1,7 kg aprox.: pagas $26.333". Null si se vende por kilo. */
export function detalleFormato({ formato, kilos, kilo }) {
  if (formato) return `Se vende ${/^desde/.test(formato) ? formato : `por ${formato}`}`;
  if (!kilos || kilos === 1) return null;
  const pagas = `pagas ${enPesos(Math.round(kilo * kilos))}`;
  if (kilos < 1) return `Envase de ${Math.round(kilos * 1000)} g: ${pagas}`;
  return `Pieza de ${String(kilos).replace('.', ',')} kg aprox.: ${pagas}`;
}
