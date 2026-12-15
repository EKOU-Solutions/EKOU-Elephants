// Presentation only: the API and the detail keep the text as SECOP writes it (spec of
// municipality-contracts, «Mayúsculas en el objeto»). Search, order and links never depend on this.
import { ACRONYMS } from './acronyms';

const LOCALE = 'es-CO';
const LETTER_RUN = /\p{L}+/gu;
const UPPER = /\p{Lu}/gu;
// A lone lower-case vowel inside an upper-case word is an accent the source lost: «EJECUCIoN».
const BROKEN_ACCENT: Record<string, string> = { a: 'Á', e: 'É', i: 'Í', o: 'Ó', u: 'Ú' };
const ROMAN = /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;
// Valid roman numerals that are common Spanish words.
const NOT_ROMAN = new Set(['MI', 'DI']);
const PLACE_LEAD = new Set(['municipio', 'departamento']);
// «Archipiélago de San Andrés, Providencia y Santa Catalina», the longest DIVIPOLA name.
const MAX_PLACE_WORDS = 8;
const TRAILING_PUNCTUATION = /[;,.:)…]+$/u;
// «No.» or «NO.» before a number: «Convenio No. 837455».
const NUMBER_SIGN = /^N[Oo]\.$/;
// Initials with dots, kept as written: «I.E.», «E.S.E», «D.C.».
const DOTTED_INITIALS = /^\(?(\p{Lu}\.){1,}\p{Lu}?\.?[,;:)]*$/u;
// A word after which «. » does not start a sentence.
const ABBREVIATION = (token: string) => NUMBER_SIGN.test(token) || DOTTED_INITIALS.test(token);

/** DIVIPOLA place names by their folded form: «moniquira» → «Moniquirá». */
export type PlaceNames = ReadonlyMap<string, string>;

/** Lower case, without accents or a trailing «.», «;»…: how a place name is compared. */
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase(LOCALE)
    .replace(TRAILING_PUNCTUATION, '');

/** The index `formatDescription` needs to capitalise places, from the names of the map. */
export function placeNameIndex(names: Iterable<string>): PlaceNames {
  return new Map(Array.from(names, (name) => [fold(name), name]));
}

/** At least one letter and no two lower-case letters in a row: «RECONSTRUCCIoN» counts, «Aunar» does not. */
const isAllCaps = (text: string) => /\p{L}/u.test(text) && !/\p{Ll}{2}/u.test(text);

const isRoman = (run: string) => run.length >= 2 && !NOT_ROMAN.has(run) && ROMAN.test(run);

const repairAccents = (token: string) =>
  token.replace(LETTER_RUN, (run) =>
    (run.match(UPPER)?.length ?? 0) >= 2
      ? run.replace(/[aeiou]/g, (vowel) => BROKEN_ACCENT[vowel] ?? vowel)
      : run,
  );

/** One word of an all-caps text: kept if it has a digit, is «No.» before a number, an acronym or a roman numeral. */
function lowerToken(token: string, next: string | undefined): string {
  const repaired = repairAccents(token);
  if (/\d/.test(repaired)) return repaired;
  if (NUMBER_SIGN.test(repaired) && next !== undefined && /^\d/.test(next)) return 'No.';
  if (DOTTED_INITIALS.test(repaired) && /\p{Lu}\.\p{Lu}/u.test(repaired)) return repaired;
  return repaired.replace(LETTER_RUN, (run) =>
    ACRONYMS.has(run) || isRoman(run) ? run : run.toLocaleLowerCase(LOCALE),
  );
}

/** «municipio de moniquira» → «municipio de Moniquirá»: the longest DIVIPOLA name after the lead words. */
function capitalisePlaces(tokens: string[], places: PlaceNames): string[] {
  const out = [...tokens];
  for (let i = 0; i < out.length - 2; i += 1) {
    if (!PLACE_LEAD.has(out[i] ?? '') || out[i + 1] !== 'de') continue;
    const start = i + 2;
    for (let words = Math.min(MAX_PLACE_WORDS, out.length - start); words >= 1; words -= 1) {
      const name = places.get(fold(out.slice(start, start + words).join(' ')));
      if (!name) continue;
      const last = out[start + words - 1] ?? '';
      const punctuation = last.match(TRAILING_PUNCTUATION)?.[0] ?? '';
      // «Bogotá, D.C.» already ends with the «.» the text brings.
      const tail = name.endsWith(punctuation.charAt(0)) ? punctuation.slice(1) : punctuation;
      out.splice(start, words, ...`${name}${tail}`.split(' '));
      break;
    }
  }
  return out;
}

const capitalise = (token: string) =>
  token.replace(/\p{L}/u, (letter) => letter.toLocaleUpperCase(LOCALE));

/** A capital at the start and after a «.» that ends a sentence, not after «No.» or «I.E.». */
const upperFirst = (tokens: string[]) =>
  tokens.map((token, i) => {
    const previous = tokens[i - 1];
    if (previous === undefined) return capitalise(token);
    return previous.endsWith('.') && !ABBREVIATION(previous) ? capitalise(token) : token;
  });

/**
 * The object of a contract as a list row shows it. Line breaks and repeated spaces become one space
 * in every text. Only a text entirely in capitals is also put in sentence case: broken accents
 * repaired, acronyms, roman numerals, «No. 123» and words with a digit kept, places after «municipio
 * de» / «departamento de» written as DIVIPOLA does, and a capital at the start and after «. ».
 */
export function formatDescription(text: string, places: PlaceNames = new Map()): string {
  const spaced = text.replace(/\s+/g, ' ').trim();
  if (!isAllCaps(spaced)) return spaced;
  const tokens = spaced.split(' ');
  const lowered = tokens.map((token, i) => lowerToken(token, tokens[i + 1]));
  return upperFirst(capitalisePlaces(lowered, places)).join(' ');
}
