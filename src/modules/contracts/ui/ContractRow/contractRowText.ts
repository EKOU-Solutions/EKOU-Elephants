// Wording of a contract row (docs/design/pages/municipality-contracts/spec.md §2 and §6).
import { exactPesos, listPesos } from '../../../../components/ui/format';
import type { ContractListItem } from '../../domain/contract-list';
import { shortDate } from '../contractText';
import { fold, formatDescription, type PlaceNames } from '../formatDescription';

export const NO_DESCRIPTION = 'SECOP no trae el objeto de este contrato.';
export const NO_VALUE = 'Sin datos del valor';
export const UNRELIABLE_NOTE = 'Valor por revisar: puede tener un error de registro en SECOP.';
export const NO_MUNICIPALITY = 'Sin municipio identificado';
/** Bogotá's list: contracts registered only at its department (11), not at the city (11001). */
export const CAPITAL_DEPARTMENT_ONLY = 'Registrado solo como Bogotá, D.C.';

/** Which list the row is in: a municipality (Bogotá included) or a department. */
export type RowList = 'municipality' | 'department';

export type RowValue =
  | { kind: 'amount'; figure: string }
  | { kind: 'zero'; figure: string; note: string }
  | { kind: 'unreliable'; figure: string; note: string }
  | { kind: 'noData'; figure: string };

/** The value cases, in the order of the detail: unknown, then not reliable, then $ 0. */
export function rowValue({ currentCents, reliable }: ContractListItem): RowValue {
  if (currentCents === null) return { kind: 'noData', figure: NO_VALUE };
  if (!reliable)
    return {
      kind: 'unreliable',
      // The figure never splits from its unit: «$ 4.205.028 millones» wraps as one piece.
      figure: `SECOP registra ${listPesos(currentCents).replaceAll(' ', '\u00a0')}`,
      note: UNRELIABLE_NOTE,
    };
  if (currentCents === 0)
    return { kind: 'zero', figure: exactPesos(0), note: `SECOP lo registra por ${exactPesos(0)}` };
  return { kind: 'amount', figure: listPesos(currentCents) };
}

/** Compared without accents or case: «NARIÑO - ALCALDIA DE PASTO» → «ALCALDIA DE PASTO» in Nariño; any other prefix stays. */
export function buyerName(buyer: string, department?: string): string {
  const [prefix, ...rest] = buyer.split(' - ');
  if (!department || rest.length === 0 || fold(prefix ?? '') !== fold(department)) return buyer;
  return rest.join(' - ');
}

/** The place line: only in lists that mix places. `unknown` draws the grey hatch. */
export function rowPlace(
  { municipality }: ContractListItem,
  list: RowList,
): { text: string; unknown: boolean } | null {
  if (municipality === undefined) return null;
  if (municipality === null)
    return {
      text: list === 'department' ? NO_MUNICIPALITY : CAPITAL_DEPARTMENT_ONLY,
      unknown: true,
    };
  // In Bogotá's list every other row is Bogotá: saying it would repeat the title.
  return list === 'department' ? { text: `En ${municipality.name}`, unknown: false } : null;
}

export interface RowText {
  value: RowValue;
  date: string;
  description: string | null;
  place: { text: string; unknown: boolean } | null;
  buyer: string;
}

/** Everything a row shows, already worded. */
export function rowText(
  item: ContractListItem,
  {
    list = 'municipality',
    department,
    places,
  }: { list?: RowList; department?: string; places?: PlaceNames },
): RowText {
  return {
    value: rowValue(item),
    date: shortDate(item.signed),
    description: item.description === null ? null : formatDescription(item.description, places),
    place: rowPlace(item, list),
    buyer: buyerName(item.buyer, department),
  };
}

/** What a screen reader hears between two visible pieces, so the name reads as sentences. */
export const endsSentence = (text: string) => /[.…]$/.test(text);
