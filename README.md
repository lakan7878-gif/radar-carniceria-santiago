# Radar Carnicero Santiago

Muestra las carnicerías de la Región Metropolitana que abrieron en los últimos 30 días o abrirán en los próximos 30, con sus ofertas de inauguración. También destaca las súper ofertas de carne del día y compara el precio por kilo de cada corte en 18 tiendas. Se actualiza sola todos los días cerca de las 09:00 y funciona gratis con GitHub Pages, GitHub Actions y el plan gratuito de Tavily.

> `data/aperturas.json` trae 8 locales **inventados** para probar la página. Se borran solos en la primera búsqueda automática.

## Puesta en marcha

### 1. Sube el proyecto a GitHub

En GitHub Desktop: **Publish repository** y desmarca *Keep this code private*. Con una cuenta gratuita, GitHub Pages solo funciona en repositorios públicos. La rama debe llamarse `main`.

### 2. Consigue la clave gratis de Tavily

1. Entra a [app.tavily.com](https://app.tavily.com) y crea una cuenta. No pide tarjeta.
2. Copia la clave que aparece en el panel. Empieza con `tvly-`.

El plan gratuito trae 1.000 créditos al mes. El buscador usa 25 al día, 775 en un mes de 31 días.

### 3. Guarda la clave en GitHub

1. En el repositorio: **Settings → Secrets and variables → Actions → New repository secret**.
2. Name: `TAVILY_API_KEY`. Secret: tu clave.

No la escribas en ningún archivo del proyecto: el repositorio es público.

### 4. Activa GitHub Pages

1. **Settings → Pages**.
2. En **Source**, elige **GitHub Actions** (no *Deploy from a branch*).

### 5. Haz la primera búsqueda

**Actions → Actualizar aperturas → Run workflow**. Cuando termine, la página queda en `https://<tu-usuario>.github.io/<repositorio>/`. Desde el celular puedes agregarla a la pantalla de inicio.

Cada búsqueda exitosa deja un commit, aunque no encuentre nada nuevo, porque guarda la fecha de actualización que muestra la página. Eso también evita que GitHub apague la tarea diaria, cosa que hace tras 60 días sin actividad.

## Probar en tu computador

La página necesita un servidor local; con doble clic no carga los datos.

```powershell
python -m http.server 8000
```

Luego abre <http://localhost:8000>. Para ejecutar el buscador (Node 20 o superior, sin instalar nada más):

```powershell
$env:TAVILY_API_KEY = "tvly-..."
npm run buscar
```

`npm test` prueba el filtro, los buscadores, los precios y las reglas de fechas sin gastar créditos.

## Cómo decide qué mostrar

`scripts/filtro.js` revisa cada resultado con reglas fijas, sin IA. Para aceptarlo exige que hable de una carnicería, que anuncie una apertura, que esté en la Región Metropolitana y que la fecha se pueda comprobar dentro de los ±30 días. Como hay calles y ciudades llamadas Maipú, Independencia o San Pedro en otros países, el nombre de la comuna no basta: pide además una señal de Chile. Además suma y resta puntos por palabras clave, y descarta restaurantes, parrilladas, delivery, supermercados, avisos de empleo y otras regiones.

| En la tarjeta | Significa |
| --- | --- |
| Abre en 12 días | La publicación dice el día |
| Abierta hace ~5 días | No dice el día; se usa la fecha de publicación |
| Abre pronto | Anuncia la apertura sin dar fecha |
| Oferta verificada | Trae un precio o descuento concreto y un link a la red social. Lo decide el filtro, no una persona |

El filtro puede equivocarse: abre la publicación antes de cruzar la ciudad.

## Precios de la carne

`scripts/buscar_precios.js` lee una vez al día los precios que las tiendas publican en su web, los lleva a precio por kilo y guarda en `data/precios.json` el más barato de cada corte en cada tienda. No usa Tavily, así que no gasta créditos.

- **Qué tiendas:** las 18 de `scripts/tiendas.js`. Tottus, Carnes Kar y Corrales del Sur bloquean la lectura automática y quedan fuera. De Doña Carne y Carnibox se leen los productos de la portada; de Escudero, solo los destacados. Los precios de Líder son los del local que su web asigna por defecto (Vitacura).
- **Qué precio:** el normal, con IVA y sin despacho. No cuenta los que exigen una tarjeta o llevar dos unidades. Los de socio del Club Unimarc sí se cuentan y llevan el aviso "Precio del Club Unimarc". En el local puede ser otro.
- **Qué se descarta:** adobados, ahumados, packs y molidas; productos agotados; precios sin peso claro, y los que cuestan menos de la mitad que en las demás tiendas.
- **Mayoristas:** las piezas o cajas de 5 kg o más solo compiten si activas "Incluir piezas enteras y cajas mayoristas".
- **Si una tienda no responde:** se muestra su último precio, con la fecha, por hasta 7 días.

**Súper ofertas:** un corte aparece solo si su tienda lo rebajó al menos 10%, es el precio más bajo de todos y cuesta al menos 20% menos que el precio típico (la mediana) de las otras tiendas. Así no se cuela un "antes" inflado. Se comparan mínimo 5 tiendas, con precios de hasta 2 días y sin contar mayoristas. Los porcentajes están en `js/comparar.js` (`MENOS_QUE_LAS_DEMAS` y `REBAJA_MINIMA`).

Si una tienda cambia su página, su lector puede dejar de funcionar. En Actions aparece como "Tiendas sin leer".

### Lectura diaria desde el computador

Varias tiendas (Líder, Santacarne, Andrés, La Carne y otras) no le responden a GitHub, pero sí a una conexión normal. Por eso una tarea de Windows, "Radar Carnicero - precios", corre `scripts/subir_precios.js` todos los días a las 09:30: lee las 18 tiendas y sube `data/precios.json`. Si el computador está apagado, corre al volver a encenderlo. El resultado de cada día queda en `registro-precios.txt`, que no se sube.

Para hacerlo a mano:

```powershell
npm run precios:subir
```

Para pausar la tarea, y para reanudarla:

```powershell
Disable-ScheduledTask -TaskName "Radar Carnicero - precios"
```

```powershell
Enable-ScheduledTask -TaskName "Radar Carnicero - precios"
```

Si mueves esta carpeta, la tarea deja de encontrar el programa y hay que crearla de nuevo.

## Ajustes frecuentes

- **Agregar un corte:** lista `CORTES` en `js/cortes.js`. Los que llevan `habitual: true` vienen elegidos la primera vez.
- **Agregar una tienda:** lista `TIENDAS` en `scripts/tiendas.js`. Si usa WooCommerce basta con su dirección.
- **Agregar una cadena:** lista `CADENAS` en `scripts/filtro.js`.
- **Aceptar más o menos resultados:** `PUNTAJE_MINIMO` en `scripts/filtro.js`. El registro de cada ejecución en Actions muestra los puntajes y, en "Casi aceptados", las carnicerías que quedaron fuera y por qué.
- **Cambiar la cantidad de búsquedas:** `BUSQUEDAS_POR_DIA` en `scripts/buscar_aperturas.js`. Cada una cuesta un crédito.
- **Agregar o corregir un local a mano:** edita `data/aperturas.json` y dale un `id` único. El buscador conserva lo que ya está y solo quita lo que cumple 30 días. Si borras un local equivocado, puede volver mientras la publicación siga apareciendo en las búsquedas.

## Archivos

```
index.html, styles.css, app.js   Página
js/                              Módulos de la página (fechas, filtros, dial, tarjetas, precios)
data/aperturas.json              Aperturas que muestra la página
data/precios.json                Precios por kilo que muestra la página
scripts/buscar_aperturas.js      Consulta Tavily y actualiza los datos
scripts/filtro.js                Reglas, puntaje y duplicados
scripts/buscar_precios.js        Lee las tiendas y actualiza los precios
scripts/subir_precios.js         Lee desde el computador y sube los precios
scripts/tiendas.js               Tiendas y cómo se lee cada una
scripts/precio_kilo.js           Reconoce el corte y calcula el precio por kilo
tests/                           Pruebas
.github/workflows/actualizar.yml Actualización diaria y publicación
```
