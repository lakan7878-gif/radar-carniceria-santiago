import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { subirPrecios } from '../scripts/subir_precios.js';

const git = (carpeta, ...argumentos) =>
  execFileSync('git', ['-C', carpeta, '-c', 'user.name=p', '-c', 'user.email=p@example.com', ...argumentos], { encoding: 'utf8', stdio: 'pipe' }).trim();

test('sube solo los precios, aunque alguien publique otro cambio al mismo tiempo', async (t) => {
  const base = mkdtempSync(join(tmpdir(), 'radar-prueba-'));
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 5 }));
  const remoto = join(base, 'remoto.git');
  const otro = join(base, 'otro');
  execFileSync('git', ['init', '--quiet', '--bare', '--initial-branch=main', remoto]);
  execFileSync('git', ['clone', '--quiet', remoto, otro], { stdio: 'pipe' });
  mkdirSync(join(otro, 'data'));
  writeFileSync(join(otro, 'data', 'precios.json'), '{"v":1}\n');
  const publicar = (archivo, texto) => {
    writeFileSync(join(otro, archivo), texto);
    git(otro, 'add', '.');
    git(otro, 'commit', '--quiet', '-m', archivo);
    git(otro, 'push', '--quiet', 'origin', 'HEAD:main');
  };
  publicar('pagina.txt', 'uno');
  const origen = pathToFileURL(remoto).href;

  const resumen = await subirPrecios({
    origen,
    leer: async (archivo) => {
      assert.equal(readFileSync(archivo, 'utf8').trim(), '{"v":1}');
      writeFileSync(archivo, '{"v":2}\n');
      publicar('pagina.txt', 'dos');
      return 'listo';
    },
  });
  assert.equal(resumen, 'listo');
  assert.equal(git(remoto, 'show', 'main:data/precios.json'), '{"v":2}');
  assert.equal(git(remoto, 'show', 'main:pagina.txt'), 'dos');
  assert.match(git(remoto, 'log', '-1', '--format=%ae', 'main'), /@users\.noreply\.github\.com$/);

  const antes = git(remoto, 'rev-parse', 'main');
  await assert.rejects(subirPrecios({ origen, leer: async () => { throw new Error('sin red'); } }), /sin red/);
  assert.equal(git(remoto, 'rev-parse', 'main'), antes);
});
