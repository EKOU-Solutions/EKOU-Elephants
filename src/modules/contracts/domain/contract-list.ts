// Contracts of a municipality or a department (TASK-11):
// docs/design/pages/municipality-contracts/contract.md.

import type { ContractSource, Place } from './contract';

/** One contract in a list: what the row shows, and its id to open the detail. */
export interface ContractListItem {
  id: string;
  source: ContractSource;
  /** What the contract is for, cut to about 200 characters; null if SECOP does not bring it. */
  description: string | null;
  /** The entity that signed it. */
  buyer: string;
  /** ISO date. */
  signed: string;
  /** Current value in cents of a peso, also when not reliable; null only if unknown. */
  currentCents: number | null;
  /** False: the value has a magnitude alert or is unknown; it goes last in the list. */
  reliable: boolean;
  /**
   * Only in lists that mix places (a department, Bogotá): the municipality of the contract, or
   * null when it is known only at its department ("sin municipio identificado").
   */
  municipality?: Place | null;
}

/** Whose list: a municipality (5-digit DANE code) or a department (2 digits). */
export type ListPlace =
  | { kind: 'municipality'; code: string }
  | { kind: 'department'; code: string };

interface ListPageBase {
  year: number;
  total: number;
  page: number;
  pageSize: number;
  /** 0 when the place has no contracts that year. */
  pages: number;
  items: ContractListItem[];
  /** Monthly cut the data belongs to, "AAAA-MM". */
  cut: string;
}

/** The contracts of a place signed in a year, highest value first, one page at a time. */
export type ContractListPage =
  | (ListPageBase & {
      municipality: string;
      /** Only for Bogotá (CAPITAL_DISTRICT): its contracts registered only in its department. */
      totalSinMunicipio?: number;
    })
  | (ListPageBase & {
      department: string;
      /** Contracts of the department without a municipality (the rest are in its municipalities). */
      totalSinMunicipio: number;
    });

/**
 * Bogotá is the only municipality of its department (11), so its list also has the contracts
 * registered only as Bogotá, D.C. (the department), with `municipality: null` (spec, 2026-12-06).
 * Mirrors `BOGOTA` in pipeline/src/ekou_pipeline/contract_lists.py.
 */
export const CAPITAL_DISTRICT = '11001';

/** Lists whose items say their municipality and whose header counts those without one. */
export const listMixesPlaces = (place: ListPlace) =>
  place.kind === 'department' || place.code === CAPITAL_DISTRICT;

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
