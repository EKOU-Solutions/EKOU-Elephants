import { afterEach, expect, it, vi } from 'vitest';
import { listOrigin, rememberList } from './listOrigin';

afterEach(() => vi.unstubAllGlobals());

it('returns only to the matching row in a local list', () => {
  const origin = 'https://example.test';
  const path = '/mapa/05001/contratos?anio=2026&paginas=2';
  const replaceState = vi.fn();
  const data = new Map<string, string>();
  vi.stubGlobal('window', { location: { origin }, history: { replaceState } });
  vi.stubGlobal('sessionStorage', { getItem: data.get.bind(data), setItem: data.set.bind(data) });
  rememberList('abc', 'Medellín', path);
  expect(replaceState).toHaveBeenCalledWith(null, '', `${path}#c-abc`);
  expect(listOrigin('abc')).toEqual({ href: `${path}#c-abc`, label: 'Contratos de Medellín' });
  expect(listOrigin('other')).toBeUndefined();
  for (const url of [`//example.org${path}`, '/contratos/abc', 'javascript:alert(1)']) {
    data.set('elephants:lista-origen', JSON.stringify({ id: 'abc', name: 'Medellín', url }));
    expect(listOrigin('abc')).toBeUndefined();
  }
});
