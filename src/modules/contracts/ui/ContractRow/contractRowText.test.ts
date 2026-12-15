import { describe, expect, it } from 'vitest';
import { listPesos } from '../../../../components/ui/format';
import {
  bogotaCityRow,
  bogotaDepartmentRow,
  narinoNoMunicipalityRow,
  narinoPastoRow,
  noValueRow,
  sanCarlosLargest,
  unreliableRow,
  zeroRow,
} from './ContractRow.fixtures';
import { buyerName, rowPlace, rowValue } from './contractRowText';

describe('listPesos', () => {
  it('writes rows always in millions, never «billones»', () => {
    expect(listPesos(142_400_000_000)).toBe('$ 1.424 millones');
    expect(listPesos(30_030_200_000_000)).toBe('$ 300.302 millones');
    expect(listPesos(420_502_800_000_000)).toBe('$ 4.205.028 millones');
  });

  it('keeps one decimal from 1 to 10 millions and the exact pesos under 1 million', () => {
    expect(listPesos(620_000_000)).toBe('$ 6,2 millones');
    expect(listPesos(100_000_000)).toBe('$ 1 millón');
    expect(listPesos(999_000_000)).toBe('$ 10 millones');
    expect(listPesos(85_000_000)).toBe('$ 850.000');
    expect(listPesos(99_999_949)).toBe('$ 999.999');
    expect(listPesos(99_999_950)).toBe('$ 1 millón');
    expect(listPesos(995_000_000)).toBe('$ 10 millones');
  });
});

describe('rowValue', () => {
  it('has a case for each value of the detail', () => {
    expect(rowValue(sanCarlosLargest)).toEqual({ kind: 'amount', figure: '$ 1.424 millones' });
    expect(rowValue(zeroRow)).toEqual({
      kind: 'zero',
      figure: '$ 0',
      note: 'SECOP lo registra por $ 0',
    });
    expect(rowValue(noValueRow)).toEqual({ kind: 'noData', figure: 'Sin datos del valor' });
    expect(rowValue(unreliableRow)).toMatchObject({
      kind: 'unreliable',
      figure: 'SECOP registra $\u00a04.205.028\u00a0millones',
    });
  });

  it('never shows an unknown value as $ 0, nor a $ 0 without a reliable value as a price', () => {
    expect(rowValue({ ...zeroRow, reliable: false }).kind).toBe('unreliable');
    expect(rowValue({ ...noValueRow, reliable: true }).kind).toBe('noData');
  });
});

describe('buyerName', () => {
  it('removes the prefix only when it is the department of the sheet, without accents or case', () => {
    expect(buyerName('NARIÑO - ALCALDIA DE PASTO', 'Nariño')).toBe('ALCALDIA DE PASTO');
    expect(buyerName('CÓRDOBA - ALCALDÍA MUNICIPIO DE SAN CARLOS', 'Cordoba')).toBe(
      'ALCALDÍA MUNICIPIO DE SAN CARLOS',
    );
    expect(buyerName('CÓRDOBA - ALCALDÍA MUNICIPIO DE SAN CARLOS', 'Nariño')).toBe(
      'CÓRDOBA - ALCALDÍA MUNICIPIO DE SAN CARLOS',
    );
    expect(buyerName('CUNDINAMARCA - IMDRS SIBATÉ - INSTITUTO', 'Cundinamarca')).toBe(
      'IMDRS SIBATÉ - INSTITUTO',
    );
    expect(buyerName('INVIAS')).toBe('INVIAS');
  });
});

describe('rowPlace', () => {
  it('says the municipality only in the department list, and marks the ones without it', () => {
    expect(rowPlace(sanCarlosLargest, 'municipality')).toBeNull();
    expect(rowPlace(narinoPastoRow, 'department')).toEqual({ text: 'En Pasto', unknown: false });
    expect(rowPlace(narinoNoMunicipalityRow, 'department')).toEqual({
      text: 'Sin municipio identificado',
      unknown: true,
    });
  });

  it('in Bogotá marks only the contracts registered at the department', () => {
    expect(rowPlace(bogotaCityRow, 'municipality')).toBeNull();
    expect(rowPlace(bogotaDepartmentRow, 'municipality')).toEqual({
      text: 'Registrado solo como Bogotá, D.C.',
      unknown: true,
    });
  });
});
