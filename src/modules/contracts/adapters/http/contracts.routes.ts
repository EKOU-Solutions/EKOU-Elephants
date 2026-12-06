import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { CONTRACT_ID, type ContractDetail } from '../../domain/contract';
import type { ContractListPage, ListPlace } from '../../domain/contract-list';

const params = z.object({ id: z.string().max(40).regex(CONTRACT_ID) });
// A municipality (5-digit DANE code) or a department (2 digits), never both.
const listQuery = z
  .object({
    municipality: z
      .string()
      .regex(/^\d{5}$/)
      .optional(),
    department: z
      .string()
      .regex(/^\d{2}$/)
      .optional(),
    year: z
      .string()
      .regex(/^\d{4}$/)
      .transform(Number),
    page: z
      .string()
      .regex(/^[1-9]\d{0,4}$/)
      .transform(Number)
      .default(1),
  })
  .refine((query) => (query.municipality === undefined) !== (query.department === undefined));

// Cut data changes once a month: short cache, long revalidation (contract.md).
const CACHE_CUT = 'public, max-age=300, stale-while-revalidate=86400';

export interface ContractUseCases {
  getContractDetail: (id: string) => Promise<ContractDetail>;
  listContracts: (place: ListPlace, year: number, page: number) => Promise<ContractListPage>;
}

export function contractsRoutes(useCases: ContractUseCases) {
  return new Hono()
    .get(
      // The contracts of a municipality or a department in a signing year, highest value first
      // (TASK-11).
      '/',
      zValidator('query', listQuery, (result, c) => {
        if (!result.success) return c.json({ error: 'invalid_list_query' }, 400);
      }),
      async (c) => {
        const { municipality, department, year, page } = c.req.valid('query');
        const place: ListPlace =
          department === undefined
            ? { kind: 'municipality', code: municipality ?? '' }
            : { kind: 'department', code: department };
        const list = await useCases.listContracts(place, year, page);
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
