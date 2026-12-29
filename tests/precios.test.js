import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CORTES_HABITUALES, compararCorte, compararCortes, detalleFormato, elegidosAlAbrir, enPesos, prepararPrecios,
  superOfertas,
} from '../js/comparar.js';
import { combinarPrecios, leerTienda } from '../scripts/buscar_precios.js';
import { calcularKilo, crearRegistros, kilosDe, pesos, quitarDudosos, reconocerCorte } from '../scripts/precio_kilo.js';
import {
  TIENDAS, leerAPunto, leerCarnibox, leerCencosud, leerColdProtein, leerDonaCarne, leerElCarnicero, leerEscudero, leerLider,
  leerUnimarc, leerWoo,
} from '../scripts/tiendas.js';

const HOY = '2026-12-28';

test('reconoce el corte y no lo confunde con otro animal o preparación', () => {
  const casos = [
    ['Lomo Vetado Imp. Cat. V 1 kg', '', 'lomo-vetado'],
    ['LOMO VETADO DE CERDO', '', 'lomo-vetado-cerdo'],
    ['Lomo Vetado Vacuno', 'Vacuno', 'lomo-vetado'],
    ['Churrasco o Bistec filete nacional (desgrasado) 1,5kg.', 'Vacuno Premium', 'filete'],
    ['Costillar de Cerdo c/Malaya (Extra Carne) 1 kg', '', 'costillar-cerdo'],
    ['Costillar', 'Cerdo Horno Parrilla', 'costillar-cerdo'],
    ['Malaya', 'Cerdo', 'malaya-cerdo'],
    ['Malaya Novillo V', 'Vacuno', 'malaya-vacuno'],
    ['Pollo Ganso Nacional 1 kg', 'vacuno', 'pollo-ganso'],
    ['Punta Ganso Nacional 1 kg', 'vacuno', 'punta-ganso'],
    ['Entraña premium', 'vacuno', 'entrana'],
    ['Sobre Costilla Cat. V 1 kg', 'vacuno', 'sobrecostilla'],
    ['Carne de Vacuno Sobrecostilla, 1,6 kg', '', 'sobrecostilla'],
    ['Malaya', '', null], // no dice de qué animal
    ['Medallones Filete de Cerdo Super Cerdo 400 g', 'cerdo', null],
    ['Filete de merluza 1 kg', '', null],
    ['Filetillo de pollo', '', null],
    ['Posta fileteada', '', null],
    ['Costillar Acaramelado Super Cerdo', 'cerdo', null],
    ['Costillar ahumado (1kg)', 'Cerdo', null],
    ['Malaya Mostaza de Cerdo 900 g', 'cerdo', null],
    ['Costillar de Cordero', 'cerdo', null],
    ['Pack Medallón Lomo Liso 5 unidades', '', null],
    ['Chuletón de lomo liso', 'vacuno', null],
    ['CHULETAS lomo vetado', 'Ternero', null],
    ['Costillar de Cerdo a la Chilena', 'cerdo', null],
    ['Costillar de Cerdo Sureño Congelado 1,1 Kg', 'cerdo', null],
    ['Costillar de Cerdo Chileno 1,2 Kg', 'cerdo', 'costillar-cerdo'],
  ];
  for (const [nombre, categorias, esperado] of casos) assert.equal(reconocerCorte(nombre, categorias), esperado, nombre);
});

test('lee pesos y kilos en los formatos que usan las tiendas', () => {
  assert.equal(pesos('$ 16,990'), 16990);
  assert.equal(pesos('$5.593 x kg'), 5593);
  assert.equal(pesos('Agotado'), null);
  assert.equal(kilosDe('Lomo Liso Imp. Cat. V1 kg'), 1);
  assert.equal(kilosDe('Filete Pieza 1,5k aprox'), 1.5);
  assert.ok(Math.abs(kilosDe('Filete Nacional Unidad (1.8 a 2.0 Kg)') - 1.9) < 1e-9);
  assert.equal(kilosDe('Malaya de Cerdo 900 g'), 0.9);
  assert.equal(kilosDe('Medallón Lomo Liso 5 unidades de 300 grms'), 1.5);
  assert.equal(kilosDe('Lomo Vetado Categoría V'), null);
});

