import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  contractKey,
  groupOf,
  listKey,
  indexKey,
  type ObjectStore,
} from '../modules/contracts/adapters/data-worker/contracts.data-worker';
import { claves } from '../modules/mapa/adapters/worker-datos/mapa.worker-datos';
import { crearApp } from './app';
import type { Queryable } from './db';

const CUT = '2026-11';
// A group file whose bytes are this text is sent as is, not compressed: a corrupt file.
const CORRUPT = 'not gzip';
// Real contract of cut 2026-11 (docs/design/pages/contract-detail/contract.md).
const company = {
  id: 'CO1.PCCNTR.7954915',
  source: 'secop_ii',
  sourceUrl:
    'https://community.secop.gov.co/Public/Tendering/OpportunityDetail/Index?noticeUID=CO1.NTC.8249008&isFromPublicArea=True&isModal=true&asPopupView=true',
  description: 'Aunar esfuerzos para el mantenimiento rutinario de las vías rurales',
  type: 'Obra',
  isPublicWorks: true,
  procurementMethod: 'Contratación directa',
  methodJustification: 'Convenios Solidarios Regimen articulo 92 Ley 2166 de 2021',
  status: 'expired_unclosed',
  sourceStatus: 'Modificado',
  provisional: false,
  buyer: { name: 'ALCALDIA DE PASTO', taxId: '891280000' },
  supplier: { kind: 'company', name: 'JAC Mojondinoy', taxId: '800167184' },
  location: {
    municipality: { code: '52001', name: 'Pasto' },
    department: { code: '52', name: 'Nariño' },
  },
  dates: { signed: '2025-06-09', start: '2025-07-09', end: '2026-09-30', addedDays: 273 },
  amounts: {
    currentCents: 6781538313,
    initialCents: 5609556600,
    changePct: 0.2089,
    exceedsLegalAdditionLimit: false,
    reliable: true,
    paidCents: null,
  },
};
// SECOP I, natural person: no name, no document, missing figures as null.
const person = {
  ...company,
  id: '25-12-14382349-13325351',
  source: 'secop_i',
  supplier: { kind: 'natural_person' },
  dates: { signed: '2025-02-03', start: null, end: null, addedDays: null },
  amounts: { ...company.amounts, initialCents: null, changePct: null },
};

const cutFile = {
  corte: CUT,
  fechaCorte: '2026-11-07',
  publicadoEn: '2026-11-15T17:43:18Z',
  geometria: 'mgn-2025',
  fuentes: [],
};

const noDatabase: Queryable = {
  async query() {
    throw new Error('contracts must not query PostgreSQL');
  },
};

/** A published cut whose group files hold `contracts`, one per line, as the pipeline writes them. */
async function published(contracts: unknown[], cut = CUT): Promise<Record<string, string>> {
  const files: Record<string, string> = {
    [claves.puntero]: JSON.stringify({ corte: cut }),
    [claves.corte(cut)]: JSON.stringify({ ...cutFile, corte: cut }),
  };
  for (const contract of contracts) {
    const key = await contractKey(cut, (contract as { id: string }).id);
    files[key] = `${files[key] ?? ''}${JSON.stringify(contract)}\n`;
  }
  return files;
}

function app(files: Record<string, string>) {
  const read: string[] = [];
  const store: ObjectStore = {
    async get(key) {
      read.push(key);
      const text = files[key];
      if (text === undefined) return null;
      // Group files are gzip in the data Worker, like the pipeline writes them.
      return new Response(key.endsWith('.gz') && !text.startsWith(CORRUPT) ? gzipSync(text) : text);
    },
  };
  return { app: crearApp(noDatabase, store), read };
}

describe('groupOf', () => {
  // Same values as `group_of` in the pipeline (pipeline/tests/test_contracts.py computes them
  // with hashlib): if one side changes its rule, the API stops finding the contracts.
  it('matches the pipeline', async () => {
    expect(await groupOf('CO1.PCCNTR.7954915')).toBe('0bc2');
    expect(await groupOf('25-12-14382349-13325351')).toBe('0994');
  });
});

