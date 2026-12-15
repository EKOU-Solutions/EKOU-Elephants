// Contract detail (TASK-12): docs/design/pages/contract-detail/contract.md.

export type ContractSource = 'secop_i' | 'secop_ii';

export type ContractStatus =
  | 'not_started'
  | 'active'
  | 'suspended'
  | 'finished'
  /** The end date has passed and the entity has not closed the contract in SECOP. */
  | 'expired_unclosed';

/**
 * Who signed with the entity. Only a company is identified: a natural person has no name, no
 * document and no pseudonym (TASK-08).
 */
export type Supplier =
  | { kind: 'company'; name: string; taxId: string | null }
  | { kind: 'natural_person' }
  /** SECOP does not bring the supplier's document. */
  | { kind: 'unknown' };

export interface Place {
  /** DIVIPOLA code, with its leading zero. */
  code: string;
  name: string;
}

/** A contract as the pipeline publishes it. Missing data is null, never 0. */
export interface ContractSignals {
  participation: 'single' | 'multiple' | 'missing' | 'not_applicable';
  bidders: number | null;
  value: 'near' | 'above' | 'below' | 'missing' | 'not_applicable';
  term: 'extended' | 'below' | 'missing' | 'not_applicable';
  initialDays: number | null;
  extensionDays: number | null;
}

export interface ContractRecord {
  signals?: ContractSignals;
  /** The SECOP contract id, untouched: "CO1.PCCNTR.7954915". */
  id: string;
  source: ContractSource;
  /** The process record in SECOP. */
  sourceUrl: string | null;
  /** What the contract is for, as SECOP brings it. */
  description: string | null;
  type: string | null;
  isPublicWorks: boolean;
  procurementMethod: string | null;
  methodJustification: string | null;
  status: ContractStatus;
  /** The status as SECOP writes it. */
  sourceStatus: string | null;
  /** Signed recently: SECOP may not have loaded it completely yet. */
  provisional: boolean;
  buyer: { name: string; taxId: string | null };
  supplier: Supplier;
  /** `municipality` is null when the contract is known only at its department (TASK-11). */
  location: { municipality: Place | null; department: Place };
  dates: {
    /** ISO dates. */
    signed: string;
    start: string | null;
    /** Current end date, with extensions. */
    end: string | null;
    /** Null when no added days are reported. */
    addedDays: number | null;
  };
  amounts: {
    /** Current value, with additions, in cents of a peso. */
    currentCents: number | null;
    /** Value when signed. */
    initialCents: number | null;
    /** 0.21 = 21 % more than when signed; negative if it went down; null if it cannot be computed. */
    changePct: number | null;
    /** It went up more than 50 % (Ley 80, art. 40). */
    exceedsLegalAdditionLimit: boolean;
    /** False: the value has a magnitude alert and must not be read as certain. */
    reliable: boolean;
    /** Null = payment not reported. Never 0 by default. */
    paidCents: number | null;
  };
}

export interface ContractDetail extends ContractRecord {
  /** Monthly cut the data belongs to, "AAAA-MM". */
  cut: string;
}

/** SECOP II ("CO1.PCCNTR.7954915") or SECOP I ("25-12-14382349-13325351"). */
export const CONTRACT_ID = /^(CO\d{1,3}\.PCCNTR\.\d{1,12}|\d{1,12}(-\d{1,12}){3})$/;

/**
 * What the pipeline publishes about the ids of a cut (`datos/<cut>/contratos/indice.json`), so a
 * missing contract can say why. Read only on a miss.
 */
export interface ContractIndex {
  /** First and last signing year of the map window: the cut year and the five previous ones. */
  windowFrom: number;
  windowTo: number;
  /** SECOP II ids `CO1.PCCNTR.<n>` are sequential (other prefixes are not counted). Null when the cut has none. */
  secopII: {
    /** The largest `n` in the cut. */
    maxId: number | null;
    /** The 1st percentile of `n` among the contracts signed in `windowFrom`. */
    windowStartId: number | null;
  };
}

/**
 * Why a valid id is not in the cut. Heuristics, so the page words them as likely, never as certain:
 * - `before_window`: it looks older than the window (SECOP II: `n` below `windowStartId`; SECOP I:
 *   the two-digit year that starts the id is before `windowFrom`, true for ~97 % of the ids).
 * - `after_cut`: it looks newer than the cut (SECOP II: `n` above `maxId`; SECOP I: the year is
 *   the one after the cut).
 * - `unknown`: anything else, or the index is missing.
 */
export type NotFoundReason = 'before_window' | 'after_cut' | 'unknown';

// Only `CO1`: the sequence is measured on it; another prefix could have its own numbering.
const SECOP_II_NUMBER = /^CO1\.PCCNTR\.(\d+)$/;
const SECOP_I_YEAR = /^(\d{2})-/;

export function notFoundReason(id: string, index: ContractIndex | null): NotFoundReason {
  if (!index) return 'unknown';
  if (id.includes('.PCCNTR.')) {
    const secopII = SECOP_II_NUMBER.exec(id)?.[1];
    if (secopII === undefined) return 'unknown';
    const n = Number(secopII);
    const { maxId, windowStartId } = index.secopII;
    if (maxId !== null && n > maxId) return 'after_cut';
    if (windowStartId !== null && n < windowStartId) return 'before_window';
    return 'unknown';
  }
  const yy = SECOP_I_YEAR.exec(id)?.[1];
  if (yy === undefined) return 'unknown';
  // Two digits: 2000 + yy. SECOP I starts in the 2000s, so a year far after the cut (a typing
  // error, or the 1990s) says nothing.
  const year = 2000 + Number(yy);
  if (year < index.windowFrom) return 'before_window';
  if (year === index.windowTo + 1) return 'after_cut';
  return 'unknown';
}

export interface NotFoundDetail {
  reason: NotFoundReason;
  /** The cut that was searched, «AAAA-MM». */
  cut?: string;
  /** The signing years of the window, with `before_window`. */
  window?: { from: number; to: number };
}

export class ContractNotFound extends Error {
  constructor(
    readonly id: string,
    readonly detail: NotFoundDetail = { reason: 'unknown' },
  ) {
    super(`Contract not found: ${id}`);
    this.name = 'ContractNotFound';
  }
}

/** A published contract file is unreadable or fails its schema. */
export class ContractDataUnavailable extends Error {
  constructor(reason: string) {
    super(`Contract data unavailable: ${reason}`);
    this.name = 'ContractDataUnavailable';
  }
}
