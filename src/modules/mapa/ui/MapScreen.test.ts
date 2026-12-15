import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MapPageState } from './MapPage/MapPage';
import {
  initialState,
  loadMap,
  loadYear,
  MapScreen,
  mapYearOf,
  placeAddress,
  watchYear,
} from './MapScreen';
import { parseRoute } from './mapModel';
import { sampleData, sampleMap, sampleYear } from './sample';

/** A fetch that answers from the real sample (cut 2026-11), or with `status` for the listed URLs. */
function fakeFetch(failing: Record<string, number> = {}) {
  const bodies: Record<string, unknown> = {
    '/api/mapa/corte': sampleData.cut,
    '/api/mapa/departamentos': sampleData.departments,
    '/api/mapa/municipios': sampleData.municipalities,
    [`/geometria/${sampleData.cut.geometria}.topojson`]: sampleData.topology,
  };
  const asked: string[] = [];
  const fetcher = async (url: string) => {
    asked.push(url);
    const status = failing[url] ?? (url in bodies ? 200 : 404);
    return new Response(status === 200 ? JSON.stringify(bodies[url]) : null, { status });
  };
  return { fetcher, asked };
}

describe('loadMap', () => {
  it('reads the cut, its three companions and the geometry that the cut names', async () => {
    const { fetcher, asked } = fakeFetch();
    const map = await loadMap(new AbortController().signal, fetcher);
    expect(asked[0]).toBe('/api/mapa/corte');
    expect(asked).toContain('/geometria/mgn-2025.topojson');
    expect(map.municipalities.get('05001')?.nombre).toBe('Medellín');
    expect(map.departments.size).toBe(33);
  });

  it('fails when the cut is not published (503), so the page shows «no disponibles»', async () => {
    const { fetcher, asked } = fakeFetch({ '/api/mapa/corte': 503 });
    await expect(loadMap(new AbortController().signal, fetcher)).rejects.toThrow('503');
    expect(asked).toEqual(['/api/mapa/corte']);
  });

  it('never mixes two cuts: asks again past the cache, then fails if they still differ', async () => {
    const stale = { ...sampleData.municipalities, corte: '2026-10' };
    const caches: (string | undefined)[] = [];
    const fetcher = async (url: string, init: { cache?: RequestCache }) => {
      caches.push(init.cache);
      const { fetcher: real } = fakeFetch();
      return url === '/api/mapa/municipios'
        ? new Response(JSON.stringify(stale), { status: 200 })
        : real(url);
    };
    await expect(loadMap(new AbortController().signal, fetcher)).rejects.toThrow(
      'Cortes distintos',
    );
    expect(caches).toContain('no-cache');
  });

  it('fails when any companion file fails, instead of drawing half a map', async () => {
    const { fetcher } = fakeFetch({ '/api/mapa/municipios': 500 });
    await expect(loadMap(new AbortController().signal, fetcher)).rejects.toThrow('500');
  });
});

describe('initialState (a generated page already in view)', () => {
  it('without a generated page (the SPA) reads nothing: the screen shows its loading state', async () => {
    const { fetcher, asked } = fakeFetch();
    await expect(initialState(false, fetcher)).resolves.toBeUndefined();
    expect(asked).toEqual([]);
  });

  it('with a generated page reads the data first, so the app starts on the place', async () => {
    const { fetcher } = fakeFetch();
    const state = await initialState(true, fetcher);
    expect(state?.status).toBe('ready');
    expect(state?.status === 'ready' && state.map.municipalities.get('05001')?.nombre).toBe(
      'Medellín',
    );
  });

  it('if the data fail, it starts on the usual error, never on a page that does nothing', async () => {
    const { fetcher } = fakeFetch({ '/api/mapa/corte': 503 });
    await expect(initialState(true, fetcher)).resolves.toEqual({ status: 'unavailable' });
  });

  it('if the API hangs, it gives up in time: the app mounts and loads the data itself', async () => {
    // A request that only ends when it is cancelled.
    const hanging = (_url: string, { signal }: { signal: AbortSignal }) =>
      new Promise<Response>((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason)),
      );
    await expect(initialState(true, hanging, 20)).resolves.toBeUndefined();
  });
});

