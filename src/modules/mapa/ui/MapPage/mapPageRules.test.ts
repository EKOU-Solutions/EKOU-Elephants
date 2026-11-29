import { describe, expect, it } from 'vitest';
import { type MapRoute, parseRoute } from '../mapModel';
import { sampleMap } from '../sample';
import {
  arrivalDetent,
  arrivalState,
  travelDetent,
  clampPanelWidth,
  crumbFocus,
  crumbsFor,
  lowered,
  mapTap,
  selectedText,
} from './mapPageRules';

const keys = (route: MapRoute) => crumbsFor(sampleMap, route).map((c) => `${c.key}:${c.label}`);

describe('crumbs and their focus (spec §3)', () => {
  it('«← Colombia» outside Colombia, plus the department in a municipality', () => {
    expect(keys({ view: 'country' })).toEqual([]);
    expect(keys({ view: 'department', code: '05' })).toEqual(['country:Colombia']);
    expect(keys({ view: 'municipality', code: '05001' })).toEqual([
      'country:Colombia',
      '05:Antioquia',
    ]);
    expect(keys(parseRoute('/mapa/departamento/11'))).toEqual(['country:Colombia']);
    expect(keys({ view: 'municipality', code: '99999' })).toEqual([]);
  });

  it('focus stays on the crumb; if it is gone, on «← Colombia»; with none left, on the h1', () => {
    const department = crumbsFor(sampleMap, { view: 'department', code: '05' });
    expect(crumbFocus(department, 'country')).toBe('country');
    expect(crumbFocus(department, '05')).toBe('country');
    expect(crumbFocus([], 'country')).toBe('title');
  });
});

describe('a tap on the map (spec §3)', () => {
  const half = { shown: 'half', isPanel: false, height: 300 } as const;
  const full = { shown: 'full', isPanel: false, height: 600 } as const;

  it('chooses a department or a municipality', () => {
    expect(mapTap('05', half, 'half')).toEqual({ route: { view: 'department', code: '05' } });
    expect(mapTap('11', half, 'half')).toEqual({
      route: { view: 'municipality', code: '11001' },
    });
    expect(mapTap('05001', undefined, 'half')).toEqual({
      route: { view: 'municipality', code: '05001' },
    });
  });

  it('with the full sheet only lowers it, to half or to collapsed if half already looks full', () => {
    expect(mapTap('05', full, 'full')).toEqual({ detent: 'half' });
    expect(mapTap('05', full, 'half')).toEqual({ detent: 'peek' });
    expect(lowered('full')).toBe('half');
    expect(lowered('half')).toBe('peek');
  });

  it('in the desktop panel always chooses', () => {
    expect(mapTap('05', { shown: 'full', isPanel: true, height: 0 }, 'full')).toEqual({
      route: { view: 'department', code: '05' },
    });
  });
});

describe('arrival height (decision 32)', () => {
  it('collapsed when the map keeps under 160 px free over the half sheet (320 × 640)', () => {
    expect(arrivalDetent({ shown: 'half', isPanel: false, height: 400 }, 320, 640, false)).toBe(
      'peek',
    );
  });

  it('half on a 390 × 844 phone, and always in the desktop panel', () => {
    expect(arrivalDetent({ shown: 'half', isPanel: false, height: 400 }, 390, 844, true)).toBe(
      'half',
    );
    expect(arrivalDetent({ shown: 'half', isPanel: true, height: 0 }, 1280, 500, true)).toBe(
      'half',
    );
  });

  it('collapsed when the header does not even fit at half', () => {
    expect(arrivalDetent({ shown: 'full', isPanel: false, height: 700 }, 390, 844, false)).toBe(
      'peek',
    );
  });

  it('the country arrives collapsed on the phone; the desktop panel has no heights', () => {
    const half = { shown: 'half', isPanel: false, height: 400 } as const;
    expect(arrivalDetent(half, 390, 844, false, true)).toBe('peek');
    expect(arrivalDetent(half, 390, 844, false, false)).toBe('half');
    expect(arrivalDetent({ shown: 'half', isPanel: true, height: 0 }, 1280, 800, false, true)).toBe(
      'half',
    );
  });

  it('a municipality counts the room for its name above it (320 × 640)', () => {
    // 640 − 340 − 12 − 116 = 172 px free for a department; 32 px less for a municipality's name.
    const half = { shown: 'half', isPanel: false, height: 340 } as const;
    expect(arrivalDetent(half, 320, 640, false)).toBe('half');
    expect(arrivalDetent(half, 320, 640, true)).toBe('peek');
  });
});

