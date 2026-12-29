// Busca aperturas de carnicerías en Tavily, filtra los resultados con reglas
// fijas (scripts/filtro.js) y actualiza data/aperturas.json.
//
//   TAVILY_API_KEY=tvly-... node scripts/buscar_aperturas.js

import { createHash } from 'node:crypto';
import { appendFile, readFile, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { COMUNAS } from '../js/comunas.js';
import { VENTANA_DIAS, diasEntre, esFechaISO, hoyEnSantiago } from '../js/fechas.js';
import { CADENAS, DOMINIOS_DESCARTADOS, combinar, evaluar, sonElMismoLocal, urlCanonica } from './filtro.js';

const ARCHIVO = new URL('../data/aperturas.json', import.meta.url);
const TAVILY = 'https://api.tavily.com/search';

// Plan gratuito: 1.000 créditos al mes y cada búsqueda "basic" cuesta 1.
// 25 al día son 775 en un mes de 31 días: quedan 225 para ejecuciones manuales.
export const BUSQUEDAS_POR_DIA = 25;

const CASI_EN_REGISTRO = 60;
const REINTENTOS = 2;
const ESPERA_MS = 2_000;
const LIMITE_MS = 60_000;

/* -------------------------------------------------------------- Consultas */

/**
 * Las consultas del día: generales y cadenas siempre; comunas por turnos, así
 * que las 52 quedan cubiertas en menos de una semana.
 */
export function crearConsultas(hoy, maximo = BUSQUEDAS_POR_DIA) {
  const instagram = ['instagram.com'];
  const generales = [
    { query: '"nueva sucursal" OR "próxima apertura" OR "inauguración" carnicería Santiago' },
    { query: 'gran apertura carnicería Santiago de Chile precios de inauguración' },
    { query: 'nueva carnicería abre sus puertas Región Metropolitana Chile' },
    // En Tavily, "site:instagram.com" se pide con include_domains.
    { query: 'carnicería inauguración Santiago Chile', include_domains: instagram },
    { query: 'carnicería próxima apertura nueva sucursal Santiago Chile', include_domains: instagram },
    { query: 'carnicería gran inauguración Santiago Chile', include_domains: ['facebook.com'] },
    { query: 'carnicería nueva inauguración Santiago Chile ofertas', include_domains: ['tiktok.com'] },
  ];
  const cadenas = CADENAS.map(({ nombre }) => ({
    query: `"${nombre}" carnicería nueva sucursal inauguración Santiago Chile`,
  }));
  const fijas = [...generales, ...cadenas].slice(0, maximo);

  const cupo = Math.min(maximo - fijas.length, COMUNAS.length);
  const turno = diasEntre('2026-01-01', hoy) * cupo;
  const comunas = Array.from({ length: cupo }, (_, i) => {
    const comuna = COMUNAS[(turno + i) % COMUNAS.length];
    return { query: `carnicería inauguración nueva sucursal ${comuna} Santiago Chile` };
  });
  return [...fijas, ...comunas];
}

/* ----------------------------------------------------------------- Tavily */

/** Error que afecta a todas las consultas: no tiene sentido seguir pidiendo. */
export class ErrorDefinitivo extends Error {}

/** Aviso visible en la página de la ejecución de GitHub Actions, sin abrir el registro. */
function anotar(tipo, titulo, mensaje) {
  if (!process.env.GITHUB_ACTIONS) return;
  const escapado = mensaje.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
  console.log(`::${tipo} title=${titulo}::${escapado}`);
}

const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));

