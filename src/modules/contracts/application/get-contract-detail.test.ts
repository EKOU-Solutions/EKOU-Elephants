import { describe, expect, it } from 'vitest';
import {
  type ContractIndex,
  ContractNotFound,
  type ContractRecord,
  notFoundReason,
} from '../domain/contract';
import { getContractDetail } from './get-contract-detail';
import type { ContractReader } from './ports/contract-reader';

const contract = { id: 'CO1.PCCNTR.7954915' } as ContractRecord;

/** Measured on the cut 2026-12 (contract.md, «Errores»). */
const INDEX: ContractIndex = {
  windowFrom: 2021,
  windowTo: 2026,
  secopII: { maxId: 10_238_604, windowStartId: 2_100_000 },
};

const missing = (index: ContractReader['index']): ContractReader => ({
  byId: async () => null,
  listOf: async () => null,
  index,
});

describe('getContractDetail', () => {
  it('returns the contract with the cut it was read from, without reading the index', async () => {
    const asked: string[] = [];
    const get = getContractDetail(
      {
        byId: async (cut, id) => {
          asked.push(`${cut}/${id}`);
          return contract;
        },
        listOf: async () => null,
        index: async () => {
          throw new Error('the index is read only on a miss');
        },
      },
      async () => '2026-11',
    );
    await expect(get(contract.id)).resolves.toEqual({ ...contract, cut: '2026-11' });
    expect(asked).toEqual(['2026-11/CO1.PCCNTR.7954915']);
  });

  it('throws ContractNotFound with the reason and the window when the cut does not have it', async () => {
    const get = getContractDetail(
      missing(async () => INDEX),
      async () => '2026-12',
    );
    const error = await get('CO1.PCCNTR.1500000').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ContractNotFound);
    expect((error as ContractNotFound).detail).toEqual({
      reason: 'before_window',
      cut: '2026-12',
      window: { from: 2021, to: 2026 },
    });
    await expect(get('CO1.PCCNTR.10238605')).rejects.toMatchObject({
      detail: { reason: 'after_cut', cut: '2026-12' },
    });
  });

  it('never fails because of the index: missing or broken, the reason is unknown', async () => {
    for (const index of [async () => null, async () => Promise.reject(new Error('broken'))]) {
      const get = getContractDetail(missing(index), async () => '2026-12');
      await expect(get('CO1.PCCNTR.1')).rejects.toMatchObject({
        detail: { reason: 'unknown', cut: '2026-12' },
      });
    }
  });
});

describe('notFoundReason', () => {
  it.each([
    // SECOP II: the ids are sequential.
    ['CO1.PCCNTR.10238605', 'after_cut'],
    ['CO1.PCCNTR.10238604', 'unknown'], // the largest id of the cut: in range
    ['CO1.PCCNTR.5000000', 'unknown'],
    ['CO1.PCCNTR.2100000', 'unknown'],
    ['CO1.PCCNTR.2099999', 'before_window'],
    ['CO12.PCCNTR.1', 'unknown'], // another prefix: its numbering is not measured
    // SECOP I: the id starts with the two-digit year of the process.
    ['20-12-11223344-1', 'before_window'],
    ['07-1-1-1', 'before_window'],
    ['21-12-11223344-1', 'unknown'],
    ['26-12-11223344-1', 'unknown'],
    ['27-12-11223344-1', 'after_cut'],
    ['99-12-11223344-1', 'unknown'], // far after the cut: says nothing
    ['2021-12-1-1', 'unknown'], // not a two-digit year
  ])('%s → %s', (id, reason) => {
    expect(notFoundReason(id, INDEX)).toBe(reason);
  });

  it('is unknown without an index, or without SECOP II bounds', () => {
    expect(notFoundReason('CO1.PCCNTR.1', null)).toBe('unknown');
    const noSecopII = { ...INDEX, secopII: { maxId: null, windowStartId: null } };
    expect(notFoundReason('CO1.PCCNTR.1', noSecopII)).toBe('unknown');
    expect(notFoundReason('CO1.PCCNTR.99999999', noSecopII)).toBe('unknown');
  });
});
