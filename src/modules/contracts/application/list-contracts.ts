import {
  type ContractListPage,
  LIST_PAGE_SIZE,
  LIST_YEARS,
  type ListPlace,
  ListPageNotFound,
  listMixesPlaces,
  YearOutOfWindow,
} from '../domain/contract-list';
import type { ContractReader } from './ports/contract-reader';

/**
 * The contracts of a municipality or a department in a signing year, one page at a time.
 * `currentCut` answers which monthly cut is published ("AAAA-MM"); it rejects if there is none.
 */
export function listContracts(reader: ContractReader, currentCut: () => Promise<string>) {
  return async (place: ListPlace, year: number, page: number): Promise<ContractListPage> => {
    const cut = await currentCut();
    const to = Number(cut.slice(0, 4));
    const from = to - LIST_YEARS + 1;
    if (year < from || year > to) throw new YearOutOfWindow(year, from, to);
    const offset = (page - 1) * LIST_PAGE_SIZE;
    const found = await reader.listOf(cut, place, year, offset, LIST_PAGE_SIZE);
    const total = found?.total ?? 0;
    const pages = Math.ceil(total / LIST_PAGE_SIZE);
    // The first page always exists, also for an empty list.
    if (page > Math.max(pages, 1)) throw new ListPageNotFound(page);
    // Lists that mix places always say how many have no municipality, also when empty.
    const withoutMunicipality = listMixesPlaces(place)
      ? { totalSinMunicipio: found?.totalSinMunicipio ?? 0 }
      : {};
    const rest = { page, pageSize: LIST_PAGE_SIZE, pages, items: found?.items ?? [], cut };
    return place.kind === 'department'
      ? {
          department: place.code,
          year,
          total,
          totalSinMunicipio: 0,
          ...withoutMunicipality,
          ...rest,
        }
      : { municipality: place.code, year, total, ...withoutMunicipality, ...rest };
  };
}
