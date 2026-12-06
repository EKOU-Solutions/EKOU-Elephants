// Comandos locales para los datos del corte mensual (docs/ci-cd.md).
// Uso:
//   npm run datos:corte -- [AAAA-MM]          Lanza el workflow corte-mensual en GitHub Actions.
//   npm run datos:descargar -- [AAAA-MM]      Baja un corte publicado a datos-locales/ para editarlo.
//   npm run datos:preview -- <pr>             Sube datos-locales/ al Worker de datos de ese PR.
// Opciones: --carpeta <ruta> (por defecto datos-locales) y --forzar (reemplaza la carpeta al descargar).
// Requiere `gh` autenticado y, para `preview`, `wrangler login` en la cuenta de EKOU (o un perfil
// `wrangler auth` activado en la carpeta del repo). Si ese login ve varias cuentas, define
// CLOUDFLARE_ACCOUNT_ID con la de EKOU: Wrangler falla en vez de elegir una.
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { WORKER_DATOS } from './preview/control.mjs';

const RAIZ_REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORKFLOW_CORTE = 'corte-mensual.yml';
const CORTE = /^\d{4}-(0[1-9]|1[0-2])$/;
// Archivos del Release que no consume la app (diagnóstico de la extracción).
const NO_PUBLICABLES = new Set(['reporte-extraccion.json']);

export function validarCorte(corte) {
  if (!CORTE.test(corte)) throw new Error(`El corte debe tener el formato AAAA-MM: '${corte}'`);
  return corte;
}

/** El corte más reciente entre las etiquetas `corte-AAAA-MM` de los Releases. */
export function ultimoCorte(etiquetas) {
  const cortes = etiquetas
    .map((e) => /^corte-(\d{4}-\d{2})$/.exec(e)?.[1])
    .filter((c) => c && CORTE.test(c))
    .sort();
  if (!cortes.length) throw new Error('No hay ningún Release corte-AAAA-MM publicado.');
  return cortes.at(-1);
}

// Los resúmenes por territorio (~1.150 JSON) van en un solo archivo: un Release admite 1.000 assets.
export const PAQUETE_RESUMEN = 'resumen.tar.gz';

/**
 * Baja de un Release los JSON y el paquete de resúmenes, y deja éste extraído en
 * `<destino>/resumen/` y `<destino>/resumen-departamento/`. Un corte anterior a los resúmenes no
 * trae el paquete: no es un error, esa ficha mostrará «sin información».
 */
export function descargarCorte(corte, destino, run = ejecutar) {
  mkdirSync(destino, { recursive: true });
  run('gh', [
    'release',
    'download',
    `corte-${corte}`,
    '--dir',
    destino,
    '--pattern',
    '*.json',
    '--pattern',
    PAQUETE_RESUMEN,
  ]);
  if (existsSync(join(destino, PAQUETE_RESUMEN))) {
    // Ruta relativa y con `cwd`: el tar de Git Bash en Windows toma `C:\...` por un host remoto.
    run('tar', ['-xzf', PAQUETE_RESUMEN], { cwd: destino });
    rmSync(join(destino, PAQUETE_RESUMEN), { force: true });
  }
  for (const archivo of NO_PUBLICABLES) rmSync(join(destino, archivo), { force: true });
}

// El detalle de los contratos (TASK-12) viaja en el Release como contratos-<n>.tar, y las listas por
// municipio y por departamento (TASK-11) en un solo listas-contratos.tar, con una carpeta por
// municipio y otra por departamento dentro de departamento/.
const PAQUETE_CONTRATOS = /^contratos-\d+\.tar$/;
const LISTAS = 'listas-contratos';
const PAQUETE_LISTAS = `${LISTAS}.tar`;

/** Los nombres de los archivos del Release de un corte. */
function archivosDelRelease(corte) {
  const salida = execFileSync(
    'gh',
    ['release', 'view', `corte-${corte}`, '--json', 'assets', '--jq', '.assets[].name'],
    { encoding: 'utf8' },
  );
  return salida.split('\n').filter(Boolean);
}

