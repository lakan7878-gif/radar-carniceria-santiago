// Reglas para comparar precios: qué corte es cada producto y cuánto sale el kilo.
// Ante la duda se descarta: un precio mal leído ganaría siempre la comparación.

import { CORTES } from '../js/cortes.js';
import { sinTildes } from '../js/locales.js';

/** Desde esta cantidad la compra es "mayorista": no compite salvo que se pida. */
export const KILOS_MAYORISTA = 5;

const KILO_MINIMO = 1_500;
const KILO_MAXIMO = 90_000;
const DIFERENCIA_TOLERADA = 0.1;
const FRACCION_DUDOSA = 0.45;

// Adobados y ahumados cuestan distinto que el corte solo.
const PREPARADO =
  /\b(adobad|marinad|acaramelad|ahumad|alinad|alino|apanad|sazonad|rellen|chimichurri|mostaza|merken|merquen|bbq|barbecue|teriyaki|ajo|oregano|limon|hierbas|cerveza|especias|pimenton|salsa|precocid|cocid|sureno|criollo|(a la|cerdo) chilena)/;
// Mezclas, elaborados y cortes con hueso que solo nombran al corte.
const OTRO_PRODUCTO =
  /\b(pack|packs|combo|box|parrillada|hamburguesas?|molida|tartaro|chorizos?|longanizas?|jamon|salame|empanadas?|brochetas?|tomahawk|t bone|chuleton|entrecot|recortes?|cubos|baby|ribs)\b|\bchuletas?\b(?! (de )?(centro|vetadas?)\b)|\blomo (liso|vetado) c(on|\/) ?hueso/;
const OTRO_ANIMAL =
  /\b(cordero|pollo|pavo|pato|equino|caballo|jabali|ciervo|salmon|merluza|reineta|tilapia|atun|pescado|congrio|vegan[oa]|soya)\b/;

function animalDe(nombre, categorias) {
  const cerdo = /\b(cerdo|porc|porcino)\b/;
  const vacuno = /\b(vacuno|novillo|ternero|ternera|vaquilla|angus|wagyu)\b/;
  for (const texto of [nombre, categorias]) {
    const esCerdo = cerdo.test(texto);
    const esVacuno = vacuno.test(texto);
    if (esCerdo !== esVacuno) return esCerdo ? 'cerdo' : 'vacuno';
  }
  return null;
}

/** Devuelve el id del corte, o null si el producto no es un corte solo y sin preparar. */
export function reconocerCorte(nombre, categorias = '') {
  const texto = sinTildes(nombre).replace(/\s+/g, ' ');
  if (PREPARADO.test(texto) || OTRO_PRODUCTO.test(texto)) return null;
  // "Pollo ganso" y "pollo barriga" son cortes de vacuno.
  if (OTRO_ANIMAL.test(texto.replace(/\bpollo (ganso|barriga)\b/g, ''))) return null;

  const animal = animalDe(texto, sinTildes(categorias));
  let mejor = null;
  for (const corte of CORTES) {
    const hallado = corte.patron.exec(texto);
    if (!hallado) continue;
    if (animal ? animal !== corte.animal : corte.exigeAnimal) continue;
    // Manda lo que se nombra primero: "costillar con malaya" es costillar.
    const largo = hallado[0].length;
    if (!mejor || hallado.index < mejor.desde || (hallado.index === mejor.desde && largo > mejor.largo)) {
      mejor = { id: corte.id, desde: hallado.index, largo };
    }
  }
  if (!mejor) return null;
  // "Malaya" de otro animal delante del corte aceptado: "malaya con lomo liso".
  const antes = CORTES.some((c) => {
    const hallado = c.patron.exec(texto);
    return hallado && hallado.index < mejor.desde;
  });
  return antes ? null : mejor.id;
}

const numero = (texto) => Number(texto.replace(',', '.'));

/** Pesos chilenos escritos como "$16.990" o "$ 16,990". */
export function pesos(texto) {
  const hallado = /\$\s*(\d{1,3}(?:[.,]\d{3})+|\d{3,6})/.exec(String(texto ?? ''));
  return hallado ? Number(hallado[1].replace(/[.,]/g, '')) : null;
}

/** Kilos que trae el envase según el nombre: "2 kg", "1.8 a 2.0 Kg", "5 unidades de 300 grms". */
export function kilosDe(nombre) {
  const texto = sinTildes(nombre);
  const enKilos = /(\d+(?:[.,]\d+)?)(?:\s*(?:a|-)\s*(\d+(?:[.,]\d+)?))?\s*k(?:gs?|ilos?|)\b/.exec(texto);
  if (enKilos) {
    const desde = numero(enKilos[1]);
    const hasta = enKilos[2] ? numero(enKilos[2]) : desde;
    return (desde + hasta) / 2 || null;
  }
  const enGramos = /(\d{2,4})\s*g(?:r|rs|rms|ramos)?\b/.exec(texto);
  if (!enGramos) return null;
  const unidades = /(\d{1,2})\s*(?:unidades|un|medallones|bistecs?)\b/.exec(texto);
  return (Number(enGramos[1]) * (unidades ? Number(unidades[1]) : 1)) / 1000 || null;
}

