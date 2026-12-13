import type { ContractIndex, ContractRecord } from '../../domain/contract';

/** Output port: where the published contracts live (the data Worker in production). */
export interface ContractReader {
  /** The contract `id` of the cut `cut`, or null if that cut does not have it. */
  byId(cut: string, id: string): Promise<ContractRecord | null>;
  /**
   * What the cut publishes about its ids, to say why a contract is missing. Null when the cut does
   * not have it or it cannot be read: a missing index never fails the request.
   */
  index(cut: string): Promise<ContractIndex | null>;
}