test('lleva los precios a precio por kilo y descarta lo dudoso', () => {
  assert.equal(calcularKilo({ nombre: 'Filete pieza 2,2kgs.', precio: 52778 }).precioKilo, 23990);
  assert.equal(calcularKilo({ nombre: 'Lomo Vetado Cat. V Kg.', precio: 18590 }).precioKilo, 18590);
  assert.deepEqual(calcularKilo({ nombre: 'Lomo liso', precio: 15490, antes: 16490, precioEsKilo: true }), {
    precioKilo: 15490, antesKilo: 16490, kilos: null,
  });
  // La caja trae 20 kg, pero el precio publicado es por kilo.
  assert.equal(calcularKilo({ nombre: 'Filete', precio: 20099, kilos: 20 }, { precioEs: 'kilo' }).precioKilo, 20099);
  // Pieza sin peso, con el valor del kilo escrito.
  const pieza = calcularKilo({ nombre: 'Tapapecho Pieza Entera a $12.000.- el kilo', precio: 30000 }, { sinPeso: 'kilo' });
  assert.deepEqual([pieza.precioKilo, pieza.kilos], [12000, 2.5]);

  assert.equal(calcularKilo({ nombre: 'Lomo liso', precio: 16990 }).error, 'sin peso');
  assert.equal(calcularKilo({ nombre: 'Filete 1 kg', precio: 1 }).error, 'precio fuera de rango');
  const contradice = { nombre: 'Costillar de cerdo pieza 2Kg.', precio: 7490, texto: 'Precio por kg. $9190.-' };
  assert.equal(calcularKilo(contradice).error, 'la tienda se contradice');
});

test('guarda lo más barato con stock y separa las compras mayoristas', () => {
  const tienda = { id: 't', nombre: 'Tienda', url: 'https://t.cl' };
  const { registros } = crearRegistros(
    [
      { nombre: 'Lomo liso 1 kg', precio: 17000 },
      { nombre: 'Lomo liso importado 1 kg', precio: 15000 },
      { nombre: 'Lomo liso nacional 1 kg', precio: 9000, disponible: false },
      { nombre: 'Lomo liso caja 10 kg', precio: 130000 },
    ],
    tienda,
    HOY,
  );
  assert.deepEqual(registros.map((r) => [r.precio_kilo, r.mayorista]), [[15000, false], [13000, true]]);
});

test('aparta un precio que no calza con las demás tiendas', () => {
  const fila = (precio_kilo) => ({ corte: 'filete', precio_kilo });
  const { confiables, dudosos } = quitarDudosos([4000, 19000, 20000, 21000, 25000].map(fila));
  assert.deepEqual(dudosos.map((r) => r.precio_kilo), [4000]);
  assert.equal(confiables.length, 4);
  assert.equal(quitarDudosos([4000, 19000, 20000].map(fila)).dudosos.length, 0);
});

test('lee WooCommerce: categorías, oferta, variantes y cajas', () => {
  const base = {
    id: 1, short_description: '', categories: [{ name: 'Vacuno' }], is_in_stock: true, is_purchasable: true,
    permalink: 'https://t.cl/p', variations: [], on_sale: false, price_html: '<span>&#36;</span>17.998',
  };
  const [oferta, variable, caja] = leerWoo(
    JSON.stringify([
      {
        ...base, name: 'Lomo &#8211; vetado', description: '', on_sale: true, price_html: '$ 15.990 x Kg',
        prices: { price: '15990', regular_price: '16990', currency_minor_unit: 0 },
      },
      {
        ...base, name: 'Filete', description: '', prices: { price: '25190', regular_price: '25190', currency_minor_unit: 0 },
        variations: ['1-kg', '2-kg'].map((value) => ({ attributes: [{ name: 'Tipo', value: 'bistec' }, { name: 'Peso', value }] })),
      },
      {
        ...base, name: 'Lomo Liso', description: 'Cajas de 19,5 a 20 kg',
        prices: { price: '1545800', regular_price: '1545800', currency_minor_unit: 2 },
      },
    ]),
    { cajas: true },
  );
  assert.deepEqual([oferta.nombre, oferta.antes, oferta.precioEsKilo], ['Lomo – vetado', 16990, true]);
  assert.deepEqual([variable.kilos, variable.formato, variable.precioEsKilo], [1, 'desde 1 kg', false]);
  assert.deepEqual([caja.kilos, caja.formato, caja.precio], [20, 'caja de 20 kg', 15458]);
});