function kiloDeclarado(texto) {
  const plano = sinTildes(texto).replace(/\s+/g, ' ');
  const hallado =
    /precio (?:por|x) (?:kg|kilo)\.?:? ?(\$ ?[\d.,]+)/.exec(plano) ?? /(\$ ?[\d.,]+)[ .-]*(?:el|x|por) (?:kg|kilo)\b/.exec(plano);
  return hallado ? pesos(hallado[1]) : null;
}

/**
 * Lleva un producto a precio por kilo.
 * `sinPeso: 'kilo'` indica que la tienda vende por kilo cuando no dice el peso;
 * `precioEs: 'kilo'`, que su precio siempre es por kilo, aunque venda por caja.
 */
export function calcularKilo(producto, { precioEs, sinPeso } = {}) {
  let kilos = producto.kilos ?? kilosDe(producto.nombre);
  let porKilo = producto.precioKilo ?? null;
  let antes = producto.antesKilo ?? null;

  if (porKilo === null) {
    const { precio } = producto;
    if (!precio) return { error: 'sin precio' };
    const nombraKilo = /\b(kg|kilo)\b/.test(sinTildes(producto.nombre));
    const declarado = kiloDeclarado(`${producto.nombre} ${producto.texto ?? ''}`);
    let divisor = precioEs === 'kilo' || producto.precioEsKilo ? 1 : kilos;
    if (!divisor && declarado && precio >= declarado) {
      // Pieza entera sin peso, pero con el valor del kilo escrito: el peso sale de ahí.
      divisor = precio / declarado;
      kilos = divisor;
    }
    divisor ??= nombraKilo || sinPeso === 'kilo' ? 1 : null;
    if (!divisor) return { error: 'sin peso' };
    porKilo = precio / divisor;
    if (producto.antes > precio) antes = producto.antes / divisor;
    if (declarado && Math.abs(porKilo - declarado) / declarado > DIFERENCIA_TOLERADA) {
      return { error: 'la tienda se contradice' };
    }
  }
  if (porKilo < KILO_MINIMO || porKilo > KILO_MAXIMO) return { error: 'precio fuera de rango' };
  kilos = kilos ? Math.round(kilos * 100) / 100 : null;
  return {
    precioKilo: Math.round(porKilo),
    antesKilo: antes > porKilo ? Math.round(antes) : null,
    kilos,
  };
}

/** Convierte los productos de una tienda en registros: el más barato de cada corte. */
export function crearRegistros(productos, tienda, hoy) {
  const mejores = new Map();
  const descartes = [];
  for (const producto of productos) {
    const corte = reconocerCorte(producto.nombre, producto.categorias);
    if (!corte || producto.disponible === false) continue;
    const calculo = calcularKilo(producto, tienda);
    if (calculo.error) {
      descartes.push(`${tienda.nombre}: ${producto.nombre} (${calculo.error})`);
      continue;
    }
    const mayorista = producto.mayorista ?? (calculo.kilos ?? 0) >= KILOS_MAYORISTA;
    const registro = {
      corte,
      tienda: tienda.id,
      producto: producto.nombre,
      precio_kilo: calculo.precioKilo,
      antes_kilo: calculo.antesKilo,
      kilos: calculo.kilos,
      formato: producto.formato ?? null,
      nota: producto.nota ?? null,
      mayorista,
      url: producto.url ?? tienda.url,
      visto_el: hoy,
    };
    const clave = `${corte}|${mayorista}`;
    if (!mejores.has(clave) || registro.precio_kilo < mejores.get(clave).precio_kilo) mejores.set(clave, registro);
  }
  return { registros: [...mejores.values()], descartes };
}

function mediana(valores) {
  const orden = [...valores].sort((a, b) => a - b);
  const mitad = Math.floor(orden.length / 2);
  return orden.length % 2 ? orden[mitad] : (orden[mitad - 1] + orden[mitad]) / 2;
}

/** Separa los precios demasiado bajos frente a las demás tiendas: suelen ser errores. */
export function quitarDudosos(registros) {
  const porCorte = Map.groupBy
    ? Map.groupBy(registros, (r) => r.corte)
    : registros.reduce((mapa, r) => mapa.set(r.corte, [...(mapa.get(r.corte) ?? []), r]), new Map());
  const dudosos = new Set();
  for (const grupo of porCorte.values()) {
    if (grupo.length < 4) continue;
    const limite = mediana(grupo.map((r) => r.precio_kilo)) * FRACCION_DUDOSA;
    for (const r of grupo) if (r.precio_kilo < limite) dudosos.add(r);
  }
  return { confiables: registros.filter((r) => !dudosos.has(r)), dudosos: [...dudosos] };
}
