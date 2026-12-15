import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ContractRow } from './ContractRow';
import {
  bogotaDepartmentRow,
  narinoPastoRow,
  noDescriptionRow,
  noValueRow,
  unreliableRow,
  zeroRow,
} from './ContractRow.fixtures';

/** The text a screen reader takes as the link's name, in DOM order (visible and «said» pieces). */
const name = (html: string) =>
  html
    .replace(/<span[^>]*aria-hidden="true"[^>]*><\/span>/g, '')
    .replace(/<span[^>]*aria-hidden="true"[^>]*>.*?<\/span><\/span>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

describe('ContractRow', () => {
  it('is one link to the detail, with the id the list scrolls to', () => {
    const html = renderToStaticMarkup(<ContractRow contract={narinoPastoRow} />);
    expect(html).toMatch(
      /^<a id="c-CO1.PCCNTR.7954916"[^>]*href="\/contratos\/CO1.PCCNTR.7954916"/,
    );
  });

  it('reads value, date, object, place and entity as sentences', () => {
    const html = renderToStaticMarkup(
      <ContractRow contract={narinoPastoRow} list="department" department="Nariño" />,
    );
    expect(name(html)).toBe(
      '$ 68 millones, firmado el 1 mar 2026. Aunar esfuerzos para el mantenimiento rutinario de las vías rurales. En Pasto. Contrata: ALCALDIA DE PASTO',
    );
  });

  it('ends the Bogotá mark with a single stop', () => {
    const html = renderToStaticMarkup(<ContractRow contract={bogotaDepartmentRow} />);
    expect(name(html)).toContain('Registrado solo como Bogotá, D.C. Contrata:');
  });

  it('puts the warning right after a value to review, and never in bold', () => {
    const html = renderToStaticMarkup(<ContractRow contract={unreliableRow} />);
    expect(name(html)).toMatch(
      /^SECOP registra \$ 4\.205\.028 millones\. Valor por revisar: puede tener un error de registro en SECOP\. Firmado el 20 may 2025\./,
    );
    expect(html).toContain('registered');
  });

  it('says what is missing instead of a figure or an object', () => {
    expect(name(renderToStaticMarkup(<ContractRow contract={noValueRow} />))).toMatch(
      /^Sin datos del valor, firmado el 16 feb 2026\./,
    );
    expect(name(renderToStaticMarkup(<ContractRow contract={zeroRow} />))).toMatch(
      /^\$ 0, firmado el 16 feb 2026\. SECOP lo registra por \$ 0\./,
    );
    expect(name(renderToStaticMarkup(<ContractRow contract={noDescriptionRow} />))).toContain(
      'SECOP no trae el objeto de este contrato. Contrata:',
    );
  });
});
