// Wording and formats of the contract detail page (docs/design/pages/contract-detail/spec.md §2 and §6).
import { exactPesos, formatNumber, shortPesos } from '../../../components/ui/format';
import type {
  ContractDetail,
  ContractSource,
  ContractStatus,
  ContractSignals,
} from '../domain/contract';

const DAY_MS = 86_400_000;
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const SOURCE_NAME: Record<ContractSource, string> = {
  secop_i: 'SECOP I',
  secop_ii: 'SECOP II',
};

// The pesos formats live with the UI catalog: `KeyFigure` shows amounts too.
export { exactPesos, shortPesos };

/** «2025-06-09» → «9 jun 2025». Reads the text, so no time zone can move the day. */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`;
}

/** 0.2089 → «20,9 %». The sign is said in words («subió», «bajó»). */
export function percent(ratio: number): string {
  return `${formatNumber(Math.abs(ratio) * 100, 1)} %`;
}

/** «datos al 7 nov 2026»; without the cut date, only the month of the cut: «datos de nov 2026». */
export function cutLabel(cut: string, cutDate?: string): string {
  if (cutDate) return `datos al ${shortDate(cutDate)}`;
  const [y, m] = cut.split('-').map(Number);
  return `datos de ${MONTHS[(m ?? 1) - 1]} ${y}`;
}

/** The `h1` of a missing contract. «Puede que»: newer than the cut is an estimate from the id. */
export const notFoundTitle = (reason?: string) =>
  reason === 'after_cut'
    ? 'Puede que este contrato sea más nuevo que nuestros datos'
    : 'No encontramos ese contrato';

/** «al 7 dic 2026»; without the cut date, only the month: «de dic 2026». */
export function cutWhen(cut: string, cutDate?: string): string {
  return cutLabel(cut, cutDate).replace(/^datos /, '');
}

/** How far the data goes: «van hasta el» + «7 dic 2026»; without the cut date, «son» + «de dic 2026». */
export function dataReach(cut: string, cutDate?: string): { verb: string; when: string } {
  const when = cutWhen(cut, cutDate);
  return when.startsWith('al ')
    ? { verb: 'van hasta el', when: when.slice(3) }
    : { verb: 'son', when };
}

/**
 * Where to look a contract up in SECOP when EKOU does not have it: the public search of each
 * system. Neither takes the number in the address, so the page shows it next to the link.
 */
export const SOURCE_SEARCH_URL: Record<ContractSource, string> = {
  secop_i: 'https://www.contratos.gov.co/consultas/inicioConsulta.do',
  secop_ii: 'https://community.secop.gov.co/Public/Tendering/ContractNoticeManagement/Index',
};

/** The system of an id: SECOP II ids are «CO1.PCCNTR.<n>», SECOP I ids are four numbers. */
export const sourceOfId = (id: string): ContractSource =>
  id.includes('.PCCNTR.') ? 'secop_ii' : 'secop_i';

const NUMBER_WORDS = [
  '',
  'un',
  'dos',
  'tres',
  'cuatro',
  'cinco',
  'seis',
  'siete',
  'ocho',
  'nueve',
  'diez',
];

/** 2021, 2026 → «los últimos seis años»: the years of the window, in words. */
export function windowYears(from: number, to: number): string {
  const years = to - from + 1;
  if (years === 1) return `${to}`;
  return `los últimos ${NUMBER_WORDS[years] ?? formatNumber(years, 0)} años`;
}

/** Lower case and without accents: SECOP I and II write the same word differently. */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

const HEADLINE: Record<string, string> = {
  'prestacion de servicios': 'Contrato de prestación de servicios',
  obra: 'Contrato de obra',
  suministro: 'Contrato de suministro',
  suministros: 'Contrato de suministro',
  compraventa: 'Contrato de compraventa',
  interventoria: 'Contrato de interventoría',
  consultoria: 'Contrato de consultoría',
  'arrendamiento de inmuebles': 'Contrato de arrendamiento',
  'arrendamiento de muebles': 'Contrato de arrendamiento',
  seguros: 'Contrato de seguros',
  comodato: 'Contrato de comodato',
};

/** The `h1`: the contract type in common words; «Contrato» for any other, «Otro» or null. */
export function headline(type: string | null): string {
  return (type && HEADLINE[fold(type)]) || 'Contrato';
}

/**
 * «{titular} · {entidad}», without the brand: a search result cuts near 60 characters and the
 * entity matters more (Jouler, 2026-12-05). The brand goes in `og:site_name`.
 */
export function pageTitle(contract: Pick<ContractDetail, 'type' | 'buyer'>): string {
  return `${headline(contract.type)} · ${contract.buyer.name}`;
}

/**
 * What a search result or a shared link says under the title. The value goes first with its source and
 * date, so a cut text never leaves a figure without them; the entity, already in the title, goes last.
 * Never the supplier: a natural person is not identified (TASK-08). A value that is not certain or is
 * $ 0 is left out; a missing one says «Sin datos».
 */
export function pageDescription(contract: ContractDetail, cutDate?: string): string {
  const { municipality, department } = contract.location;
  // Without municipality (TASK-11), the department alone until the design flow sets its text.
  const place =
    !municipality || municipality.name === department.name
      ? department.name
      : `${municipality.name}, ${department.name}`;
  const source = `${SOURCE_NAME[contract.source]}, ${cutLabel(contract.cut, cutDate)}`;
  const what = `${headline(contract.type)} en ${place}. Entidad: ${contract.buyer.name}.`;
  const { figure, noData } = valueText(contract.amounts);
  const value = noData ? 'Sin datos' : figure;
  return value ? `Valor: ${value} (${source}). ${what}` : `${what} Fuente: ${source}.`;
}

export interface MethodText {
  /** The method with its law. */
  name: string;
  explanation: string | null;
}

/** In the order of the spec: the first word found wins. */
const METHODS: { words: string[]; text: MethodText }[] = [
  {
    words: ['directa'],
    text: {
      name: 'Contratación directa (Ley 1150 de 2007)',
      explanation: 'La entidad contrata sin concurso; la ley lo permite en ciertos casos.',
    },
  },
  {
    words: ['minima cuantia'],
    text: {
      name: 'Mínima cuantía (Ley 1474 de 2011)',
      explanation:
        'Compra de bajo valor: la entidad invita a ofertar y elige el menor precio que cumpla.',
    },
  },
  {
    words: ['licitacion'],
    text: {
      name: 'Licitación pública (Ley 80 de 1993)',
      explanation: 'Concurso abierto: cualquiera que cumpla los requisitos puede ofertar.',
    },
  },
  {
    words: ['abreviada', 'subasta'],
    text: {
      name: 'Selección abreviada (Ley 1150 de 2007)',
      explanation: 'Concurso más corto que la licitación, para ciertos bienes, servicios y montos.',
    },
  },
  {
    words: ['concurso de meritos'],
    text: {
      name: 'Concurso de méritos (Ley 1150 de 2007)',
      explanation: 'Concurso para consultorías: se elige por experiencia y calidad, no por precio.',
    },
  },
  {
    words: ['regimen especial'],
    text: {
      name: 'Régimen especial',
      explanation: 'La entidad contrata con reglas propias, distintas de las generales.',
    },
  },
];

/** The procurement method with its law and a one-sentence explanation; unknown text goes as SECOP writes it. */
export function methodText(procurementMethod: string): MethodText {
  const folded = fold(procurementMethod);
  const known = METHODS.find((m) => m.words.some((word) => folded.includes(word)));
  return known?.text ?? { name: procurementMethod, explanation: null };
}

export interface ValueText {
  /** The big figure; null when the page shows none. */
  figure: string | null;
  /** No value at all: «Sin datos» with the hatch, never 0. */
  noData: boolean;
  sentence: string;
  /** The value has a magnitude alert: the page warns before anyone quotes it. */
  unreliable: boolean;
}

/** Keep a rounded figure from crossing a signal threshold. */
export function changeLabel(change: number, band?: ContractSignals['value']): string {
  const rounded = percent(change);
  if (change > 0 && band === 'below' && rounded === '45 %') return 'menos del 45 %';
  if (band === 'above' && rounded === '50 %') return 'más del 50 %';
  if (change !== 0 && rounded === '0 %') return 'menos del 0,1 %';
  return `un ${rounded}`;
}

export function valueChange(start: number, end: number, source: ContractSource): string {
  const since = source === 'secop_ii' ? 'desde la adjudicación' : 'desde la firma';
  if (start === end) return `No ha cambiado ${since}.`;
  const difference = Math.abs(end - start);
  const amount = difference < 100 ? 'menos de un peso' : shortPesos(difference);
  return `${end > start ? 'Subió' : 'Bajó'} ${amount} ${since}.`;
}

/** Every variant of «¿Cuánto vale?» (spec, «Variantes del valor»). */
export function valueText(
  amounts: ContractDetail['amounts'],
  contract?: Pick<ContractDetail, 'signals' | 'source'>,
): ValueText {
  const { currentCents: current, changePct, reliable } = amounts;
  const awarded = contract?.signals && contract.source === 'secop_ii';
  // A base budget in SECOP II is not a verified award.
  const comparable =
    !awarded ||
    (contract.signals?.value !== 'missing' && contract.signals?.value !== 'not_applicable');
  const initial = comparable ? amounts.initialCents : null;
  const origin = awarded ? 'Se adjudicó' : 'Se firmó';
  const plain = { noData: false, unreliable: false };
  if (current === null)
    return {
      ...plain,
      figure: null,
      noData: true,
      sentence: 'SECOP no trae un valor que podamos mostrar.',
    };
  if (!reliable)
    return {
      figure: null,
      noData: false,
      unreliable: true,
      sentence: `SECOP registra ${exactPesos(current)}.${
        initial === null ? '' : ` ${origin} por ${exactPesos(initial)}.`
      }`,
    };
  if (current === 0)
    return { ...plain, figure: null, sentence: `SECOP lo registra por ${exactPesos(0)}.` };
  const figure = shortPesos(current);
  const now = exactPesos(current);
  if (!comparable)
    return { ...plain, figure, sentence: `${now}. No tenemos un valor adjudicado comparable.` };
  // A signed value of $ 0 is a gap of the record, not a price: it reads as unknown.
  if (initial === null || initial === 0)
    return {
      ...plain,
      figure,
      sentence: `${now}. Sin datos del valor ${awarded ? 'adjudicado' : 'al firmar'}.`,
    };
  if (contract?.signals && Math.abs(current - initial) < 100)
    return {
      ...plain,
      figure,
      sentence: `${now}. ${valueChange(initial, current, contract.source)}`,
    };
  if (current === initial)
    return { ...plain, figure, sentence: `${now}. No ha cambiado desde la firma.` };
  const verb = current > initial ? 'subió' : 'bajó';
  const ratio = contract?.signals ? (current - initial) / initial : changePct;
  const share =
    ratio === null ? '' : ` (${changeLabel(ratio, contract?.signals?.value).replace(/^un /, '')})`;
  return {
    ...plain,
    figure,
    sentence: `${origin} por ${exactPesos(initial)}: ${verb} ${shortPesos(
      Math.abs(current - initial),
    )}${share}. Hoy vale ${now}.`,
  };
}

/** What SECOP says about payments; an unreported payment is never «$ 0». */
export function paymentText(source: ContractSource, paidCents: number | null): string {
  if (paidCents !== null) return `Pagado según SECOP: ${exactPesos(paidCents)}`;
  return source === 'secop_i'
    ? 'SECOP I no publica cuánto se ha pagado.'
    : 'La entidad no ha reportado pagos en SECOP.';
}

/** The status is a sentence, never a coloured tag: «plazo vencido sin cierre» is not a signal. */
export const STATUS_TEXT: Record<ContractStatus, string> = {
  not_started: 'Todavía no empieza.',
  active: 'Está en ejecución.',
  suspended: 'Está suspendido, según SECOP.',
  finished: 'Ya terminó.',
  expired_unclosed:
    'Ya pasó la fecha de fin y SECOP no registra el cierre. Es común: muchas entidades no registran el cierre.',
};

/** «1 día», «273 días», «1.460 días». */
export function dayCount(days: number): string {
  return days === 1 ? '1 día' : `${formatNumber(days, 0)} días`;
}

export interface TermSegments {
  /** From the start to the end the contract had when signed (end minus the added days). */
  initial: { days: number; start: string; end: string };
  /** The days added afterwards, up to the current end. */
  added: { days: number; end: string };
}

const utcDay = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1);
};

/**
 * The two spans of the term, or null when they must not be drawn: no added days, no start or end,
 * an end before the start, or as many added days as the whole term.
 */
export function termSegments(dates: ContractDetail['dates']): TermSegments | null {
  const { start, end, addedDays } = dates;
  if (!start || !end || !addedDays || addedDays <= 0) return null;
  const total = Math.round((utcDay(end) - utcDay(start)) / DAY_MS);
  if (total < 0 || addedDays >= total) return null;
  const initialEnd = new Date(utcDay(end) - addedDays * DAY_MS).toISOString().slice(0, 10);
  return {
    initial: { days: total - addedDays, start: start.slice(0, 10), end: initialEnd },
    added: { days: addedDays, end: end.slice(0, 10) },
  };
}

/**
 * The whole term as one span, from the start to the end, when no days were added (spec §7,
 * decision 8). Null when it must not be drawn: added days (two spans instead), no start or end,
 * or an end that is not after the start.
 */
export function singleTerm(
  dates: ContractDetail['dates'],
): { days: number; start: string; end: string } | null {
  const { start, end, addedDays } = dates;
  if (!start || !end || (addedDays !== null && addedDays > 0)) return null;
  const days = Math.round((utcDay(end) - utcDay(start)) / DAY_MS);
  return days > 0 ? { days, start: start.slice(0, 10), end: end.slice(0, 10) } : null;
}
