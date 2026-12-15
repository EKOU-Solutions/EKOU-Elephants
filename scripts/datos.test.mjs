import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  carpetaParaSubir,
  descargarContratos,
  configWorkerPr,
  copiarDatos,
  descargar,
  lanzarCorte,
  punteroLatest,
  subirPreview,
  ultimoCorte,
  validarCorte,
} from './datos.mjs';

const temporales = [];
const carpetaTemporal = () => {
  const c = mkdtempSync(join(tmpdir(), 'datos-test-'));
  temporales.push(c);
  return c;
};
afterEach(() => {
  for (const c of temporales.splice(0)) rmSync(c, { recursive: true, force: true });
});

describe('cortes', () => {
  it('valida el formato AAAA-MM', () => {
    expect(validarCorte('2026-10')).toBe('2026-10');
    expect(() => validarCorte('2026-13')).toThrow('AAAA-MM');
    expect(() => validarCorte('2026-1; rm')).toThrow('AAAA-MM');
  });

  it('elige el corte más reciente e ignora otras etiquetas', () => {
    expect(ultimoCorte(['v1.0.0', 'corte-2026-09', 'corte-2026-11', 'corte-2026-10'])).toBe(
      '2026-11',
    );
    expect(() => ultimoCorte(['v1.0.0'])).toThrow('corte-AAAA-MM');
  });

  it('arma latest.json como el corte mensual, sin archivos de diagnóstico', () => {
    expect(
      punteroLatest(
        '2026-10',
        ['mapa_municipios.json', 'calidad_corte.json', 'reporte-extraccion.json', 'resumen.md'],
        'x',
      ),
    ).toEqual({
      corte: '2026-10',
      publicado: 'x',
      archivos: {
        calidad_corte: 'datos/2026-10/calidad_corte.json',
        mapa_municipios: 'datos/2026-10/mapa_municipios.json',
      },
    });
  });
});

describe('lanzarCorte', () => {
  it('lanza el workflow con o sin mes', () => {
    const run = vi.fn();
    lanzarCorte(undefined, run);
    lanzarCorte('2026-10', run);
    expect(run.mock.calls[0][1]).toEqual(['workflow', 'run', 'corte-mensual.yml']);
    expect(run.mock.calls[1][1]).toEqual([
      'workflow',
      'run',
      'corte-mensual.yml',
      '-f',
      'corte=2026-10',
    ]);
    expect(() => lanzarCorte('octubre', run)).toThrow('AAAA-MM');
  });
});

describe('descargar', () => {
  it('no pisa una carpeta existente sin --forzar', () => {
    const run = vi.fn();
    expect(() => descargar({ carpeta: carpetaTemporal(), forzar: false }, run)).toThrow('--forzar');
    expect(run).not.toHaveBeenCalled();
  });

  it('baja el último corte y escribe latest.json', () => {
    const carpeta = join(carpetaTemporal(), 'datos-locales');
    const run = vi.fn((_gh, args) => {
      if (args[1] === 'list') return 'corte-2026-09\ncorte-2026-10\n';
      const destino = args[args.indexOf('--dir') + 1];
      writeFileSync(join(destino, 'mapa_municipios.json'), '{}');
      writeFileSync(join(destino, 'reporte-extraccion.json'), '{}');
    });
    descargar({ carpeta, forzar: false }, run);
    expect(run.mock.calls[1][1].slice(0, 3)).toEqual(['release', 'download', 'corte-2026-10']);
    expect(existsSync(join(carpeta, 'datos/2026-10/reporte-extraccion.json'))).toBe(false);
    const latest = JSON.parse(readFileSync(join(carpeta, 'datos/latest.json'), 'utf8'));
    expect(latest.archivos).toEqual({ mapa_municipios: 'datos/2026-10/mapa_municipios.json' });
  });

  it('rechaza un corte que no tiene Release', () => {
    const run = vi.fn(() => 'corte-2026-10\n');
    expect(() =>
      descargar({ corte: '2026-08', carpeta: join(carpetaTemporal(), 'x'), forzar: false }, run),
    ).toThrow('corte-2026-08');
  });
});

