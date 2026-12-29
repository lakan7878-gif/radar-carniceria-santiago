import { test } from 'node:test';
import assert from 'node:assert/strict';
import { combinar, evaluar, sonElMismoLocal, urlCanonica } from '../scripts/filtro.js';

const HOY = '2026-12-28'; // lunes
const probar = (parcial) => evaluar({ title: '', content: '', url: 'https://ejemplo.cl/nota', ...parcial }, HOY);

function aceptar(parcial) {
  const r = probar(parcial);
  assert.equal(r.aceptado, true, `se esperaba aceptar, pero: ${r.razon} (${r.puntaje})`);
  return r.registro;
}

function descartar(parcial, razon) {
  const r = probar(parcial);
  assert.equal(r.aceptado, false, `se esperaba descartar: ${JSON.stringify(r.registro)}`);
  if (razon) assert.equal(r.razon, razon);
}

test('publicación de Instagram con fecha, dirección y precio', () => {
  const r = aceptar({
    title: 'Carnicería Don Ramiro (@carniceriadonramiro) • Instagram photos and videos',
    url: 'https://www.instagram.com/p/ABC123/',
    content:
      '321 likes, 18 comments - carniceriadonramiro on December 26, 2026: "🥩 GRAN INAUGURACIÓN este sábado 9 de enero en Maipú. ' +
      'Lomo vetado a $9.990 el kilo. 📍 Av. Pajaritos 2840, Maipú. ¡Los esperamos!"',
  });
  assert.equal(r.nombre, 'Carnicería Don Ramiro');
  assert.equal(r.comuna, 'Maipú');
  assert.equal(r.direccion, 'Av. Pajaritos 2840');
  assert.equal(r.fecha_apertura, '2027-01-09');
  assert.equal(r.precision_fecha, 'exacta');
  assert.equal(r.fecha_publicacion, '2026-12-26');
  assert.match(r.oferta, /\$9\.990/);
  assert.equal(r.oferta_verificada, true);
});

test('noticia de una cadena que ya abrió', () => {
  const r = aceptar({
    title: 'Doña Carne inaugura nueva sucursal en Quilicura',
    url: 'https://www.diario.cl/2026/12/18/dona-carne-quilicura/',
    content: 'La cadena de carnicerías Doña Carne inauguró el 17 de diciembre de 2026 su nuevo local en Av. Matta 550, Quilicura.',
  });
  assert.equal(r.cadena, 'Doña Carne');
  assert.equal(r.nombre, 'Doña Carne Quilicura');
  assert.equal(r.fecha_apertura, '2026-12-17');
  assert.equal(r.url_red_social, null);
  assert.equal(r.oferta_verificada, false);
});

test('"muy pronto" sin día queda como próxima sin fecha', () => {
  const r = aceptar({
    title: 'Carnes La Tranquera on Instagram',
    url: 'https://www.instagram.com/reel/XYZ/',
    content: '55 likes - carneslatranquera on December 20, 2026: "Muy pronto nueva sucursal en Puente Alto. 20% de descuento la primera semana"',
  });
  assert.equal(r.fecha_apertura, null);
  assert.equal(r.precision_fecha, 'sin_fecha');
  assert.equal(r.comuna, 'Puente Alto');
});

test('ya abrió, sin día exacto: usa la fecha de publicación como estimada', () => {
  const r = aceptar({
    title: 'Carnicería Santa Elvira',
    url: 'https://www.facebook.com/carniceriasantaelvira/posts/1',
    content: 'Ya estamos atendiendo en nuestra nueva sucursal de Ñuñoa, Santiago. Ofertas en posta negra.',
    published_date: '2026-12-22T10:00:00Z',
  });
  assert.equal(r.precision_fecha, 'estimada');
  assert.equal(r.fecha_apertura, '2026-12-22');
});

test('lee letras decorativas de redes sociales', () => {
  const r = aceptar({
    title: 'Carnes El Roble (@carneselroble)',
    url: 'https://www.instagram.com/p/DEC0/',
    content: 'carneselroble on December 27, 2026: "𝗚𝗿𝗮𝗻 𝗜𝗻𝗮𝘂𝗴𝘂𝗿𝗮𝗰𝗶𝗼́𝗻 el 5 de enero en San Bernardo, Chile"',
  });
  assert.equal(r.fecha_apertura, '2027-01-05');
  assert.equal(r.comuna, 'San Bernardo');
});

test('el plazo de una oferta no se confunde con la fecha de apertura', () => {
  const r = aceptar({
    title: 'Carnicería El Arriero inaugura en Pudahuel',
    url: 'https://www.instagram.com/p/PLAZO/',
    content: 'arriero on December 20, 2026: "Inauguración 22 de diciembre, ofertas válidas hasta el 24 de diciembre. Pudahuel, Santiago"',
  });
  assert.equal(r.fecha_apertura, '2026-12-22');
});

