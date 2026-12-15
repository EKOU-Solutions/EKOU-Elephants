import { z } from 'zod';
import type { ContractReader } from '../../application/ports/contract-reader';
import {
  ContractDataUnavailable,
  type ContractIndex,
  type ContractRecord,
} from '../../domain/contract';
import { type ContractListItem, type ListPlace, listMixesPlaces } from '../../domain/contract-list';

/** Read files by key, so tests can use an in-memory fake instead of the data Worker. */
export interface ObjectStore {
  // `text` too: the same store gives the map module the published cut.
  get(
    key: string,
  ): Promise<{ text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer> } | null>;
}

/**
 * The data Worker holds at most 20,000 files on the free plan, so the pipeline publishes the
 * contracts in GROUPS files (`ekou-pipeline export-contracts`, pipeline/src/ekou_pipeline/contracts.py).
 * These rules mirror the pipeline and must change together with it:
 *
 * - The file of a contract comes from its id alone: the first 16 bits of its SHA-256, scaled to
 *   GROUPS, in hex. Only the current cut carries contracts, to stay under the file limit of the
 *   data Worker on the free plan.
 * - A file is gzip: one contract per line, and every line starts with `{"id":"<id>",`.
 * - The contracts of the map window are published (the cut year and the five previous ones,
 *   dbt var `anios_ventana`). An older id is not in its group: 404, like an id that does not exist.
 * - Beside the groups, `indice.json` says what the cut knows about its ids: the window
 *   (`windowFrom`, `windowTo`) and, for the sequential SECOP II ids, the largest one (`maxId`) and
 *   the 1st percentile of the window's first year (`windowStartId`). It is read only on a miss, to
 *   tell an id older than the window from one newer than the cut; if it is missing or does not fit
 *   its schema, the reason is `unknown` and the request does not fail.
 */
const GROUPS = 4_096;

export async function groupOf(id: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)));
  const prefix = ((hash[0] ?? 0) << 8) | (hash[1] ?? 0);
  return Math.floor((prefix * GROUPS) / 65_536)
    .toString(16)
    .padStart(4, '0');
}

export async function contractKey(cut: string, id: string): Promise<string> {
  return `datos/${cut}/contratos/${await groupOf(id)}.ndjson.gz`;
}

export const indexKey = (cut: string) => `datos/${cut}/contratos/indice.json`;

const year = z.number().int().min(2000).max(2100);
const secopIIId = z.number().int().nonnegative().nullable();
// Not strict: the pipeline may add fields to the index without breaking the API.
const indexSchema: z.ZodType<ContractIndex> = z
  .object({
    windowFrom: year,
    windowTo: year,
    secopII: z.object({ maxId: secopIIId, windowStartId: secopIIId }),
  })
  .refine((index) => index.windowFrom <= index.windowTo);

const place = (code: RegExp) =>
  z.object({ code: z.string().regex(code), name: z.string().min(1) }).strict();
const cents = z.number().int().nonnegative().nullable();

// Strict on purpose: a natural person with a name or a document fails the schema, so the API
// answers 503 instead of showing it (TASK-08).
const supplier = z.discriminatedUnion('kind', [
  z
    .object({ kind: z.literal('company'), name: z.string().min(1), taxId: z.string().nullable() })
    .strict(),
  z.object({ kind: z.literal('natural_person') }).strict(),
  z.object({ kind: z.literal('unknown') }).strict(),
]);

const signalsSchema = z
  .object({
    participation: z.enum(['single', 'multiple', 'missing', 'not_applicable']),
    bidders: z.number().int().positive().nullable(),
    value: z.enum(['near', 'above', 'below', 'missing', 'not_applicable']),
    term: z.enum(['extended', 'below', 'missing', 'not_applicable']),
    initialDays: z.number().int().positive().nullable(),
    extensionDays: z.number().int().nonnegative().nullable(),
  })
  .strict()
  .refine((s) => {
    const participation =
      s.bidders === null
        ? ['missing', 'not_applicable'].includes(s.participation)
        : s.participation === (s.bidders === 1 ? 'single' : 'multiple');
    const term =
      s.initialDays === null || s.extensionDays === null
        ? s.initialDays === null &&
          s.extensionDays === null &&
          ['missing', 'not_applicable'].includes(s.term)
        : s.term === (s.extensionDays > 2 * s.initialDays ? 'extended' : 'below');
    return participation && term;
  });
