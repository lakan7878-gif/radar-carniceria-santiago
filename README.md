# Radar Carnicero Santiago

Muestra las carnicerías de la Región Metropolitana que abrieron en los últimos 30 días o abrirán en los próximos 30, con sus ofertas de inauguración. Se actualiza sola todos los días a las 09:00 y funciona gratis con GitHub Pages, GitHub Actions y el plan gratuito de Tavily.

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

`npm test` prueba el filtro, el buscador y las reglas de fechas sin gastar créditos.

## Cómo decide qué mostrar

`scripts/filtro.js` revisa cada resultado con reglas fijas, sin IA. Para aceptarlo exige que hable de una carnicería, que anuncie una apertura, que esté en la Región Metropolitana y que la fecha se pueda comprobar dentro de los ±30 días. Como hay calles y ciudades llamadas Maipú, Independencia o San Pedro en otros países, el nombre de la comuna no basta: pide además una señal de Chile. Además suma y resta puntos por palabras clave, y descarta restaurantes, parrilladas, delivery, supermercados, avisos de empleo y otras regiones.

| En la tarjeta | Significa |
| --- | --- |
| Abre en 12 días | La publicación dice el día |
| Abierta hace ~5 días | No dice el día; se usa la fecha de publicación |
| Abre pronto | Anuncia la apertura sin dar fecha |
| Oferta verificada | Trae un precio o descuento concreto y un link a la red social. Lo decide el filtro, no una persona |

El filtro puede equivocarse: abre la publicación antes de cruzar la ciudad.

## Ajustes frecuentes

- **Agregar una cadena:** lista `CADENAS` en `scripts/filtro.js`.
- **Aceptar más o menos resultados:** `PUNTAJE_MINIMO` en `scripts/filtro.js`. El registro de cada ejecución en Actions muestra los puntajes y, en "Casi aceptados", las carnicerías que quedaron fuera y por qué.
- **Cambiar la cantidad de búsquedas:** `BUSQUEDAS_POR_DIA` en `scripts/buscar_aperturas.js`. Cada una cuesta un crédito.
- **Agregar o corregir un local a mano:** edita `data/aperturas.json` y dale un `id` único. El buscador conserva lo que ya está y solo quita lo que cumple 30 días. Si borras un local equivocado, puede volver mientras la publicación siga apareciendo en las búsquedas.

## Archivos

```
index.html, styles.css, app.js   Página
js/                              Módulos de la página (fechas, filtros, dial, tarjetas)
data/aperturas.json              Datos que muestra la página
scripts/buscar_aperturas.js      Consulta Tavily y actualiza los datos
scripts/filtro.js                Reglas, puntaje y duplicados
tests/                           Pruebas
.github/workflows/actualizar.yml Búsqueda diaria y publicación
```
