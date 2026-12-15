import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import type { ObjectStore } from '../modules/contracts/adapters/data-worker/contracts.data-worker';
import { ContractDataUnavailable, ContractNotFound } from '../modules/contracts/domain/contract';
import { ListPageNotFound, YearOutOfWindow } from '../modules/contracts/domain/contract-list';
import { CorteNoDisponible, MunicipioNoEncontrado } from '../modules/mapa/domain/mapa';
import { AnioInvalido, DepartamentoNoEncontrado } from '../modules/mapa/domain/resumen-municipal';
import { TerritorioNoEncontrado } from '../modules/mapa/domain/resumen-territorial';
import { composeContracts } from './composition/contracts';
import { componerMapa } from './composition/mapa';
import type { Queryable } from './db';

/** Without a bucket every map read finds nothing, so the API answers 503 corte_no_disponible. */
const sinDatos: ObjectStore = { get: async () => null };

/** Builds the HTTP app from injected dependencies, so tests can swap the database and the bucket. */
export function crearApp(db: Queryable, datos: ObjectStore = sinDatos) {
  const app = new Hono();

  app.use(secureHeaders());
  // API root: without it, `/api` falls through to the SPA and returns the app's HTML.
  app.get('/api', (c) =>
    c.json({
      nombre: 'EKOU Elephants API',
      rutas: [
        '/api/salud',
        '/api/mapa/territorios/:codigo/resumen',
        '/api/contracts?municipality=&year=&page=',
        '/api/contracts?department=&year=&page=',
        '/api/contracts/:id',
      ],
    }),
  );
  app.get('/api/salud', (c) => c.json({ ok: true }));
  app.route('/api/mapa', componerMapa(db, datos));
  app.route('/api/contracts', composeContracts(datos));

  app.notFound((c) => c.json({ error: 'no_encontrado' }, 404));
  app.onError((err, c) => {
    if (err instanceof TerritorioNoEncontrado)
      return c.json({ error: 'territorio_no_encontrado' }, 404);
    if (err instanceof MunicipioNoEncontrado)
      return c.json({ error: 'municipio_no_encontrado' }, 404);
    if (err instanceof ContractNotFound) {
      const { reason, cut, window } = err.detail;
      return c.json(
        {
          error: 'contract_not_found',
          reason,
          ...(cut ? { cut } : {}),
          ...(window ? { windowFrom: window.from, windowTo: window.to } : {}),
        },
        404,
      );
    }
    if (err instanceof ListPageNotFound) return c.json({ error: 'page_not_found' }, 404);
    if (err instanceof YearOutOfWindow)
      return c.json({ error: 'year_out_of_window', from: err.from, to: err.to }, 400);
    if (err instanceof DepartamentoNoEncontrado)
      return c.json({ error: 'departamento_no_encontrado' }, 404);
    if (err instanceof AnioInvalido)
      return c.json({ error: 'anio_invalido', anios: err.anios }, 400);
    if (err instanceof CorteNoDisponible || err instanceof ContractDataUnavailable) {
      console.error('Corte no disponible:', err.message); // keys and reasons only, no data
      return c.json({ error: 'corte_no_disponible' }, 503);
    }
    console.error('Unhandled error:', err.name); // no message/stack: may contain connection details
    return c.json({ error: 'error_interno' }, 500);
  });
  return app;
}
