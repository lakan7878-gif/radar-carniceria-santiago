// Tiendas que se comparan y cómo se lee cada una. Solo páginas públicas que
// aceptan lectura automática: las que la bloquean (Tottus y otras) quedan fuera
// a propósito.

import { pesos } from './precio_kilo.js';

const ENTIDADES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', ndash: '–', mdash: '—' };

export function textoPlano(html) {
  return String(html ?? '')
    .replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (entera, n) => ENTIDADES[n.toLowerCase()] ?? entera)
    .replace(/\s+/g, ' ')
    .trim();
}

/* ------------------------------------------------ Lectores por plataforma */

/** Producto que se elige por peso: importa desde cuánto se puede comprar. */
const variantes = (kilos) => ({
  kilos,
  formato: `desde ${kilos < 1 ? `${kilos * 1000} g` : `${String(kilos).replace('.', ',')} kg`}`,
});

/** WooCommerce: catálogo público en JSON. */
export function leerWoo(cuerpo, { cajas } = {}) {
  return JSON.parse(cuerpo).map((p) => {
    const escala = 10 ** (p.prices.currency_minor_unit ?? 0);
    const texto = textoPlano(`${p.short_description} . ${p.description}`);
    const pesosVariantes = (p.variations ?? [])
      .flatMap((v) => v.attributes)
      .map((a) => /^(?:caja-)?(\d+(?:[.,-]\d+)?)-?(kg|kilos?|gr?s?)$/i.exec(a.value ?? ''))
      .filter(Boolean)
      .map(([, n, unidad]) => Number(n.replace(/[,-]/, '.')) / (/^g/i.test(unidad) ? 1000 : 1));
    const caja = cajas && /cajas? de (?:[\d.,]+ a )?([\d.,]+) ?kg/i.exec(texto);
    return {
      nombre: textoPlano(p.name),
      categorias: (p.categories ?? []).map((c) => textoPlano(c.name)).join(' '),
      texto,
      precio: Number(p.prices.price) / escala,
      antes: p.on_sale ? Number(p.prices.regular_price) / escala : null,
      precioEsKilo: /(?:\b(?:x|el|por) ?|\/ ?)(?:kg|kilo)\b/i.test(textoPlano(p.price_html)),
      ...(caja ? { kilos: Number(caja[1].replace(',', '.')), formato: `caja de ${caja[1]} kg` } : {}),
      ...(pesosVariantes.length && !caja ? variantes(Math.min(...pesosVariantes)) : {}),
      disponible: p.is_in_stock && p.is_purchasable !== false,
      url: p.permalink,
    };
  });
}

/** Jumbo y Santa Isabel. Usa el precio para todos, no el que exige su tarjeta. */
export function leerCencosud(cuerpo, { base, categorias }) {
  const datos = cuerpo.replaceAll('\\"', '"');
  const productos = [];
  for (const trozo of datos.split('"productId":"').slice(1)) {
    const campo = (patron) => patron.exec(trozo)?.[1];
    const slug = campo(/"slug":"([^"]+)"/);
    const nombre = campo(/"ppumMeasurementUnit"[\s\S]*?"name":"([^"]+)"/);
    const porKilo = Number(campo(/"ppumPrice":(\d+)/));
    if (!slug || !nombre || !porKilo || campo(/"ppumMeasurementUnit":"(\w+)"/) !== 'kg') continue;
    productos.push({
      nombre: textoPlano(nombre.replace(/\\+u0026/g, '&')).replace(/ kg$/i, ''),
      categorias,
      precioKilo: porKilo,
      antesKilo: Number(campo(/"ppumListPrice":(\d+)/)) || null,
      kilos: Number(campo(/"unitMultiplierUn":([\d.]+)/)) || null,
      disponible: campo(/"stock":(true|false)/) === 'true',
      url: `${base}/${slug}/p`,
    });
  }
  return productos;
}

/** Unimarc y Líder traen los productos en un JSON dentro de la página. */
function datosDePagina(cuerpo) {
  const json = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(cuerpo)?.[1];
  if (!json) throw new Error('la página ya no trae los productos');
  return JSON.parse(json).props.pageProps;
}

const NOTAS_UNIMARC = { 'Club Unimarc': 'Precio del Club Unimarc', 'Exclusivo .cl': 'Precio solo por internet' };