describe('subirPreview', () => {
  it('exige número de PR y latest.json', () => {
    const run = vi.fn();
    expect(() => subirPreview({ pr: 'abc', carpeta: carpetaTemporal() }, run)).toThrow(
      'número del PR',
    );
    expect(() => subirPreview({ pr: '12', carpeta: carpetaTemporal() }, run)).toThrow(
      'latest.json',
    );
    expect(run).not.toHaveBeenCalled();
  });

  it('despliega el Worker del PR sin URL pública y borra la configuración temporal', () => {
    const carpeta = carpetaTemporal();
    mkdirSync(join(carpeta, 'datos'));
    writeFileSync(join(carpeta, 'datos/latest.json'), '{}');
    let config;
    const run = vi.fn((_node, args) => {
      config = args[args.indexOf('--config') + 1];
      expect(JSON.parse(readFileSync(config, 'utf8'))).toEqual(configWorkerPr('12', carpeta));
    });
    subirPreview({ pr: '12', carpeta }, run);
    expect(run.mock.calls[0][1]).toContain('deploy');
    expect(existsSync(config)).toBe(false);
    expect(configWorkerPr('12', carpeta)).toMatchObject({
      name: 'ekou-elephants-datos-pr-12',
      workers_dev: false,
      preview_urls: false,
    });
  });
});

