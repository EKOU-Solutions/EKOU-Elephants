import type { ContractIndex, ContractRecord } from '../../domain/contract';
import type { ContractListItem, ListPlace } from '../../domain/contract-list';

/** Output port: where the published contracts live (the data Worker in production). */
export interface ContractReader {
  /** The contract `id` of the cut `cut`, or null if that cut does not have it. */
  byId(cut: string, id: string): Promise<ContractRecord | null>;
  /**
   * The contracts `offset` to `offset + limit` of the list of `place` in `year`, the size of the
   * list and, in lists that mix places, how many have no municipality; null if the cut has no list
   * for them (no contracts that year).
   */
  listOf(
    cut: string,
    place: ListPlace,
    year: number,
    offset: number,
    limit: number,
  ): Promise<{ total: number; totalSinMunicipio?: number; items: ContractListItem[] } | null>;

  /**
   * What the cut publishes about its ids, to say why a contract is missing. Null when the cut does
   * not have it or it cannot be read: a missing index never fails the request.
   */
  index(cut: string): Promise<ContractIndex | null>;
}