test('sin publicación, el día de la semana confirma el año', () => {
  const base = { title: 'Carnicería Los Robles, inauguración en La Florida', url: 'https://losrobles.cl/' };
  const r = aceptar({ ...base, content: 'Gran inauguración viernes 15 de enero en La Florida, Santiago de Chile. Asado carnicero a $6.990' });
  assert.equal(r.fecha_apertura, '2027-01-15'); // viernes en 2027
  descartar({ ...base, content: 'Gran inauguración lunes 15 de enero en La Florida, Santiago de Chile.' }, 'sin fecha comprobable'); // 2024
  descartar({ ...base, content: 'Gran inauguración 15 de enero en La Florida, Santiago de Chile.' }, 'sin fecha comprobable');
});

test('una calle con nombre de comuna no decide la comuna', () => {
  const r = aceptar({
    title: 'Nueva carnicería en Conchalí',
    url: 'https://www.instagram.com/p/CONCHA/',
    content: 'carnesnorte on December 27, 2026: "Carnicería Norte abre sus puertas el 4 de enero. Av. Independencia 4520, Conchalí"',
  });
  assert.equal(r.comuna, 'Conchalí');
  assert.equal(r.direccion, 'Av. Independencia 4520');
});

test('una distribuidora que vende a restaurantes no es un restaurante', () => {
  aceptar({
    title: 'Distribuidora de Carnes Del Valle inaugura local en Renca',
    url: 'https://www.instagram.com/p/DIST/',
    content: 'delvalle on December 27, 2026: "Inauguramos el 3 de enero en Renca, Santiago. Vendemos a público y a restaurantes. Abastero y lomo liso"',
  });
});

const instagram = (cuenta, dia, texto) => ({
  title: `${cuenta} on Instagram`,
  url: `https://www.instagram.com/p/${cuenta}/`,
  content: `120 likes, 8 comments - ${cuenta} on December ${dia}, 2026: "${texto}"`,
});

test('el horario de atención no se lee como fecha', () => {
  const r = aceptar(instagram('carnesdonjose', 21, '¡YA ABRIMOS! Nueva sucursal en Av. La Florida 9650, La Florida. Horario lunes a sábado 9 a 20 hrs. #carniceriachile'));
  assert.equal(r.precision_fecha, 'estimada');
  assert.equal(r.fecha_apertura, '2026-12-21');
  assert.equal(r.nombre, '@carnesdonjose');
});

test('"el martes 29 abrimos" se resuelve con la fecha de publicación', () => {
  const r = aceptar(instagram('donacarne', 26, 'Doña Carne: el martes 29 abrimos nuestra nueva sucursal en Av. Concha y Toro N° 3380, Puente Alto. Pollo entero a $1.490'));
  assert.equal(r.fecha_apertura, '2026-12-29');
  assert.equal(r.direccion, 'Av. Concha y Toro N° 3380');
  assert.equal(r.motivo, 'Doña Carne: el martes 29 abrimos nuestra nueva sucursal en Av. Concha y Toro N° 3380, Puente Alto.');
});

test('una carnicería de siempre que avisa su horario no es una apertura', () => {
  descartar(instagram('carniceria.eltoro', 23, 'Horario especial de Navidad: abriremos el 24 hasta las 14 hrs. Maipú. Lomo liso $10.990'));
  descartar(instagram('carniceria.eltoro', 26, 'Hoy abrimos hasta las 20 hrs! Av. Pajaritos 3000 Maipú. Posta rosada a $6.990'));
  descartar(instagram('carniceria.eltoro', 26, 'Celebramos 5 años desde la inauguración de nuestra carnicería en Maipú. Aniversario con descuentos'));
  descartar({ title: 'Carnicería Maipú', url: 'https://carniceriamaipu.cl/', content: 'Sucursales en Maipú. Nueva tienda online.', published_date: '2026-12-20' });
});

