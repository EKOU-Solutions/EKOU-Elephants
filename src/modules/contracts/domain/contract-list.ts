// Contracts of a municipality (TASK-11): docs/design/pages/municipality-contracts/contract.md.

import type { ContractSource } from './contract';

/** One contract in the list of a municipality: what the row shows, and its id to open the detail. */
export interface ContractListItem {
  id: string;
  source: ContractSource;
  /** What the contract is for, cut to about 200 characters; null if SECOP does not bring it. */
  description: string | null;
  /** The entity that signed it. */
  buyer: string;
  /** ISO date. */
  signed: string;
  /** Current value in cents of a peso; null if unknown or not reliable (it goes last). */
  currentCents: number | null;
}

/** The contracts of a municipality signed in a year, highest value first, one page at a time. */
export interface ContractListPage {
  municipality: string;
  year: number;
  total: number;
  page: number;
  pageSize: number;
  /** 0 when the municipality has no contracts that year. */
  pages: number;
  items: ContractListItem[];
  /** Monthly cut the data belongs to, "AAAA-MM". */
  cut: string;
}

/** Contracts per page of the API. */
export const LIST_PAGE_SIZE = 50;

/**
 * Years with lists: the cut year and the five previous ones, the map window (dbt var
 * `anios_ventana`). Must change together with the pipeline.
 */
export const LIST_YEARS = 6;

/** The year is outside the years the cut publishes. */
export class YearOutOfWindow extends Error {
  constructor(
    readonly year: number,
    readonly from: number,
    readonly to: number,
  ) {
    super(`Year ${year} is outside ${from}-${to}`);
    this.name = 'YearOutOfWindow';
  }
}

/** The page is after the last page of the list. */
export class ListPageNotFound extends Error {
  constructor(readonly page: number) {
    super(`List page not found: ${page}`);
    this.name = 'ListPageNotFound';
  }
}
