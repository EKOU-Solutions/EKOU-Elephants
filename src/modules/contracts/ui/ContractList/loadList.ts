import { type ContractListPage, LIST_PAGE_SIZE } from '../../domain/contract-list';

export const MAX_LINK_PAGES = 10;

export type ListState = {
  data?: ContractListPage;
  status: 'loading' | 'ready' | 'error';
};

type Query = {
  code: string;
  year: number;
  expected: number;
};

/** Keep the successful prefix, including when a shared link fails partway through. */
export async function loadList(
  { code, year, expected }: Query,
  through: number,
  signal: AbortSignal,
  previous?: ContractListPage,
  fetcher = fetch,
): Promise<ListState> {
  const kind = code.length === 2 ? 'department' : 'municipality';
  let data = previous;
  try {
    while (!data || (data.page < through && data.page < data.pages)) {
      const page = (data?.page ?? 0) + 1;
      const response = await fetcher(`/api/contracts?${kind}=${code}&year=${year}&page=${page}`, {
        signal,
      });
      if (!response.ok) return { data, status: 'error' };
      const next: ContractListPage = await response.json();
      signal.throwIfAborted();
      const place = 'department' in next ? next.department : next.municipality;
      if (
        place !== code ||
        next.year !== year ||
        next.page !== page ||
        next.total !== expected ||
        next.pages !== Math.ceil(next.total / LIST_PAGE_SIZE) ||
        next.items.length !== Math.min(next.total - (page - 1) * LIST_PAGE_SIZE, LIST_PAGE_SIZE) ||
        (data && next.cut !== data.cut)
      )
        return { data, status: 'error' };
      data = data ? { ...next, items: data.items.concat(next.items) } : next;
    }
    return { data, status: 'ready' };
  } catch {
    return { data, status: 'error' };
  }
}
