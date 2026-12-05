import {
  type ContractDetail,
  ContractNotFound,
  type NotFoundDetail,
  notFoundReason,
} from '../domain/contract';
import type { ContractReader } from './ports/contract-reader';

/** `currentCut` answers which monthly cut is published ("AAAA-MM"); it rejects if there is none. */
export function getContractDetail(reader: ContractReader, currentCut: () => Promise<string>) {
  return async (id: string): Promise<ContractDetail> => {
    const cut = await currentCut();
    const contract = await reader.byId(cut, id);
    if (contract) return { ...contract, cut };
    // Only on a miss: the index says whether the id looks older than the window or newer than the cut.
    const index = await reader.index(cut).catch(() => null);
    const reason = notFoundReason(id, index);
    const detail: NotFoundDetail = { reason, cut };
    if (reason === 'before_window' && index)
      detail.window = { from: index.windowFrom, to: index.windowTo };
    throw new ContractNotFound(id, detail);
  };
}