test('en Jumbo y Santa Isabel usa el precio sin tarjeta', () => {
  const producto = {
    productId: '1', slug: 'lomo-liso', brand: 'Carnicería Propia',
    items: [{
      skuId: '9', measurementUnitUn: 'kg', unitMultiplierUn: 1.7, price: 26333, listPrice: 31433, ppumPrice: 15490,
      ppumListPrice: 18490, ppumMeasurementUnit: 'kg', images: [], name: 'Lomo Liso al Vacío 1.7 kg aprox.', stock: true,
      promotions: [{ price: 24633, ppumPrice: 14490 }],
    }],
  };
  const cuerpo = `self.__next_f.push([1,"${JSON.stringify({ product: producto }).replaceAll('"', '\\"')}"])`;
  const [leido] = leerCencosud(cuerpo, { base: 'https://www.jumbo.cl', categorias: 'vacuno' });
  assert.deepEqual(
    [leido.precioKilo, leido.antesKilo, leido.kilos, leido.disponible, leido.url],
    [15490, 18490, 1.7, true, 'https://www.jumbo.cl/lomo-liso/p'],
  );
});

const paginaNext = (pageProps) =>
  `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps } })}</script></html>`;

test('Unimarc: avisa el precio de socio y no usa el que exige llevar dos', () => {
  const producto = (name, precio, etiqueta) => ({
    name,
    categorySlug: 'carnes/cerdo/costillas-y-costillar',
    detailUrl: '/costillar-seara/p',
    sellers: [{ availableQuantity: 10000, ...precio }],
    priceDetail: { promotionalTag: etiqueta ? { text: etiqueta } : null, discountPpumPrice: '$1.000 x kg' },
  });
  const cuerpo = paginaNext({
    dehydratedState: {
      queries: [{ state: { data: { availableProducts: [
        producto('Costillar cerdo 3 Kg', { price: 16770, ppum: '$5.590 x Kg', ppumListPrice: '$7.690 x Kg', inOffer: true }, 'Club Unimarc'),
        producto('Costillar 500 g', { price: 5890, ppum: '$11.780 x Kg', ppumListPrice: '$11.780 x Kg', inOffer: false }, 'Club Unimarc'),
        producto('Aceite', { price: 5890, ppum: '$1.780 x Lt', ppumListPrice: '$1.780 x Lt', inOffer: false }),
      ] } } }],
    },
  });
  const leidos = leerUnimarc(cuerpo, { base: 'https://www.unimarc.cl' });
  assert.deepEqual(
    leidos.map((p) => [p.precioKilo, p.antesKilo, p.kilos, p.nota]),
    [[5590, 7690, 3, 'Precio del Club Unimarc'], [11780, null, 0.5, null]],
  );
  assert.equal(leidos[0].url, 'https://www.unimarc.cl/product/costillar-seara');
  assert.throws(() => leerUnimarc('<html>Verifica que eres humano</html>', {}), /ya no trae los productos/);

  const unimarc = TIENDAS.find((t) => t.id === 'unimarc');
  const { registros } = crearRegistros(leidos, unimarc, HOY);
  const [visto] = prepararPrecios({ tiendas: [{ ...unimarc, nota: 'Compra mínima' }], precios: registros }, HOY);
  assert.deepEqual(visto.notas, ['Precio del Club Unimarc', 'Compra mínima']);
});

