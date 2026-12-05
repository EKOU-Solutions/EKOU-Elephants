# Contratos del municipio · Contrato de la API

> Sección: lista de contratos del municipio en la ficha del mapa (TASK-11, [#18](https://github.com/EKOU-Solutions/EKOU-Elephants/issues/18), Corte 3) · Estado: **Propuesto el 2026-12-05** (decisiones de Jouler, abajo) · Base: rama `feature/TASK-11-contratos-municipio`, sobre TASK-12 (PR #51)

Paso 0 de [Construir una página](../../../../.claude/skills/elephant-designer/references/build-page.md): la API no tenía ninguna ruta para listar contratos. Este documento la propone y ya está implementada, con pruebas. El diseño de la sección (bocetos, especificación y pantalla) sigue el flujo y depende de este contrato.

## Decisiones (Jouler, 2026-12-05)

| # | Decisión | Qué se decidió |
| --- | --- | --- |
| 1 | Dónde aparece | En la ficha del municipio del mapa, filtrada por el año del selector. Cada fila abre el detalle del contrato (TASK-12) |
| 2 | Qué muestra cada fila | Objeto (recortado), entidad, valor y fecha de firma |
| 3 | Orden | Del mayor valor al menor |
| 4 | Filtros | Ninguno además del año. Los filtros por señal se definen en TASK-13 |
| 5 | De dónde salen los datos | Solo del corte mensual, publicado en nuestro Worker de datos. La API **nunca** consulta SECOP mientras alguien usa la app: si datos.gov.co se cae o cambia un dato, no puede afectar lo que mostramos |
| 6 | Qué años | Los seis del mapa (el año del corte y los cinco anteriores, 2021–2026 en 2026). La lista de un municipio y un año tiene exactamente los contratos que el mapa cuenta ahí |

## Camino de los datos

```
SECOP I y II → pipeline (gold `contract_detail`) → export-contracts → Release → Worker de datos → nuestra API → ficha del mapa
```

## Ruta

`GET /api/contracts?municipality=<DANE de 5 cifras>&year=<AAAA>&page=<n>`

- `page` es opcional (por defecto 1). Cada página trae 50 contratos.
- Caché: `public, max-age=300, stale-while-revalidate=86400`, como el resto de los datos del corte.

```json
{
  "municipality": "52001",
  "year": 2026,
  "total": 8486,
  "page": 1,
  "pageSize": 50,
  "pages": 170,
  "items": [
    {
      "id": "CO1.PCCNTR.7954915",
      "source": "secop_ii",
      "description": "Aunar esfuerzos para el mantenimiento rutinario de las vías rurales",
      "buyer": "ALCALDIA DE PASTO",
      "signed": "2026-03-01",
      "currentCents": 6781538313
    }
  ],
  "cut": "2026-12"
}
```

| Campo | Qué es | Nulo |
| --- | --- | --- |
| `id` | Identificador de SECOP; abre `/contratos/<id>` | Nunca |
| `source` | `secop_i` o `secop_ii` | Nunca |
| `description` | Objeto del contrato, recortado a 200 caracteres con «…». El texto completo está en el detalle | SECOP no trae el objeto |
| `buyer` | Entidad que contrata | Nunca |
| `signed` | Fecha de firma (ISO) | Nunca |
| `currentCents` | Valor actual en centavos de peso | El valor no se conoce o tiene una alerta de magnitud (no confiable): esos contratos van al final de la lista, por `id` |

**Datos personales (TASK-08):** la lista no trae al contratista, así que no puede identificar a una persona natural. La API valida cada fila con un esquema estricto: un campo de más responde 503 y nunca llega a la pantalla.

## Errores

| Caso | Respuesta |
| --- | --- |
| Municipio sin contratos ese año | 200 con `total: 0`, `pages: 0` e `items: []` |
| `municipality`, `year` o `page` con forma inválida | 400 `{"error":"invalid_list_query"}`, sin leer datos |
| Año fuera de los seis del corte | 400 `{"error":"year_out_of_window","from":2021,"to":2026}` |
| Página después de la última | 404 `{"error":"page_not_found"}` |
| No hay corte publicado o un archivo no cumple el esquema | 503 `{"error":"corte_no_disponible"}` |

## Archivos publicados

`datos/<corte>/listas-contratos/<municipio>/<año>-<parte>.ndjson.gz`, solo del corte vigente:

- Cada archivo tiene una primera línea `{"total":<contratos de la lista>}` y hasta 2.000 contratos, uno por línea, ya en orden. La API abre un solo archivo por página y solo analiza las 50 líneas que devuelve.
- Un municipio sin contratos en un año no tiene archivo.
- Viajan en el Release como un solo `listas-contratos.tar` (`ekou-pipeline export-contracts --pack`) y el corte mensual los desempaqueta con `descargarContratos` (`scripts/datos.mjs`).
- **Medido con el corte 2026-12 (2026-12-05):** 6.670 listas, 6.874.351 contratos (igual a la suma del mapa), 8.636 archivos y 327 MB, en 69 s en un equipo local. Bogotá tiene la lista más larga: 228.220 contratos en 2025, en 115 archivos.
- **Límite del Worker de datos:** con los 4.096 grupos del detalle y los archivos del mapa de dos cortes, unos 15.000 archivos de los 20.000 del plan gratuito. El corte mensual falla antes de desplegar si se pasa.

## Pendiente

- El diseño de la sección: bocetos, especificación y pantalla, por el flujo de diseño.
- Prueba en el Worker: CPU de una página de la lista. En un equipo local, descomprimir un archivo de 2.000 contratos (157 kB) y analizar 50 líneas tomó 1,4 ms de mediana y 2,4 ms en el percentil 90; el tope del plan gratuito es 10 ms.
