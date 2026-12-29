// Lee las tiendas desde este computador y sube data/precios.json a GitHub. Lo corre
// una tarea diaria de Windows, porque varias tiendas no le responden a GitHub.
// Trabaja en una copia temporal: no toca los archivos ni los cambios de esta carpeta.
//
//   node scripts/subir_precios.js

import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const LECTOR = fileURLToPath(new URL('./buscar_precios.js', import.meta.url));
const REGISTRO = join(RAIZ, 'registro-precios.txt');
const LARGO_REGISTRO = 20_000;
const LIMITE_MS = 5 * 60_000;
const INTENTOS = 3;

const AUTOR = [
  '-c', 'user.name=lakan7878-gif',
  '-c', 'user.email=345031153+lakan7878-gif@users.noreply.github.com',
];

const ejecutar = promisify(execFile);

/** Nunca espera a una persona: si falta la sesión de GitHub, falla y queda en el registro. */
async function git(...argumentos) {
  const { stdout } = await ejecutar('git', argumentos, {
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
    timeout: LIMITE_MS,
    windowsHide: true,
  });
  return stdout.trim();
}

async function leerTiendas(archivo) {
  const { stdout } = await ejecutar(process.execPath, [LECTOR, archivo], { timeout: LIMITE_MS, windowsHide: true });
  return stdout.trim();
}

/** `leer` recibe la ruta de precios.json y lo actualiza. Si falla, no se sube nada. */
export async function subirPrecios({ origen, leer = leerTiendas }) {
  const carpeta = await mkdtemp(join(tmpdir(), 'radar-precios-'));
  const copia = join(carpeta, 'copia');
  const archivo = join(copia, 'data', 'precios.json');
  try {
    await git('clone', '--quiet', '--depth', '1', '--branch', 'main', origen, copia);
    const resumen = await leer(archivo);
    const precios = await readFile(archivo);
    for (let intento = 1; ; intento += 1) {
      await git('-C', copia, 'add', 'data/precios.json');
      await git('-C', copia, ...AUTOR, 'commit', '--quiet', '-m', 'Datos: precios leídos desde el computador');
      try {
        await git('-C', copia, 'push', '--quiet', 'origin', 'HEAD:main');
        return resumen;
      } catch (error) {
        if (intento >= INTENTOS) throw error;
      }
      // Alguien subió un cambio mientras se leían las tiendas: se parte de ahí.
      await git('-C', copia, 'fetch', '--quiet', '--depth', '1', 'origin', 'main');
      await git('-C', copia, 'reset', '--quiet', '--hard', 'FETCH_HEAD');
      await writeFile(archivo, precios);
    }
  } finally {
    await rm(carpeta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

async function registrar(texto) {
  const anterior = await readFile(REGISTRO, 'utf8').catch(() => '');
  const momento = new Date().toLocaleString('es-CL', { timeZone: 'America/Santiago', hour12: false });
  await writeFile(REGISTRO, `${momento}\n${texto}\n\n${anterior}`.slice(0, LARGO_REGISTRO), 'utf8');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const resumen = await subirPrecios({ origen: await git('-C', RAIZ, 'remote', 'get-url', 'origin') });
    await registrar(`Precios subidos.\n${resumen}`);
    console.log(resumen);
  } catch (error) {
    const motivo = (error.stderr || error.message).trim();
    await registrar(`No se subió nada: ${motivo}`);
    console.error(`Error: ${motivo}`);
    process.exitCode = 1;
  }
}