/** Unimarc. Usa el precio de una unidad y sin exigir medio de pago. */
export function leerUnimarc(cuerpo, { base }) {
  return datosDePagina(cuerpo).dehydratedState.queries
    .flatMap((q) => q.state.data?.availableProducts ?? [])
    .flatMap((p) => {
      const { price, ppum, ppumListPrice, inOffer, availableQuantity } = p.sellers?.[0] ?? {};
      const porKilo = /x kg$/i.test(ppum ?? '') ? pesos(ppum) : null;
      if (!porKilo || !price) return [];
      return [{
        nombre: textoPlano(p.name),
        categorias: p.categorySlug,
        precioKilo: porKilo,
        antesKilo: inOffer ? pesos(ppumListPrice) : null,
        kilos: price / porKilo,
        nota: inOffer ? NOTAS_UNIMARC[p.priceDetail?.promotionalTag?.text] : null,
        disponible: availableQuantity > 0,
        url: `${base}/product/${p.detailUrl.split('/')[1]}`,
      }];
    });
}

/** Líder, sin los vendedores externos de su web. Si no da el kilo exacto ("$16/Gramo"), se calcula con el peso del nombre. */
export function leerLider(cuerpo, { base, categorias }) {
  return datosDePagina(cuerpo).initialData.searchResult.itemStacks
    .flatMap((grupo) => grupo.items)
    .filter((p) => p.priceInfo?.linePrice && p.sellerType === 'INTERNAL' && p.departmentName === 'MEAT')
    .map((p) => {
      const precio = pesos(p.priceInfo.linePrice);
      const antes = pesos(p.priceInfo.wasPrice);
      const porKilo = /\/kg$/i.test(p.priceInfo.unitPrice ?? '') ? pesos(p.priceInfo.unitPrice) : null;
      return {
        nombre: textoPlano(p.name),
        categorias,
        ...(porKilo
          ? { precioKilo: porKilo, antesKilo: antes && (antes / precio) * porKilo, kilos: precio / porKilo }
          : { precio, antes }),
        disponible: p.availabilityStatusV2?.value === 'IN_STOCK',
        url: new URL(p.canonicalUrl.split('?')[0], base).href,
      };
    });
}

/** El Carnicero (Jumpseller). */
export function leerElCarnicero(cuerpo, { base, categorias }) {
  return cuerpo.split('class="theme-block product-block ').slice(1).map((bloque) => {
    const enlace = /href="([^"]+)"\s+class="product-block__name"[^>]*>([^<]+)</.exec(bloque);
    const precios = /class="product-block__pricing[\s\S]*?end \.product-block__content/.exec(bloque)?.[0] ?? '';
    const montos = [...textoPlano(precios).matchAll(/\$\s*[\d.]+/g)].map((m) => pesos(m[0])).filter(Boolean);
    return {
      nombre: textoPlano(enlace?.[2]),
      categorias,
      precio: montos.length ? Math.min(...montos) : null,
      antes: montos.length > 1 ? Math.max(...montos) : null,
      disponible: !/product-block__label--status">\s*Agotado/i.test(bloque),
      url: enlace ? new URL(enlace[1], base).href : null,
    };
  });
}

/** Doña Carne: "$6.998 - 1 Kilo | $9.998" en cada producto de la portada. */
export function leerDonaCarne(cuerpo, { base }) {
  return cuerpo.split('class="product-title"').slice(1).map((bloque) => {
    const enlace = /<a href="([^"]+)"[^>]*>([^<]+)<\/a>/.exec(bloque);
    const precio = textoPlano(/class="product-price">([\s\S]*?)<\/h6>/.exec(bloque)?.[1]);
    const [actual, anterior] = precio.split('|');
    return {
      nombre: textoPlano(enlace?.[2]),
      precio: pesos(actual),
      antes: pesos(anterior),
      kilos: /(\d+) ?kilos?/i.exec(actual)?.[1] ? Number(/(\d+) ?kilos?/i.exec(actual)[1]) : null,
      disponible: /add-to-cart/.test(bloque),
      url: enlace ? new URL(enlace[1], base).href : null,
    };
  });
}

