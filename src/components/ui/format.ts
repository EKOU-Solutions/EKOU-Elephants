/** es-CO number format: dot for thousands, comma for decimals, at most `decimals` decimals. */
export function formatNumber(value: number, decimals = 1): string {
  return new Intl.NumberFormat('es-CO', { maximumFractionDigits: decimals }).format(value);
}

const CENTS = 100;
const MILLION = 1_000_000;

/** Cents of a peso → «$ 67.815.383». */
export function exactPesos(cents: number): string {
  return `$ ${formatNumber(Math.round(cents / CENTS), 0)}`;
}

/** Cents → «$ 67,8 millones», «$ 8,8 billones»; under a million, the exact value. */
export function shortPesos(cents: number): string {
  const pesos = Math.round(cents / CENTS);
  if (Math.abs(pesos) < MILLION) return exactPesos(cents);
  // Rounded first, so 999.999,96 millions reads «1 billón» and not «1.000.000 millones».
  const millions = Math.round(pesos / (MILLION / 10)) / 10;
  const [amount, one, many] =
    Math.abs(millions) >= MILLION
      ? [millions / MILLION, 'billón', 'billones']
      : [millions, 'millón', 'millones'];
  const text = formatNumber(amount, 1);
  return `$ ${text} ${text === '1' ? one : many}`;
}
