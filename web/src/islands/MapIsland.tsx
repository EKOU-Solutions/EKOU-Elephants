import { useEffect, useMemo, useRef, useState } from 'react';
import { eagerCountry } from '../lib/connection';
import { fromPageMap, type PageMap } from '../lib/pageMap';
import { placeTitle } from '../../../pages-site/src/lib/site';
import {
  MapPage,
  type MapPageState,
  type MapYear,
} from '../../../src/modules/mapa/ui/MapPage/MapPage';
import {
  loadMap,
  loadYear,
  mapYearOf,
  placeAddress,
  requestedPages,
  useContractListing,
  type YearLoad,
} from '../../../src/modules/mapa/ui/MapScreen';
import {
  type MapRoute,
  type PreparedMap,
  parseRoute,
  partialYear,
} from '../../../src/modules/mapa/ui/mapModel';
import type { ResumenMunicipalDatos } from '../../../src/modules/mapa/domain/resumen-municipal';
import {
  parseAnio,
  type ResumenState,
  useResumen,
} from '../../../src/modules/mapa/ui/useResumen';

// A route with no summary: `useResumen` asks nothing while the page's own summary is on screen.
const COUNTRY: MapRoute = { view: 'country' };

export interface MapIslandProps {
  route: MapRoute;
  /** The page's own data (ADR-0004 point 4): every figure of its year, only this page's outlines,
   * as the JSON of a `PageMap`. */
  map: string;
  /** The place's spending summary for the page's year (`ResumenMunicipalDatos` as JSON), when the
   * publication has it: the sheet opens with it instead of «Cargando el resumen». */
  resumen?: string;
}

/**
 * The map screen as an island (ADR-0004): it HYDRATES the page Astro rendered, never replaces it.
 * The first render equals the server's (`prerendered`, same data and year); after hydration the screen
 * turns interactive. The whole country (topojson ~95 KB plus the API lists) downloads after the page
 * has loaded, when the browser is idle, or sooner when the person shows intent (pointer, wheel,
 * keyboard or focus), navigates or asks for another year (`?anio=`, spec §10).
 */
