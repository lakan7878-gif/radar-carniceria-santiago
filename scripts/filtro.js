// Motor de filtrado determinístico: expresiones regulares y puntaje, sin IA.
//
// evaluar(resultado) recibe un resultado de búsqueda (título, texto, URL, fecha)
// y decide si es una carnicería de la Región Metropolitana que abrió o abrirá
// dentro de ±30 días. Para aceptar, exige cuatro cosas y además un puntaje:
//   1. que hable de una carnicería       3. que esté en la Región Metropolitana
//   2. que anuncie una apertura          4. que la fecha se pueda comprobar
// El nombre de una comuna no basta para la 3: también hay Maipú, Independencia
// o San Pedro en Argentina y México, así que se pide además una señal de Chile.

import { COMUNAS } from '../js/comunas.js';
import { VENTANA_DIAS, diasEntre, esFechaISO, sumarDias } from '../js/fechas.js';

export const PUNTAJE_MINIMO = 10;

/* ------------------------------------------------------------------ Texto */

/** Unifica letras "decorativas" (𝗚𝗿𝗮𝗻 → Gran), muy usadas en Instagram. */
const limpiar = (texto) => String(texto ?? '').normalize('NFKC');

/**
 * Minúsculas sin tildes, letra por letra: conserva las posiciones del original.
 * El guion bajo pasa a espacio para leer cuentas como "carniceria_maipu".
 */
function aplanar(texto) {
  let salida = '';
  for (let i = 0; i < texto.length; i += 1) {
    salida += (texto[i].normalize('NFD')[0] ?? ' ').toLowerCase()[0] ?? ' ';
  }
  return salida.replaceAll('_', ' ');
}

const escapar = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const SEMANA = DIAS_SEMANA.join('|');

function buscarTodos(patron, texto) {
  return [...texto.matchAll(patron)].map((m) => ({ indice: m.index, texto: m[0], grupos: m }));
}

/* --------------------------------------------------------------- Palabras */

// Cadenas conocidas. Agrega aquí las que te interesen: también se buscan solas.
export const CADENAS = [
  { nombre: 'Doña Carne', patron: /\bdona ?carne\b/ },
  // "El Carnicero" también es una frase común: se exige con mayúsculas o como cuenta.
  { nombre: 'El Carnicero', patron: /\bel ?carnicero\b/, original: /\bEl Carnicero\b|\bEL CARNICERO\b|\belcarnicero/ },
  { nombre: 'Carnes A Punto', patron: /\bcarnes ?a ?punto\b/, original: /Carnes A Punto|CARNES A PUNTO|\bcarnesapunto/i },
  { nombre: 'Carnes Escudero', patron: /\bcarnes ?escudero\b/ },
  { nombre: 'Carnes Darc', patron: /\bcarnes ?darc\b/ },
  { nombre: 'Dicarco', patron: /\bdicarco\b/ },
];

const CARNICERIA =
  /\bcarnicerias?\b|\b(?:casa|boutique|mercado|distribuidora|tienda|local) de carnes\b|#\w*carniceria\w*/g;

// Un local de siempre también dice "abrimos hoy" o "abriremos el 24 hasta las 14".
// Por eso "abrir" solo cuenta cuando se trata de un local, una sucursal o las puertas.
const COSA_NUEVA = 'nuestr[oa]s?|(?:un[a]? )?(?:nuev|otr|segund|tercer)[oa]?s?|(?:sus |las )?puertas';
const LOCAL = 'locales|local|sucursal|tienda|carniceria|sala de ventas|punto de venta';
const COMUNAS_PLANAS = COMUNAS.map((c) => aplanar(c)).join('|');
const APERTURA = new RegExp(
  [
    'gran (?:apertura|inauguracion)', 'pre ?inauguracion', 'inauguracion', 'inaugur(?:amos|aremos|ara|aran|aron|ando|ar|a|o)\\b',
    '(?:recien|recientemente) (?:inaugurad[oa]|abiert[oa])',
    '(?:nuev[oa]|proxim[oa]|segund[oa]|tercer[oa]?) (?:sucursal|local|tienda|sala de ventas|carniceria)\\b(?! (?:online|virtual|web|en linea))',
    'nuev[oa]s (?:sucursales|locales|tiendas|carnicerias)', '(?:sucursal|tienda) (?:numero|n[°º]) ?\\d+', 'nuevo punto de venta',
    '(?:nueva|proxima|pronta|reciente) apertura', `apertura de (?:su|nuestr[oa]|un[a]?|la|el|${LOCAL})\\b`,
    'marcha blanca', `(?:estren(?:a|o|amos)|sum(?:a|o|amos)) (?:\\S+ ){0,3}(?:${LOCAL})\\b`,
    `(?:llega(?:mos|remos|ra)?|llego|arrib[ao]|aterriz[ao]|desembarc[ao]|se instala|se expande) (?:a|en) (?:la comuna|tu comuna|(?:${COMUNAS_PLANAS})\\b(?!,| y | e ))`, // "llegamos a Maipú, Ñuñoa y..." es reparto

    `apertura:? (?:(?:el|este|dia) |(?:${SEMANA}) \\d|\\d{1,2} de [a-z])`, 'dia de (?:la )?apertura',
    'abr(?:e|io|en|ieron|ira|iran) (?:sus|las) puertas', `abr(?:e|io|ira|iran|ieron) (?:\\S+ ){0,3}(?:${LOCAL})\\b`,
    `abr(?:imos|iremos) (?:muy pronto |pronto |hoy |manana )?(?:${COSA_NUEVA})\\b`,
    'abriremos en (?!horario|navidad|feriado|la (?:manana|tarde))', '(?:por|al) fin abrimos',
    '(?:proximamente|muy pronto|pronto)\\b[^.!?\\n]{0,30}\\b(?:carniceria|local|sucursal|tienda|abri|apertura|inaugur)',
  ].map((p) => `\\b(?:${p})`).join('|'),
  'g',
);
const TODAVIA_NO_ABRE =
  /\b(?:proximamente|muy pronto|pronto|proxima (?:apertura|inauguracion)|pronta apertura|abriremos|abrira|inauguraremos|inaugurara|falta poco|se viene|atent[oa]s)\b/;

