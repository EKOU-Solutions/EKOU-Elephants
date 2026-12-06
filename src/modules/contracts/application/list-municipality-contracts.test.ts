import { describe, expect, it } from 'vitest';
import { ListPageNotFound, YearOutOfWindow } from '../domain/contract-list';
import { listMunicipalityContracts } from './list-municipality-contracts';
import type { ContractReader } from './ports/contract-reader';

const item = {
  id: 'CO1.PCCNTR.1',
  source: 'secop_ii' as const,
  description: 'Obra',
  buyer: 'ALCALDIA DE PASTO',
  signed: '2026-03-01',
  currentCents: 100,
};

function reader(total: number | null, asked: string[] = []): ContractReader {
  return {
    byId: async () => null,
    index: async () => null,
    listOf: async (cut, municipality, year, offset, limit) => {
      asked.push(`${cut}/${municipality}/${year}/${offset}/${limit}`);
      return total === null ? null : { total, items: offset < total ? [item] : [] };
    },
  };
}

describe('listMunicipalityContracts', () => {
  it('returns a page of the list with its size and cut', async () => {
    const asked: string[] = [];
    const list = listMunicipalityContracts(reader(120, asked), async () => '2026-12');
    await expect(list('52001', 2026, 2)).resolves.toEqual({
      municipality: '52001',
      year: 2026,
      total: 120,
      page: 2,
      pageSize: 50,
      pages: 3,
      items: [item],
      cut: '2026-12',
    });
    expect(asked).toEqual(['2026-12/52001/2026/50/50']);
  });

  it('a municipality without contracts that year has an empty first page', async () => {
    const list = listMunicipalityContracts(reader(null), async () => '2026-12');
    const page = await list('52001', 2021, 1);
    expect([page.total, page.pages, page.items]).toEqual([0, 0, []]);
    await expect(list('52001', 2021, 2)).rejects.toBeInstanceOf(ListPageNotFound);
  });

  it('refuses a page after the last one', async () => {
    const list = listMunicipalityContracts(reader(120), async () => '2026-12');
    await expect(list('52001', 2026, 4)).rejects.toBeInstanceOf(ListPageNotFound);
  });

  it.each([2020, 2027])('refuses %i: outside the six years of the cut', async (year) => {
    const list = listMunicipalityContracts(reader(120), async () => '2026-12');
    await expect(list('52001', year, 1)).rejects.toBeInstanceOf(YearOutOfWindow);
  });
});
