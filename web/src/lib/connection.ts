// What the browser says about the connection (Network Information API, Chromium only).
interface NetworkInformation {
  saveData?: boolean;
  effectiveType?: string;
}

/** Whether to read the whole country before the person asks: not with Save-Data nor on 2G/3G. */
export function eagerCountry(
  connection = (navigator as Navigator & { connection?: NetworkInformation }).connection,
): boolean {
  if (!connection) return true;
  if (connection.saveData) return false;
  return connection.effectiveType === undefined || connection.effectiveType === '4g';
}
