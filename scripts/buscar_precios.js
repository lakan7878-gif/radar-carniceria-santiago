// Lee los precios publicados por las tiendas de scripts/tiendas.js, los lleva a
// precio por kilo y actualiza data/precios.json. No usa Tavily ni gasta créditos.
//
//   node scripts/buscar_precios.js [otro/precios.json]

import { readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { diasEntre, esFechaISO, hoyEnSantiago } from '../js/fechas.js';
import { crearRegistros, quitarDudosos } from './precio_kilo.js';
import { TIENDAS } from './tiendas.js';

const ARCHIVO = process.argv[2] ? pathToFileURL(resolve(process.argv[2])) : new URL('../data/precios.json', import.meta.url);

/** Si una tienda no responde, su último precio se muestra hasta estos días. */
export const DIAS_DE_RESPALDO = 7;

const LIMITE_MS = 30_000;
const PAUSA_MS = 1_000;

/** Página a la que Líder desvía cuando pide una comprobación humana. */
const BLOQUEO = /\/blocked\b/;

const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));

async function pedir(url, { fetch, pausa }) {
  for (let intento = 0; ; intento += 1) {
    let respuesta;
    try {
      respuesta = await fetch(url, {
        headers: { 'User-Agent': 'precios-carne/1.0', 'Accept-Language': 'es-CL' },
        signal: AbortSignal.timeout(LIMITE_MS),
      });
      if (respuesta.ok && !BLOQUEO.test(respuesta.url)) return await respuesta.text();
    } catch (error) {
      if (intento >= 1) throw error;
    }
    // Una comprobación humana, un 403 o un 429 es la tienda diciendo que no: no se insiste.
    if (respuesta && BLOQUEO.test(respuesta.url)) throw new Error('pide comprobar que no es un robot');
    if (respuesta && !respuesta.ok && (respuesta.status < 500 || intento >= 1)) throw new Error(`HTTP ${respuesta.status}`);
    await esperar(pausa);
  }
}

export async function leerTienda(tienda, hoy, { fetch = globalThis.fetch, pausa = PAUSA_MS } = {}) {
  const productos = [];
  for (const [i, pagina] of tienda.paginas.entries()) {
    if (i > 0) await esperar(pausa);
    const cuerpo = await pedir(pagina.url, { fetch, pausa });
    productos.push(...tienda.leer(cuerpo, { base: tienda.url, categorias: pagina.categorias, cajas: tienda.cajas }));
  }
  const { registros, descartes } = crearRegistros(productos.filter((p) => p.nombre), tienda, hoy);
  if (registros.length === 0) throw new Error('no se reconoció ningún corte con precio');
  return { registros, descartes };
}

/** Junta lo leído hoy con el respaldo de las tiendas que no respondieron. */
export function combinarPrecios(anteriores, lecturas, hoy) {
  return lecturas.flatMap(({ tienda, registros }) => {
    if (registros) return registros;
    return anteriores.filter(
      (r) => r.tienda === tienda.id && esFechaISO(r.visto_el) && diasEntre(r.visto_el, hoy) <= DIAS_DE_RESPALDO,
    );
  });
}

async function leerAnteriores() {
  try {
    return JSON.parse(await readFile(ARCHIVO, 'utf8')).precios ?? [];
  } catch {
    return [];
  }
}

function anotar(tipo, titulo, mensaje) {
  if (!process.env.GITHUB_ACTIONS) return;
  const escapado = mensaje.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
  console.log(`::${tipo} title=${titulo}::${escapado}`);
}

async function principal() {
  const ahora = new Date();
  const hoy = hoyEnSantiago(ahora);
  const anteriores = await leerAnteriores();

  // Son sitios distintos, así que se leen a la vez; dentro de cada uno, con pausa.
  const lecturas = await Promise.all(
    TIENDAS.map(async (tienda) => {
      try {
        return { tienda, ...(await leerTienda(tienda, hoy)) };
      } catch (error) {
        return { tienda, error: error.cause?.code ?? error.message };
      }
    }),
  );

  const fallidas = lecturas.filter((l) => l.error);
  const detalle = fallidas.map((l) => `${l.tienda.nombre}: ${l.error}`).join('\n');
  // Sin ninguna tienda no se toca el archivo: la web sigue con lo de ayer.
  if (fallidas.length === lecturas.length) throw new Error(`No respondió ninguna tienda.\n${detalle}`);

  const { confiables, dudosos } = quitarDudosos(combinarPrecios(anteriores, lecturas, hoy));
  confiables.sort(
    (a, b) => a.corte.localeCompare(b.corte) || a.precio_kilo - b.precio_kilo || a.tienda.localeCompare(b.tienda),
  );
  const conPrecio = new Set(confiables.map((r) => r.tienda));
  const datos = {
    ultima_actualizacion: ahora.toISOString(),
    tiendas: TIENDAS.filter((t) => conPrecio.has(t.id)).map(({ id, nombre, tipo, url, nota }) => ({
      id, nombre, tipo, url, nota: nota ?? null,
    })),
    precios: confiables,
  };
  const temporal = new URL('./precios.json.tmp', ARCHIVO);
  await writeFile(temporal, `${JSON.stringify(datos, null, 2)}\n`, 'utf8');
  await rename(temporal, ARCHIVO);

  for (const { tienda, registros, error } of lecturas) {
    console.log(`  ${tienda.nombre.padEnd(22)} ${error ? `no se pudo leer: ${error}` : `${registros.length} cortes`}`);
  }
  console.log(`\nPrecios guardados: ${confiables.length}, de ${conPrecio.size} tiendas.`);
  const descartes = lecturas.flatMap((l) => l.descartes ?? []);
  if (descartes.length) console.log(`Sin comparar:\n  ${descartes.join('\n  ')}`);
  for (const r of dudosos) console.log(`  Precio dudoso: ${r.tienda}, ${r.producto}, $${r.precio_kilo} el kilo`);

  anotar('notice', 'Precios', `Precios guardados: ${confiables.length}, de ${conPrecio.size} tiendas.`);
  if (fallidas.length) anotar('warning', 'Tiendas sin leer', detalle);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch((error) => {
    console.error(`Error: ${error.message}`);
    anotar('error', 'Precios', error.message);
    process.exitCode = 1;
  });
}