/**
 * Baja el detalle de los contratos de un corte y lo deja en `<destino>/contratos/<grupo>.ndjson.gz`,
 * como lo lee la API, con `contratos/indice.json` (viaja en `contratos-0.tar`; la API lo lee para
 * decir por qué falta un contrato), y sus listas (TASK-11) en
 * `<destino>/listas-contratos/<municipio>/<año>-<parte>.ndjson.gz` y
 * `<destino>/listas-contratos/departamento/<departamento>/<año>-<parte>.ndjson.gz`. Se extrae todo lo que traen
 * los paquetes, sin filtrar. Lo usan el corte mensual (job `datos`) y `npm run corte:armar`
 * (ADR 0003), para que las dos formas de publicar lleven los contratos. Un Release anterior a TASK-12 no trae
 * los paquetes: avisa y devuelve false; sus contratos responden 404.
 */
export function descargarContratos(corte, destino, run = ejecutar, listar = archivosDelRelease) {
  const archivos = listar(corte);
  if (!archivos.some((nombre) => PAQUETE_CONTRATOS.test(nombre))) {
    console.warn(`El Release corte-${corte} no trae el detalle de los contratos.`);
    return false;
  }
  const carpeta = join(destino, 'contratos');
  mkdirSync(carpeta, { recursive: true });
  run('gh', [
    'release',
    'download',
    `corte-${corte}`,
    '--dir',
    carpeta,
    '--pattern',
    'contratos-*.tar',
    '--clobber',
  ]);
  for (const paquete of readdirSync(carpeta).filter((nombre) => PAQUETE_CONTRATOS.test(nombre))) {
    // Ruta relativa y con `cwd`, como el paquete de resúmenes.
    run('tar', ['-xf', paquete], { cwd: carpeta });
    rmSync(join(carpeta, paquete), { force: true });
  }
  if (archivos.includes(PAQUETE_LISTAS)) {
    const listas = join(destino, LISTAS);
    mkdirSync(listas, { recursive: true });
    run('gh', [
      'release',
      'download',
      `corte-${corte}`,
      '--dir',
      listas,
      '--pattern',
      PAQUETE_LISTAS,
      '--clobber',
    ]);
    run('tar', ['-xf', PAQUETE_LISTAS], { cwd: listas });
    rmSync(join(listas, PAQUETE_LISTAS), { force: true });
  } else console.warn(`El Release corte-${corte} no trae las listas de contratos.`);
  return true;
}

/** Mismo formato que publica el corte mensual (TASK-15). */
export function punteroLatest(corte, archivos, publicado = new Date().toISOString()) {
  return {
    corte,
    publicado,
    archivos: Object.fromEntries(
      archivos
        .filter((a) => a.endsWith('.json') && !NO_PUBLICABLES.has(a))
        .sort()
        .map((a) => [a.replace(/\.json$/, ''), `datos/${corte}/${a}`]),
    ),
  };
}

/** Configuración del Worker de datos de un PR: solo archivos estáticos y sin URL pública. */
export function configWorkerPr(pr, directorio) {
  return {
    name: `${WORKER_DATOS}-pr-${pr}`,
    compatibility_date: '2026-11-01',
    workers_dev: false,
    preview_urls: false,
    assets: { directory: directorio },
  };
}

function leerArgs(argv) {
  const args = { posicionales: [], carpeta: 'datos-locales', forzar: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--carpeta') args.carpeta = argv[++i];
    else if (argv[i] === '--forzar') args.forzar = true;
    else args.posicionales.push(argv[i]);
  }
  return args;
}

function ejecutar(comando, args, opciones = {}) {
  return execFileSync(comando, args, { stdio: 'inherit', ...opciones });
}

export function lanzarCorte(corte, run = ejecutar) {
  const args = ['workflow', 'run', WORKFLOW_CORTE];
  if (corte) args.push('-f', `corte=${validarCorte(corte)}`);
  run('gh', args);
  console.log('Corte lanzado. Síguelo con: gh run list --workflow corte-mensual.yml');
}