describe('MapScreen first render', () => {
  afterEach(() => vi.unstubAllGlobals());
  const screen = (initial?: MapPageState) => {
    vi.stubGlobal('window', {
      location: { pathname: '/mapa/05001', search: '' },
      history: { replaceState: () => {} },
    });
    return renderToStaticMarkup(createElement(MapScreen, { initial }));
  };

  it('with data already read: the place, no «Cargando el mapa…» and nothing announced', () => {
    const html = screen({ status: 'ready', map: sampleMap });
    expect(html).toMatch(/<h1[^>]*>Medellín<\/h1>/);
    expect(html).not.toContain('Cargando el mapa');
    expect(html).toMatch(/<p class="[^"]*" role="status"><\/p>/);
  });

  it('without them (the SPA): the loading state, as always', () => {
    expect(screen()).toContain('Cargando el mapa…');
  });
});

describe('placeAddress (the place and its year, each its own part of the address)', () => {
  it('every place keeps the year, the country too (spec §10); only a broken link drops it', () => {
    expect(placeAddress({ view: 'municipality', code: '70678' }, 2024)).toBe(
      '/mapa/70678?anio=2024',
    );
    expect(placeAddress({ view: 'department', code: '70' }, '2024')).toBe(
      '/mapa/departamento/70?anio=2024',
    );
    expect(placeAddress({ view: 'municipality', code: '70678' }, undefined)).toBe('/mapa/70678');
    expect(placeAddress({ view: 'country' }, 2024)).toBe('/mapa?anio=2024');
    expect(placeAddress({ view: 'country' }, undefined)).toBe('/mapa');
    expect(placeAddress(parseRoute('/hola'), 2024)).toBe('/mapa');
  });
});

describe('mapYearOf (one year for the whole map, spec §10)', () => {
  it('a link without a year opens on the last complete year, never the partial cut year', () => {
    expect(mapYearOf(sampleMap, undefined)).toEqual({
      anio: 2025,
      anios: [2021, 2022, 2023, 2024, 2025, 2026],
    });
  });

  it('a year of the cut is kept, the partial one too', () => {
    expect(mapYearOf(sampleMap, '2022')?.anio).toBe(2022);
    expect(mapYearOf(sampleMap, '2026')?.anio).toBe(2026);
  });

  it('a year that does not exist shows the last complete one and says which was asked', () => {
    for (const asked of ['2019', '2027', 'abc', ''])
      expect(mapYearOf(sampleMap, asked)).toMatchObject({ anio: 2025, invalid: asked });
  });

  it('a cut published before the years: no year, the map stays on the window', () => {
    const { anios: _, ...departments } = sampleData.departments;
    const old = { ...sampleMap, data: { ...sampleMap.data, departments } };
    expect(mapYearOf(old, '2025')).toBeUndefined();
  });
});