const contractSchema: z.ZodType<ContractRecord> = z
  .object({
    signals: signalsSchema.optional(),
    id: z.string().min(1),
    source: z.enum(['secop_i', 'secop_ii']),
    // A link the page cannot use is "no link": it must not hide the whole contract behind a 503.
    sourceUrl: z
      .url({ protocol: /^https$/ })
      .nullable()
      .catch(null),
    description: z.string().min(1).nullable(),
    type: z.string().nullable(),
    isPublicWorks: z.boolean(),
    procurementMethod: z.string().nullable(),
    methodJustification: z.string().nullable(),
    status: z.enum(['not_started', 'active', 'suspended', 'finished', 'expired_unclosed']),
    sourceStatus: z.string().nullable(),
    provisional: z.boolean(),
    buyer: z.object({ name: z.string().min(1), taxId: z.string().nullable() }).strict(),
    supplier,
    // A null municipality: the contract is known only at its department (TASK-11).
    location: z
      .object({ municipality: place(/^\d{5}$/).nullable(), department: place(/^\d{2}$/) })
      .strict(),
    dates: z
      .object({
        signed: z.iso.date(),
        start: z.iso.date().nullable(),
        end: z.iso.date().nullable(),
        addedDays: z.number().int().positive().nullable(),
      })
      .strict(),
    amounts: z
      .object({
        currentCents: cents,
        initialCents: cents,
        changePct: z.number().nullable(),
        exceedsLegalAdditionLimit: z.boolean(),
        reliable: z.boolean(),
        paidCents: cents,
      })
      .strict(),
  })
  .strict()
  .refine(({ signals, amounts, dates, isPublicWorks, source }) => {
    if (!signals) return true;
    if (
      !isPublicWorks ||
      (source === 'secop_i' &&
        (signals.participation !== 'not_applicable' || signals.term !== 'not_applicable'))
    )
      return false;
    if (
      signals.extensionDays !== null &&
      (dates.start === null ||
        dates.end === null ||
        signals.extensionDays !== (dates.addedDays ?? 0))
    )
      return false;
    if (signals.value === 'missing' || signals.value === 'not_applicable') return true;
    return amounts.reliable && !!amounts.initialCents && amounts.currentCents !== null;
  });

/**
 * Lists by municipality and by department (TASK-11, `ekou-pipeline export-contracts`,
 * pipeline/src/ekou_pipeline/contract_lists.py). Also mirrors the pipeline:
 *
 * - `datos/<cut>/listas-contratos/<municipality>/<year>-<chunk>.ndjson.gz` and
 *   `datos/<cut>/listas-contratos/departamento/<department>/<year>-<chunk>.ndjson.gz`, LIST_CHUNK
 *   contracts per file, highest value first. A place without contracts that year has no file.
 * - Every file starts with `{"total":<contracts of the list>}`, then one contract per line. Lists
 *   that mix places (a department, Bogotá) add `totalSinMunicipio` to the header and
 *   `municipality` (a place or null) to every item.
 */
const LIST_CHUNK = 2_000;

export function listKey(cut: string, place: ListPlace, year: number, chunk: number): string {
  const folder = place.kind === 'department' ? `departamento/${place.code}` : place.code;
  return `datos/${cut}/listas-contratos/${folder}/${year}-${chunk}.ndjson.gz`;
}

const listItemFields = {
  id: z.string().min(1),
  source: z.enum(['secop_i', 'secop_ii']),
  description: z.string().min(1).nullable(),
  buyer: z.string().min(1),
  signed: z.iso.date(),
  currentCents: cents,
  reliable: z.boolean(),
};
const listItemSchema: z.ZodType<ContractListItem> = z.object(listItemFields).strict();
const mixedListItemSchema: z.ZodType<ContractListItem> = z
  .object({ ...listItemFields, municipality: place(/^\d{5}$/).nullable() })
  .strict();