export function descargar({ corte, carpeta, forzar }, run = ejecutar) {
  const raiz = resolve(carpeta);
  if (existsSync(raiz) && !forzar) {
    throw new Error(
      `${carpeta} ya existe y puede tener cambios tuyos. Usa --forzar para reemplazarla.`,
    );
  }
  const etiquetas = run(
    'gh',
    ['release', 'list', '--limit', '200', '--json', 'tagName', '--jq', '.[].tagName'],
    {
      stdio: 'pipe',
      encoding: 'utf8',
    },
  )
    .split('\n')
    .filter(Boolean);
  const elegido = corte ? validarCorte(corte) : ultimoCorte(etiquetas);
  if (!etiquetas.includes(`corte-${elegido}`))
    throw new Error(`No existe el Release corte-${elegido}.`);

  rmSync(raiz, { recursive: true, force: true });
  const destino = join(raiz, 'datos', elegido);
  descargarCorte(elegido, destino, run);
  const puntero = punteroLatest(elegido, readdirSync(destino));
  writeFileSync(join(raiz, 'datos', 'latest.json'), `${JSON.stringify(puntero, null, 2)}\n`);
  console.log(`Corte ${elegido} en ${carpeta}/datos/. Edita los JSON y súbelos con:`);
  console.log('  npm run datos:preview -- <número del PR>');
}

// Lo que lee la web al generarse (las `claves` de src/modules/mapa/adapters/worker-datos): el puntero,
// los archivos del corte y el resumen de cada municipio y departamento, si el corte lo trae.
const ARCHIVOS_CORTE = ['corte.json', 'departamentos.json', 'municipios.json'];
const RUTA_DATOS = /^datos\/[\w-]+(\/[\w-]+)*\.json$/;

/**
 * Copia a `carpeta` los datos que sirve un Worker de datos, con la forma de una publicación
 * (`datos/latest.json` y `datos/<corte>/...`). `leer(ruta)` pide `ruta` al Worker y devuelve su
 * `Response`. Un Worker de assets no se puede listar: las rutas salen del puntero y de los códigos de
 * los listados. Un resumen que no existe (404) se omite; cualquier otro error detiene la copia.
 */
export async function copiarDatos(leer, carpeta, { concurrencia = 16 } = {}) {
  const raiz = resolve(carpeta);
  const traer = async (ruta, opcional = false) => {
    if (!RUTA_DATOS.test(ruta)) throw new Error(`Ruta de datos no válida: ${ruta}`);
    const respuesta = await leer(ruta);
    if (opcional && respuesta.status === 404) return null;
    if (!respuesta.ok)
      throw new Error(`El Worker de datos respondió ${respuesta.status} para ${ruta}.`);
    const texto = await respuesta.text();
    const destino = join(raiz, ruta);
    mkdirSync(dirname(destino), { recursive: true });
    writeFileSync(destino, texto);
    return texto;
  };
  rmSync(raiz, { recursive: true, force: true });
  const puntero = JSON.parse(await traer('datos/latest.json'));
  const corte = validarCorte(puntero.corte);
  const rutas = new Set([
    ...ARCHIVOS_CORTE.map((a) => `datos/${corte}/${a}`),
    ...Object.values(puntero.archivos ?? {}),
  ]);
  const textos = new Map();
  for (const ruta of rutas) textos.set(ruta, await traer(ruta));
  const codigos = (archivo, lista) =>
    (JSON.parse(textos.get(`datos/${corte}/${archivo}`))[lista] ?? []).map((x) => x.codigo);
  const resumenes = [
    ...codigos('municipios.json', 'municipios').map((c) => `datos/${corte}/resumen/${c}.json`),
    ...codigos('departamentos.json', 'departamentos').map(
      (c) => `datos/${corte}/resumen-departamento/${c}.json`,
    ),
  ];
  let copiados = 0;
  const pendientes = [...resumenes];
  await Promise.all(
    Array.from({ length: concurrencia }, async () => {
      for (let ruta = pendientes.shift(); ruta; ruta = pendientes.shift())
        if ((await traer(ruta, true)) !== null) copiados++;
    }),
  );
  return { corte, archivos: rutas.size + 1, resumenes: copiados };
}

