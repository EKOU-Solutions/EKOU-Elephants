import type { ContractIndex, ContractRecord } from '../../domain/contract';
import type { ContractListItem } from '../../domain/contract-list';

/** Output port: where the published contracts live (the data Worker in production). */
export interface ContractReader {
  /** The contract `id` of the cut `cut`, or null if that cut does not have it. */
  byId(cut: string, id: string): Promise<ContractRecord | null>;
  /**
   * The contracts `offset` to `offset + limit` of the list of `municipality` in `year`, and the
   * size of the list; null if the cut has no list for them (no contracts that year).
   */
  listOf(
    cut: string,
    municipality: string,
    year: number,
    offset: number,
    limit: number,
  ): Promise<{ total: number; items: ContractListItem[] } | null>;

  /**
   * What the cut publishes about its ids, to say why a contract is missing. Null when the cut does
   * not have it or it cannot be read: a missing index never fails the request.
   */
  index(cut: string): Promise<ContractIndex | null>;
}