describe('GET /api/contracts/:id', () => {
  it('returns the contract with its cut and a short cache', async () => {
    const { app: api, read } = app(await published([company]));
    const res = await api.request('/api/contracts/CO1.PCCNTR.7954915');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ...company, cut: CUT });
    expect(res.headers.get('cache-control')).toBe(
      'public, max-age=300, stale-while-revalidate=86400',
    );
    // One group file per request, never the whole cut.
    expect(read.filter((k) => k.includes('/contratos/'))).toEqual([
      'datos/2026-11/contratos/0bc2.ndjson.gz',
    ]);
  });

  it('returns a natural person without name or document, and missing figures as null', async () => {
    const { app: api } = app(await published([person]));
    const res = await api.request('/api/contracts/25-12-14382349-13325351');
    expect(res.status).toBe(200);
    const body = (await res.json()) as typeof person;
    expect(body.supplier).toEqual({ kind: 'natural_person' });
    expect(body.amounts.initialCents).toBeNull();
    expect(body.dates.addedDays).toBeNull();
  });

  it('returns a contract known only at its department, without municipality', async () => {
    // TASK-11: the contracts the map counts only in a department also have a detail.
    const onlyDepartment = {
      ...company,
      location: { municipality: null, department: { code: '52', name: 'Nariño' } },
    };
    const res = await app(await published([onlyDepartment])).app.request(
      '/api/contracts/CO1.PCCNTR.7954915',
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as typeof onlyDepartment).location).toEqual(onlyDepartment.location);
  });

  it('finds a contract that is not the first line of its file', async () => {
    const files = await published([company]);
    const key = await contractKey(CUT, company.id);
    files[key] = `${JSON.stringify({ ...company, id: 'CO1.PCCNTR.1' })}\n${files[key]}`;
    const res = await app(files).app.request('/api/contracts/CO1.PCCNTR.7954915');
    expect(((await res.json()) as typeof company).id).toBe(company.id);
  });

  it('does not match a longer id that starts the same', async () => {
    const { app: api } = app(await published([{ ...company, id: 'CO1.PCCNTR.79549150' }]));
    const res = await api.request('/api/contracts/CO1.PCCNTR.7954915');
    expect(res.status).toBe(404);
  });

  it.each(['CO1.PCCNTR.404', '25-12-1-1'])(
    'answers 404 for a valid id that is not in the cut, reason unknown without an index: %s',
    async (id) => {
      const res = await app(await published([company])).app.request(`/api/contracts/${id}`);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({
        error: 'contract_not_found',
        reason: 'unknown',
        cut: CUT,
      });
    },
  );

  // The index of the cut 2026-12, as `export_contracts` writes it (measured values).
  const index = {
    windowFrom: 2021,
    windowTo: 2026,
    secopII: { maxId: 10_238_604, windowStartId: 2_100_000 },
  };
  const withIndex = async (indexText: string) => ({
    ...(await published([company], '2026-12')),
    [indexKey('2026-12')]: indexText,
  });

  it.each([
    ['CO1.PCCNTR.1500000', 'before_window'],
    ['20-12-11223344-13325351', 'before_window'],
    ['CO1.PCCNTR.10238605', 'after_cut'],
    ['27-1-1-1', 'after_cut'],
    ['CO1.PCCNTR.404404404', 'after_cut'],
    ['CO1.PCCNTR.5000000', 'unknown'],
    ['24-12-11223344-13325351', 'unknown'],
  ])('reads the index only on a miss and says why %s is missing: %s', async (id, reason) => {
    const { app: api, read } = app(await withIndex(JSON.stringify(index)));
    const res = await api.request(`/api/contracts/${id}`);
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).toEqual({
      error: 'contract_not_found',
      reason,
      cut: '2026-12',
      ...(reason === 'before_window' ? { windowFrom: 2021, windowTo: 2026 } : {}),
    });
    expect(read).toContain('datos/2026-12/contratos/indice.json');
  });

  it('does not read the index when the contract is found', async () => {
    const { app: api, read } = app(await withIndex(JSON.stringify(index)));
    const res = await api.request('/api/contracts/CO1.PCCNTR.7954915');
    expect(res.status).toBe(200);
    expect(read).not.toContain('datos/2026-12/contratos/indice.json');
  });

  it.each([
    ['is not JSON', '{'],
    ['does not fit its schema', JSON.stringify({ ...index, windowFrom: 'x' })],
    ['has its years backwards', JSON.stringify({ ...index, windowFrom: 2027 })],
  ])('answers 404 with reason unknown, never 503, if the index %s', async (_case, text) => {
    const res = await app(await withIndex(text)).app.request('/api/contracts/CO1.PCCNTR.1');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: 'contract_not_found',
      reason: 'unknown',
      cut: '2026-12',
    });
  });

  it.each([
    'abc',
    'CO1.PCCNTR.',
    'CO1.PCCNTR.12x',
    '25-12-1',
    '..%2Flatest',
    `CO1.PCCNTR.${'9'.repeat(40)}`,
  ])('answers 400 without reading any data for an invalid id: %s', async (id) => {
    const { app: api, read } = app(await published([company]));
    const res = await api.request(`/api/contracts/${id}`);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_contract_id' });
    expect(read).toEqual([]);
  });

  it('answers 503 when no cut is published', async () => {
    const res = await app({}).app.request('/api/contracts/CO1.PCCNTR.7954915');
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'corte_no_disponible' });
  });

  it('answers 503, not the data, if a natural person comes with a name', async () => {
    const leaked = { ...person, supplier: { kind: 'natural_person', name: 'NOMBRE' } };
    const res = await app(await published([leaked])).app.request(`/api/contracts/${person.id}`);
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain('NOMBRE');
  });

  it.each([
    ['a field outside the contract', { ...company, contratistaId: 'k1_abc' }],
    [
      'a zero where missing data must be null',
      { ...company, dates: { ...company.dates, addedDays: 0 } },
    ],
  ])('answers 503 if the published line has %s', async (_case, contract) => {
    const res = await app(await published([contract])).app.request(
      '/api/contracts/CO1.PCCNTR.7954915',
    );
    expect(res.status).toBe(503);
  });

  it.each(['javascript:alert(1)', 'http://www.contratos.gov.co/x', 'https://'])(
    'returns the contract without a link if the published link is %s',
    async (sourceUrl) => {
      const res = await app(await published([{ ...company, sourceUrl }])).app.request(
        '/api/contracts/CO1.PCCNTR.7954915',
      );
      expect(res.status).toBe(200);
      expect(((await res.json()) as { sourceUrl: unknown }).sourceUrl).toBeNull();
    },
  );

  it('answers 503 if the group file is not gzip', async () => {
    const files = await published([]);
    files[await contractKey(CUT, company.id)] = `${CORRUPT} ${JSON.stringify(company)}\n`;
    const res = await app(files).app.request('/api/contracts/CO1.PCCNTR.7954915');
    expect(res.status).toBe(503);
  });

  it('answers 503 if the published line is not JSON', async () => {
    const files = await published([]);
    files[await contractKey(CUT, company.id)] = `{"id":"${company.id}",oops\n`;
    const res = await app(files).app.request('/api/contracts/CO1.PCCNTR.7954915');
    expect(res.status).toBe(503);
  });
});

