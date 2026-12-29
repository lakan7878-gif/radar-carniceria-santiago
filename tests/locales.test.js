import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hoyEnSantiago, momentoLegible } from '../js/fechas.js';
import { etiquetaEstado, ordenar, prepararLocal, urlMapa } from '../js/locales.js';

const HOY = '2026-12-28';
const registro = (datos) => ({ id: 'a', nombre: 'Carnicería Ñ & Cía', ...datos });

test('hoy se calcula en Santiago, no en UTC', () => {
  assert.equal(hoyEnSantiago(new Date('2026-12-29T02:30:00Z')), '2026-12-28');
  assert.equal(momentoLegible('2026-12-28T12:02:00Z'), '28 dic 2026, 09:02');
  assert.equal(momentoLegible(null), null);
});

test('estado y texto según los días que faltan o pasaron', () => {
  const caso = (fecha, precision = 'exacta') => {
    const l = prepararLocal(registro({ fecha_apertura: fecha, precision_fecha: precision }), HOY);
    return l && [l.estado, etiquetaEstado(l.dias, l.precision)];
  };
  assert.deepEqual(caso('2027-01-09'), ['proxima', 'Abre en 12 días']);
  assert.deepEqual(caso('2026-12-29'), ['proxima', 'Abre mañana']);
  assert.deepEqual(caso('2026-12-28'), ['reciente', 'Abre hoy']);
  assert.deepEqual(caso('2026-12-23'), ['reciente', 'Abierta hace 5 días']);
  assert.deepEqual(caso('2026-12-23', 'estimada'), ['reciente', 'Abierta hace ~5 días']);
  assert.deepEqual(caso('2026-12-28', 'estimada'), ['reciente', 'Abierta hace poco']);
  assert.deepEqual(caso('2027-01-27'), ['proxima', 'Abre en 30 días']);
  assert.equal(caso('2027-01-28'), null);
  assert.equal(caso('2026-11-27'), null);
});

test('sin día confirmado: próxima hasta 30 días después del anuncio', () => {
  const l = prepararLocal(registro({ fecha_apertura: null, fecha_publicacion: '2026-12-20' }), HOY);
  assert.deepEqual([l.estado, l.dias], ['proxima', null]);
  assert.equal(prepararLocal(registro({ fecha_apertura: null, fecha_publicacion: '2026-11-20' }), HOY), null);
});

test('ordena por cercanía a hoy y deja al final las sin fecha', () => {
  const con = (id, dias, comuna) => ({ id, nombre: id, dias, comuna });
  const lista = [con('a', 12, 'Renca'), con('b', null, 'Buin'), con('c', -2, 'Ñuñoa'), con('d', 2, null)];
  assert.deepEqual(ordenar(lista, 'cercania').map((l) => l.id), ['d', 'c', 'a', 'b']);
  assert.deepEqual(ordenar(lista, 'comuna').map((l) => l.id), ['b', 'c', 'a', 'd']);
});

test('enlaces: mapa gratuito codificado y solo http(s)', () => {
  assert.equal(
    urlMapa({ nombre: 'Carnes A & B', direccion: 'Av. Matta 10', comuna: 'Ñuñoa' }),
    'https://www.google.com/maps/search/?api=1&query=Carnes%20A%20%26%20B%20Av.%20Matta%2010%20%C3%91u%C3%B1oa%20Santiago%20Chile',
  );
  const l = prepararLocal(registro({ fecha_apertura: HOY, url_red_social: 'javascript:alert(1)' }), HOY);
  assert.equal(l.urlRedSocial, null);
});
