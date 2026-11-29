// The year a generated page shows (spec §10, ADR-0004): the map opens on the last complete year, so
// Astro renders that year and the island hydrates without changing a figure.
import { loadSite } from '../../../pages-site/src/lib/cut';
import { diskStore } from '../../../pages-site/src/lib/publication';
import { mapaDesdeDatos } from '../../../src/modules/mapa/adapters/worker-datos/mapa.worker-datos';
import {
  listarDepartamentos,
  listarMunicipios,
} from '../../../src/modules/mapa/application/consultar-mapa';
import type {
  DepartamentosDelCorte,
  MunicipiosDelCorte,
} from '../../../src/modules/mapa/domain/mapa';
import { mapYearOf } from '../../../src/modules/mapa/ui/MapScreen';
import { type PreparedMap, withYearCounts } from '../../../src/modules/mapa/ui/mapModel';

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

let pageYearMap: Promise<PreparedMap> | undefined;

/** Once per build: the site's map (`loadSite`) with its default year, read from the same publication. */
export function loadPageYearMap(): Promise<PreparedMap> {
  pageYearMap ??= (async () => {
    const { map } = await loadSite();
    const mapa = mapaDesdeDatos(diskStore(process.env.EKOU_PUBLICACION ?? ''));
    return withDefaultYear(map, {
      departments: (anio) => listarDepartamentos(mapa)(anio),
      municipalities: (anio) => listarMunicipios(mapa)(anio),
    });
  })();
  return pageYearMap;
}
