import {
  CorteNoDisponible,
  type CorteVigente,
  type DepartamentosDelCorte,
  departamentosDe,
  MunicipioNoEncontrado,
  type MunicipiosDelCorte,
  type MunicipioSeleccionado,
  municipiosDe,
} from '../domain/mapa';
import { AnioInvalido } from '../domain/resumen-municipal';
import type { ConsultarMapa } from './ports/consultar-mapa';

export function obtenerCorte(puerto: ConsultarMapa) {
  return async (): Promise<CorteVigente> => {
    const corte = await puerto.corteVigente();
    if (!corte) throw new CorteNoDisponible('sin corte publicado');
    return corte;
  };
}

/**
 * `anio` arrives as text from the query string; one outside `anios` is a 400, as in /resumen.
 * A cut published before «Colombia by year» has no years: asking one is a 503.
 */
function anioValido(anioPedido: string, anios: number[] | undefined, corte: string): number {
  if (!anios) throw new CorteNoDisponible(`el corte ${corte} no trae cifras por año`);
  const anio = /^\d{4}$/.test(anioPedido) ? Number(anioPedido) : Number.NaN;
  if (!anios.includes(anio)) throw new AnioInvalido(anios);
  return anio;
}

export function listarMunicipios(puerto: ConsultarMapa) {
  const corte = obtenerCorte(puerto);
  return async (anioPedido?: string): Promise<MunicipiosDelCorte> => {
    const vigente = await corte();
    const archivo = await puerto.municipios(vigente.corte);
    if (!archivo) throw new CorteNoDisponible(`faltan los municipios del corte ${vigente.corte}`);
    const anio =
      anioPedido === undefined ? undefined : anioValido(anioPedido, archivo.anios, vigente.corte);
    return municipiosDe(archivo, anio);
  };
}

export function listarDepartamentos(puerto: ConsultarMapa) {
  const corte = obtenerCorte(puerto);
  return async (anioPedido?: string): Promise<DepartamentosDelCorte> => {
    const vigente = await corte();
    const archivo = await puerto.departamentos(vigente.corte);
    if (!archivo)
      throw new CorteNoDisponible(`faltan los departamentos del corte ${vigente.corte}`);
    const anio =
      anioPedido === undefined ? undefined : anioValido(anioPedido, archivo.anios, vigente.corte);
    return departamentosDe(archivo, anio);
  };
}

export function obtenerMunicipio(puerto: ConsultarMapa) {
  const listar = listarMunicipios(puerto);
  return async (codigo: string): Promise<MunicipioSeleccionado> => {
    const { corte, ventana, municipios } = await listar();
    const municipio = municipios.find((m) => m.codigo === codigo);
    if (!municipio) throw new MunicipioNoEncontrado(codigo);
    return { corte, ventana, ...municipio };
  };
}
