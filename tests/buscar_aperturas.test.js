import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COMUNAS } from '../js/comunas.js';
import { sumarDias } from '../js/fechas.js';
import { BUSQUEDAS_POR_DIA, ErrorDefinitivo, clasificar, consultarTavily, crearConsultas, fusionar } from '../scripts/buscar_aperturas.js';

const HOY = '2026-12-28';
const respuesta = (status, cuerpo = {}) => ({ ok: status === 200, status, json: async () => cuerpo });

test('las consultas caben en el plan gratuito y recorren las 52 comunas', () => {
  assert.equal(new Set(COMUNAS).size, 52);
  assert.ok(BUSQUEDAS_POR_DIA * 31 <= 1000);
  const vistas = new Set();
  for (let dia = 0; dia < 7; dia += 1) {
    const consultas = crearConsultas(sumarDias(HOY, dia));
    assert.equal(consultas.length, BUSQUEDAS_POR_DIA);
    assert.ok(consultas.every((c) => c.query.length <= 400));
    for (const comuna of COMUNAS) {
      if (consultas.some((c) => c.query.includes(` ${comuna} Santiago Chile`))) vistas.add(comuna);
    }
  }
  assert.equal(vistas.size, 52);
});

test('reintenta los errores pasajeros y se detiene en los definitivos', async () => {
  let llamadas = 0;
  const conFallas = async (_, opciones) => {
    llamadas += 1;
    assert.equal(opciones.headers.Authorization, 'Bearer tvly-x');
    assert.equal(JSON.parse(opciones.body).search_depth, 'basic');
    return llamadas < 3 ? respuesta(429) : respuesta(200, { results: [{ url: 'https://a.cl' }] });
  };
  assert.equal((await consultarTavily({ query: 'q' }, 'tvly-x', { fetch: conFallas, espera: 1 })).length, 1);
  assert.equal(llamadas, 3);

  for (const [status, tipo] of [[401, ErrorDefinitivo], [432, ErrorDefinitivo], [400, Error]]) {
    let intentos = 0;
    const fetch = async () => { intentos += 1; return respuesta(status); };
    await assert.rejects(consultarTavily({ query: 'q' }, 'k', { fetch, espera: 1 }), tipo);
    assert.equal(intentos, 1);
  }
});

test('fusionar quita ejemplos y vencidos, y no duplica al repetir la búsqueda', () => {
  const ejemplos = JSON.parse(readFileSync(new URL('../data/aperturas.json', import.meta.url), 'utf8')).aperturas
    .map((r) => ({ ...r, es_ejemplo: true }));
  const vencido = { id: 'viejo', nombre: 'Vieja', fecha_apertura: '2026-11-01', precision_fecha: 'exacta' };
  const resultado = {
    title: 'Carnicería Don Ramiro (@carniceriadonramiro)',
    url: 'https://www.instagram.com/p/ABC123/',
    content: 'donramiro on December 26, 2026: "Gran inauguración 9 de enero en Maipú. Lomo vetado $9.990"',
  };
  const { aceptados, revisados } = clasificar([resultado, { ...resultado, url: `${resultado.url}?utm_source=x` }], HOY);
  assert.equal(revisados, 1);

  const primera = fusionar([...ejemplos, vencido], aceptados, HOY);
  assert.equal(primera.nuevas, 1);
  assert.equal(primera.aperturas.length, 1);

  const segunda = fusionar(primera.aperturas, aceptados, sumarDias(HOY, 1));
  assert.equal(segunda.nuevas, 0);
  assert.deepEqual(segunda.aperturas, primera.aperturas);
});
