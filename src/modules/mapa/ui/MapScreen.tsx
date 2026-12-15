import { useEffect, useMemo, useState } from 'react';
import { ContractList } from '../../contracts/ui/ContractList/ContractList';
import { rememberList } from '../../contracts/ui/listOrigin';
import { placeNameIndex } from '../../contracts/ui/formatDescription';
import { placeTitle } from '../../../../pages-site/src/lib/site';
import type { CorteVigente, DepartamentosDelCorte, MunicipiosDelCorte } from '../domain/mapa';
import type { TopoJson } from './geometry';
import { MapPage, type MapPageState, type MapYear } from './MapPage/MapPage';
import {
  BOGOTA,
  canonicalPath,
  lastCompleteYear,
  type MapRoute,
  type PreparedMap,
  parseRoute,
  partialYear,
  prepareMap,
  routePath,
  withYearCounts,
} from './mapModel';
import { parseAnio, useResumen, withAnio } from './useResumen';

type Fetch = (
  url: string,
  init: { signal: AbortSignal; cache?: RequestCache },
) => Promise<Response>;

/**
 * Reads the current cut from our API, then the geometry file it names, and prepares the map.
 * Any failed response (a 503 when the cut is not published, a network error) rejects.
 *
 * The API caches each file for a few minutes, so right after a new cut the browser can hold files of
 * two cuts. Figures of different cuts are never mixed: on a mismatch it asks again past the cache,
 * and if they still differ it fails (the page offers «Reintentar»).
 */
export async function loadMap(
  signal: AbortSignal,
  fetcher: Fetch = fetch,
  fresh = false,
): Promise<PreparedMap> {
  const getJson = async <T,>(url: string): Promise<T> => {
    const response = await fetcher(url, fresh ? { signal, cache: 'no-cache' } : { signal });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return (await response.json()) as T;
  };
  const cut = await getJson<CorteVigente>('/api/mapa/corte');
  const [departments, municipalities, topology] = await Promise.all([
    getJson<DepartamentosDelCorte>('/api/mapa/departamentos'),
    getJson<MunicipiosDelCorte>('/api/mapa/municipios'),
    getJson<TopoJson>(`/geometria/${cut.geometria}.topojson`),
  ]);
  if (departments.corte !== cut.corte || municipalities.corte !== cut.corte) {
    if (!fresh) return loadMap(signal, fetcher, true);
    throw new Error(
      `Cortes distintos: ${cut.corte}, ${departments.corte} y ${municipalities.corte}`,
    );
  }
  return prepareMap({ cut, departments, municipalities, topology });
}

/**
 * The counts of one signing year (spec §10) over the map already read: `?anio=` of the departments and
 * the municipalities. Like `loadMap`, never figures of another cut: one more read past the cache, then it fails.
 */
export async function loadYear(
  base: PreparedMap,
  anio: number,
  signal: AbortSignal,
  fetcher: Fetch = fetch,
  fresh = false,
): Promise<PreparedMap> {
  const getJson = async <T,>(url: string): Promise<T> => {
    const response = await fetcher(url, fresh ? { signal, cache: 'no-cache' } : { signal });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return (await response.json()) as T;
  };
  const [departments, municipalities] = await Promise.all([
    getJson<DepartamentosDelCorte>(`/api/mapa/departamentos?anio=${anio}`),
    getJson<MunicipiosDelCorte>(`/api/mapa/municipios?anio=${anio}`),
  ]);
  const corte = base.data.cut.corte;
  if (departments.corte !== corte || municipalities.corte !== corte) {
    if (!fresh) return loadYear(base, anio, signal, fetcher, true);
    throw new Error(`Cortes distintos: ${corte}, ${departments.corte} y ${municipalities.corte}`);
  }
  return withYearCounts(base, departments, municipalities);
}

/**
 * The year of the whole map (spec §10): the one the address asks for if the cut has it, else the last
 * complete year (also for a link without `?anio=`). `invalid` is a year asked for that does not exist.
 * A cut published before «Colombia by year» has no `anios`: no year, the map stays on the window.
 */
export function mapYearOf(
  map: PreparedMap,
  asked: string | undefined,
): { anio: number; anios: number[]; invalid?: string } | undefined {
  const { anios } = map.data.departments;
  if (!anios?.length) return undefined;
  const pedido = asked !== undefined && /^\d{4}$/.test(asked) ? Number(asked) : Number.NaN;
  if (anios.includes(pedido)) return { anio: pedido, anios };
  const anio = lastCompleteYear(map.data.cut.corte, anios) ?? pedido;
  return asked === undefined ? { anio, anios } : { anio, anios, invalid: asked };
}

// A generated page waits this long for the data before the app takes over anyway (it then loads them).
const INITIAL_TIMEOUT_MS = 8000;

/**
 * The state to start with when `#root` already shows a place's generated page (ADR 0003): the data
 * are read first, so the app replaces that page with the same place, never with «Cargando el mapa…».
 * If they fail, the usual error; if they take longer than `timeout`, nothing: the app mounts and loads
 * them itself (its usual loading state), so the page never stays static. Without a generated page (the
 * SPA), nothing: the screen loads them.
 */