describe('descargarContratos', () => {
  it('un Release sin paquetes de contratos avisa y no baja nada', () => {
    const run = vi.fn();
    expect(descargarContratos('2026-11', carpetaTemporal(), run, () => ['corte.json'])).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it('baja los paquetes y los desempaqueta en contratos/', () => {
    const destino = carpetaTemporal();
    const run = vi.fn((comando, args, opciones) => {
      if (comando === 'gh') {
        const dir = args[args.indexOf('--dir') + 1];
        writeFileSync(join(dir, 'contratos-0.tar'), 'tar');
      } else {
        // contratos-0.tar trae también el índice del corte (pipeline: `pack`).
        writeFileSync(join(opciones.cwd, '0bc2.ndjson.gz'), 'gz');
        writeFileSync(join(opciones.cwd, 'indice.json'), '{}');
      }
    });
    const listar = () => ['corte.json', 'contratos-0.tar'];
    expect(descargarContratos('2026-12', destino, run, listar)).toBe(true);
    expect(run.mock.calls.map(([c, a]) => [c, ...a].join(' '))).toEqual([
      `gh release download corte-2026-12 --dir ${join(destino, 'contratos')} --pattern contratos-*.tar --clobber`,
      'tar -xf contratos-0.tar',
    ]);
    expect(existsSync(join(destino, 'contratos/0bc2.ndjson.gz'))).toBe(true);
    expect(existsSync(join(destino, 'contratos/indice.json'))).toBe(true);
    expect(existsSync(join(destino, 'contratos/contratos-0.tar'))).toBe(false);
  });
});

describe('descargarContratos con las listas por municipio', () => {
  it('baja listas-contratos.tar y lo desempaqueta en listas-contratos/', () => {
    const destino = carpetaTemporal();
    const run = vi.fn((comando, args, opciones) => {
      if (comando === 'gh') {
        const dir = args[args.indexOf('--dir') + 1];
        const paquete = args[args.indexOf('--pattern') + 1].replace('*', '0');
        writeFileSync(join(dir, paquete), 'tar');
      } else if (args[1] === 'listas-contratos.tar') {
        mkdirSync(join(opciones.cwd, '52001'), { recursive: true });
        writeFileSync(join(opciones.cwd, '52001', '2026-0.ndjson.gz'), 'gz');
      }
    });
    const listar = () => ['contratos-0.tar', 'listas-contratos.tar'];
    expect(descargarContratos('2026-12', destino, run, listar)).toBe(true);
    expect(run.mock.calls.map(([c, a]) => [c, ...a].join(' '))).toContain(
      `gh release download corte-2026-12 --dir ${join(destino, 'listas-contratos')} --pattern listas-contratos.tar --clobber`,
    );
    expect(existsSync(join(destino, 'listas-contratos/52001/2026-0.ndjson.gz'))).toBe(true);
    expect(existsSync(join(destino, 'listas-contratos/listas-contratos.tar'))).toBe(false);
  });
});

describe('carpetaParaSubir', () => {
  it('sin grupos de contratos sube la carpeta tal cual', () => {
    const carpeta = carpetaTemporal();
    mkdirSync(join(carpeta, 'datos/2026-11'), { recursive: true });
    expect(carpetaParaSubir(carpeta, carpetaTemporal())).toBe(carpeta);
  });

  it('sube los grupos de contratos en gzip, como los pide la API', () => {
    const carpeta = carpetaTemporal();
    mkdirSync(join(carpeta, 'datos/2026-11/contratos'), { recursive: true });
    writeFileSync(join(carpeta, 'datos/latest.json'), '{}');
    writeFileSync(join(carpeta, 'datos/2026-11/contratos/0bc2.ndjson'), '{"id":"x"}\n');
    const copia = carpetaParaSubir(carpeta, carpetaTemporal());
    expect(copia).not.toBe(carpeta);
    expect(existsSync(join(copia, 'datos/latest.json'))).toBe(true);
    expect(existsSync(join(copia, 'datos/2026-11/contratos/0bc2.ndjson'))).toBe(false);
    const gz = readFileSync(join(copia, 'datos/2026-11/contratos/0bc2.ndjson.gz'));
    expect(gunzipSync(gz).toString()).toBe('{"id":"x"}\n');
    // datos-locales/ no cambia.
    expect(existsSync(join(carpeta, 'datos/2026-11/contratos/0bc2.ndjson'))).toBe(true);
  });

  it('también sube en gzip las listas por municipio, con su carpeta', () => {
    const carpeta = carpetaTemporal();
    mkdirSync(join(carpeta, 'datos/2026-11/listas-contratos/52001'), { recursive: true });
    writeFileSync(
      join(carpeta, 'datos/2026-11/listas-contratos/52001/2026-0.ndjson'),
      '{"total":0}\n',
    );
    const copia = carpetaParaSubir(carpeta, carpetaTemporal());
    const gz = readFileSync(join(copia, 'datos/2026-11/listas-contratos/52001/2026-0.ndjson.gz'));
    expect(gunzipSync(gz).toString()).toBe('{"total":0}\n');
  });
});

describe('copiarDatos', () => {
  const corte = '2026-11';
  const archivos = {
    'datos/latest.json': JSON.stringify({ corte }),
    [`datos/${corte}/corte.json`]: '{"corte":"2026-11"}',
    [`datos/${corte}/departamentos.json`]: JSON.stringify({ departamentos: [{ codigo: '05' }] }),
    [`datos/${corte}/municipios.json`]: JSON.stringify({
      municipios: [{ codigo: '05001' }, { codigo: '05002' }],
    }),
    [`datos/${corte}/resumen/05001.json`]: '{"codigo":"05001"}',
    [`datos/${corte}/resumen-departamento/05.json`]: '{"codigo":"05"}',
  };
  const worker = (extra = {}) => {
    const todos = { ...archivos, ...extra };
    return vi.fn(async (ruta) =>
      ruta in todos ? new Response(todos[ruta]) : new Response('no', { status: 404 }),
    );
  };

  it('copia el puntero, el corte y los resúmenes que existen, con la forma de una publicación', async () => {
    const carpeta = carpetaTemporal();
    const r = await copiarDatos(worker(), carpeta);
    expect(r).toEqual({ corte, archivos: 4, resumenes: 2 });
    for (const [ruta, texto] of Object.entries(archivos))
      expect(readFileSync(join(carpeta, ruta), 'utf8')).toBe(texto);
    // 05002 no tiene resumen: se omite.
    expect(existsSync(join(carpeta, `datos/${corte}/resumen/05002.json`))).toBe(false);
  });

  it('también copia los archivos que lista el puntero del Release', async () => {
    const carpeta = carpetaTemporal();
    const extra = {
      'datos/latest.json': JSON.stringify({
        corte,
        archivos: { extra: `datos/${corte}/extra.json` },
      }),
      [`datos/${corte}/extra.json`]: '{}',
    };
    const r = await copiarDatos(worker(extra), carpeta);
    expect(r.archivos).toBe(5);
    expect(existsSync(join(carpeta, `datos/${corte}/extra.json`))).toBe(true);
  });

  it('falla si falta un archivo del corte o el Worker responde con error', async () => {
    const sinMunicipios = { [`datos/${corte}/municipios.json`]: undefined };
    const leer = vi.fn(async (ruta) =>
      ruta.endsWith('municipios.json')
        ? new Response('', { status: 404 })
        : worker(sinMunicipios)(ruta),
    );
    await expect(copiarDatos(leer, carpetaTemporal())).rejects.toThrow('404');
    const caido = vi.fn(async () => new Response('', { status: 503 }));
    await expect(copiarDatos(caido, carpetaTemporal())).rejects.toThrow('503');
  });

  it('no escribe fuera de la carpeta aunque el puntero lo pida', async () => {
    const malo = {
      'datos/latest.json': JSON.stringify({ corte, archivos: { x: 'datos/../../fuera.json' } }),
    };
    await expect(copiarDatos(worker(malo), carpetaTemporal())).rejects.toThrow('no válida');
  });
});
