import { describe, expect, it } from 'vitest';
import { eagerCountry } from './connection';

describe('eagerCountry', () => {
  it('reads the country early on 4G, or when the browser says nothing about the connection', () => {
    expect(eagerCountry({ effectiveType: '4g' })).toBe(true);
    expect(eagerCountry({})).toBe(true);
    expect(eagerCountry(undefined)).toBe(true);
  });

  it('waits for intent with Save-Data or a slow network', () => {
    expect(eagerCountry({ saveData: true, effectiveType: '4g' })).toBe(false);
    expect(eagerCountry({ effectiveType: '3g' })).toBe(false);
    expect(eagerCountry({ effectiveType: '2g' })).toBe(false);
    expect(eagerCountry({ effectiveType: 'slow-2g' })).toBe(false);
  });
});
