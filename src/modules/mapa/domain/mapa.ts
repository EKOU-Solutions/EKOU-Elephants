// Map contract (TASK-09): docs/design/pages/map/contract.md.

export interface Fuente {
  /** Dataset id: "jbjy-vk9h", "gdxc-w37w", "mgn-2025". */
  id: string;
  nombre: string;
  entidad: string;
  url: string;
  licencia: string;
}

export interface CorteVigente {
  /** Monthly cut, "AAAA-MM". */
  corte: string;
  /** Date the data is current to (Colombian time), ISO date. */
  fechaCorte: string;
  /** ISO datetime (UTC) when the pipeline published the cut. */
  publicadoEn: string;
  /** Geometry version: the app serves it as a static file at /geometria/<version>.topojson. */
  geometria: string;
  fuentes: Fuente[];
}

export type TipoMunicipio = 'municipio' | 'area_no_municipalizada' | 'isla';

export interface MunicipioDelMapa {
  /** DIVIPOLA 5-digit code, with its leading zero. */
  codigo: string;
  nombre: string;
  tipo: TipoMunicipio;
  departamento: { codigo: string; iso: string; nombre: string };
  /** Contracts located here within `ventana`; null = none located ("Sin datos"), never 0. */
  contratosUbicados: number | null;
}

export interface MunicipiosDelCorte {
  corte: string;
  /** Signing years of the window, both included. Without `anio`, the counts are for all of them. */
  ventana: { desde: number; hasta: number };
  /** Present only when asked (`?anio=`): the counts are for this signing year. */
  anio?: number;
  /**
   * Years that can be asked: `ventana.desde` … `ventana.hasta`, ascending (as `/resumen`). Missing
   * only in a cut published before «Colombia by year»: the page then stays on the window.
   */
  anios?: number[];
  municipios: MunicipioDelMapa[];
}

/** The published file: the window counts plus, per municipality, its counts by signing year. */
export interface MunicipiosArchivo extends Omit<MunicipiosDelCorte, 'anio'> {
  /** A year without located contracts is absent ("Sin datos" that year), never 0. */
  municipios: (MunicipioDelMapa & { contratosPorAnio?: Record<string, number> })[];
}

/** Every contract in the window falls in exactly one level. */
export interface TotalNacional {
  contratos: number;
  /** Located in one municipality (the municipal map). */
  contratosEnMunicipios: number;
  /** Located only in a department: governorships, several municipalities, uncertain seat. */
  contratosSoloDepartamento: number;
  /** No municipality and no department. */
  contratosSinLugar: number;
}

export interface DepartamentoDelMapa {
  /** DIVIPOLA 2-digit code. */
  codigo: string;
  iso: string;
  nombre: string;
  /** Sum of its municipalities' `contratosUbicados`. Measured, so 0 is a real zero. */
  contratosEnMunicipios: number;
  contratosSoloDepartamento: number;
}

export interface DepartamentosDelCorte {
  corte: string;
  ventana: { desde: number; hasta: number };
  /** Present only when asked (`?anio=`): the counts are for this signing year. */
  anio?: number;
  /** As in `MunicipiosDelCorte`. */
  anios?: number[];
  nacional: TotalNacional;
  departamentos: DepartamentoDelMapa[];
}

/** The counts of one signing year, as the published file keeps them. */
export interface DepartamentosDelAnio {
  nacional: TotalNacional;
  departamentos: Pick<
    DepartamentoDelMapa,
    'codigo' | 'contratosEnMunicipios' | 'contratosSoloDepartamento'
  >[];
}

/** The published file: the window counts plus `porAnio` (extension «Colombia by year»). */
export interface DepartamentosArchivo extends Omit<DepartamentosDelCorte, 'anio'> {
  porAnio?: Record<string, DepartamentosDelAnio>;
}

export interface MunicipioSeleccionado extends MunicipioDelMapa {
  corte: string;
  ventana: { desde: number; hasta: number };
}

export class MunicipioNoEncontrado extends Error {
  constructor(readonly codigo: string) {
    super(`Municipio no encontrado: ${codigo}`);
    this.name = 'MunicipioNoEncontrado';
  }
}

/** No published cut, or a published file is missing or fails its schema. */
export class CorteNoDisponible extends Error {
  constructor(motivo: string) {
    super(`Corte no disponible: ${motivo}`);
    this.name = 'CorteNoDisponible';
  }
}

/** `anios` only when the file has the years: without it the page stays on the window (spec §10). */
const conAnios = (anios: number[] | undefined) => (anios ? { anios } : {});

/**
 * The municipalities of the window, or of one year already validated (a year with no contracts is
 * `null`, never 0). A file without the years of every municipality cannot answer a year: 503.
 */
export function municipiosDe(archivo: MunicipiosArchivo, anio?: number): MunicipiosDelCorte {
  if (anio !== undefined && archivo.municipios.some((m) => !m.contratosPorAnio))
    throw new CorteNoDisponible(`los municipios del corte ${archivo.corte} no traen años`);
  return {
    corte: archivo.corte,
    ventana: archivo.ventana,
    ...(anio === undefined ? {} : { anio }),
    ...conAnios(archivo.anios),
    municipios: archivo.municipios.map(({ contratosPorAnio, ...m }) => ({
      ...m,
      contratosUbicados:
        anio === undefined ? m.contratosUbicados : (contratosPorAnio?.[String(anio)] ?? null),
    })),
  };
}

/** The departments and the national total of the window, or of one year already validated. */
export function departamentosDe(
  archivo: DepartamentosArchivo,
  anio?: number,
): DepartamentosDelCorte {
  const { porAnio, anios, ...ventana } = archivo;
  if (anio === undefined) return { ...ventana, ...conAnios(anios) };
  const delAnio = porAnio?.[String(anio)];
  if (!delAnio)
    throw new CorteNoDisponible(`los departamentos del corte ${archivo.corte} no traen ${anio}`);
  const cifras = new Map(delAnio.departamentos.map((d) => [d.codigo, d]));
  return {
    corte: archivo.corte,
    ventana: archivo.ventana,
    anio,
    ...conAnios(anios),
    nacional: delAnio.nacional,
    departamentos: archivo.departamentos.map((d) => {
      const c = cifras.get(d.codigo);
      if (!c) throw new CorteNoDisponible(`al año ${anio} le falta el departamento ${d.codigo}`);
      return {
        ...d,
        contratosEnMunicipios: c.contratosEnMunicipios,
        contratosSoloDepartamento: c.contratosSoloDepartamento,
      };
    }),
  };
}