test('Líder: calcula el kilo cuando solo da el gramo redondeado', () => {
  const producto = (name, linePrice, wasPrice, unitPrice, extra = {}) => ({
    name,
    canonicalUrl: '/ip/producto/1?athbdg=L1300',
    sellerType: 'INTERNAL',
    departmentName: 'MEAT',
    availabilityStatusV2: { value: 'IN_STOCK' },
    priceInfo: { linePrice, wasPrice, unitPrice },
    ...extra,
  });
  const cuerpo = paginaNext({
    initialData: { searchResult: { itemStacks: [{ items: [
      producto('Carne de Vacuno Lomo Vetado 1,2 kg', '$20.028', '$21.588', '$16.690/KG'),
      producto('Malaya de Cerdo 500 g', '$6.990', '$8.790', '$14/Gramo'),
      producto('Filete de otro vendedor 1 kg', '$5.000', '', '$5.000/KG', { sellerType: 'EXTERNAL' }),
      producto('Costillar de Cerdo 1 kg', '$5.000', '', '$5.000/KG', { availabilityStatusV2: { value: 'OUT_OF_STOCK' } }),
      producto('Protector Asiento de Autos 1 kg', '$8.990', '', '$8.990/KG', { departmentName: 'HOME' }),
      { __typename: 'AdPlaceholder' },
    ] }] } },
  });
  const leidos = leerLider(cuerpo, { base: 'https://www.lider.cl', categorias: '' });
  const { registros } = crearRegistros(leidos, TIENDAS.find((t) => t.id === 'lider'), HOY);
  assert.deepEqual(
    registros.map((r) => [r.corte, r.precio_kilo, r.antes_kilo, r.kilos, r.url]),
    [
      ['lomo-vetado', 16690, 17990, 1.2, 'https://www.lider.cl/ip/producto/1'],
      ['malaya-cerdo', 13980, 17580, 0.5, 'https://www.lider.cl/ip/producto/1'],
    ],
  );
});

test('lee las tiendas con página propia', () => {
  const carnicero = (nombre, precios, etiqueta = '') => `<article class="theme-block product-block product-block-product-feed">
    ${etiqueta}<h2><a href="/x" class="product-block__name" title="Ir a">${nombre}</a></h2>
    <div class="product-block__pricing">${precios}</div><!-- end .product-block__content --></article>`;
  const [con, sin] = leerElCarnicero(
    carnicero('Filete 1 kg', '<div>$20.990</div><div>$22.990</div>') +
      carnicero('Lomo Liso 1 kg', '<div>$16.290</div>', '<div class="product-block__label product-block__label--status">Agotado</div>'),
    { base: 'https://www.elcarnicero.cl', categorias: 'vacuno' },
  );
  assert.deepEqual([con.precio, con.antes, con.disponible, con.url], [20990, 22990, true, 'https://www.elcarnicero.cl/x']);
  assert.equal(sin.disponible, false);

  const [dona] = leerDonaCarne(
    `<div class="product-title"><h4><a href="/products/c" title="C">Costillar de Cerdo con Malaya</a></h4></div>
     <div class="product-price"><h6>$6.998 - 1 Kilo | <del>$9.998</del></h6></div><button class="btn add-to-cart">`,
    { base: 'https://d.cl' },
  );
  assert.deepEqual([dona.precio, dona.antes, dona.kilos, dona.disponible], [6998, 9998, 1, true]);

  const [box] = leerCarnibox(
    `<article class="cb-card"><span class="cb-stock">En stock</span><h3><a href="/products/b">Bistec de Lomo Liso</a></h3>
     <div class="cb-precio"><span>Desde</span><div><span>$10.145</span> <small>/ 500 g<br>IVA incl.</small></div></div></article>`,
    { base: 'https://c.cl' },
  );
  assert.equal(calcularKilo(box).precioKilo, 20290);

  const [punto] = leerAPunto(
    '<h3><a href="filete">Filete de vacuno</a></h3><div class="price"><b>$52.485</b><small>$34.990/kg</small></div></article>',
    { base: 'https://apunto.cl' },
  );
  assert.deepEqual([punto.precioKilo, punto.url, punto.disponible], [34990, 'https://apunto.cl/filete', true]);

  const cold = leerColdProtein(
    `<tr><th><a href="/producto/lomo-liso/">Lomo Liso</a></th><td class="p">$14.500</td><td class="p">$17.000</td><td class="p">$17.500</td></tr>`,
    { base: 'https://coldprotein.cl' },
  );
  assert.deepEqual(cold.map((p) => [p.precioKilo, p.mayorista]), [[14500, true], [17500, false]]);

  const [escudero] = leerEscudero('Producto Destacado Costillar Carnes Escudero, Carnes Mulchen $6.990 Kg. Oferta válida', { base: 'https://e.cl' });
  assert.deepEqual([escudero.nombre, escudero.precioKilo], ['Costillar', 6990]);
});

