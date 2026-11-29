// The year a generated page shows (spec §10, ADR-0004): the map opens on the last complete year, so
// Astro renders that year and the island hydrates without changing a figure.
import { loadSite } from '../../../pages-site/src/lib/cut';
import { diskStore } from '../../../pages-site/src/lib/publication';
import {
  mapaDesdeDatos,
  resumenDesdeDatos,
} from '../../../src/modules/mapa/adapters/worker-datos/mapa.worker-datos';
import {
  listarDepartamentos,
  listarMunicipios,
  obtenerCorte,
} from '../../../src/modules/mapa/application/consultar-mapa';
import {
  obtenerResumenDepartamental,
  obtenerResumenMunicipal,
} from '../../../src/modules/mapa/application/obtener-resumen';
import type {
  DepartamentosDelCorte,
  MunicipiosDelCorte,
} from '../../../src/modules/mapa/domain/mapa';
import { mapYearOf } from '../../../src/modules/mapa/ui/MapScreen';
import type { ResumenMunicipalDatos } from '../../../src/modules/mapa/domain/resumen-municipal';
import {
  type MapRoute,
  type PreparedMap,
  withYearCounts,
} from '../../../src/modules/mapa/ui/mapModel';

export interface YearLists {
  departments: (anio: string) => Promise<DepartamentosDelCorte>;
  municipalities: (anio: string) => Promise<MunicipiosDelCorte>;
}

/**
 * The cut's map with the counts of its default year. A cut without years (published before spec §10)
 * stays on the whole window, as the app shows it.
 */
export async function withDefaultYear(map: PreparedMap, lists: YearLists): Promise<PreparedMap> {
  const year = mapYearOf(map, undefined);
  if (!year) return map;
  const anio = String(year.anio);
  const [departments, municipalities] = await Promise.all([
    lists.departments(anio),
    lists.municipalities(anio),
  ]);
  return withYearCounts(map, departments, municipalities);
}

// The publication the build reads (scripts/build-web.mjs), with the API's own adapter and use cases.
const publication = () => {
  const store = diskStore(process.env.EKOU_PUBLICACION ?? '');
  return { mapa: mapaDesdeDatos(store), resumen: resumenDesdeDatos(store) };
};

let pageYearMap: Promise<PreparedMap> | undefined;

/** Once per build: the site's map (`loadSite`) with its default year, read from the same publication. */
export function loadPageYearMap(): Promise<PreparedMap> {
  pageYearMap ??= (async () => {
    const { map } = await loadSite();
    const { mapa } = publication();
    return withDefaultYear(map, {
      departments: (anio) => listarDepartamentos(mapa)(anio),
      municipalities: (anio) => listarMunicipios(mapa)(anio),
    });
  })();
  return pageYearMap;
}

/**
 * The spending summary a place's page shows for `anio`, as the API answers it, so the sheet never
 * opens on «Cargando el resumen». Undefined (the island asks the API) for Colombia, for a cut without
 * years, and when the publication has no summary file for the place.
 */
export async function loadPageResumen(
  route: MapRoute,
  anio: number | undefined,
): Promise<ResumenMunicipalDatos | undefined> {
  if (anio === undefined || (route.view !== 'municipality' && route.view !== 'department'))
    return undefined;
  const { mapa, resumen } = publication();
  const { corte } = await obtenerCorte(mapa)();
  const municipality = route.view === 'municipality';
  const file = municipality
    ? await resumen.resumenMunicipio(corte, route.code)
    : await resumen.resumenDepartamento(corte, route.code);
  if (!file) return undefined;
  const read = municipality
    ? obtenerResumenMunicipal(mapa, resumen)
    : obtenerResumenDepartamental(mapa, resumen);
  return read(route.code, String(anio));
}
