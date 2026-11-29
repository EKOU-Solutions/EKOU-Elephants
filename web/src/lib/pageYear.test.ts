import { describe, expect, it, vi } from 'vitest';
import { lastCompleteYear, type PreparedMap } from '../../../src/modules/mapa/ui/mapModel';
import { sampleMap, sampleYear } from '../../../src/modules/mapa/ui/sample';
import { withDefaultYear } from './pageYear';

const lists = () => ({
  departments: vi.fn(async (anio: string) => sampleYear(Number(anio)).departments),
  municipalities: vi.fn(async (anio: string) => sampleYear(Number(anio)).municipalities),
});

describe('withDefaultYear', () => {
  it('renders the page with the counts of the last complete year (spec §10)', async () => {
    const asked = lists();
    const map = await withDefaultYear(sampleMap, asked);
    const { anios = [] } = sampleMap.data.departments;
    const anio = lastCompleteYear(sampleMap.data.cut.corte, anios);
    expect(anio).toBeDefined();
    expect(asked.departments).toHaveBeenCalledWith(String(anio));
    expect(asked.municipalities).toHaveBeenCalledWith(String(anio));
    expect(map.data.departments.anio).toBe(anio);
    expect(map.data.departments.nacional).toEqual(sampleYear(anio ?? 0).departments.nacional);
    // Shapes and search are the cut's: only the counts change.
    expect(map.departmentShapes).toBe(sampleMap.departmentShapes);
    expect(map.search).toBe(sampleMap.search);
  });

  it('keeps the whole window when the cut has no years', async () => {
    const { anios: _, ...departments } = sampleMap.data.departments;
    const sinAnios: PreparedMap = { ...sampleMap, data: { ...sampleMap.data, departments } };
    const asked = lists();
    expect(await withDefaultYear(sinAnios, asked)).toBe(sinAnios);
    expect(asked.departments).not.toHaveBeenCalled();
  });
});