export async function initialState(
  generated: boolean,
  fetcher: Fetch = fetch,
  timeout = INITIAL_TIMEOUT_MS,
): Promise<MapPageState | undefined> {
  if (!generated) return undefined;
  const signal = AbortSignal.timeout(timeout);
  return loadMap(signal, fetcher).then(
    (map) => ({ status: 'ready', map }),
    () => (signal.aborted ? undefined : { status: 'unavailable' }),
  );
}

/** The address of a place with its year (one year for the whole map, spec §10); a broken link has none. */
export function placeAddress(route: MapRoute, anio: string | number | undefined): string {
  return withAnio(routePath(route), route.view === 'invalid' ? undefined : anio);
}

// While the map (and so its years) is unknown, no summary is read: it would be read again for the year.
const WAITING: MapRoute = { view: 'country' };

export type YearLoad = { anio: number; status: 'loading' | 'error' | 'ready' };

/**
 * Reads the counts of one year and reports «loading», then «ready» with the map or «error». The
 * returned function cancels it: a year left behind (a quick change, another map) never reports again,
 * even if its answer was already on the way.
 */
export function watchYear(
  base: PreparedMap,
  anio: number,
  report: (load: YearLoad, map?: PreparedMap) => void,
  loader: (base: PreparedMap, anio: number, signal: AbortSignal) => Promise<PreparedMap> = loadYear,
): () => void {
  const control = new AbortController();
  report({ anio, status: 'loading' });
  loader(base, anio, control.signal).then(
    (map) => {
      if (!control.signal.aborted) report({ anio, status: 'ready' }, map);
    },
    () => {
      if (!control.signal.aborted) report({ anio, status: 'error' });
    },
  );
  return () => control.abort();
}

export function requestedPages(search: string) {
  const value = Number(new URLSearchParams(search).get('paginas'));
  return Number.isSafeInteger(value) && value > 0 ? value : 1;
}

export interface MapScreenProps {
  /** Data already read (`initialState`): the first load is skipped; «Reintentar» still loads. */
  initial?: MapPageState;
  /** What the person had typed in the generated page's search before the app took over. */
  initialQuery?: string;
}

/**
 * The map page in the app: reads the cut from our API (contract: docs/design/pages/map/contract.md)
 * and the geometry file it names, and keeps the view in the address bar so every place has a link.
 */
