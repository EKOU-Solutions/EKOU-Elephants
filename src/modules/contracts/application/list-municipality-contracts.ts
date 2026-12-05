import {
  type ContractListPage,
  LIST_PAGE_SIZE,
  LIST_YEARS,
  ListPageNotFound,
  YearOutOfWindow,
} from '../domain/contract-list';
import type { ContractReader } from './ports/contract-reader';

/** `currentCut` answers which monthly cut is published ("AAAA-MM"); it rejects if there is none. */
export function listMunicipalityContracts(
  reader: ContractReader,
  currentCut: () => Promise<string>,
) {
  return async (municipality: string, year: number, page: number): Promise<ContractListPage> => {
    const cut = await currentCut();
    const to = Number(cut.slice(0, 4));
    const from = to - LIST_YEARS + 1;
    if (year < from || year > to) throw new YearOutOfWindow(year, from, to);
    const offset = (page - 1) * LIST_PAGE_SIZE;
    const found = await reader.listOf(cut, municipality, year, offset, LIST_PAGE_SIZE);
    const total = found?.total ?? 0;
    const pages = Math.ceil(total / LIST_PAGE_SIZE);
    // The first page always exists, also for an empty list.
    if (page > Math.max(pages, 1)) throw new ListPageNotFound(page);
    return {
      municipality,
      year,
      total,
      page,
      pageSize: LIST_PAGE_SIZE,
      pages,
      items: found?.items ?? [],
      cut,
    };
  };
}