test('no insiste ante un bloqueo y reintenta una falla del servidor', async () => {
  const tienda = { id: 't', nombre: 'T', url: 'https://t.cl', paginas: [{ url: 'https://t.cl' }], leer: () => [{ nombre: 'Filete 1 kg', precio: 20000 }] };
  let pedidos = 0;
  const responder = (...estados) => async () => new Response('x', { status: estados[Math.min(pedidos++, estados.length - 1)] });
  await assert.rejects(leerTienda(tienda, HOY, { fetch: responder(429), pausa: 0 }), /HTTP 429/);
  assert.equal(pedidos, 1);
  pedidos = 0;
  const { registros } = await leerTienda(tienda, HOY, { fetch: responder(503, 200), pausa: 0 });
  assert.deepEqual([pedidos, registros.length], [2, 1]);
  pedidos = 0;
  const desviar = async () => (pedidos++, { ok: true, status: 200, url: 'https://t.cl/blocked?url=x', text: async () => 'x' });
  await assert.rejects(leerTienda(tienda, HOY, { fetch: desviar, pausa: 0 }), /no es un robot/);
  assert.equal(pedidos, 1);
  await assert.rejects(leerTienda({ ...tienda, leer: () => [] }, HOY, { fetch: responder(200), pausa: 0 }), /ningún corte/);
});

test('si una tienda falla conserva sus precios por 7 días', () => {
  const anteriores = [
    { tienda: 'a', corte: 'filete', visto_el: '2026-12-21' },
    { tienda: 'a', corte: 'palanca', visto_el: '2026-12-20' },
    { tienda: 'b', corte: 'filete', visto_el: '2026-12-27' },
  ];
  const nuevos = [{ tienda: 'b', corte: 'asiento', visto_el: HOY }];
  const salida = combinarPrecios(anteriores, [{ tienda: { id: 'a' }, error: 'x' }, { tienda: { id: 'b' }, registros: nuevos }], HOY);
  assert.deepEqual(salida.map((r) => r.corte), ['filete', 'asiento']);
});

test('la web compara un precio por tienda y elige el más barato', () => {
  const fila = (tienda, corte, precio_kilo, extra = {}) => ({ tienda, corte, precio_kilo, producto: 'P', url: 'https://x.cl', visto_el: HOY, ...extra });
  const precios = prepararPrecios(
    {
      tiendas: [{ id: 'a', nombre: 'A' }, { id: 'b', nombre: 'B' }],
      precios: [
        fila('a', 'filete', 20000),
        fila('b', 'filete', 19000),
        fila('b', 'filete', 15000, { mayorista: true }),
        fila('b', 'costillar-cerdo', 7000),
        fila('a', 'lomo-liso', 1000, { url: 'javascript:alert(1)' }),
        fila('a', 'lomo-liso', 1000, { visto_el: '2026-12-01' }),
        fila('desconocida', 'lomo-liso', 1000),
      ],
    },
    HOY,
  );
  assert.deepEqual(compararCorte(precios, 'filete').map((p) => [p.tienda, p.kilo]), [['B', 19000], ['A', 20000]]);
  assert.deepEqual(compararCorte(precios, 'filete', { mayorista: true }).map((p) => p.kilo), [15000, 20000]);
  const { grupos, ganador } = compararCortes(precios, new Set(['filete', 'lomo-liso', 'costillar-cerdo']));
  assert.deepEqual(grupos.map((g) => [g.corte.id, g.precios.length]), [['costillar-cerdo', 1], ['lomo-liso', 0], ['filete', 2]]);
  assert.equal(ganador.corte.id, 'costillar-cerdo');
  assert.equal(compararCortes(precios, new Set()).ganador, null);
});