const CORTES =
  /\b(?:lomo (?:vetado|liso)|posta (?:negra|rosada|paleta)|huachalomo|asado (?:carnicero|de tira)|abastero|entrana|sobrecostilla|tapapecho|punta (?:paleta|picana|de ganso)|plateada|osobuco|longanizas?|vacuno|chuletas?|pulpa de cerdo)\b/g;

const SENAL_CHILE =
  /\bchile\b|\bchilen[oa]s?\b|[#@][\w.]*chile|\bregion metropolitana\b|\bsantiago centro\b|\+ ?56 ?[29]|\bgran santiago\b|\b[a-z\d-]{3,}\.cl\b/;

/** Lo que resta puntos. `veto` descarta sin mirar el puntaje. */
const NEGATIVAS = [
  { motivo: 'restaurante o parrillada', puntos: -5, patron: /\b(?:restaurante?|resto ?bar|steak ?house|tenedor libre|buffet|fuente de soda|cocineria|hamburgueseria|pizzeria|sushi|parrilladas? libres?|reserva (?:tu|una) mesa|carta de vinos)\b/ },
  { motivo: 'restaurante o parrillada', puntos: -2, patron: /\b(?:parrilladas?|bar|chef|gastronomic[oa]|garzon(?:es)?|cocteles|menu)\b/ },
  { motivo: 'solo delivery', veto: true, patron: /\b(?:solo|exclusiv[oa](?:mente)?|unicamente)(?: por| con)? (?:delivery|despacho|online)\b|\b100 ?% (?:online|delivery)\b|\bdark kitchen\b/ },
  { motivo: 'delivery', puntos: -2, patron: /\b(?:delivery|despachos? a domicilio|compra online|tienda online|agregar al carr(?:o|ito))\b/ },
  { motivo: 'supermercado', puntos: -4, patron: /\b(?:super|hiper)mercados?\b|\bminimarket\b/ },
  { motivo: 'cierre o delito', puntos: -8, patron: /\b(?:clausur\w+|sumario sanitario|cierre definitivo|cerro sus puertas|asalt(?:o|an|aron|antes)|robo|roban|incendio|homicidio|asesinad\w+|balead\w+|balacera|decomis\w+|quiebra)\b/ },
  { motivo: 'aviso de empleo', puntos: -5, patron: /\b(?:oferta laboral|vacantes?|postula(?:r|cion)?|curriculum|sueldo|(?:se busca|buscamos|se necesita|necesitamos) (?:carnicer|cajer|vendedor|personal|ayudante))/ },
  { motivo: 'venta o arriendo de local', puntos: -8, patron: /\b(?:derecho a llaves?|se (?:vende|arrienda|traspasa) (?:carniceria|local|negocio|patente)|traspaso de)\b/ },
  { motivo: 'ranking o directorio', puntos: -6, patron: /\b(?:l[ao]s (?:\d+ )?mejores (?:carnicerias|datos|picadas)|ranking|top \d+|ruta de (?:las )?carnicerias|directorio de|guia de carnicerias)\b/ },
  { motivo: 'aviso de horario o aniversario', puntos: -5, patron: /\bhorarios? (?:especial(?:es)?|de (?:navidad|fiestas|fin de ano|ano nuevo))\b|\b(?:abrimos|abriremos|atenderemos|atendemos|abierto|abiertos) (?:\S+ ){0,4}hasta las\b|\baniversario\b|\bcumpl(?:imos|e) \d+ anos\b/ },
  { motivo: 'producto vegano', veto: true, patron: /\bcarniceria (?:vegan|vegetarian)[ao]\b/ },
];

const DOMINIOS_DESCARTADOS = [
  'pedidosya.cl', 'pedidosya.com', 'rappi.cl', 'rappi.com', 'ubereats.com', 'justo.cl',
  'tripadvisor.com', 'tripadvisor.cl', 'yelp.com', 'restaurantguru.com', 'foursquare.com',
  'computrabajo.com', 'indeed.com', 'laborum.cl', 'trabajando.cl', 'chiletrabajos.cl',
  'yapo.cl', 'mercadolibre.cl', 'portalinmobiliario.com', 'wikipedia.org', 'pinterest.com',
];
export { DOMINIOS_DESCARTADOS };

// Comunas cuyo nombre no se repite en ciudades o calles conocidas de otros países.
const COMUNAS_UNICAS = new Set([
  'Puente Alto', 'Santiago Centro', 'Ñuñoa', 'Las Condes', 'Pudahuel', 'Quilicura', 'Peñalolén', 'Macul', 'Conchalí',
  'Huechuraba', 'Cerro Navia', 'Pedro Aguirre Cerda', 'Lo Espejo', 'Lo Prado', 'La Pintana', 'La Cisterna', 'Vitacura',
  'Lo Barnechea', 'Buin', 'Paine', 'Padre Hurtado', 'Talagante', 'Melipilla', 'Pirque', 'Calera de Tango',
  'Isla de Maipo', 'Curacaví', 'Tiltil', 'San José de Maipo', 'María Pinto', 'Alhué',
]);
const AVENIDA_DE_SANTIAGO =
  /\b(?:av(?:da|enida)?\.? (?:los )?pajaritos|irarrazaval|concha y toro|walker martinez|americo vespucio|camino a melipilla|vicuna mackenna|jose joaquin prieto|teniente cruz|rojas magallanes)\b/;

const ENLACE_EXTRANJERO = /\.(?:com|net|org)\.(?:ar|mx|pe|co|uy|ec|ve|bo|py|do|es)\b|\b[a-z\d-]{3,}\.(?:mx|ar)\b/;
const DOMINIO_EXTRANJERO = /\.(?:ar|mx|pe|co|es|do|uy|ec|ve|bo|py|cr|gt|pa|cu|br|us)$/;
const LUGAR_EXTRANJERO =
  /\bsantiago (?:de (?:compostela|los caballeros|cuba|cali|surco|queretaro)|del estero|papasquiaro)\b|\b(?:buenos aires|guaymallen|godoy cruz|jalisco|guadalajara|cdmx|monterrey|nuevo leon|bogota|medellin|santo domingo|galicia|montevideo|asuncion|guayaquil|quito|lomas de zamora|olavarria|mar del plata|bahia blanca|tucuman|quilmes|avellaneda|lanus|toluca|puebla|tijuana|chihuahua|sinaloa|coahuila|veracruz|oaxaca|michoacan)\b|(?:,|\ben) ?(?:mendoza|argentina|mexico|peru|colombia|espana|uruguay|paraguay|ecuador|venezuela|bolivia|republica dominicana|florida,? (?:usa|ee ?uu)|texas|california)\b/;

const OTRAS_REGIONES =
  /\b(?:arica|iquique|alto hospicio|antofagasta|calama|copiapo|vallenar|la serena|coquimbo|ovalle|valparaiso|vina del mar|curauma|quilpue|villa alemana|concon|limache|quillota|la calera|san antonio|los andes|san felipe|rancagua|machali|rengo|san fernando|curico|talca|linares|constitucion|chillan|concepcion|talcahuano|hualpen|coronel|san pedro de la paz|los angeles|temuco|villarrica|pucon|angol|valdivia|osorno|puerto (?:montt|varas)|castro|ancud|coyhaique|punta arenas|san pedro de atacama)\b/g;

/* ----------------------------------------------------------------- Lugar */

// Nombres que también son palabras corrientes: se exige la mayúscula inicial.
const COMUNAS_AMBIGUAS = new Set([
  'La Reina', 'El Bosque', 'Independencia', 'Providencia', 'El Monte', 'San Pedro', 'Colina', 'La Granja', 'Paine',
]);

const PATRONES_COMUNA = COMUNAS.map((nombre) => {
  const plana = aplanar(nombre);
  return {
    nombre,
    plana,
    // "Santiago" a secas suele ser la ciudad, no la comuna.
    patron:
      nombre === 'Santiago Centro'
        ? /\bsantiago centro\b|\bcentro de santiago\b|\bcomuna de santiago\b|\bbarrio (?:franklin|matta|meiggs|yungay)\b/g
        : new RegExp(`\\b${escapar(plana)}\\b(?! de la paz| de atacama)`, 'g'),
  };
});

// "Independencia 2298" o "Maipú N° 107" son calles; "Maipú 15 de enero", no.
const SIGUE_NUMERO = /^,? ?(?:n[°ºo]?\.? ?|# ?)?\d{2,5}\b(?! de | ?hrs| ?horas|[:/])/;
const ES_CALLE = /\b(?:av|avda|avenida|calle|camino|pasaje|pje|autopista|metro|parque)\.? (?:a |de )?$/;

/** La comuna mejor respaldada por el texto, o null. */
function detectarComuna(texto, plano, largoTitulo) {
  let mejor = null;
  for (const { nombre, plana, patron } of PATRONES_COMUNA) {
    let puntos = 0;
    let primera = Infinity;
    for (const { indice } of buscarTodos(patron, plano)) {
      if (COMUNAS_AMBIGUAS.has(nombre) && !/\p{Lu}/u.test(texto[indice])) continue;
      const antes = plano.slice(Math.max(0, indice - 24), indice);
      const despues = plano.slice(indice + nombre.length, indice + nombre.length + 16);
      if (ES_CALLE.test(antes) || SIGUE_NUMERO.test(despues)) {
        puntos += 0.5;
        continue; // tampoco suma por estar en el título
      }
      if (/\d{2,5}[^.\n]{0,20}, ?$/.test(antes)) puntos += 4;
      else if (/\b(?:comuna de|sucursal|local|en|sucursal en|sucursal de) $/.test(antes)) puntos += 3;
      else puntos += 1;
      if (indice < largoTitulo) puntos += 2;
      primera = Math.min(primera, indice);
    }
    const pegada = plana.replaceAll(' ', '');
    if (pegada.length >= 5 && nombre !== 'Santiago Centro') {
      const etiqueta = plano.match(new RegExp(`[#@][\\w.]*${pegada}`));
      if (etiqueta) {
        puntos += 1;
        primera = Math.min(primera, etiqueta.index);
      }
    }
    if (puntos > 0 && (!mejor || puntos > mejor.puntos || (puntos === mejor.puntos && primera < mejor.primera))) {
      mejor = { nombre, puntos, primera };
    }
  }
  return mejor && mejor.puntos >= 1 ? mejor.nombre : null;
}

// Avenidas que la gente escribe sin "Av.": "San Pablo 6120", "Vicuña Mackenna 1290".
const CALLES_CONOCIDAS = [
  'Vicuña Mackenna', 'San Pablo', 'San Diego', 'Irarr[aá]zaval', '(?:Los )?Pajaritos', 'Concha y Toro', 'Walker Mart[ií]nez',
  'Am[eé]rico Vespucio', 'Grecia', 'Tobalaba', 'Franklin', 'Santa Rosa', 'Jos[eé] Joaqu[ií]n Prieto', 'Vivaceta', 'Carrascal',
  'Mapocho', 'Matucana', 'Apoquindo', 'Los Leones', 'Departamental', 'B[ií]o B[ií]o', 'Camilo Henr[ií]quez', 'Eyzaguirre',
  'Arturo Prat', '(?:5|Cinco) de Abril', 'Teniente Cruz', 'Neptuno', 'Las Rejas', 'Santa Isabel', 'Rojas Magallanes',
  'Trinidad', 'Quil[ií]n', 'Manuel Antonio Matta', 'Balmaceda', 'Lo Espejo', 'Lo Ovalle', 'Las Industrias', 'Portales', 'Placer',
].join('|');

const PALABRA = "[A-ZÁÉÍÓÚÑÜ0-9][\\p{L}\\p{N}'’.]*";
const DIRECCION = new RegExp(
  `(?:\\b(?:${CALLES_CONOCIDAS}|${CALLES_CONOCIDAS.toUpperCase()})\\b(?: (?:Norte|Sur|Oriente|Poniente))?|\\b(?:Av(?:da|enida)?|AV(?:DA|ENIDA)?|Calle|CALLE|Pasaje|PASAJE|Pje|Camino|CAMINO|Gran Avenida|GRAN AVENIDA|Alameda|ALAMEDA|Paseo|Diagonal|Autopista)\\b\\.?|(?:ubicad[oa]s? en|direcci[oó]n:?|visítanos en|📍)\\s*:?)` +
    `(?:\\s+(?:(?:de|del|la|las|los|el|y|DE|DEL)\\s+)*${PALABRA}){0,5}?` +
    `\\s*,?\\s*(?:N[°ºo]\\.?\\s*|#\\s*)?\\b\\d{2,5}\\b(?!\\s*(?:%|kg|kilos?|gr|años|horas|hrs|de\\s+\\p{L}+))` +
    `(?:\\s*,?\\s*(?:local|Local|LOCAL|loc\\.?)\\s*[\\w-]{1,5}\\b)?`,
  'u',
);

function detectarDireccion(texto) {
  const hallazgo = texto.match(DIRECCION)?.[0];
  if (!hallazgo) return null;
  const direccion = hallazgo
    .replace(/^(?:ubicad[oa]s? en|direcci[oó]n:?|visítanos en|📍)\s*:?\s*/i, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+,/g, ',')
    .trim();
  return /\p{L}{3}/u.test(direccion) && direccion.length <= 80 ? direccion : null;
}

/* ---------------------------------------------------------------- Fechas */

const MESES = {
  enero: 1, ene: 1, january: 1, jan: 1, febrero: 2, feb: 2, february: 2, marzo: 3, mar: 3, march: 3,
  abril: 4, abr: 4, april: 4, apr: 4, mayo: 5, may: 5, junio: 6, jun: 6, june: 6, julio: 7, jul: 7, july: 7,
  agosto: 8, ago: 8, august: 8, aug: 8, septiembre: 9, setiembre: 9, sept: 9, sep: 9, september: 9,
  octubre: 10, oct: 10, october: 10, noviembre: 11, nov: 11, november: 11,
  diciembre: 12, dic: 12, december: 12, dec: 12,
};
const MES = Object.keys(MESES).sort((a, b) => b.length - a.length).join('|');

const FECHA_LARGA = new RegExp(
  `(?:\\b(${SEMANA}),? )?\\b(\\d{1,2})(?: de | del |[ -]|/)(${MES})\\b\\.?(?:(?: de | del |, ?|[ -]|/)(20\\d{2})\\b)?`, 'g');
const FECHA_INGLES = new RegExp(`\\b(${MES})\\.? (\\d{1,2})(?:st|nd|rd|th)?(?:,? (20\\d{2}))?\\b`, 'g');
const FECHA_ISO = /\b(20\d{2})-(\d{2})-(\d{2})(?!\d)/g;
const FECHA_NUMERICA = /\b(\d{1,2})([/.-])(\d{1,2})\2(20\d{2}|\d{2})\b/g;
const FECHA_CORTA = new RegExp(`\\b(?:(${SEMANA})|el|dia) (\\d{1,2})/(\\d{1,2})\\b(?!/|\\d| ?kilo| ?kg)`, 'g');

const dos = (n) => String(n).padStart(2, '0');

function armarFecha(anio, mes, dia) {
  const iso = `${anio}-${dos(mes)}-${dos(dia)}`;
  return esFechaISO(iso) ? iso : null;
}

const diaDeSemana = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();

/**
 * Completa el año de una fecha como "15 de enero". Solo lo hace con respaldo:
 * la fecha de publicación o el día de la semana ("viernes 15 de enero"). Sin
 * eso, una inauguración de hace tres años pasaría por nueva.
 */
function completarAnio(mes, dia, semana, publicacion, hoy) {
  const referencia = publicacion ?? hoy;
  const base = Number(referencia.slice(0, 4));
  const candidatas = [base - 1, base, base + 1]
    .map((anio) => armarFecha(anio, mes, dia))
    .filter(Boolean)
    .sort((a, b) => Math.abs(diasEntre(referencia, a)) - Math.abs(diasEntre(referencia, b)));
  if (publicacion) return candidatas[0] ?? null;
  if (!semana || !candidatas[0]) return null;
  return diaDeSemana(candidatas[0]) === DIAS_SEMANA.indexOf(semana) ? candidatas[0] : null;
}

function extraerFechas(plano, publicacion, hoy) {
  const fechas = [];
  const agregar = (indice, largo, iso) => {
    if (iso) fechas.push({ indice, fin: indice + largo, iso });
  };
  const conAnio = (h, anio, mes, dia, semana) =>
    agregar(
      h.indice,
      h.texto.length,
      anio
        ? armarFecha(Number(anio) < 100 ? 2000 + Number(anio) : Number(anio), mes, dia)
        : completarAnio(mes, dia, semana, publicacion, hoy),
    );

  for (const h of buscarTodos(FECHA_LARGA, plano)) {
    const [, semana, dia, mes, anio] = h.grupos;
    conAnio(h, anio, MESES[mes], Number(dia), semana);
  }
  for (const h of buscarTodos(FECHA_INGLES, plano)) {
    // "15 de enero 2027" ya se leyó arriba; esto es para "January 15, 2027".
    const [, mes, dia, anio] = h.grupos;
    if (/\d(?: de)? $/.test(plano.slice(Math.max(0, h.indice - 5), h.indice))) continue;
    conAnio(h, anio, MESES[mes], Number(dia));
  }
  for (const h of buscarTodos(FECHA_ISO, plano)) {
    const [, anio, mes, dia] = h.grupos;
    conAnio(h, anio, Number(mes), Number(dia));
  }
  for (const h of buscarTodos(FECHA_NUMERICA, plano)) {
    const [, dia, , mes, anio] = h.grupos;
    conAnio(h, anio, Number(mes), Number(dia));
  }
  for (const h of buscarTodos(FECHA_CORTA, plano)) {
    const [, semana, dia, mes] = h.grupos;
    conAnio(h, null, Number(mes), Number(dia), semana);
  }

  // Fechas relativas: solo valen si se sabe cuándo se publicó.
  if (publicacion) {
    for (const h of buscarTodos(/\b(?:en|faltan|quedan) (\d{1,2}) dias\b/g, plano)) {
      agregar(h.indice, h.texto.length, sumarDias(publicacion, Number(h.grupos[1])));
    }
    for (const h of buscarTodos(/\bhace (\d{1,2}) (dia|semana)s?\b/g, plano)) {
      const dias = Number(h.grupos[1]) * (h.grupos[2] === 'semana' ? 7 : 1);
      agregar(h.indice, h.texto.length, sumarDias(publicacion, -dias));
    }
    for (const h of buscarTodos(new RegExp(`\\beste (${SEMANA})\\b(?! \\d)`, 'g'), plano)) {
      const salto = (DIAS_SEMANA.indexOf(h.grupos[1]) - diaDeSemana(publicacion) + 7) % 7;
      agregar(h.indice, h.texto.length, sumarDias(publicacion, salto));
    }
    // "El martes 29 abrimos": el 29 más cercano a la publicación que cae martes.
    for (const h of buscarTodos(new RegExp(`\\b(${SEMANA}),? (\\d{1,2})\\b(?! de |/|:| a \\d| ?-| ?hrs| ?horas| [ap]m)`, 'g'), plano)) {
      const buscado = DIAS_SEMANA.indexOf(h.grupos[1]);
      const cercanas = Array.from({ length: 63 }, (_, i) => sumarDias(publicacion, i - 31))
        .filter((iso) => Number(iso.slice(8)) === Number(h.grupos[2]) && diaDeSemana(iso) === buscado)
        .sort((a, b) => Math.abs(diasEntre(publicacion, a)) - Math.abs(diasEntre(publicacion, b)));
      agregar(h.indice, h.texto.length, cercanas[0]);
    }
    const hoyManana =
      /\b(hoy|manana) (?:abrimos|inauguramos|abre|inaugura)\b|\b(?:abrimos|inauguramos|abre|inaugura|inauguracion|apertura) (hoy|manana)\b/g;
    for (const h of buscarTodos(hoyManana, plano)) {
      const palabra = h.grupos[1] ?? h.grupos[2];
      agregar(h.indice, h.texto.length, sumarDias(publicacion, palabra === 'hoy' ? 0 : 1));
    }
  }
  return fechas;
}

/** Fecha en que se publicó: metadatos del texto, la URL o lo que informa Tavily. */
function detectarPublicacion(plano, url, fechaInformada, hoy) {
  // Instagram: «1,234 likes, 56 comments - cuenta on December 20, 2026: "..."»
  const meta = plano.match(new RegExp(`\\bon (${MES})\\.? (\\d{1,2}), (20\\d{2})(?= ?:)`));
  const rango = meta ? { inicio: meta.index, fin: meta.index + meta[0].length } : null;
  const enUrl = url.match(/\/(20\d{2})[/-](\d{1,2})[/-](\d{1,2})(?=\D|$)/);
  const informada = fechaInformada ? new Date(fechaInformada) : null;

  const candidatas = [
    meta && { iso: armarFecha(Number(meta[3]), MESES[meta[1]], Number(meta[2])), firme: true },
    enUrl && { iso: armarFecha(Number(enUrl[1]), Number(enUrl[2]), Number(enUrl[3])), firme: true },
    // Tavily avisa que puede ser la última edición y no la publicación.
    informada && !Number.isNaN(informada.getTime()) && { iso: informada.toISOString().slice(0, 10), firme: esRedSocial(url) },
  ];
  const elegida = candidatas.find((c) => c && c.iso && diasEntre(hoy, c.iso) <= 1);
  return { iso: elegida?.iso ?? null, firme: elegida?.firme ?? false, rango };
}

const ES_PLAZO = new RegExp(`\\b(?:hasta|valid[oa]s?|vigente|vigencia|vence)\\b[^.\\n]{0,18}$|\\bal (?:(?:${SEMANA}),? )?$`);

/** La fecha más cercana a una palabra de apertura, sin contar plazos de ofertas. */
function elegirFechaApertura(fechas, aperturas, plano, rangoPublicacion) {
  let mejor = null;
  for (const fecha of fechas) {
    if (rangoPublicacion && fecha.indice >= rangoPublicacion.inicio && fecha.indice < rangoPublicacion.fin) continue;
    if (ES_PLAZO.test(plano.slice(Math.max(0, fecha.indice - 32), fecha.indice))) continue;
    for (const palabra of aperturas) {
      const finPalabra = palabra.indice + palabra.texto.length;
      const [desde, hasta] =
        fecha.indice >= finPalabra ? [finPalabra, fecha.indice] : [fecha.fin, palabra.indice];
      const tramo = plano.slice(desde, Math.max(desde, hasta));
      // Cambiar de frase aleja: suele hablar de otra cosa.
      const distancia = tramo.length + (/[.!?\n]\s|\[\.\.\.\]/.test(tramo) ? 60 : 0);
      if (distancia <= 140 && (!mejor || distancia < mejor.distancia)) mejor = { iso: fecha.iso, distancia };
    }
  }
  return mejor?.iso ?? null;
}

/* ------------------------------------------------- Oferta, nombre y enlace */

const PRECIO = /\$ ?\d{1,3}(?:\.\d{3})+|\$ ?\d{3,6}\b/;
const OFERTA_CONCRETA = new RegExp(`${PRECIO.source}|\\b\\d{1,2} ?%|\\b[2-4] ?x ?[1-3]\\b`, 'i');
const OFERTA_VAGA =
  /\bprecios? (?:de )?(?:inauguracion|apertura|locura|bajos?)|\bdescuentos?\b|\bofertas?\b|\bpromocion(?:es)?\b|\bgratis\b|\bregalos?\b|\bsorteos?\b/;

const ENCABEZADO_INSTAGRAM =
  /[^\n]{0,80}\bon \p{L}{3,9}\.? \d{1,2}, 20\d{2} ?: ?|^#* ?[^\n]{1,80} (?:on|en) (?:Instagram|Facebook|TikTok) ?: ?/gmu;

/** Separa en frases (sin cortar en "Av." o "kg.") y quita emojis, comillas y hashtags. */
const frases = (texto) =>
  texto
    .replace(ENCABEZADO_INSTAGRAM, '\n')
    .split(/(?<=[.!?])(?<!\b(?:Av|Avda|Pje|Loc|N|Sta|Sto|Gral|kg|hrs|aprox)\.)\s+|[\n•|]+|\s*\[\.\.\.\]\s*/i)
    .map((f) =>
      f
        .replace(/[\p{Extended_Pictographic}\u200d\ufe0f"“”]|#[\p{L}\p{N}_]+/gu, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((f) => f.length >= 8);

function recortar(texto, maximo) {
  if (texto.length <= maximo) return texto;
  return `${texto.slice(0, maximo).replace(/\s+\S*$/, '').replace(/[,;:]$/, '')}…`;
}

function detectarOferta(texto) {
  const lista = frases(texto);
  const concreta = lista.find((f) => OFERTA_CONCRETA.test(f));
  const elegida = concreta ?? lista.find((f) => OFERTA_VAGA.test(aplanar(f)));
  return elegida ? { texto: recortar(elegida, 140), concreta: Boolean(concreta) } : null;
}

function detectarMotivo(texto) {
  const frase = frases(texto).find((f) => aplanar(f).search(APERTURA) !== -1);
  return frase ? recortar(frase, 140) : null;
}

const CORTE_NOMBRE =
  /\s+(?:(?:Gran|GRAN|Nuev[oa]s?|NUEV[OA]S?|Pr[oó]xima(?:mente)?|PR[OÓ]XIMA(?:MENTE)?|Inaugur\p{L}*|INAUGUR\p{L}*|Apertura|APERTURA|Abr\p{L}*|ABR\p{L}*|Sucursal|SUCURSAL|Instagram|Facebook|TikTok|Chile|CHILE|Hoy|HOY|Ya|YA|En|EN|Llega|LLEGA|Av|AV)(?![\p{L}]).*)$/u;

const NOMBRE_ADELANTE = new RegExp(
  `\\b(?:Carnicer[ií]as?|CARNICER[IÍ]AS?|Carnes|CARNES|(?:Casa|Boutique|Mercado|Distribuidora) de (?:las? )?Carnes?)` +
    `(?:\\s+(?:(?:de|del|la|las|los|el|y|DE|DEL|LA|LAS|LOS|EL|Y)\\s+)*[A-ZÁÉÍÓÚÑ][\\p{L}\\p{N}'’&]*){1,4}`,
  'u',
);

const enTitulo = (texto) =>
  texto === texto.toUpperCase()
    ? texto.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, e, l) => e + l.toUpperCase())
    : texto;

function detectarNombre(titulo, texto, cadena, comuna) {
  if (cadena) return comuna ? `${cadena} ${comuna}` : cadena;

  // "Carnicería Don Pepe (@donpepe) • Instagram" o "Don Pepe on Instagram: ..."
  const cuenta =
    titulo.match(/^(.{3,60}?)\s*(?:\(@[\w.]+\)|(?:on|en) (?:Instagram|Facebook|TikTok)\b)/u)?.[1].trim() ??
    texto.match(/\s-\s([\w.]{3,40}) on \p{L}{3,9}\.? \d{1,2}, 20\d{2} ?:/u)?.[1];
  if (cuenta?.includes(' ') && aplanar(cuenta).includes('carn')) {
    return enTitulo(cuenta.replace(/[^\p{L}\p{N}\s.'’&-]/gu, '').trim());
  }

  for (const fuente of [titulo, texto]) {
    const hallazgo = fuente.match(NOMBRE_ADELANTE)?.[0].replace(CORTE_NOMBRE, '').trim();
    if (hallazgo && hallazgo.includes(' ')) return enTitulo(hallazgo);
  }
  if (/^[\w.]+$/.test(cuenta ?? '')) return `@${cuenta}`;
  const limpio = titulo.split(/\s[|•·–—-]\s|:\s/)[0].trim();
  return recortar(cuenta || limpio || 'Carnicería sin nombre', 60);
}

const REDES = ['instagram.com', 'facebook.com', 'fb.watch', 'tiktok.com', 'x.com', 'twitter.com', 'threads.net', 'threads.com'];

const dominioDe = (url) => new URL(url).hostname.replace(/^(?:www|m|es-la|web|mobile)\./, '');
const esDominio = (host, dominio) => host === dominio || host.endsWith(`.${dominio}`);

export function esRedSocial(url) {
  try {
    const host = dominioDe(url);
    return REDES.some((red) => esDominio(host, red));
  } catch {
    return false;
  }
}

/** En una noticia, solo sirve el enlace a la cuenta de la propia carnicería. */
function enlaceSocialEnTexto(texto) {
  return (
    texto
      .match(/https?:\/\/(?:www\.)?(?:instagram|facebook|tiktok)\.com\/[\w./@-]+/gi)
      ?.find((url) => /carn/i.test(url))
      ?.replace(/[.)\]]+$/, '') ?? null
  );
}

/* -------------------------------------------------------------- Evaluación */

/**
 * @param {{title: string, content: string, raw_content?: string|null, url: string, published_date?: string|null}} resultado
 * @param {string} hoy fecha de hoy en Santiago, "AAAA-MM-DD"
 * @returns {{aceptado: true, puntaje: number, registro: object} | {aceptado: false, puntaje: number, razon: string}}
 */
export function evaluar(resultado, hoy) {
  let puntaje = 0;
  let candidato = false; // carnicería que anuncia apertura, aunque luego se descarte
  const rechazar = (razon) => ({ aceptado: false, puntaje, razon, candidato });

  let host;
  try {
    if (!/^https?:$/.test(new URL(resultado.url).protocol)) return rechazar('enlace no válido');
    host = dominioDe(resultado.url);
  } catch {
    return rechazar('enlace no válido');
  }
  if (DOMINIOS_DESCARTADOS.some((d) => esDominio(host, d))) return rechazar('sitio descartado');

  const titulo = limpiar(resultado.title);
  const texto = `${titulo}\n${limpiar(resultado.content)}`;
  const plano = aplanar(texto);
  const tituloPlano = aplanar(titulo);
  const completo = limpiar(resultado.raw_content).slice(0, 8000);

  // 1. ¿Es una carnicería?
  const cadena =
    CADENAS.find((c) => c.patron.test(plano) && (!c.original || c.original.test(texto)))?.nombre ?? null;
  const menciones = buscarTodos(CARNICERIA, plano);
  const cuentaDeCarnes = /\bcarnes|carnes\b|carnicer/.test(`${tituloPlano} ${resultado.url.toLowerCase()}`);
  if (!cadena && menciones.length === 0 && !cuentaDeCarnes) return rechazar('no es carnicería');
  if (cadena) puntaje += 4;
  if (menciones.length) puntaje += 3;
  if (cuentaDeCarnes || menciones.some((m) => m.indice < titulo.length)) puntaje += 2;
  puntaje += Math.min(2, new Set(buscarTodos(CORTES, plano).map((c) => c.texto)).size);

  // 2. ¿Anuncia una apertura?
  const anuncios = buscarTodos(APERTURA, plano);
  if (anuncios.length === 0) return rechazar('no anuncia apertura');
  puntaje += 4;
  candidato = true;

  // Palabras que restan.
  let peor = null;
  const titularSinCarne = !cadena && !cuentaDeCarnes && !/carn/.test(tituloPlano);
  // "Vendemos a restaurantes" es un cliente, no el negocio.
  const planoNegativas = plano.replace(/\b(?:a|para|de|y) (?:restaurantes|hoteles|supermercados)\b/g, ' ');
  for (const regla of NEGATIVAS) {
    if (!regla.patron.test(planoNegativas)) continue;
    if (regla.veto) return rechazar(regla.motivo);
    const puntos = titularSinCarne && regla.patron.test(tituloPlano) ? regla.puntos * 2 : regla.puntos;
    puntaje += puntos;
    if (!peor || puntos < peor.puntos) peor = { motivo: regla.motivo, puntos };
  }

  // 3. ¿Está en la Región Metropolitana?
  const chile = host.endsWith('.cl') || SENAL_CHILE.test(plano) || SENAL_CHILE.test(aplanar(completo));
  if (DOMINIO_EXTRANJERO.test(host) || ENLACE_EXTRANJERO.test(resultado.url.toLowerCase())) return rechazar('fuera de Chile');
  if ((LUGAR_EXTRANJERO.test(plano) || ENLACE_EXTRANJERO.test(plano)) && !chile) return rechazar('fuera de Chile');
  const comuna = detectarComuna(texto, plano, titulo.length);
  const otras = buscarTodos(OTRAS_REGIONES, plano).filter(
    ({ indice }) => !ES_CALLE.test(plano.slice(Math.max(0, indice - 24), indice)),
  );
  const comunaEnTitulo = comuna && tituloPlano.includes(aplanar(comuna));
  if (otras.some((o) => o.indice < titulo.length) && !comunaEnTitulo) return rechazar('otra región de Chile');
  if (!comuna && otras.length) return rechazar('otra región de Chile');
  const santiago = /\bsantiago\b|\bregion metropolitana\b/.test(plano);
  if (!comuna && !santiago) return rechazar('sin ubicación en Santiago');
  const respaldo = comuna && (COMUNAS_UNICAS.has(comuna) || santiago || cadena || AVENIDA_DE_SANTIAGO.test(plano));
  if (!chile && !respaldo) return rechazar('sin señal de que sea en Chile');
  puntaje += comuna ? 3 : 1;
  if (chile) puntaje += 1;

  // 4. ¿Cuándo abre?
  const publicacion = detectarPublicacion(plano, resultado.url, resultado.published_date, hoy);
  const fechas = extraerFechas(plano, publicacion.iso, hoy);
  let fechaApertura = elegirFechaApertura(fechas, anuncios, plano, publicacion.rango);
  let precision = 'exacta';

  if (fechaApertura) {
    if (Math.abs(diasEntre(hoy, fechaApertura)) > VENTANA_DIAS) return rechazar('fuera de los ±30 días');
    puntaje += 2;
  } else {
    if (!publicacion.iso) return rechazar('sin fecha comprobable');
    if (diasEntre(publicacion.iso, hoy) > VENTANA_DIAS) return rechazar('fuera de los ±30 días');
    if (!publicacion.firme) puntaje -= 2;
    if (TODAVIA_NO_ABRE.test(plano)) {
      precision = 'sin_fecha';
    } else {
      precision = 'estimada';
      fechaApertura = publicacion.iso > hoy ? hoy : publicacion.iso;
    }
  }

  const direccion = detectarDireccion(texto) ?? (esRedSocial(resultado.url) ? detectarDireccion(completo) : null);
  if (direccion) puntaje += 2;
  const cuerpoPrimero = `${limpiar(resultado.content)}\n${titulo}`;
  const oferta = detectarOferta(cuerpoPrimero);
  if (oferta) puntaje += 1;
  const urlRedSocial = esRedSocial(resultado.url) ? resultado.url : enlaceSocialEnTexto(completo);
  if (urlRedSocial) puntaje += 1;

  if (puntaje < PUNTAJE_MINIMO) return rechazar(peor?.motivo ?? 'puntaje bajo');

  return {
    aceptado: true,
    puntaje,
    registro: {
      nombre: detectarNombre(titulo, texto, cadena, comuna),
      cadena,
      comuna,
      direccion,
      fecha_apertura: fechaApertura,
      precision_fecha: precision,
      fecha_publicacion: publicacion.iso,
      oferta: oferta?.texto ?? null,
      // Verificada = trae un precio o descuento concreto y un enlace para comprobarlo.
      oferta_verificada: Boolean(oferta?.concreta && urlRedSocial),
      motivo: detectarMotivo(cuerpoPrimero),
      url_red_social: urlRedSocial,
      url_fuente: resultado.url,
      puntaje,
    },
  };
}

/* ------------------------------------------------------------- Duplicados */

/** La misma publicación con distinto enlace (www, utm, barra final) es una sola. */
export function urlCanonica(valor) {
  try {
    const url = new URL(valor);
    const host = dominioDe(url.href);
    const parametros = [...url.searchParams]
      .filter(([clave]) => /^(?:id|story_fbid|fbid|v|p)$/.test(clave))
      .map(([clave, dato]) => `${clave}=${dato}`)
      .sort()
      .join('&');
    // Instagram: /cuenta/p/ABC, /reel/ABC y /p/ABC son la misma publicación.
    const publicacion = host === 'instagram.com' && url.pathname.match(/\/(?:p|reels?|tv)\/([\w-]+)/);
    const ruta = publicacion ? `/p/${publicacion[1]}` : url.pathname.replace(/\/+$/, '').toLowerCase();
    return `${host}${ruta}${parametros ? `?${parametros}` : ''}`;
  } catch {
    return null;
  }
}

const VACIAS = new Set(['carniceria', 'carnicerias', 'carnes', 'carne', 'casa', 'de', 'del', 'la', 'las', 'los', 'el', 'y', 'chile', 'santiago']);

function fichasNombre(registro) {
  const comuna = new Set(aplanar(registro.comuna ?? '').split(' '));
  return new Set(
    aplanar(limpiar(registro.nombre)).split(/[^a-z0-9]+/).filter((t) => t && !VACIAS.has(t) && !comuna.has(t)),
  );
}

/** Parecido de 0 a 1 entre dos nombres, sin contar "carnicería", "de", la comuna, etc. */
export function parecidoNombre(a, b) {
  const [x, y] = [fichasNombre(a), fichasNombre(b)];
  if (x.size === 0 || y.size === 0) return 0;
  const comunes = [...x].filter((t) => y.has(t)).length;
  return (2 * comunes) / (x.size + y.size);
}

/** "Av. Pajaritos N° 2840, local 3" y "Avenida Pajaritos 2840" → "pajaritos 2840" */
function claveDireccion(direccion) {
  if (!direccion) return null;
  const plana = aplanar(limpiar(direccion)).replace(/,? ?\bloc(?:al)?\b.*$/, '');
  const numero = plana.match(/\d{2,5}(?!.*\d)/)?.[0];
  const calle = plana
    .replace(/\b(?:av|avda|avenida|calle|pasaje|pje|camino|n|no|numero)\b/g, ' ')
    .match(/[a-z]{3,}/g)
    ?.pop();
  return numero && calle ? `${calle} ${numero}` : null;
}

const ES_PUBLICACION = /\/(?:p|reels?|tv|posts|videos?|photos?|share|status)\/|fbid=/;

export function sonElMismoLocal(a, b) {
  // El perfil de una cadena se repite entre sucursales; una publicación, no.
  const enlaces = (r) =>
    [r.url_fuente, ES_PUBLICACION.test(r.url_red_social ?? '') ? r.url_red_social : null]
      .map(urlCanonica)
      .filter(Boolean);
  if (enlaces(a).some((url) => enlaces(b).includes(url))) return true;
  if (a.comuna && b.comuna && a.comuna !== b.comuna) return false;

  const [da, db] = [claveDireccion(a.direccion), claveDireccion(b.direccion)];
  if (da && db) return da === db; // dos direcciones distintas: dos locales
  if (a.cadena && a.cadena === b.cadena) return a.comuna === b.comuna;
  return parecidoNombre(a, b) >= 0.8;
}

const PRECISION = { sin_fecha: 0, estimada: 1, exacta: 2 };

/** Completa un local ya guardado con lo que aporta otra publicación. */
export function combinar(guardado, nuevo) {
  const unido = { ...guardado };
  for (const [clave, valor] of Object.entries(nuevo)) {
    if (unido[clave] === null || unido[clave] === undefined) unido[clave] = valor;
  }
  const mejora = PRECISION[nuevo.precision_fecha] > PRECISION[guardado.precision_fecha];
  const reprogramada =
    nuevo.precision_fecha === 'exacta' &&
    guardado.precision_fecha === 'exacta' &&
    (nuevo.fecha_publicacion ?? '') > (guardado.fecha_publicacion ?? '');
  if (mejora || reprogramada) {
    unido.fecha_apertura = nuevo.fecha_apertura;
    unido.precision_fecha = nuevo.precision_fecha;
    unido.fecha_publicacion = nuevo.fecha_publicacion ?? guardado.fecha_publicacion;
  } else {
    unido.fecha_apertura = guardado.fecha_apertura;
    unido.precision_fecha = guardado.precision_fecha;
  }
  // Una oferta con precio y enlace vale más que "grandes ofertas".
  if (nuevo.oferta_verificada && !guardado.oferta_verificada) {
    unido.oferta = nuevo.oferta;
    unido.oferta_verificada = true;
    unido.url_red_social = nuevo.url_red_social;
  }
  return unido;
}
