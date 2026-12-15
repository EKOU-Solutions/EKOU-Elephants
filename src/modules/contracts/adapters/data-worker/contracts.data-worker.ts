import { z } from 'zod';
import type { ContractReader } from '../../application/ports/contract-reader';
import {
  ContractDataUnavailable,
  type ContractIndex,
  type ContractRecord,
} from '../../domain/contract';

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
    location: z.object({ municipality: place(/^\d{5}$/), department: place(/^\d{2}$/) }).strict(),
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
  return {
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