/** Carnibox: "$14.990 / kg", o "$11.445 / 500 g" con el equivalente por kilo. */
export function leerCarnibox(cuerpo, { base }) {
  return cuerpo.split('<article class="cb-card">').slice(1).map((bloque) => {
    const enlace = /<h3><a href="([^"]+)">([^<]+)</.exec(bloque);
    const texto = textoPlano(/class="cb-precio">([\s\S]*?)<\/article>/.exec(bloque)?.[1]);
    const medida = /\$[\d.]+ \/ (?:(\d+) g|kg)/.exec(texto);
    return {
      nombre: textoPlano(enlace?.[2]),
      precio: medida ? pesos(medida[0]) : null,
      kilos: medida ? (medida[1] ? Number(medida[1]) / 1000 : 1) : null,
      disponible: /class="cb-stock[^"]*">\s*En stock/i.test(bloque),
      url: enlace ? new URL(enlace[1], base).href : null,
    };
  });
}

/** Carnes A Punto: cada corte muestra su precio por kilo. */
export function leerAPunto(cuerpo, { base }) {
  return cuerpo.split('<h3><a href="').slice(1).map((bloque) => ({
    nombre: textoPlano(/^[^"]+">([^<]+)</.exec(bloque)?.[1]),
    categorias: 'vacuno',
    precioKilo: pesos(/<small>(\$[\d.]+)\/kg<\/small>/.exec(bloque)?.[1]),
    kilos: null,
    disponible: !/agotado/i.test(textoPlano(bloque.slice(0, bloque.indexOf('</article>') + 1 || undefined))),
    url: new URL(/^[^"]+/.exec(bloque)[0], base).href,
  }));
}

/** Cold Protein: tabla con precio por pieza o caja, desde 5 kg y por kilo. */
export function leerColdProtein(cuerpo, { base }) {
  return [...cuerpo.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].flatMap(([, fila]) => {
    const enlace = /<a href="([^"]+)">([^<]+)</.exec(fila);
    const montos = [...fila.matchAll(/<td class="p">([\s\S]*?)<\/td>/g)].map((m) => pesos(textoPlano(m[1])));
    if (!enlace || montos.length !== 3) return [];
    const comun = { nombre: textoPlano(enlace[2]), url: new URL(enlace[1], base).href, kilos: null };
    return [
      { ...comun, precioKilo: montos[0], mayorista: true, formato: 'pieza entera o caja' },
      { ...comun, precioKilo: montos[2], mayorista: false },
    ].filter((p) => p.precioKilo);
  });
}

/** Carnes Escudero: solo los productos destacados de la portada traen precio. */
export function leerEscudero(cuerpo, { base }) {
  const patron = /(?:Producto|Oferta) Destacad[oa] ([^$]{3,40}?) Carnes Escudero[^$]{0,40}(\$[\d.]+) Kg/g;
  return [...textoPlano(cuerpo).matchAll(patron)].map((m) => ({
    nombre: m[1],
    precioKilo: pesos(m[2]),
    kilos: null,
    url: base,
  }));
}

/* ---------------------------------------------------------------- Tiendas */

const woo = (base, extra = {}) => ({
  url: base,
  leer: leerWoo,
  paginas: [{ url: `${base}/wp-json/wc/store/v1/products?per_page=100` }],
  ...extra,
});

const paginar = (base, secciones) =>
  secciones.flatMap(([ruta, cuantas, categorias]) =>
    Array.from({ length: cuantas }, (_, i) => ({ url: `${base}${ruta}${i ? `?page=${i + 1}` : ''}`, categorias })),
  );

export const TIENDAS = [
  {
    id: 'dona-carne', nombre: 'Doña Carne', tipo: 'carniceria', url: 'https://ventasonline.xn--doacarne-e3a.cl',
    leer: leerDonaCarne, paginas: [{ url: 'https://ventasonline.xn--doacarne-e3a.cl/' }],
  },
  {
    id: 'el-carnicero', nombre: 'El Carnicero', tipo: 'carniceria', url: 'https://www.elcarnicero.cl',
    leer: leerElCarnicero,
    paginas: [
      { url: 'https://www.elcarnicero.cl/vacuno', categorias: 'vacuno' },
      { url: 'https://www.elcarnicero.cl/vacuno?page=2', categorias: 'vacuno' },
      { url: 'https://www.elcarnicero.cl/cerdo', categorias: 'cerdo' },
    ],
  },
  { id: 'santacarne', nombre: 'Santacarne', tipo: 'carniceria', ...woo('https://santacarne.cl') },
  { id: 'andres', nombre: 'Andrés Carnicería', tipo: 'carniceria', ...woo('https://andres-carnederes-carniceria.cl') },
  { id: 'la-carne', nombre: 'La Carne', tipo: 'carniceria', nota: 'Compra mínima $50.000', sinPeso: 'kilo', ...woo('https://lacarne.cl') },
  { id: 'los-compadres', nombre: 'Carnes Los Compadres', tipo: 'carniceria', ...woo('https://carnesloscompadres.com') },
  { id: 'carnes-darc', nombre: 'Carnes Darc', tipo: 'carniceria', ...woo('https://www.carnesdarc.cl') },
  { id: 'productor', nombre: 'Carnes Productor', tipo: 'carniceria', sinPeso: 'kilo', ...woo('https://carnesproductor.cl') },
  { id: 'delivery-beef', nombre: 'Delivery Beef', tipo: 'carniceria', nota: 'Compra mínima $50.000', ...woo('https://deliverybeef.cl') },
  {
    id: 'carnibox', nombre: 'Carnibox', tipo: 'carniceria', nota: 'Compra mínima $20.000', url: 'https://carnibox.cl',
    leer: leerCarnibox, paginas: [{ url: 'https://carnibox.cl/' }],
  },
  {
    id: 'a-punto', nombre: 'Carnes A Punto', tipo: 'carniceria', url: 'https://apunto.cl',
    leer: leerAPunto, paginas: [{ url: 'https://apunto.cl/cortes' }],
  },
  {
    id: 'escudero', nombre: 'Carnes Escudero', tipo: 'carniceria', url: 'https://www.carnesescudero.cl',
    leer: leerEscudero, paginas: [{ url: 'https://www.carnesescudero.cl/' }],
  },
  {
    id: 'cold-protein', nombre: 'Cold Protein', tipo: 'mayorista', url: 'https://coldprotein.cl',
    leer: leerColdProtein, paginas: [{ url: 'https://coldprotein.cl/lista-de-precios/' }],
  },
  {
    id: 'bendita-carne', nombre: 'Bendita Carne', tipo: 'mayorista', nota: 'Compra mínima $80.000', precioEs: 'kilo',
    ...woo('https://benditacarne.cl', { cajas: true }),
  },
  {
    id: 'jumbo', nombre: 'Jumbo', tipo: 'supermercado', url: 'https://www.jumbo.cl',
    leer: leerCencosud,
    paginas: [
      { url: 'https://www.jumbo.cl/carnes-y-pescados/vacuno', categorias: 'vacuno' },
      { url: 'https://www.jumbo.cl/carnes-y-pescados/vacuno?page=2', categorias: 'vacuno' },
      { url: 'https://www.jumbo.cl/carnes-y-pescados/cerdo-y-cordero', categorias: 'cerdo' },
      { url: 'https://www.jumbo.cl/carnes-y-pescados/cerdo-y-cordero?page=2', categorias: 'cerdo' },
    ],
  },
  {
    id: 'santa-isabel', nombre: 'Santa Isabel', tipo: 'supermercado', url: 'https://www.santaisabel.cl',
    leer: leerCencosud,
    paginas: [
      { url: 'https://www.santaisabel.cl/carnes-y-pescados/vacuno', categorias: 'vacuno' },
      { url: 'https://www.santaisabel.cl/carnes-y-pescados/cerdo', categorias: 'cerdo' },
    ],
  },
  {
    id: 'unimarc', nombre: 'Unimarc', tipo: 'supermercado', url: 'https://www.unimarc.cl',
    leer: leerUnimarc,
    paginas: paginar('https://www.unimarc.cl/category/carnes', [['/vacuno', 4], ['/cerdo', 2]]),
  },
  {
    id: 'lider', nombre: 'Líder', tipo: 'supermercado', url: 'https://www.lider.cl',
    leer: leerLider,
    // Vacuno tiene más páginas, pero las siguientes casi no traen cortes nuevos con stock.
    paginas: paginar('https://www.lider.cl/browse/carnes-y-congelados', [
      ['/vacuno/8652133_29265944', 3, 'vacuno'],
      ['/cerdos/8652133_97025819', 3, 'cerdo'],
    ]),
  },
];