it('serves the published review and rejects inconsistent evidence', async () => {
  const signals = {
    participation: 'single',
    bidders: 1,
    value: 'below',
    term: 'below',
    initialDays: 176,
    extensionDays: 273,
  };
  const reviewed = { ...company, procurementMethod: 'Licitación pública', signals };
  const url = `/api/contracts/${company.id}`;
  const result = await app(await published([reviewed])).app.request(url);
  expect(await result.json()).toMatchObject({ signals, cut: CUT });
  const invalid = { ...reviewed, signals: { ...signals, bidders: 2 } };
  expect((await app(await published([invalid])).app.request(url)).status).toBe(503);
});

describe('GET /api/contracts?municipality=&year=&page=', () => {
  const pasto = { kind: 'municipality', code: '52001' } as const;
  const row = (n: number) => ({
    id: `CO1.PCCNTR.${n}`,
    source: 'secop_ii',
    description: `Contrato ${n}`,
    buyer: 'ALCALDIA DE PASTO',
    signed: '2026-03-01',
    currentCents: 1_000_000 - n,
    reliable: true,
  });
  /** The list of Pasto in 2026 as the pipeline writes it: a header, then one contract per line. */
  function withList(total: number, chunk = 0, rows: object[] = [row(1), row(2)]) {
    return {
      [claves.puntero]: JSON.stringify({ corte: CUT }),
      [claves.corte(CUT)]: JSON.stringify(cutFile),
      [listKey(CUT, pasto, 2026, chunk)]:
        `${[JSON.stringify({ total }), ...rows.map((r) => JSON.stringify(r))].join('\n')}\n`,
    };
  }

  it('returns the first page with the size of the list, from one file', async () => {
    const { app: api, read } = app(withList(2));
    const res = await api.request('/api/contracts?municipality=52001&year=2026');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      municipality: '52001',
      year: 2026,
      total: 2,
      page: 1,
      pageSize: 50,
      pages: 1,
      items: [row(1), row(2)],
      cut: CUT,
    });
    expect(res.headers.get('cache-control')).toBe(
      'public, max-age=300, stale-while-revalidate=86400',
    );
    expect(read.filter((k) => k.includes('/listas-contratos/'))).toEqual([
      'datos/2026-11/listas-contratos/52001/2026-0.ndjson.gz',
    ]);
  });

  it('reads page 41 from the second file of 2,000 contracts', async () => {
    const rows = Array.from({ length: 60 }, (_, i) => row(2000 + i));
    const { app: api, read } = app(withList(2060, 1, rows));
    const res = await api.request('/api/contracts?municipality=52001&year=2026&page=41');
    const body = (await res.json()) as { items: { id: string }[]; pages: number };
    expect(body.pages).toBe(42);
    expect(body.items.map((i) => i.id)).toEqual(rows.slice(0, 50).map((r) => r.id));
    expect(read.filter((k) => k.includes('/listas-contratos/'))).toEqual([
      'datos/2026-11/listas-contratos/52001/2026-1.ndjson.gz',
    ]);
  });

  it('returns an unreliable value with its flag, and only an unknown value as null', async () => {
    const rows = [
      row(1),
      { ...row(2), reliable: false },
      { ...row(3), currentCents: null, reliable: false },
    ];
    const res = await app(withList(3, 0, rows)).app.request(
      '/api/contracts?municipality=52001&year=2026',
    );
    const body = (await res.json()) as {
      items: { currentCents: number | null; reliable: boolean }[];
    };
    expect(body.items.map((i) => [i.currentCents, i.reliable])).toEqual([
      [999_999, true],
      [999_998, false],
      [null, false],
    ]);
    expect(body).not.toHaveProperty('totalSinMunicipio');
  });

  it('Bogotá also lists its contracts registered only in its department', async () => {
    const bogota = { kind: 'municipality', code: '11001' } as const;
    const place = { code: '11001', name: 'Bogotá, D.C.' };
    const rows = [
      { ...row(1), municipality: null },
      { ...row(2), municipality: place },
    ];
    const files = {
      ...withList(0),
      [listKey(CUT, bogota, 2026, 0)]: `${[
        JSON.stringify({ total: 2, totalSinMunicipio: 1 }),
        ...rows.map((r) => JSON.stringify(r)),
      ].join('\n')}\n`,
    };
    const res = await app(files).app.request('/api/contracts?municipality=11001&year=2026');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      municipality: '11001',
      total: 2,
      totalSinMunicipio: 1,
      items: rows,
    });
  });

  it('a municipality without contracts that year has an empty list', async () => {
    const res = await app(withList(2)).app.request('/api/contracts?municipality=05001&year=2026');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ total: 0, pages: 0, items: [] });
  });

  it('answers 404 for a page after the last one', async () => {
    const res = await app(withList(2)).app.request(
      '/api/contracts?municipality=52001&year=2026&page=2',
    );
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'page_not_found' });
  });

  it('answers 400 with the published years for a year outside them', async () => {
    const res = await app(withList(2)).app.request('/api/contracts?municipality=52001&year=2020');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'year_out_of_window', from: 2021, to: 2026 });
  });

  it.each([
    'municipality=520&year=2026',
    'municipality=52001',
    'municipality=52001&year=26',
    'municipality=52001&year=2026&page=0',
    'municipality=..%2F..&year=2026',
    'municipality=52001&department=52&year=2026',
  ])('answers 400 without reading any data for %s', async (query) => {
    const { app: api, read } = app(withList(2));
    const res = await api.request(`/api/contracts?${query}`);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_list_query' });
    expect(read).toEqual([]);
  });

  it('answers 503, not the data, if a row has a field outside the list', async () => {
    const leaked = { ...row(1), supplier: 'NOMBRE' };
    const res = await app(withList(1, 0, [leaked])).app.request(
      '/api/contracts?municipality=52001&year=2026',
    );
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain('NOMBRE');
  });
});