export function MapScreen({ initial, initialQuery }: MapScreenProps) {
  const [route, setRoute] = useState<MapRoute>(() => {
    // One address per place: «/mapa/departamento/11» or a trailing slash become the canonical link.
    const canonical = canonicalPath(window.location.pathname);
    if (canonical)
      window.history.replaceState(
        null,
        '',
        canonical + window.location.search + window.location.hash,
      );
    return parseRoute(window.location.pathname);
  });
  const [pages, setPages] = useState(() => requestedPages(window.location.search));
  const [visit, setVisit] = useState(0);
  const [state, setState] = useState<MapPageState>(initial ?? { status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // The year is its own part of the address (`?anio=`), apart from the place, and the same in every view.
  const [anio, setAnio] = useState(() => parseAnio(window.location.search));
  // A year the link asked for that does not exist: the warning stays until the person picks one.
  const [invalidYear, setInvalidYear] = useState<string>();
  const base = state.status === 'ready' ? state.map : undefined;
  const year = useMemo(() => (base ? mapYearOf(base, anio) : undefined), [base, anio]);
  // The map with the counts of the year; the last one read stays while the next one loads.
  const [yearMap, setYearMap] = useState<PreparedMap>();
  const [yearLoad, setYearLoad] = useState<YearLoad>();
  const [yearAttempt, setYearAttempt] = useState(0);
  const [resumenAttempt, setResumenAttempt] = useState(0);
  // With years, the summary reads the map's year (never the API's default); without them, the address's.
  const resumen = useResumen(
    base && !('code' in route && route.list) ? route : WAITING,
    year ? String(year.anio) : anio,
    resumenAttempt,
  );

  // `attempt` re-runs the load on «Reintentar»; with data already read, the first load is skipped.
  useEffect(() => {
    if (initial && attempt === 0) return;
    const control = new AbortController();
    const { signal } = control;
    setState({ status: 'loading' });
    loadMap(signal).then(
      (map) => setState({ status: 'ready', map }),
      (error: unknown) => {
        if ((error as Error).name !== 'AbortError') setState({ status: 'unavailable' });
      },
    );
    return () => control.abort();
  }, [attempt, initial]);

  // The counts of the year: the figures say «loading» while the map keeps the previous hatch (spec §10).
  const yearAnio = year?.anio;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `yearAttempt` only forces a new read
  useEffect(() => {
    if (!base || yearAnio === undefined) return;
    return watchYear(base, yearAnio, (load, map) => {
      if (map) setYearMap(map);
      setYearLoad(load);
    });
  }, [base, yearAnio, yearAttempt]);

  // A year that does not exist: the address shows the one on screen, and the page warns once.
  useEffect(() => {
    if (!year?.invalid) return;
    setInvalidYear(year.invalid);
    setAnio(String(year.anio));
    window.history.replaceState(null, '', placeAddress(route, year.anio));
  }, [year, route]);

  // Each place adds a history entry; the map flies to it (FullscreenMap), and Back flies back.
  // Every place keeps the year, the country too (spec §10).
  const navigate = (next: MapRoute) => {
    setPages(1);
    const path = placeAddress(next, 'code' in next && next.list ? year?.anio : anio);
    if (path !== window.location.pathname + window.location.search)
      window.history.pushState(null, '', path);
    setRoute(next);
    setInvalidYear(undefined);
  };

  // Another year is one more history entry: Back returns to the year before.
  const changeAnio = (next: number) => {
    window.history.pushState(null, '', placeAddress(route, next));
    setPages(1);
    setAnio(String(next));
    setInvalidYear(undefined);
  };

  // A cut without years (published before spec §10): the summary's API says the year asked for does
  // not exist, and the address shows the one it answered. With years, `mapYearOf` decides it above.
  useEffect(() => {
    if (!year && resumen.status === 'ready' && resumen.anioInvalido !== undefined)
      window.history.replaceState(null, '', withAnio(window.location.pathname, resumen.datos.anio));
  }, [resumen, year]);

  useEffect(() => {
    const onPop = () => {
      setPages(requestedPages(window.location.search));
      setVisit((n) => n + 1);
      setInvalidYear(undefined);
      setRoute(parseRoute(window.location.pathname));
      setAnio(parseAnio(window.location.search));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // The tab says where you are, with the generated page's own title, so it never changes on mount.
  const title = useMemo(() => (base ? placeTitle(base, route) : undefined), [base, route]);
  useEffect(() => {
    document.title = title ?? 'Mapa de contratación pública · EKOU Elephants';
  }, [title]);

  // The first render after a change of year still holds the previous read: it is loading.
  const mapYear: MapYear | undefined =
    year && base
      ? {
          anio: year.anio,
          anios: year.anios,
          status: yearLoad?.anio === year.anio ? yearLoad.status : 'loading',
          parcial: partialYear(base.data.cut),
          invalid: invalidYear,
        }
      : undefined;
  const shown: MapPageState = base && yearMap && year ? { status: 'ready', map: yearMap } : state;

  const listing = useContractListing(
    route,
    shown.status === 'ready' ? shown.map : undefined,
    mapYear,
    navigate,
    pages,
    setPages,
    visit,
  );
  return (
    <MapPage
      listing={listing}
      state={shown}
      year={mapYear}
      onRetryYear={() => setYearAttempt((n) => n + 1)}
      route={route}
      defaultQuery={initialQuery}
      onNavigate={navigate}
      onRetry={() => setAttempt((n) => n + 1)}
      resumen={resumen}
      anio={anio}
      onAnioChange={changeAnio}
      onRetryResumen={() => setResumenAttempt((n) => n + 1)}
    />
  );
}

// Shared by the Astro island and the standalone map. Only use counts for the selected year.
export function useContractListing(
  route: MapRoute,
  base: PreparedMap | undefined,
  mapYear: MapYear | undefined,
  navigate: (route: MapRoute) => void,
  pages: number,
  setPages: (n: number) => void,
  visit: number,
) {
  const places = useMemo(
    () =>
      base &&
      placeNameIndex(
        [...base.municipalities.values(), ...base.departments.values()].map((p) => p.nombre),
      ),
    [base],
  );

  if (!('code' in route) || !mapYear || !base) return;
  const { code, list } = route;
  const department = base.departments.get(code.slice(0, 2));
  const name = base.municipalities.get(code)?.nombre ?? department?.nombre;
  if (!department || !name) return;
  const { anio } = mapYear;
  const path = (n: number) =>
    placeAddress({ ...route, list: true }, anio) + (n > 1 ? `&paginas=${n}` : '');
  const dep = base.departments.get(department.codigo);
  const expected =
    route.view === 'department' || code === BOGOTA
      ? (dep?.contratosEnMunicipios ?? 0) + (dep?.contratosSoloDepartamento ?? 0)
      : (base.municipalities.get(code)?.contratosUbicados ?? 0);
  return {
    name,
    path: path(pages),
    body:
      mapYear.status === 'ready' && base.data.departments.anio === anio ? (
        <ContractList
          key={visit}
          code={code}
          name={name}
          department={department.nombre}
          places={places}
          year={anio}
          cut={base.data.cut.corte}
          cutDate={base.data.cut.fechaCorte}
          expected={expected}
          full={!!list}
          pages={pages}
          onOpen={() => navigate({ ...route, list: true })}
          onMore={(n) => {
            setPages(n);
            window.history.replaceState(null, '', path(n));
          }}
          onContract={(id) => {
            if (list) rememberList(id, name, path(pages));
          }}
        />
      ) : null,
  };
}
