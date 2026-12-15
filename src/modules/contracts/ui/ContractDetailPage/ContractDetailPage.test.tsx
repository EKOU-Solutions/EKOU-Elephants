import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ContractDetail } from '../../domain/contract';
import {
  ContractDetailPage,
  type ContractDetailPageProps,
  type ContractDetailState,
} from './ContractDetailPage';
import * as fixtures from './ContractDetailPage.fixtures';

const { pastoContract, providenciaContract, SAMPLE_CUT_DATE } = fixtures;

/** The page as HTML. */
function page(state: ContractDetailState, props: Partial<ContractDetailPageProps> = {}) {
  return renderToStaticMarkup(
    <ContractDetailPage
      state={state}
      onRetry={() => {}}
      onBack={() => {}}
      onShare={async () => 'done'}
      onCopy={async () => true}
      {...props}
    />,
  );
}
const ready = (contract: ContractDetail) =>
  page({ status: 'ready', contract, cutDate: SAMPLE_CUT_DATE });
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const h1 = (html: string) => [...html.matchAll(/<h1[^>]*>(.*?)<\/h1>/g)].map((m) => m[1]);
const h2 = (html: string) => [...html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((m) => m[1]);

describe('ContractDetailPage states', () => {
  it('loading: the generic back, the message and a busy page', () => {
    const html = page({ status: 'loading' });
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('href="/mapa"');
    expect(text(html)).toContain('Cargando el contrato…');
    expect(h2(html)).toEqual([]);
  });

  it('not found from a link: «Ir al mapa»', () => {
    const html = page({ status: 'not_found', origin: 'link' });
    expect(h1(html)).toEqual(['No encontramos ese contrato']);
    expect(html).toMatch(/<a [^>]*href="\/mapa"[^>]*>Ir al mapa<\/a>/);
    expect(html).not.toContain('<button');
  });

  it('not found coming from Elephants: «Volver», the browser back', () => {
    const html = page({ status: 'not_found', origin: 'app' });
    expect(html).toMatch(/<button[^>]*>.*Volver<\/button>/);
    expect(html).not.toContain('Ir al mapa');
  });

  it('not found, older than the window: says it as likely, with the year and a SECOP search', () => {
    const html = page({
      status: 'not_found',
      origin: 'link',
      why: {
        reason: 'before_window',
        id: '20-12-11223344-13325351',
        source: 'secop_i',
        windowFrom: 2022,
        windowTo: 2027,
      },
    });
    expect(h1(html)).toEqual(['No encontramos ese contrato']);
    expect(text(html)).toContain(
      'Parece un contrato anterior a 2022. Mostramos los contratos de los últimos seis años.',
    );
    expect(text(html)).toContain('Número en SECOP: 20-12-11223344-13325351');
    expect(html).toMatch(
      /<a [^>]*href="https:\/\/www\.contratos\.gov\.co\/consultas\/inicioConsulta\.do"[^>]*target="_blank"[^>]*>.*Buscarlo en SECOP I/,
    );
    expect(html).toContain('Ir al mapa');
    expect(text(html)).toContain('Cópialo y pégalo en la búsqueda de SECOP I.');
  });

  it('not found, newer than the cut: «Todavía», hedged, with the date of the data', () => {
    const html = page({
      status: 'not_found',
      origin: 'link',
      why: {
        reason: 'after_cut',
        id: '27-12-11223344-1',
        source: 'secop_i',
        cut: '2026-12',
        cutDate: '2026-12-07',
      },
    });
    expect(h1(html)).toEqual(['Puede que este contrato sea más nuevo que nuestros datos']);
    expect(text(html)).toMatch(
      /Nuestros datos se actualizan cada mes y van hasta el 7 dic 2026 ?\./,
    );
    expect(text(html)).toContain('Número en SECOP: 27-12-11223344-1');
    expect(html).toMatch(
      /<a [^>]*class="[^"]*primary[^"]*"[^>]*href="https:\/\/www\.contratos\.gov\.co/,
    );
    expect(html).toMatch(/aria-label="Copiar el número en SECOP"/);
  });

  it('unavailable: a way to retry and a way out', () => {
    const html = text(page({ status: 'unavailable' }));
    expect(html).toContain('No pudimos cargar este contrato');
    expect(html).toContain('Reintentar');
    expect(html).toContain('Ir al mapa');
  });
});

describe('ContractDetailPage contract', () => {
  it('has one h1 and the questions as h2, in the order of the spec', () => {
    const html = ready(pastoContract);
    expect(h1(html)).toEqual(['Contrato de obra']);
    expect(h2(html)).toEqual([
      '¿Cuánto vale?',
      '¿Qué se contrató?',
      '¿Entre quiénes?',
      '¿Cuánto dura?',
      '¿Cómo se eligió al contratista?',
    ]);
  });

  it('gives every figure its source and date, and goes back to the municipality', () => {
    const html = ready(pastoContract);
    expect(text(html)).toContain('$ 67,8 millones');
    expect(text(html)).toContain('Según SECOP II · datos al 7 nov 2026');
    expect(text(html)).toContain(
      'Fuente: SECOP II, Colombia Compra Eficiente · datos al 7 nov 2026',
    );
    expect(text(html)).toContain('Número en SECOP: CO1.PCCNTR.7954915');
    expect(html).toMatch(/<nav aria-label="Volver"><a [^>]*href="\/mapa\/52001"/);
  });

  it('links to SECOP in another tab, and says so', () => {
    const html = ready(providenciaContract);
    expect(html).toContain('aria-label="Ver el registro en SECOP I (abre en otra pestaña)"');
    expect(html).toContain('target="_blank" rel="noopener"');
    const noLink = ready(fixtures.noDescriptionContract);
    expect(noLink).not.toContain('Ver el registro en');
    expect(text(noLink).match(/SECOP no trae el enlace a este contrato/g)).toHaveLength(1);
  });

  it('never names a natural person', () => {
    const html = text(ready(providenciaContract));
    expect(html).toContain('Persona natural');
    expect(html).toContain('No mostramos nombres de personas');
  });

  it('missing data has its own words, never 0', () => {
    expect(text(ready(fixtures.noValueContract))).toContain('Sin datos');
    expect(text(ready(fixtures.noValueContract))).not.toContain('$ 0');
    expect(text(ready(fixtures.unknownSupplierContract))).toContain('Sin datos del contratista');
    expect(text(ready(fixtures.noDescriptionContract))).toContain(
      'SECOP no trae el objeto de este contrato.',
    );
    expect(text(ready(pastoContract))).toContain('La entidad no ha reportado pagos en SECOP.');
  });

  it('an unreliable value has no big figure and warns before it is quoted', () => {
    const html = text(ready(fixtures.unreliableValueContract));
    expect(html).toContain('SECOP registra $ 2.185.208.667.');
    expect(html).toContain('Esta cifra puede tener un error de registro en SECOP');
    expect(html).not.toContain('millones');
  });

  it('puts a short link to SECOP by the source of the value, only with a link', () => {
    const html = ready(pastoContract);
    expect(text(html)).toMatch(/Según SECOP II · datos al 7 nov 2026 Ver en SECOP II/);
    expect(html).toContain('aria-label="Ver en SECOP II (abre en otra pestaña)"');
    expect(ready(fixtures.noDescriptionContract)).not.toContain('Ver en SECOP');
  });

  it('shows the value with the amount KeyFigure, and $ 0 in words, without a big figure', () => {
    expect(text(ready(pastoContract))).toContain('$ 67,8 millones');
    const zero = text(ready(fixtures.zeroValueContract));
    expect(zero).toContain('SECOP lo registra por $ 0.');
  });

  it('offers «Leer completo» only for an object past 220 characters', () => {
    expect(ready(pastoContract)).toMatch(/aria-expanded="false"[^>]*>Leer completo/);
    expect(ready(fixtures.unreliableValueContract)).not.toContain('Leer completo');
  });

  it('hides the method band without a method, and says a recent contract is recent', () => {
    expect(h2(ready({ ...pastoContract, procurementMethod: null }))).not.toContain(
      '¿Cómo se eligió al contratista?',
    );
    expect(text(ready(fixtures.recentContract))).toContain('Contrato reciente.');
  });

  it('says what SECOP is, once, and keeps «Copiar» next to the number', () => {
    const html = ready(pastoContract);
    expect(
      text(html).match(/SECOP es el registro público de los contratos del Estado\./g),
    ).toHaveLength(1);
    expect(html).toMatch(/CO1\.PCCNTR\.7954915<button[^>]*aria-label="Copiar el número en SECOP"/);
  });

  it('says which date SECOP does not bring', () => {
    expect(text(ready(fixtures.suspendedContract))).toContain('SECOP no trae la fecha de fin.');
  });

  it('keeps one live region in the page from the start, empty, for the floating notice', () => {
    expect(ready(pastoContract).match(/<div[^>]*role="status"><\/div>/g)).toHaveLength(1);
  });

  it('without the cut date, says only the month', () => {
    const html = text(page({ status: 'ready', contract: providenciaContract }));
    expect(html).toContain('Según SECOP I · datos de nov 2026');
  });

  it('distinguishes a checked work without alerts from a partial evaluation', () => {
    const contract = {
      ...fixtures.signalExample,
      dates: { ...fixtures.signalExample.dates, end: '2025-01-28', addedDays: null },
      amounts: { ...fixtures.signalExample.amounts, currentCents: 30000000000, changePct: 0 },
    };
    const signals = {
      participation: 'multiple',
      bidders: 13,
      value: 'below',
      term: 'below',
      initialDays: 26,
      extensionDays: 0,
    } as const;
    expect(text(ready({ ...contract, signals }))).toContain('Sin señales en lo revisado');
    const partial = text(ready({ ...contract, signals: { ...signals, value: 'missing' } }));
    expect(partial).toContain('Solo podemos evaluar una parte');
    expect(partial).not.toContain('Sin señales en lo revisado');
    expect(partial).not.toContain('Se adjudicó');
  });
  it('distinguishes missing data, three alerts and old cuts', () => {
    expect(ready(pastoContract)).not.toContain('contract-signals');
    const alerts = text(ready(fixtures.signalExample));
    expect(alerts).toContain('3 señales de alerta');
    expect(alerts).toContain('De 26 días a 105 días');
    expect(alerts).toContain('Alerta por aumento de valor');
    expect(alerts).toContain('Alerta por baja participación');
    const missing = text(ready(fixtures.incompleteExample));
    expect(missing).toContain('No podemos evaluar esta obra');
    expect(missing.match(/Sin dato/g)?.length).toBeGreaterThanOrEqual(3);
    expect(missing).not.toContain('Sin señales en lo revisado');
  });
});

describe('sample data and wording', () => {
  const contracts = Object.values(fixtures).filter(
    (value): value is ContractDetail => typeof value === 'object' && 'buyer' in value,
  );

  it('never uses a verdict word, in any state', () => {
    for (const contract of contracts)
      expect(text(ready(contract))).not.toMatch(/corrup|robo|sospech|incumpl/i);
  });

  it('the extreme case has the lengths of the cut', () => {
    expect(fixtures.extremeContract.description).toHaveLength(1450);
    expect(fixtures.extremeContract.buyer.name.length).toBeGreaterThan(155);
  });
});