export function MapIsland({
  route: initialRoute,
  map: pageJson,
  resumen: resumenJson,
}: MapIslandProps) {
  const [page] = useState(() => fromPageMap(JSON.parse(pageJson) as PageMap));
  const [pageResumen] = useState(() =>
    resumenJson ? (JSON.parse(resumenJson) as ResumenMunicipalDatos) : undefined,
  );
  const pageAnio = page.data.departments.anio;
  const [hydrated, setHydrated] = useState(false);
  const [pages, setPages] = useState(1);
  const [visit, setVisit] = useState(0);
  const [route, setRoute] = useState(initialRoute);
  // The map on screen: the page's until the whole country is read, then the country with the year's counts.
  const [shown, setShown] = useState<PreparedMap>(page);
  const [unavailable, setUnavailable] = useState(false);
  // The year is its own part of the address (`?anio=`); the page was rendered with the default one.
  const [anio, setAnio] = useState(pageAnio === undefined ? undefined : String(pageAnio));
  const [invalidYear, setInvalidYear] = useState<string>();
  const [yearLoad, setYearLoad] = useState<YearLoad | undefined>(
    pageAnio === undefined ? undefined : { anio: pageAnio, status: 'ready' },
  );
  const [resumenAttempt, setResumenAttempt] = useState(0);
  const year = useMemo(() => mapYearOf(shown, anio), [shown, anio]);
  const resumenAnio = year ? String(year.anio) : anio;
  // The page's own summary while the place and the year are the page's: nothing to ask the API.
  const ownResumen =
    pageResumen !== undefined &&
    resumenAttempt === 0 &&
    (route.view === 'municipality' || route.view === 'department') &&
    route.code === pageResumen.codigo &&
    resumenAnio === String(pageResumen.anio);
  const asked = useResumen(ownResumen ? COUNTRY : route, resumenAnio, resumenAttempt);
  const resumen: ResumenState =
    ownResumen && pageResumen ? { status: 'ready', datos: pageResumen } : asked;

  // The whole country (window counts) and each year's counts, read once each.
  const base = useRef<Promise<PreparedMap> | undefined>(undefined);
  const years = useRef(new Map<number, Promise<PreparedMap>>());
  // The last year asked for: an older answer never replaces it.
  const wanted = useRef<number | undefined>(pageAnio);

  const loadBase = () => {
    base.current ??= loadMap(new AbortController().signal).catch((error: unknown) => {
      base.current = undefined;
      throw error;
    });
    return base.current;
  };
  const loadCounts = (a: number) => {
    let counts = years.current.get(a);
    if (!counts) {
      counts = loadBase().then((all) => loadYear(all, a, new AbortController().signal));
      counts.catch(() => years.current.delete(a));
      years.current.set(a, counts);
    }
    return counts;
  };

  /**
   * The whole country with the counts of `a` (or of the window, in a cut without years). False when
   * the country could not be read; a failed year keeps the country with its «Reintentar».
   */
  const ensure = async (a: number | undefined): Promise<boolean> => {
    wanted.current = a;
    let all: PreparedMap;
    try {
      all = await loadBase();
    } catch {
      return false;
    }
    if (a === undefined) {
      setShown(all);
      return true;
    }
    if (!years.current.has(a) && shown.data.departments.anio !== a) setYearLoad({ anio: a, status: 'loading' });
    try {
      const counts = await loadCounts(a);
      if (wanted.current !== a) return true;
      setShown(counts);
      setYearLoad({ anio: a, status: 'ready' });
    } catch {
      if (wanted.current !== a) return true;
      // The page's own map only frames its place: other places need the country's outlines.
      setShown((current) => (current === page ? all : current));
      setYearLoad({ anio: a, status: 'error' });
    }
    return true;
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once, on hydration
  useEffect(() => {
    setHydrated(true);
    setPages(requestedPages(window.location.search));
    // A link with `?anio=`: the static page shows the default year, the address asks for another.
    const asked = parseAnio(window.location.search);
    if (asked !== undefined) setAnio(asked);
    // The page frames only its place: the rest of the map (neighbours, the islands) would stay blank
    // until the person touches it. On a good connection, read the country once the page has loaded and
    // the browser is idle, so it never competes with the first paint; with Save-Data or a slow network
    // (~135 KB the first visit) only intent (below) reads it. Until then, the static map stays.
    if (!eagerCountry()) return;
    let idle: number | undefined;
    const whenIdle = () => {
      const run = () => void ensure(wanted.current);
      idle =
        'requestIdleCallback' in window
          ? window.requestIdleCallback(run, { timeout: 2000 })
          : (globalThis.setTimeout(run, 200) as unknown as number);
    };
    if (document.readyState === 'complete') whenIdle();
    else window.addEventListener('load', whenIdle, { once: true });
    return () => {
      window.removeEventListener('load', whenIdle);
      if (idle === undefined) return;
      if ('cancelIdleCallback' in window) window.cancelIdleCallback(idle);
      else globalThis.clearTimeout(idle);
    };
  }, []);

  // Another year than the one on screen (a link, the selector, Back): its counts, over the whole country.
  const yearAnio = year?.anio;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ensure` reads refs, not render values
  useEffect(() => {
    if (!hydrated || yearAnio === undefined || yearAnio === shown.data.departments.anio) return;
    void ensure(yearAnio).then((ok) => ok || setUnavailable(true));
  }, [hydrated, yearAnio]);

  // A year that does not exist: the address shows the one on screen, and the page warns once.
  useEffect(() => {
    if (!year?.invalid) return;
    setInvalidYear(year.invalid);
    setAnio(String(year.anio));
    window.history.replaceState(null, '', placeAddress(route, year.anio));
  }, [year, route]);

  const navigate = async (next: MapRoute) => {
    if (!(await ensure(yearAnio))) return setUnavailable(true);
    // Every place keeps the year (spec §10).
    const path = placeAddress(next, anio);
    if (path !== window.location.pathname + window.location.search)
      window.history.pushState(null, '', path);
    setPages(1);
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

  useEffect(() => {
    const onPop = () => {
      void ensure(wanted.current);
      setPages(requestedPages(window.location.search));
      setVisit((n) => n + 1);
      setInvalidYear(undefined);
      setRoute(parseRoute(window.location.pathname));
      setAnio(parseAnio(window.location.search));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const retry = () => {
    setUnavailable(false);
    void ensure(yearAnio).then((ok) => ok || setUnavailable(true));
  };

  const retryYear = () => {
    if (yearAnio === undefined) return;
    years.current.delete(yearAnio);
    void ensure(yearAnio).then((ok) => ok || setUnavailable(true));
  };

  const title = useMemo(() => placeTitle(shown, route), [shown, route]);
  useEffect(() => {
    if (hydrated && title) document.title = title;
  }, [hydrated, title]);

  const state: MapPageState = unavailable
    ? { status: 'unavailable' }
    : { status: 'ready', map: shown };
  // The first render after a change of year still holds the previous counts: it is loading.
  const mapYear: MapYear | undefined = year
    ? {
        anio: year.anio,
        anios: year.anios,
        status: yearLoad?.anio === year.anio ? yearLoad.status : 'loading',
        parcial: partialYear(shown.data.cut),
        invalid: invalidYear,
      }
    : undefined;

  const listing = useContractListing(
    route, hydrated ? shown : undefined, mapYear, navigate, pages, setPages, visit,
  );
  // Only while the page's own map is on screen: after that the country is already read.
  const intent = () => {
    if (shown === page) void ensure(wanted.current);
  };
  return (
    <div
      style={{ display: 'contents' }}
      onPointerDownCapture={intent}
      onWheelCapture={intent}
      onKeyDownCapture={intent}
      onFocusCapture={intent}
    >
      <MapPage
        listing={listing}
        state={state}
        year={mapYear}
        onRetryYear={retryYear}
        route={route}
        onNavigate={(next) => void navigate(next)}
        onRetry={retry}
        resumen={resumen}
        anio={anio}
        onAnioChange={changeAnio}
        onRetryResumen={() => setResumenAttempt((n) => n + 1)}
        // The page's own map frames only its place: it stays the static one (CSS only) until the
        // whole country is read, so the map changes once, never to a half-drawn interactive one.
        prerendered={!hydrated || shown === page}
      />
    </div>
  );
}