describe('arrival state (decision 32, on a change of place)', () => {
  const page = { width: 390, height: 844, roomAbove: true };
  const fullOld = { shown: 'full', isPanel: false, height: 700, contentKey: '/mapa/05' } as const;
  const halfNew = {
    shown: 'half',
    isPanel: false,
    height: 400,
    contentKey: '/mapa/05001',
  } as const;

  it('from the full sheet, the frame of the previous place never makes the new one arrive collapsed', () => {
    // The person had opened the full sheet in Antioquia, then chose Medellín from the table.
    let state = arrivalState(
      { key: '/mapa/05', detent: 'full', auto: false },
      fullOld,
      '/mapa/05001',
      page,
    );
    const detents: string[] = [state.key === '/mapa/05001' ? state.detent : 'half'];
    state = arrivalState(state, halfNew, '/mapa/05001', page);
    detents.push(state.detent);
    expect(detents).toEqual(['half', 'half']);
    expect(state).toEqual({ key: '/mapa/05001', detent: 'half', auto: true });
  });

  it('keeps a height the person chose, and ignores a collapsed frame', () => {
    const chosen = { key: '/mapa/05001', detent: 'full', auto: false } as const;
    expect(arrivalState(chosen, halfNew, '/mapa/05001', page)).toBe(chosen);
    const auto = { key: '/mapa/05001', detent: 'peek', auto: true } as const;
    expect(arrivalState(auto, { ...halfNew, shown: 'peek' }, '/mapa/05001', page)).toBe(auto);
  });
});

describe('announcements (spec §3)', () => {
  it('says the place chosen, with its department', () => {
    expect(selectedText(sampleMap, { view: 'municipality', code: '05001' })).toBe(
      'Seleccionado: Medellín, Antioquia',
    );
    expect(selectedText(sampleMap, { view: 'municipality', code: '11001' })).toBe(
      'Seleccionado: Bogotá, D.C.',
    );
    expect(selectedText(sampleMap, { view: 'department', code: '05' })).toBe(
      'Seleccionado: Antioquia',
    );
    expect(selectedText(sampleMap, { view: 'country' })).toBe('Seleccionado: Colombia');
  });
});

describe('panel width (decision 35)', () => {
  it('stays between 360 and 640 px', () => {
    expect(clampPanelWidth(100, 1600)).toBe(360);
    expect(clampPanelWidth(900, 1600)).toBe(640);
    expect(clampPanelWidth(500.4, 1600)).toBe(500);
  });

  it('never leaves the map under 400 px on a narrow window', () => {
    expect(clampPanelWidth(640, 1024)).toBe(624);
    expect(clampPanelWidth(640, 700)).toBe(360);
  });

  it('a value that is not a number goes back to the default', () => {
    expect(clampPanelWidth(Number.NaN, 1600)).toBe(440);
  });
});

describe('height of a new place (decision 42)', () => {
  it('the first visit starts at half; from Colombia it stays collapsed until measured', () => {
    expect(travelDetent({ key: '', detent: 'half', auto: true })).toBe('half');
    expect(travelDetent({ key: '/mapa', detent: 'peek', auto: true })).toBe('peek');
  });

  it('from Colombia it goes up once, only if half fits; then a collapsed frame changes nothing', () => {
    const country = { key: '/mapa', detent: 'peek', auto: true } as const;
    const peek = {
      shown: 'peek' as const,
      isPanel: false,
      height: 120,
      contentKey: '/mapa/departamento/05',
    };
    const tall = { width: 390, height: 844, roomAbove: false };
    const short = { width: 390, height: 740, roomAbove: false };
    const key = '/mapa/departamento/05';
    expect(arrivalState(country, { ...peek, halfHeight: 400 } as const, key, tall).detent).toBe(
      'half',
    );
    const stays = arrivalState(country, { ...peek, halfHeight: 480 } as const, key, short);
    expect(stays).toEqual({ key, detent: 'peek', auto: true });
    expect(arrivalState(stays, { ...peek, halfHeight: 300 } as const, key, short)).toBe(stays);
    const loading = { ...tall, settled: false };
    expect(arrivalState(country, { ...peek, halfHeight: 200 } as const, key, loading)).toBe(
      country,
    );
  });

  it('from another place a collapsed sheet stays collapsed', () => {
    const from = { key: '/mapa/departamento/13', detent: 'peek', auto: true } as const;
    const frame = {
      shown: 'peek',
      isPanel: false,
      height: 120,
      halfHeight: 300,
      contentKey: '/mapa/05001',
    } as const;
    expect(
      arrivalState(from, frame, '/mapa/05001', { width: 390, height: 844, roomAbove: true }).detent,
    ).toBe('peek');
  });

  it('from another place it keeps its height and never goes up; full comes down to half', () => {
    expect(travelDetent({ key: '/mapa/departamento/05', detent: 'peek', auto: true })).toBe('peek');
    expect(travelDetent({ key: '/mapa/05001', detent: 'half', auto: false })).toBe('half');
    expect(travelDetent({ key: '/mapa/05001', detent: 'full', auto: false })).toBe('half');
  });
});
