import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { CONTRACT_ID, type ContractDetail } from '../../domain/contract';
import type { ContractListPage } from '../../domain/contract-list';

const params = z.object({ id: z.string().max(40).regex(CONTRACT_ID) });
const listQuery = z.object({
  municipality: z.string().regex(/^\d{5}$/),
  year: z
    .string()
    .regex(/^\d{4}$/)
    .transform(Number),
  page: z
    .string()
    .regex(/^[1-9]\d{0,4}$/)
    .transform(Number)
    .default(1),
});

// Cut data changes once a month: short cache, long revalidation (contract.md).
const CACHE_CUT = 'public, max-age=300, stale-while-revalidate=86400';

export interface ContractUseCases {
  getContractDetail: (id: string) => Promise<ContractDetail>;
  listMunicipalityContracts: (
    municipality: string,
    year: number,
    page: number,
  ) => Promise<ContractListPage>;
}

export function contractsRoutes(useCases: ContractUseCases) {
  return new Hono()
    .get(
      // The contracts of a municipality in a signing year, highest value first (TASK-11).
      '/',
      zValidator('query', listQuery, (result, c) => {
        if (!result.success) return c.json({ error: 'invalid_list_query' }, 400);
      }),
      async (c) => {
        const { municipality, year, page } = c.req.valid('query');
        const list = await useCases.listMunicipalityContracts(municipality, year, page);
        c.header('Cache-Control', CACHE_CUT);
        return c.json(list);
      },
    )
    .get(
      '/:id',
      zValidator('param', params, (result, c) => {
        if (!result.success) return c.json({ error: 'invalid_contract_id' }, 400);
      }),
      async (c) => {
        const contract = await useCases.getContractDetail(c.req.valid('param').id);
        c.header('Cache-Control', CACHE_CUT);
        return c.json(contract);
      },
    );
}