test('descarta lo que no corresponde', () => {
  const fecha = { published_date: '2026-12-20' };
  descartar({ title: 'Nueva parrillada en Providencia', content: 'El restaurante inaugura el 5 de enero de 2027 en Providencia, Santiago.', ...fecha }, 'no es carnicería');
  descartar({ title: 'Restaurante La Carnicería abre en Providencia', content: 'Restaurante y bar con carta de vinos. Reserva tu mesa. Inauguración 5 de enero de 2027 en Providencia, Santiago.', ...fecha }, 'restaurante o parrillada');
  descartar({ title: 'Unimarc abre nueva sucursal en Maipú', content: 'El supermercado inauguró el 20 de diciembre de 2026 un local con carnicería y panadería.', ...fecha }, 'supermercado');
  descartar({ title: 'Carnicería online', content: 'Carnicería solo delivery en Santiago de Chile, gran inauguración 5 de enero de 2027.', ...fecha }, 'solo delivery');
  descartar({ title: 'Clausuran carnicería en Renca', content: 'El nuevo local de la carnicería fue clausurado por la Seremi el 20 de diciembre de 2026.', ...fecha }, 'cierre o delito');
  descartar({ title: 'Las 10 mejores carnicerías de Santiago', content: 'Carnicerías con nueva sucursal en Ñuñoa.', ...fecha }, 'ranking o directorio');
  descartar({ title: 'Carnicería Don Pepe', content: 'Las mejores carnes de Maipú, Santiago de Chile.', ...fecha }, 'no anuncia apertura');
  descartar({ title: 'Carnicería El Sol', content: 'Gran inauguración en Maipú el 5 de enero', url: 'https://pedidosya.cl/x', ...fecha }, 'sitio descartado');
  descartar({ title: 'x', content: 'x', url: 'javascript:alert(1)' }, 'enlace no válido');
});

test('descarta fechas fuera de los ±30 días', () => {
  descartar({ title: 'Doña Carne inaugura nueva sucursal en Maipú', content: 'Abrió el 14 de agosto de 2025 en Maipú, Santiago.' }, 'fuera de los ±30 días');
  descartar({ title: 'Doña Carne inaugura nueva sucursal en Maipú', content: 'Abrirá el 20 de marzo de 2027 en Maipú, Santiago.' }, 'fuera de los ±30 días');
  descartar({ title: 'Doña Carne inaugura en Maipú', content: 'Nueva sucursal en Maipú.', published_date: '2026-10-01' }, 'fuera de los ±30 días');
});

test('descarta otras regiones y otros países', () => {
  const fecha = { published_date: '2026-12-20' };
  descartar({ title: 'Doña Carne inaugura nueva sucursal en Curauma y alcanza los 36 locales', content: 'La cadena de carnicerías ya está en Puente Alto, Maipú y La Florida.', ...fecha }, 'otra región de Chile');
  descartar({ title: 'Nueva carnicería', content: 'Carnicería Sur abre sus puertas en Temuco, Chile.', ...fecha }, 'otra región de Chile');
  descartar({ title: 'Nueva carnicería en Maipú', content: 'Gran inauguración en Maipú, Mendoza, Argentina.', url: 'https://diario.com.ar/x', ...fecha }, 'fuera de Chile');
  descartar({ title: 'Carnicería Pepe', content: 'Inauguración de la carnicería en Santiago de Compostela.', url: 'https://nota.com/x', ...fecha }, 'fuera de Chile');
});

// Titulares reales de 2025 y 2026 que el filtro botaba o que debe seguir separando.
test('reconoce las formas en que la prensa anuncia una apertura', () => {
  const nota = (title) => ({ title, url: 'https://diario.cl/nota', content: 'La cadena de carnicerías suma ventas al detalle.', published_date: '2026-12-20' });
  assert.equal(aceptar(nota('Nueva apertura en Puente Alto: El Carnicero continúa su expansión')).comuna, 'Puente Alto');
  assert.equal(aceptar(nota('El Carnicero abre su cuarto local en Puente Alto')).comuna, 'Puente Alto');
  assert.equal(aceptar(nota('Doña Carne amplía presencia en el sector oriente y arriba a la comuna de Vitacura')).comuna, 'Vitacura');
  descartar(nota('El Carnicero abre su primer local mayorista en Viña del Mar'), 'otra región de Chile');
});

test('una zona de reparto o un número de local no son una apertura', () => {
  const post = (texto) => ({ title: 'Carnicería Don Pepe', url: 'https://www.instagram.com/p/REP/', content: `donpepe on December 26, 2026: "${texto}"` });
  descartar(post('Llegamos a Maipú, Ñuñoa y Providencia. Lomo a $9.990. Santiago'), 'no anuncia apertura');
  descartar(post('Visítanos en Av. Pajaritos 2840, local n° 5, Maipú'), 'no anuncia apertura');
});

