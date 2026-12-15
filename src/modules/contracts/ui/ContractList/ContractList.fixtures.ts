import {
  type ContractListItem,
  type ContractListPage,
  LIST_PAGE_SIZE,
} from '../../domain/contract-list';
import { sanCarlosLargest, sanCarlosRows } from '../ContractRow/ContractRow.fixtures';

// Derived from the December sample. Additional pages repeat a row with distinct ids for pagination.
export function samplePage(
  items: ContractListItem[],
  total = items.length,
  page = 1,
  place:
    | { municipality: string; totalSinMunicipio?: number }
    | { department: string; totalSinMunicipio: number } = { municipality: '23678' },
): ContractListPage {
  return {
    ...place,
    year: 2026,
    page,
    pageSize: LIST_PAGE_SIZE,
    total,
    pages: Math.ceil(total / LIST_PAGE_SIZE),
    items,
    cut: '2026-12',
  };
}

export const firstPage = samplePage(
  [
    ...sanCarlosRows,
    ...Array.from({ length: LIST_PAGE_SIZE - sanCarlosRows.length }, (_, i) => ({
      ...sanCarlosLargest,
      id: `CO1.PCCNTR.${8050000 + i}`,
      currentCents: 500_000_000 - i * 1_000_000,
    })),
  ],
  120,
);