export async function consultarTavily(consulta, clave, { fetch = globalThis.fetch, espera = ESPERA_MS } = {}) {
  const cuerpo = JSON.stringify({
    search_depth: 'basic',
    topic: 'general',
    country: 'chile',
    time_range: 'month',
    include_published_date: true,
    include_raw_content: true,
    max_results: 20,
    ...(consulta.include_domains ? {} : { exclude_domains: DOMINIOS_DESCARTADOS }),
    ...consulta,
  });

  for (let intento = 0; ; intento += 1) {
    let fallo;
    try {
      const respuesta = await fetch(TAVILY, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${clave}` },
        body: cuerpo,
        signal: AbortSignal.timeout(LIMITE_MS),
      });
      if (respuesta.ok) return (await respuesta.json()).results ?? [];
      if (respuesta.status === 401) throw new ErrorDefinitivo('Tavily rechazó la clave: revisa TAVILY_API_KEY.');
      if (respuesta.status === 432 || respuesta.status === 433) {
        throw new ErrorDefinitivo('Se acabaron los créditos de Tavily de este mes.');
      }
      fallo = new Error(`Tavily respondió ${respuesta.status}`);
      // 429, 434 y 5xx son pasajeros; un 400 seguirá siendo un 400.
      if (respuesta.status < 500 && ![429, 434].includes(respuesta.status)) throw fallo;
    } catch (error) {
      if (error instanceof ErrorDefinitivo || error === fallo) throw error;
      fallo = error;
    }
    if (intento >= REINTENTOS) throw fallo;
    await esperar(espera * 2 ** intento);
  }
}

/* ------------------------------------------------------------------ Datos */

export function dentroDeVentana(registro, hoy) {
  if (esFechaISO(registro.fecha_apertura)) {
    return Math.abs(diasEntre(hoy, registro.fecha_apertura)) <= VENTANA_DIAS;
  }
  const anuncio = [registro.fecha_publicacion, registro.detectada_el].find(esFechaISO);
  return Boolean(anuncio) && diasEntre(anuncio, hoy) <= VENTANA_DIAS;
}

function crearId(registro) {
  const huella = createHash('sha256').update(urlCanonica(registro.url_fuente) ?? registro.nombre).digest('hex');
  return `local-${huella.slice(0, 12)}`;
}

/**
 * Suma los locales nuevos a los guardados. Quita los ejemplos y los vencidos, y
 * conserva el id de los que ya estaban (de él dependen "Favorito" y "Ya fui").
 */
export function fusionar(guardados, hallados, hoy) {
  const lista = guardados.filter((r) => !r.es_ejemplo && dentroDeVentana(r, hoy));
  let nuevas = 0;
  for (const hallado of [...hallados].sort((a, b) => b.puntaje - a.puntaje)) {
    const posicion = lista.findIndex((r) => sonElMismoLocal(r, hallado));
    if (posicion === -1) {
      lista.push({ id: crearId(hallado), ...hallado, detectada_el: hoy });
      nuevas += 1;
    } else {
      lista[posicion] = combinar(lista[posicion], hallado);
    }
  }
  const orden = (r) => r.fecha_apertura ?? '9999-12-31';
  lista.sort((a, b) => orden(a).localeCompare(orden(b)) || a.id.localeCompare(b.id));
  return { aperturas: lista, nuevas };
}

/** Evalúa los resultados sin repetir enlaces y cuenta por qué se descartó cada uno. */
export function clasificar(resultados, hoy) {
  const vistos = new Set();
  const aceptados = [];
  const descartes = new Map();
  const casi = [];
  for (const resultado of resultados) {
    const clave = urlCanonica(resultado.url);
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    const veredicto = evaluar(resultado, hoy);
    if (veredicto.aceptado) {
      aceptados.push(veredicto.registro);
      continue;
    }
    descartes.set(veredicto.razon, (descartes.get(veredicto.razon) ?? 0) + 1);
    if (veredicto.candidato) casi.push({ ...veredicto, titulo: resultado.title, url: resultado.url });
  }
  return { aceptados, descartes, casi, revisados: vistos.size };
}

/* -------------------------------------------------------------- Ejecución */

async function guardar(datos) {
  // Primero a un archivo temporal: un corte a medias no deja el JSON roto.
  const temporal = new URL('./aperturas.json.tmp', ARCHIVO);
  await writeFile(temporal, `${JSON.stringify(datos, null, 2)}\n`, 'utf8');
  await rename(temporal, ARCHIVO);
}

async function principal() {
  const clave = process.env.TAVILY_API_KEY?.trim();
  if (!clave) {
    throw new ErrorDefinitivo('Falta TAVILY_API_KEY. En el README está cómo conseguirla gratis y dónde guardarla.');
  }

  const ahora = new Date();
  const hoy = hoyEnSantiago(ahora);
  const guardados = JSON.parse(await readFile(ARCHIVO, 'utf8')).aperturas ?? [];

  const consultas = crearConsultas(hoy);
  const resultados = [];
  let exitosas = 0;
  let ultimoError = null;
  for (const consulta of consultas) {
    try {
      const encontrados = await consultarTavily(consulta, clave);
      resultados.push(...encontrados);
      exitosas += 1;
      console.log(`  ${String(encontrados.length).padStart(2)} resultados  ${consulta.query}`);
    } catch (error) {
      ultimoError = error;
      console.warn(`  Falló "${consulta.query}": ${error.message}`);
      if (error instanceof ErrorDefinitivo) break;
    }
  }
  // Sin ninguna respuesta no se toca el archivo: la web sigue con lo de ayer.
  if (exitosas === 0) throw ultimoError;

  const { aceptados, descartes, casi, revisados } = clasificar(resultados, hoy);
  const { aperturas, nuevas } = fusionar(guardados, aceptados, hoy);
  await guardar({ ultima_actualizacion: ahora.toISOString(), aperturas });

  console.log(`\nBúsquedas: ${exitosas} de ${consultas.length}. Resultados distintos: ${revisados}.`);
  console.log(`Aceptados: ${aceptados.length}. Aperturas nuevas: ${nuevas}. Total en la web: ${aperturas.length}.`);
  for (const r of aceptados) {
    console.log(`  [${r.puntaje}] ${r.nombre} (${r.comuna ?? 'sin comuna'}), ${r.fecha_apertura ?? 'sin fecha'}: ${r.url_fuente}`);
  }
  console.log('Descartados:');
  for (const [razon, cantidad] of [...descartes].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(cantidad).padStart(3)}  ${razon}`);
  }
  // Para ajustar el filtro: carnicerías con anuncio de apertura que quedaron fuera.
  const lineasCasi = casi.slice(0, CASI_EN_REGISTRO).map((c) => {
    const titulo = String(c.titulo ?? '').replace(/\s+/g, ' ').slice(0, 90);
    return `  [${c.puntaje}] ${c.razon}: ${titulo} | ${c.url}`;
  });
  console.log([`Casi aceptados: ${casi.length}`, ...lineasCasi].join('\n'));

  const razones = [...descartes].map(([razon, cantidad]) => `${razon}: ${cantidad}`).join(', ');
  anotar('notice', 'Resultado', `Resultados distintos: ${revisados}. Aceptados: ${aceptados.length}. Descartados: ${razones || 'ninguno'}.`);
  if (casi.length) anotar('notice', 'Casi aceptados', lineasCasi.join('\n'));
  if (exitosas < consultas.length) {
    anotar('warning', 'Búsquedas incompletas', `Respondieron ${exitosas} de ${consultas.length}. Último error: ${ultimoError.message}`);
  }

  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `nuevas=${nuevas}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch((error) => {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
  });
}
