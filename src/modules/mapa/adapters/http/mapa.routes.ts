import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import type {
  CorteVigente,
  DepartamentosDelCorte,
  MunicipiosDelCorte,
  MunicipioSeleccionado,
} from '../../domain/mapa';
import type { ResumenMunicipalDatos } from '../../domain/resumen-municipal';
import type { ResumenTerritorial } from '../../domain/resumen-territorial';

const params = z.object({
  codigo: z.string().regex(/^(\d{2}|\d{5})$/, 'Código DIVIPOLA inválido'),
});
const municipioParams = z.object({ codigo: z.string().regex(/^\d{5}$/) });

// Cut data changes once a month: short cache, long revalidation (contract.md).
const CACHE_CORTE = 'public, max-age=300, stale-while-revalidate=86400';

export interface MapaCasosDeUso {
  obtenerResumenTerritorial: (codigo: string) => Promise<ResumenTerritorial>;
  obtenerCorte: () => Promise<CorteVigente>;
  listarMunicipios: (anio?: string) => Promise<MunicipiosDelCorte>;
  listarDepartamentos: (anio?: string) => Promise<DepartamentosDelCorte>;
  obtenerMunicipio: (codigo: string) => Promise<MunicipioSeleccionado>;
  obtenerResumenMunicipal: (codigo: string, anio?: string) => Promise<ResumenMunicipalDatos>;
  obtenerResumenDepartamental: (codigo: string, anio?: string) => Promise<ResumenMunicipalDatos>;
}

export function mapaRoutes(casos: MapaCasosDeUso) {
  return (
    new Hono()
      .get(
        '/territorios/:codigo/resumen',
        zValidator('param', params, (resultado, c) => {
          if (!resultado.success) return c.json({ error: 'codigo_invalido' }, 400);
        }),
        async (c) => c.json(await casos.obtenerResumenTerritorial(c.req.valid('param').codigo)),
      )
      .get('/corte', async (c) => {
        const corte = await casos.obtenerCorte();
        c.header('Cache-Control', CACHE_CORTE);
        return c.json(corte);
      })
      // `?anio=` (optional): the counts of one signing year; outside `anios` it is a 400.
      .get('/municipios', async (c) => {
        const municipios = await casos.listarMunicipios(c.req.query('anio'));
        c.header('Cache-Control', CACHE_CORTE);
        return c.json(municipios);
      })
      .get('/departamentos', async (c) => {
        const departamentos = await casos.listarDepartamentos(c.req.query('anio'));
        c.header('Cache-Control', CACHE_CORTE);
        return c.json(departamentos);
      })
      .get(
        '/municipios/:codigo',
        zValidator('param', municipioParams, (resultado, c) => {
          if (!resultado.success) return c.json({ error: 'codigo_invalido' }, 400);
        }),
        async (c) => {
          const municipio = await casos.obtenerMunicipio(c.req.valid('param').codigo);
          c.header('Cache-Control', CACHE_CORTE);
          return c.json(municipio);
        },
      )
      // `codigo` is not validated here: a malformed one is simply not found (404), per the contract.
      .get('/municipios/:codigo/resumen', async (c) => {
        const resumen = await casos.obtenerResumenMunicipal(
          c.req.param('codigo'),
          c.req.query('anio'),
        );
        c.header('Cache-Control', CACHE_CORTE);
        return c.json(resumen);
      })
      .get('/departamentos/:codigo/resumen', async (c) => {
        const resumen = await casos.obtenerResumenDepartamental(
          c.req.param('codigo'),
          c.req.query('anio'),
        );
        c.header('Cache-Control', CACHE_CORTE);
        return c.json(resumen);
      })
  );
}