// Los tres primeros resultados reales que el filtro aceptó por error.
test('una calle o ciudad extranjera con nombre de comuna no es Santiago', () => {
  const fecha = { published_date: '2026-12-22' };
  descartar({ title: 'Cámara Lomas de Zamora on Instagram', url: 'https://www.instagram.com/reel/DgzsfVgxVAs', content: '# Cámara Lomas de Zamora on Instagram: Carnes La Cabaña, empresa socia de nuestra Cámara, inauguró una nueva sucursal ubicada en Maipú 107. Carnicería', ...fecha });
  descartar({ title: 'Carnes BP', url: 'https://www.facebook.com/groups/publika.com.mx/posts/29605861549081846', content: '¡Ya abrimos nuestra nueva sucursal de Carnes BP! Carnicería en San Pedro', ...fecha }, 'fuera de Chile');
  descartar({ title: 'Radio Coronel Olavarría', url: 'https://www.facebook.com/RadioCoronelOlavarria/posts/1879201157538844', content: 'En estas fiestas, la carne está en Charcutería y Carnicería Castillo, ahora también en su nueva sucursal de Independencia 2298, esquina Rivadavia. Ofertas en roast beef a $15.000 el kilo.', ...fecha });
});

test('una comuna de nombre repetido necesita otra señal de Chile', () => {
  const nota = (texto) => ({ title: 'Carnicería El Trébol', url: 'https://www.instagram.com/p/TREBOL/', content: `eltrebol on December 26, 2026: "Gran inauguración el 5 de enero ${texto}"` });
  descartar(nota('en Maipú. Lomo a $9.990'), 'sin señal de que sea en Chile');
  aceptar(nota('en Maipú, Santiago. Lomo a $9.990'));
  aceptar(nota('en Maipú. #carniceriaschile'));
  aceptar(nota('en Maipú, Av. Pajaritos 2840'));
  aceptar(nota('en Maipú. WhatsApp +56 9 1234 5678'));
  aceptar(nota('en Quilicura')); // no hay otra Quilicura
});

test('reconoce el mismo enlace escrito de otra forma', () => {
  assert.equal(urlCanonica('https://www.instagram.com/p/ABC/?utm_source=x'), urlCanonica('https://instagram.com/donpepe/p/ABC'));
  assert.notEqual(urlCanonica('https://instagram.com/p/ABC/'), urlCanonica('https://instagram.com/p/abc/'));
  assert.equal(urlCanonica('https://www.diario.cl/nota/?fbclid=1#x'), urlCanonica('http://diario.cl/nota'));
});

test('deduplica por nombre y dirección', () => {
  const local = (datos) => ({ nombre: '', cadena: null, comuna: 'Maipú', direccion: null, url_fuente: null, url_red_social: null, ...datos });
  const a = local({ nombre: 'Carnicería Don Pepe', direccion: 'Av. Pajaritos N° 2840, local 3' });
  assert.ok(sonElMismoLocal(a, local({ nombre: 'Carnes D. Pepe', direccion: 'Avenida Pajaritos 2840' })));
  assert.ok(sonElMismoLocal(a, local({ nombre: 'Don Pepe Carnicería Maipú' })));
  assert.ok(!sonElMismoLocal(a, local({ nombre: 'Carnicería Don Pepe', direccion: 'Av. Pajaritos 5100' })));
  assert.ok(!sonElMismoLocal(a, local({ nombre: 'Carnicería Don Pepe', comuna: 'Renca' })));
  assert.ok(!sonElMismoLocal(a, local({ nombre: 'Carnicería Santa Elvira' })));
  // Dos sucursales que comparten el perfil de la cadena siguen siendo dos.
  const perfil = 'https://www.instagram.com/donacarne';
  assert.ok(!sonElMismoLocal(
    local({ nombre: 'Doña Carne Maipú', cadena: 'Doña Carne', url_red_social: perfil }),
    local({ nombre: 'Doña Carne Renca', cadena: 'Doña Carne', comuna: 'Renca', url_red_social: perfil }),
  ));
});

test('al combinar gana el dato más preciso y se conserva el id', () => {
  const guardado = { id: 'local-1', fecha_apertura: '2026-12-20', precision_fecha: 'estimada', fecha_publicacion: '2026-12-20', direccion: null, oferta: 'Grandes ofertas', oferta_verificada: false, url_red_social: null };
  const nuevo = { fecha_apertura: '2026-12-18', precision_fecha: 'exacta', fecha_publicacion: '2026-12-19', direccion: 'San Diego 1345', oferta: 'Posta a $5.990', oferta_verificada: true, url_red_social: 'https://instagram.com/p/1' };
  const r = combinar(guardado, nuevo);
  assert.equal(r.id, 'local-1');
  assert.equal(r.fecha_apertura, '2026-12-18');
  assert.equal(r.direccion, 'San Diego 1345');
  assert.equal(r.oferta, 'Posta a $5.990');
  // Y al revés: una estimación no pisa una fecha exacta.
  assert.equal(combinar({ ...nuevo, id: 'x' }, guardado).fecha_apertura, '2026-12-18');
});