/** Los grupos de contratos sin comprimir de `raiz` (`datos/<corte>/contratos/<grupo>.ndjson`). */
function gruposSinComprimir(raiz) {
  const datos = join(raiz, 'datos');
  return readdirSync(datos, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) =>
      // Los grupos del detalle (TASK-12) y las listas (TASK-11), con sus carpetas.
      ['contratos', LISTAS].flatMap((carpeta) => {
        const ruta = join(datos, d.name, carpeta);
        if (!existsSync(ruta)) return [];
        return readdirSync(ruta, { recursive: true })
          .map(String)
          .filter((a) => a.endsWith('.ndjson'))
          .map((a) => join('datos', d.name, carpeta, a));
      }),
    );
}

/**
 * En datos-locales/ los grupos de contratos van sin comprimir para leerlos y editarlos, y el Worker
 * de `npm run dev` los comprime al servirlos. El Worker de datos real sirve archivos tal cual y la
 * API pide `<grupo>.ndjson.gz` (TASK-12): se sube una copia con esos grupos en gzip.
 */
export function carpetaParaSubir(raiz, temporal) {
  const grupos = gruposSinComprimir(raiz);
  if (grupos.length === 0) return raiz;
  const copia = join(temporal, 'publicacion');
  cpSync(raiz, copia, { recursive: true });
  for (const grupo of grupos) {
    writeFileSync(join(copia, `${grupo}.gz`), gzipSync(readFileSync(join(raiz, grupo))));
    rmSync(join(copia, grupo));
  }
  return copia;
}

export function subirPreview({ pr, carpeta }, run = ejecutar) {
  if (!/^[1-9]\d*$/.test(pr ?? ''))
    throw new Error('Indica el número del PR: npm run datos:preview -- 123');
  const raiz = resolve(carpeta);
  if (!existsSync(join(raiz, 'datos', 'latest.json'))) {
    throw new Error(
      `Falta ${carpeta}/datos/latest.json. Descarga un corte con npm run datos:descargar.`,
    );
  }
  // Dentro del repo (`.wrangler/`, ignorada por git) y no en la carpeta temporal del sistema: Wrangler
  // elige el perfil de autenticación por la carpeta de la configuración (`wrangler auth activate`).
  // Desde /tmp usaba el perfil por defecto, que puede ser otra cuenta de Cloudflare.
  const carpetaWrangler = join(RAIZ_REPO, '.wrangler');
  mkdirSync(carpetaWrangler, { recursive: true });
  const temporal = mkdtempSync(join(carpetaWrangler, 'datos-preview-'));
  try {
    const config = join(temporal, 'wrangler.json');
    writeFileSync(config, JSON.stringify(configWorkerPr(pr, carpetaParaSubir(raiz, temporal))));
    run(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'deploy', '--config', config]);
  } finally {
    rmSync(temporal, { recursive: true, force: true });
  }
  console.log(`Datos subidos a ${WORKER_DATOS}-pr-${pr}.`);
  console.log(
    'Marca «Datos propios» en el comentario «Preview de este PR» (o desmárcala y vuelve a marcarla).',
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [comando, ...resto] = process.argv.slice(2);
  const { posicionales, carpeta, forzar } = leerArgs(resto);
  try {
    if (comando === 'corte') lanzarCorte(posicionales[0]);
    else if (comando === 'descargar') descargar({ corte: posicionales[0], carpeta, forzar });
    else if (comando === 'preview') subirPreview({ pr: posicionales[0], carpeta });
    else throw new Error('Uso: node scripts/datos.mjs corte|descargar|preview');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