describe('loadYear', () => {
  const answers = (corte = sampleData.cut.corte) => {
    const { departments, municipalities } = sampleYear(2025);
    const asked: string[] = [];
    const fetcher = async (url: string) => {
      asked.push(url);
      const body = url.startsWith('/api/mapa/departamentos?anio=2025')
        ? { ...departments, corte }
        : url.startsWith('/api/mapa/municipios?anio=2025')
          ? { ...municipalities, corte }
          : null;
      return new Response(body ? JSON.stringify(body) : null, { status: body ? 200 : 404 });
    };
    return { fetcher, asked };
  };

  it('reads the two counts of the year and keeps the shapes already drawn', async () => {
    const { fetcher, asked } = answers();
    const map = await loadYear(sampleMap, 2025, new AbortController().signal, fetcher);
    expect(asked.sort()).toEqual([
      '/api/mapa/departamentos?anio=2025',
      '/api/mapa/municipios?anio=2025',
    ]);
    expect(map.data.departments.nacional.contratos).toBe(1268376);
    expect(map.municipalities.get('05001')?.contratosUbicados).toBe(53396);
    expect(map.departmentShapes).toBe(sampleMap.departmentShapes);
  });

  it('never mixes the year of another cut: fails after one read past the cache', async () => {
    const { fetcher, asked } = answers('2026-10');
    await expect(loadYear(sampleMap, 2025, new AbortController().signal, fetcher)).rejects.toThrow(
      'Cortes distintos',
    );
    expect(asked).toHaveLength(4);
  });
});

describe('watchYear (the effect that reads the year)', () => {
  /** A loader whose answers the test releases by hand, in any order. */
  const manual = () => {
    const pending = new Map<number, { ok: () => void; fail: () => void }>();
    const loader = (_: unknown, anio: number) =>
      new Promise<typeof sampleMap>((resolve, reject) =>
        pending.set(anio, { ok: () => resolve(sampleMap), fail: () => reject(new Error('503')) }),
      );
    return { loader, pending };
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('says «loading», then «ready» with the map', async () => {
    const { loader, pending } = manual();
    const seen: string[] = [];
    watchYear(
      sampleMap,
      2024,
      (l, map) => seen.push(`${l.anio}:${l.status}:${Boolean(map)}`),
      loader,
    );
    pending.get(2024)?.ok();
    await flush();
    expect(seen).toEqual(['2024:loading:false', '2024:ready:true']);
  });

  it('a quick change 2024 → 2023: only 2023 is applied, even if 2024 answers last', async () => {
    const { loader, pending } = manual();
    const seen: string[] = [];
    const report = (l: { anio: number; status: string }) => seen.push(`${l.anio}:${l.status}`);
    const stop2024 = watchYear(sampleMap, 2024, report, loader);
    stop2024();
    watchYear(sampleMap, 2023, report, loader);
    pending.get(2023)?.ok();
    pending.get(2024)?.ok();
    await flush();
    expect(seen).toEqual(['2024:loading', '2023:loading', '2023:ready']);
  });

  it('an error says so; «Reintentar» reads the year again', async () => {
    const { loader, pending } = manual();
    const seen: string[] = [];
    const report = (l: { anio: number; status: string }) => seen.push(`${l.anio}:${l.status}`);
    watchYear(sampleMap, 2024, report, loader);
    pending.get(2024)?.fail();
    await flush();
    watchYear(sampleMap, 2024, report, loader);
    pending.get(2024)?.ok();
    await flush();
    expect(seen).toEqual(['2024:loading', '2024:error', '2024:loading', '2024:ready']);
  });

  it('a cancelled year that fails says nothing', async () => {
    const { loader, pending } = manual();
    const seen: string[] = [];
    watchYear(sampleMap, 2024, (l) => seen.push(l.status), loader)();
    pending.get(2024)?.fail();
    await flush();
    expect(seen).toEqual(['loading']);
  });
});

describe('contract list addresses', () => {
  it.each(['/mapa/05001/contratos', '/mapa/departamento/05/contratos'])(
    'keeps the year for %s',
    (path) => {
      expect(placeAddress(parseRoute(path), 2026)).toBe(`${path}?anio=2026`);
    },
  );
  it('keeps the Bogotá list and rejects a country or nested list', () => {
    expect(placeAddress(parseRoute('/mapa/departamento/11/contratos'), 2026)).toBe(
      '/mapa/11001/contratos?anio=2026',
    );
    expect(parseRoute('/mapa/contratos').view).toBe('invalid');
    expect(parseRoute('/mapa/05001/contratos/contratos').view).toBe('invalid');
  });
});
