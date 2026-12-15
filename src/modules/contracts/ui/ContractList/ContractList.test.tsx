import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ContractListPage } from '../../domain/contract-list';
import {
  bogotaDepartmentRow,
  narinoNoMunicipalityRow,
  sanCarlosLargest,
} from '../ContractRow/ContractRow.fixtures';
import { ContractListView } from './ContractList';
import { firstPage, samplePage } from './ContractList.fixtures';
import { type ListState, loadList } from './loadList';

const query = { code: '23678', year: 2026, expected: 120 };
const signal = new AbortController().signal;

describe('loadList', () => {
  it('reads only existing pages in order, even with an oversized link', async () => {
    const asked: string[] = [];
    const pages = [
      firstPage,
      samplePage(firstPage.items, 120, 2),
      samplePage(firstPage.items.slice(0, 20), 120, 3),
    ];
    const state = await loadList(query, 10, signal, undefined, async (url) => {
      asked.push(String(url));
      return Response.json(pages.shift());
    });
    expect(asked).toEqual(
      [1, 2, 3].map((page) => `/api/contracts?municipality=23678&year=2026&page=${page}`),
    );
    expect(state.status).toBe('ready');
    expect(state.data?.items).toHaveLength(120);
  });

  it('keeps already loaded rows on a failed page and resumes with the missing one', async () => {
    const answers = [Response.json(firstPage), new Response(null, { status: 503 })];
    const state = await loadList(
      query,
      2,
      signal,
      undefined,
      async () => answers.shift() ?? Response.error(),
    );
    expect(state).toEqual({ status: 'error', data: firstPage });
    const result = await loadList(query, 2, signal, state.data, async (url) => {
      expect(String(url)).toContain('&page=2');
      return Response.json(samplePage(firstPage.items, 120, 2));
    });
    expect(result.data?.items).toHaveLength(100);
  });

  it('rejects a count mismatch and never appends a different cut', async () => {
    const badCount = await loadList({ ...query, expected: 119 }, 1, signal, undefined, async () =>
      Response.json(firstPage),
    );
    expect(badCount.status).toBe('error');
    expect(badCount.data).toBeUndefined();
    const badCut = await loadList(query, 2, signal, firstPage, async () =>
      Response.json({ ...firstPage, page: 2, cut: '2027-01' }),
    );
    expect(badCut).toEqual({ status: 'error', data: firstPage });
  });

  it('loads the department even for an empty year', async () => {
    const result = await loadList(
      { ...query, code: '52', expected: 0 },
      10,
      signal,
      undefined,
      async (url) => {
        expect(url).toBe('/api/contracts?department=52&year=2026&page=1');
        return Response.json(samplePage([], 0, 1, { department: '52', totalSinMunicipio: 0 }));
      },
    );
    expect(result.status).toBe('ready');
    expect(result.data?.total).toBe(0);
  });
});

function render(
  data: ContractListPage,
  full = true,
  status: ListState['status'] = 'ready',
  pages = 1,
) {
  const code = 'department' in data ? data.department : data.municipality;
  return renderToStaticMarkup(
    <ContractListView
      code={code}
      name="San Carlos"
      department="Córdoba"
      full={full}
      year={2026}
      pages={pages}
      cut="2026-12"
      cutDate="2026-12-02"
      state={{ data, status }}
      onOpen={() => {}}
      onLoad={() => {}}
      onContract={() => {}}
    />,
  );
}

describe('ContractListView', () => {
  it('opens the three largest rows with native links and a link to the year', () => {
    const html = render(firstPage, false);
    expect(html.match(/<li>/g)).toHaveLength(3);
    expect(html).toContain('href="/mapa/23678/contratos?anio=2026"');
    expect(html).toContain(`href="/contratos/${sanCarlosLargest.id}"`);
    expect(html).toContain('datos al 2 dic 2026');
    expect(render(samplePage([]), false)).toBe('');
    const single = render(samplePage([sanCarlosLargest]), false);
    expect(single).toContain('El único contrato:');
    expect(single).not.toContain('Ver los');
  });

  it('explains the department split and the Bogotá exception', () => {
    const department = samplePage([narinoNoMunicipalityRow, ...firstPage.items.slice(1)], 120, 1, {
      department: '52',
      totalSinMunicipio: 2,
    });
    expect(render(department, false)).toContain('href="/mapa/departamento/52/contratos?anio=2026"');
    expect(render(department)).toContain('118 en sus municipios y 2 sin municipio identificado');
    const capital = render({
      ...samplePage([bogotaDepartmentRow]),
      municipality: '11001',
      totalSinMunicipio: 1,
    });
    expect(capital).toContain(
      '1 contrato está registrado solo como Bogotá, D.C., sin la localidad.',
    );
    expect(capital).toContain('Registrado solo como Bogotá, D.C.');
  });

  it('explains why a shared list stops at 500 and can continue', () => {
    const data = samplePage(
      Array.from({ length: 500 }, (_, i) => ({ ...sanCarlosLargest, id: String(i) })),
      620,
      10,
    );
    const html = render(data, true, 'ready', 15);
    expect(html).toContain('Mostrando los primeros 500 de 620. Usa «Ver 50 más» para seguir.');
  });

  it('labels progress, loading, retry, the last contract and the end', () => {
    expect(render(firstPage)).toContain('Mostrando 50 de 120');
    expect(render(firstPage, true, 'loading')).toContain('aria-busy="true"');
    expect(render(firstPage, true, 'error')).toContain('Intentar de nuevo');
    expect(render({ ...firstPage, total: 51 })).toContain('Ver el último');
    expect(render({ ...firstPage, total: 70 })).toContain('Ver los últimos 20');
    const end = render({ ...samplePage([sanCarlosLargest]), cut: '2026-11' });
    expect(end).toContain('Fin de la lista: 1 de 1.');
    expect(end).toContain('corte de noviembre de 2026');
    expect(end).not.toContain('datos al');
    expect(render(samplePage([]))).toContain('0 contratos.');
  });
});
