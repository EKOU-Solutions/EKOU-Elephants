# Contratos del municipio y del departamento · Contrato de la API

> Sección: lista de contratos del municipio en la ficha del mapa (TASK-11, [#18](https://github.com/EKOU-Solutions/EKOU-Elephants/issues/18), Corte 3) · Estado: **Propuesto el 2026-12-05** (decisiones de Jouler, abajo); **ampliado el 2026-12-06** con la sección 8 de la [especificación](spec.md#8-lo-que-esta-especificación-le-pide-a-la-api-y-a-los-datos) (ver «Cambios del 2026-12-06») · Base: rama `feature/TASK-11-contratos-municipio`, sobre TASK-12 (PR #51)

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

## Cambios del 2026-12-06

Pedidos por la [especificación](spec.md) (sección 8, «Valor de la fila» y «Segunda ronda»):

- Cada contrato trae `reliable`, y `currentCents` llega también cuando el valor no es confiable: `null` queda solo para el valor desconocido. El orden no cambia.
- Ruta nueva para la lista del **departamento**: sus municipios más los contratos sin municipio identificado.
- La lista de **Bogotá (11001)** incluye los contratos registrados solo como Bogotá, D.C. (departamento 11).
- Esos contratos sin municipio también tienen detalle ([contrato del detalle](../contract-detail/contract.md#actualización-2026-12-06-contratos-sin-municipio-identificado)).
- Los contratos sin ningún lugar (16.282 en la ventana) no entran en ninguna lista.

## Rutas

`GET /api/contracts?municipality=<DANE de 5 cifras>&year=<AAAA>&page=<n>`

`GET /api/contracts?department=<DANE de 2 cifras>&year=<AAAA>&page=<n>`

- Se pide un municipio **o** un departamento, nunca los dos.
- `page` es opcional (por defecto 1). Cada página trae 50 contratos.
- Caché: `public, max-age=300, stale-while-revalidate=86400`, como el resto de los datos del corte.

Municipio:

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
      "currentCents": 6781538313,
      "reliable": true
    }
  ],
  "cut": "2026-12"
}
```

Departamento (Nariño, 2026, datos reales del corte 2026-12):

```json
{
  "department": "52",
  "year": 2026,
  "total": 42346,
  "totalSinMunicipio": 4290,
  "page": 1,
  "pageSize": 50,
  "pages": 847,
  "items": [
    {
      "id": "CO1.PCCNTR.9496559",
      "source": "secop_ii",
      "description": "CONSTRUCCIÓN; GESTIÓN SOCIAL; AMBIENTAL; PREDIAL Y DE SOSTENIBILIDAD DE LA VARIANTE ORIENTAL DE CHACHAGÜÍ…",
      "buyer": "INVIAS",
      "signed": "2026-06-22",
      "currentCents": 65039955849500,
      "reliable": true,
      "municipality": { "code": "52240", "name": "Chachagüí" }
    }
  ],
  "cut": "2026-12"
}
```

| Campo | Qué es | Nulo |
| --- | --- | --- |
| `municipality` o `department` (raíz) | El lugar pedido | Nunca |
| `totalSinMunicipio` | Contratos de la lista sin municipio identificado (se sabe el departamento, no el municipio). Solo en el departamento y en Bogotá (11001); en los demás municipios no aparece | Nunca: `0` si no hay |
| `id` | Identificador de SECOP; abre `/contratos/<id>` | Nunca |
| `source` | `secop_i` o `secop_ii` | Nunca |
| `description` | Objeto del contrato, recortado a 200 caracteres con «…». El texto completo está en el detalle | SECOP no trae el objeto |
| `buyer` | Entidad que contrata | Nunca |
| `signed` | Fecha de firma (ISO) | Nunca |
| `currentCents` | Valor actual en centavos de peso, **también cuando no es confiable** | El valor no se conoce |
| `reliable` | `false`: el valor tiene una alerta de magnitud o no se conoce. Los no confiables y los nulos van al final de la lista, por `id` | Nunca |
| `municipality` (ítem) | `{ code, name }` del municipio del contrato. Solo en las listas que mezclan lugares: el departamento y Bogotá (11001) | `null`: sin municipio identificado |

- **Departamento:** `total` es igual a `contratosEnMunicipios + contratosSoloDepartamento` de ese año en el mapa, y `totalSinMunicipio` a `contratosSoloDepartamento`. `export-contracts` lo comprueba contra `mapa_niveles_corte` y falla si no coinciden.
- **Bogotá (11001):** su `total` es el del mapa (`contratosPorAnio`) más los contratos registrados solo como departamento 11, que llegan con `municipality: null` (2026: 194.046 + 20.981 = 215.027). Su resumen (`contratado.contratos`) cuenta lo mismo y trae `contratosSoloDepartamento` ([contrato del resumen](../resumen-municipal/contract.md); decisión de Jouler, 2026-12-06).

**Datos personales (TASK-08):** la lista no trae al contratista, así que no puede identificar a una persona natural. La API valida cada fila con un esquema estricto: un campo de más responde 503 y nunca llega a la pantalla.

## Errores

| Caso | Respuesta |
| --- | --- |
| Lugar sin contratos ese año | 200 con `total: 0`, `pages: 0` e `items: []` (y `totalSinMunicipio: 0` en el departamento y en Bogotá) |
| `municipality`, `department`, `year` o `page` con forma inválida, o los dos lugares a la vez, o ninguno | 400 `{"error":"invalid_list_query"}`, sin leer datos |
| Año fuera de los seis del corte | 400 `{"error":"year_out_of_window","from":2021,"to":2026}` |
| Página después de la última | 404 `{"error":"page_not_found"}` |
| No hay corte publicado o un archivo no cumple el esquema | 503 `{"error":"corte_no_disponible"}` |

## Archivos publicados

`datos/<corte>/listas-contratos/<municipio>/<año>-<parte>.ndjson.gz` y `datos/<corte>/listas-contratos/departamento/<departamento>/<año>-<parte>.ndjson.gz`, solo del corte vigente:

- Cada archivo tiene una primera línea `{"total":<contratos de la lista>}` (en el departamento y en Bogotá, `{"total":…,"totalSinMunicipio":…}`) y hasta 2.000 contratos, uno por línea, ya en orden. La API abre un solo archivo por página y solo analiza las 50 líneas que devuelve.
- Un lugar sin contratos en un año no tiene archivo.
- Viajan en el Release como un solo `listas-contratos.tar` (`ekou-pipeline export-contracts --pack`), con las carpetas de los municipios y `departamento/`, y el corte mensual los desempaqueta con `descargarContratos` (`scripts/datos.mjs`).
- **Medido con el corte 2026-12 (2026-12-05), solo municipios:** 6.670 listas, 6.874.351 contratos (igual a la suma del mapa), 8.636 archivos y 327 MB, en 69 s en un equipo local.
- **Medido con el corte 2026-12 (2026-12-06), con departamentos y Bogotá** (base armada con el `contratos.parquet` del Release `corte-2026-12`):

  | | Listas | Contratos | Archivos | Peso (gzip) |
  | --- | --- | --- | --- | --- |
  | Municipios | 6.670 | 7.033.705 (6.874.351 + 159.354 de Bogotá sin municipio) | 8.716 | 344 MB |
  | Departamentos | 198 (33 × 6 años) | 7.511.567 (6.874.351 en municipios + 637.216 sin municipio) | 3.850 | 430 MB |
  | Total | 6.868 | — | 12.566 | 774 MB (`listas-contratos.tar`: 797 MB) |

  - Las 198 listas de departamento coinciden con `departamentos.json` del Release, año por año. Nariño 2026: 42.346 = 38.056 + 4.290; 2025: 56.983 = 52.546 + 4.437.
  - Bogotá tiene la lista más larga: 251.257 contratos en 2025 (228.220 + 23.037 sin municipio), en 126 archivos.
  - `export-contracts` completo (grupos del detalle, listas y paquetes) tardó 6 min 26 s en un equipo local, con un pico de unos 10 GB de memoria.
- **Límite del Worker de datos (20.000 archivos por versión en el plan gratuito):** 2.311 del mapa (dos cortes de 5 JSON y 1.150 resúmenes, más `latest.json`), 4.097 del detalle (4.096 grupos e `indice.json`) y 12.566 de las listas: **18.974**. Quedan unos 1.000 de margen; el corte mensual falla antes de desplegar si se pasa.

## Pendiente

- El diseño de la sección: bocetos, especificación y pantalla, por el flujo de diseño.
- Prueba en el Worker: CPU de una página de la lista. En un equipo local, descomprimir un archivo de 2.000 contratos (157 kB) y analizar 50 líneas tomó 1,4 ms de mediana y 2,4 ms en el percentil 90; el tope del plan gratuito es 10 ms.