describe('GET /api/contracts?department=&year=&page=', () => {
  const narino = { kind: 'department', code: '52' } as const;
  const pasto = { code: '52001', name: 'Pasto' };
  const row = (n: number, municipality: typeof pasto | null) => ({
    id: `CO1.PCCNTR.${n}`,
    source: 'secop_ii',
    description: `Contrato ${n}`,
    buyer: 'GOBERNACION DE NARIÑO',
    signed: '2026-03-01',
    currentCents: 1_000_000 - n,
    reliable: true,
    municipality,
  });
  const rows = [row(1, pasto), row(2, null)];
  function withList(header: object = { total: 2, totalSinMunicipio: 1 }, items: object[] = rows) {
    return {
      [claves.puntero]: JSON.stringify({ corte: CUT }),
      [claves.corte(CUT)]: JSON.stringify(cutFile),
      [listKey(CUT, narino, 2026, 0)]:
        `${[JSON.stringify(header), ...items.map((r) => JSON.stringify(r))].join('\n')}\n`,
    };
  }

  it('returns the department list with its contracts without municipality, from one file', async () => {
    const { app: api, read } = app(withList());
    const res = await api.request('/api/contracts?department=52&year=2026');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      department: '52',
      year: 2026,
      total: 2,
      totalSinMunicipio: 1,
      page: 1,
      pageSize: 50,
      pages: 1,
      items: rows,
      cut: CUT,
    });
    expect(res.headers.get('cache-control')).toBe(
      'public, max-age=300, stale-while-revalidate=86400',
    );
    expect(read.filter((k) => k.includes('/listas-contratos/'))).toEqual([
      'datos/2026-11/listas-contratos/departamento/52/2026-0.ndjson.gz',
    ]);
  });

  it('a department without contracts that year has an empty list', async () => {
    const res = await app(withList()).app.request('/api/contracts?department=05&year=2026');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ total: 0, totalSinMunicipio: 0, pages: 0, items: [] });
  });

  it('answers 404 for a page after the last one and 400 for a year outside the cut', async () => {
    const api = app(withList()).app;
    const after = await api.request('/api/contracts?department=52&year=2026&page=2');
    expect(after.status).toBe(404);
    expect(await after.json()).toEqual({ error: 'page_not_found' });
    const before = await api.request('/api/contracts?department=52&year=2020');
    expect(before.status).toBe(400);
    expect(await before.json()).toEqual({ error: 'year_out_of_window', from: 2021, to: 2026 });
  });

  it.each([
    'department=5&year=2026',
    'department=520&year=2026',
    'department=52',
    'department=52&year=2026&page=0',
    'department=..&year=2026',
    'year=2026',
  ])('answers 400 without reading any data for %s', async (query) => {
    const { app: api, read } = app(withList());
    const res = await api.request(`/api/contracts?${query}`);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_list_query' });
    expect(read).toEqual([]);
  });

  it.each([
    ['a header without the contracts without municipality', { total: 2 }, rows],
    ['more without municipality than in the list', { total: 2, totalSinMunicipio: 3 }, rows],
    ['a row without its municipality', undefined, [{ ...row(1, pasto), municipality: undefined }]],
    ['a row with a field outside the list', undefined, [{ ...row(1, pasto), supplier: 'NOMBRE' }]],
  ])('answers 503, not the data, for %s', async (_case, header, items) => {
    const res = await app(withList(header, items)).app.request(
      '/api/contracts?department=52&year=2026',
    );
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain('NOMBRE');
  });
});