test('un corte habitual nuevo se suma a lo ya elegido, y si se quita no vuelve', () => {
  assert.deepEqual(elegidosAlAbrir(null), CORTES_HABITUALES);
  assert.ok(CORTES_HABITUALES.includes('sobrecostilla'));
  assert.deepEqual(elegidosAlAbrir(['filete', 'palanca', 'inventado']), ['filete', 'palanca', 'sobrecostilla']);
  assert.deepEqual(elegidosAlAbrir({ elegidos: ['filete'], habituales: CORTES_HABITUALES }), ['filete']);
  assert.deepEqual(elegidosAlAbrir({ elegidos: [], habituales: CORTES_HABITUALES }), []);
});

test('súper oferta: rebajada por la tienda y lejos bajo las demás', () => {
  const ofertas = (corte, filas) =>
    superOfertas(
      filas.map(([tienda, kilo, antes = null, extra = {}]) => ({
        corte, tienda, idTienda: tienda, kilo, antes, notas: [], dias: 0, mayorista: false, ...extra,
      })),
    );
  const demas = [['B', 11000], ['C', 12000], ['D', 12000], ['E', 13000]];

  const [oferta] = ofertas('filete', [['A', 9000, 12000], ...demas]);
  assert.deepEqual([oferta.corte.id, oferta.precio.tienda, oferta.tipico, oferta.tiendas, oferta.menos], ['filete', 'A', 12000, 4, 25]);

  assert.equal(ofertas('filete', [['A', 9000], ...demas]).length, 0, 'barata, pero sin rebaja');
  assert.equal(ofertas('filete', [['A', 9000, 9300], ...demas]).length, 0, 'rebaja de adorno');
  assert.equal(ofertas('filete', [['A', 10900, 25000], ...demas]).length, 0, '"antes" inflado con precio común');
  assert.equal(ofertas('filete', [['A', 9000, 12000], ['F', 8900], ...demas]).length, 0, 'otra tienda la vende más barata');
  assert.equal(ofertas('filete', [['A', 9000, 12000], ...demas.slice(1)]).length, 0, 'muy pocas tiendas para comparar');
  assert.equal(ofertas('filete', [['A', 9000, 12000, { dias: 3 }], ...demas]).length, 0, 'precio viejo');
  assert.equal(ofertas('filete', [['A', 9000, 12000, { mayorista: true }], ...demas]).length, 0, 'solo al por mayor');

  const [empate] = ofertas('filete', [['A', 9000, 12000, { notas: ['Precio del Club'] }], ['F', 9000, 11000], ...demas]);
  assert.deepEqual([empate.precio.tienda, empate.iguales.map((p) => p.tienda)], ['F', ['A']]);
  assert.deepEqual(superOfertas([]), []);
});

test('explica cuánto hay que comprar', () => {
  assert.equal(enPesos(5593), '$5.593');
  assert.equal(enPesos(52623), '$52.623');
  assert.equal(detalleFormato({ kilos: 1, kilo: 9000 }), null);
  assert.equal(detalleFormato({ kilos: 1.7, kilo: 15490 }), 'Pieza de 1,7 kg aprox.: pagas $26.333');
  assert.equal(detalleFormato({ kilos: 0.4, kilo: 17225 }), 'Envase de 400 g: pagas $6.890');
  assert.equal(detalleFormato({ formato: 'desde 250 g', kilos: 0.25, kilo: 1 }), 'Se vende desde 250 g');
  assert.equal(detalleFormato({ formato: 'caja de 20 kg', kilos: 20, kilo: 1 }), 'Se vende por caja de 20 kg');
});

test('cada tienda tiene id propio y páginas https', () => {
  assert.equal(new Set(TIENDAS.map((t) => t.id)).size, TIENDAS.length);
  for (const t of TIENDAS) for (const p of t.paginas) assert.match(p.url, /^https:\/\//);
});
