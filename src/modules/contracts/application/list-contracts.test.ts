import { describe, expect, it } from 'vitest';
import { type ListPlace, ListPageNotFound, YearOutOfWindow } from '../domain/contract-list';
import { listContracts } from './list-contracts';
import type { ContractReader } from './ports/contract-reader';

const item = {
  id: 'CO1.PCCNTR.1',
  source: 'secop_ii' as const,
  description: 'Obra',
  buyer: 'ALCALDIA DE PASTO',
  signed: '2026-03-01',
  currentCents: 100,
  reliable: true,
};

const pasto: ListPlace = { kind: 'municipality', code: '52001' };
const narino: ListPlace = { kind: 'department', code: '52' };
const bogota: ListPlace = { kind: 'municipality', code: '11001' };

function reader(
  total: number | null,
  asked: string[] = [],
  totalSinMunicipio?: number,
): ContractReader {
  return {
    byId: async () => null,
    index: async () => null,
    listOf: async (cut, place, year, offset, limit) => {
      asked.push(`${cut}/${place.kind}/${place.code}/${year}/${offset}/${limit}`);
      if (total === null) return null;
      return {
        total,
        ...(totalSinMunicipio === undefined ? {} : { totalSinMunicipio }),
        items: offset < total ? [item] : [],
      };
    },
  };
}

describe('listContracts', () => {
  it('returns a page of the list of a municipality with its size and cut', async () => {
    const asked: string[] = [];
    const list = listContracts(reader(120, asked), async () => '2026-12');
    await expect(list(pasto, 2026, 2)).resolves.toEqual({
      municipality: '52001',
      year: 2026,
      total: 120,
      page: 2,
      pageSize: 50,
      pages: 3,
      items: [item],
      cut: '2026-12',
    });
    expect(asked).toEqual(['2026-12/municipality/52001/2026/50/50']);
  });

  it('returns the list of a department with the contracts without municipality', async () => {
    const list = listContracts(reader(4290 + 38_056, [], 4290), async () => '2026-12');
    const page = await list(narino, 2026, 1);
    expect(page).toMatchObject({ department: '52', total: 42_346, totalSinMunicipio: 4290 });
    expect(page).not.toHaveProperty('municipality');
  });

  it('says how many contracts of Bogotá are registered only in its department', async () => {
    const list = listContracts(reader(10, [], 3), async () => '2026-12');
    await expect(list(bogota, 2026, 1)).resolves.toMatchObject({
      municipality: '11001',
      total: 10,
      totalSinMunicipio: 3,
    });
    // Empty lists too: the page always gets the number it shows.
    const empty = listContracts(reader(null), async () => '2026-12');
    await expect(empty(bogota, 2026, 1)).resolves.toMatchObject({ totalSinMunicipio: 0 });
    await expect(empty(narino, 2026, 1)).resolves.toMatchObject({ totalSinMunicipio: 0 });
    await expect(empty(pasto, 2026, 1)).resolves.not.toHaveProperty('totalSinMunicipio');
  });

  it('a place without contracts that year has an empty first page', async () => {
    const list = listContracts(reader(null), async () => '2026-12');
    const page = await list(pasto, 2021, 1);
    expect([page.total, page.pages, page.items]).toEqual([0, 0, []]);
    await expect(list(pasto, 2021, 2)).rejects.toBeInstanceOf(ListPageNotFound);
  });

  it('refuses a page after the last one', async () => {
    const list = listContracts(reader(120), async () => '2026-12');
    await expect(list(pasto, 2026, 4)).rejects.toBeInstanceOf(ListPageNotFound);
  });

  it.each([2020, 2027])('refuses %i: outside the six years of the cut', async (year) => {
    const list = listContracts(reader(120), async () => '2026-12');
    await expect(list(narino, year, 1)).rejects.toBeInstanceOf(YearOutOfWindow);
  });
});