const listHeaderSchema = z.object({ total: z.number().int().positive() }).strict();
const mixedListHeaderSchema = z
  .object({
    total: z.number().int().positive(),
    totalSinMunicipio: z.number().int().nonnegative(),
  })
  .strict()
  .refine((header) => header.totalSinMunicipio <= header.total);

function parseLine<T>(line: string | undefined, schema: z.ZodType<T>, key: string): T {
  let raw: unknown;
  try {
    raw = JSON.parse(line ?? '');
  } catch {
    throw new ContractDataUnavailable(`${key} has a line that is not JSON`);
  }
  const result = schema.safeParse(raw);
  // The key only: the content of the line never goes to the logs.
  if (!result.success) throw new ContractDataUnavailable(`${key} fails the contract`);
  return result.data;
}

/** The text of a gzip group file. Native code in the Worker: about a millisecond per group. */
async function gunzip(bytes: ArrayBuffer, key: string): Promise<string> {
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).text();
  } catch {
    throw new ContractDataUnavailable(`${key} is not a valid gzip file`);
  }
}

/** The line of `id` in a group file, or null. Only that line is parsed, not the whole file. */
function lineOf(text: string, id: string): string | null {
  const prefix = `{"id":${JSON.stringify(id)},`;
  let start = 0;
  if (!text.startsWith(prefix)) {
    const found = text.indexOf(`\n${prefix}`);
    if (found === -1) return null;
    start = found + 1;
  }
  const end = text.indexOf('\n', start);
  return text.slice(start, end === -1 ? undefined : end);
}

export function contractsFromData(store: ObjectStore): ContractReader {
  async function readList(key: string): Promise<string[] | null> {
    const file = await store.get(key);
    if (!file) return null;
    return (await gunzip(await file.arrayBuffer(), key)).trimEnd().split('\n');
  }

  return {
    async listOf(cut, place, year, offset, limit) {
      const mixed = listMixesPlaces(place);
      const headerSchema: z.ZodType<{ total: number; totalSinMunicipio?: number }> = mixed
        ? mixedListHeaderSchema
        : listHeaderSchema;
      const itemSchema = mixed ? mixedListItemSchema : listItemSchema;
      const chunk = Math.floor(offset / LIST_CHUNK);
      const key = listKey(cut, place, year, chunk);
      const lines = await readList(key);
      if (!lines) {
        // Past the last file: the size of the list comes from the first one.
        if (chunk === 0) return null;
        const firstKey = listKey(cut, place, year, 0);
        const first = await readList(firstKey);
        if (!first) return null;
        return { ...parseLine(first[0], headerSchema, firstKey), items: [] };
      }
      const header = parseLine(lines[0], headerSchema, key);
      // Only the lines of the page are parsed, never the whole file.
      const start = 1 + (offset % LIST_CHUNK);
      const items = lines
        .slice(start, start + limit)
        .map((line) => parseLine(line, itemSchema, key));
      return { ...header, items };
    },

    async byId(cut, id) {
      const key = await contractKey(cut, id);
      const file = await store.get(key);
      if (!file) return null;
      const line = lineOf(await gunzip(await file.arrayBuffer(), key), id);
      if (line === null) return null;
      let raw: unknown;
      try {
        raw = JSON.parse(line);
      } catch {
        throw new ContractDataUnavailable(`${key} has a line that is not JSON`);
      }
      const result = contractSchema.safeParse(raw);
      // The key only: the content of the line never goes to the logs.
      if (!result.success) throw new ContractDataUnavailable(`${key} fails the contract`);
      return result.data;
    },
    async index(cut) {
      try {
        const file = await store.get(indexKey(cut));
        if (!file) return null;
        const result = indexSchema.safeParse(JSON.parse(await file.text()));
        return result.success ? result.data : null;
      } catch {
        return null;
      }
    },
  };
}
