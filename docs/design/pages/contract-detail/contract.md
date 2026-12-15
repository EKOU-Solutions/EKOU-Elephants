# Detalle de contrato · Contrato de la API

> [Cómo se calculan y se leen las señales del MVP](../../../senales.md). Esta guía actualiza el alcance de señales descrito en este documento.

> Página: Detalle de contrato (TASK-12, [#19](https://github.com/EKOU-Solutions/EKOU-Elephants/issues/19), Corte 4) · Estado: **Aprobado el 2026-11-17** (Jouler, con las decisiones de abajo) · Revisado: 2026-11-17 contra `main` @ `7a4818d`

El paso 0 de [Construir una página](../../../../.claude/skills/elephant-designer/references/build-page.md) no encontró contrato: la API no tiene ninguna ruta de contratos. Este documento lo propone. Los datos reales que lo sustentan están en [data.md](data.md).

## Alcance

Solo TASK-12: mostrar un contrato por su identificador, con el enlace a su registro en SECOP, aplicando los criterios de datos personales de TASK-08. Quedan fuera la lista de contratos del municipio (TASK-11), las señales (TASK-13) y la lista de adiciones y suspensiones con fecha y motivo (fase 2).

## Camino de los datos

```
SECOP I y II → pipeline (silver `contratos`) → gold `contrato_detalle` → export → Worker de datos → nuestra API → pantalla
```

- La API lee archivos JSON del Worker de datos por un puerto de salida, igual que el mapa. No usa PostgreSQL.
- **Qué contratos tienen detalle:** los de la ventana del mapa (2021–2026) de los que sabemos al menos el departamento: los ubicados en un municipio con confianza (los que cuenta `contratosUbicados`) y, desde el 2026-12-06 (TASK-11), los que el mapa cuenta solo en su departamento, con `location.municipality: null`. Los que no tienen ningún lugar no tienen detalle. Ver «Actualización 2026-12-06».
- El Worker de datos admite 20.000 archivos por versión y 25 MiB por archivo (plan gratuito, [límites de Workers](https://developers.cloudflare.com/workers/platform/limits/), consultado el 2026-11-17). No cabe un archivo por contrato: los contratos se publican en **grupos**, y la API abre un solo grupo por consulta.

## Decisiones (Jouler, 2026-11-17)

| # | Decisión | Qué se decidió |
| --- | --- | --- |
| 1 | Dónde se guardan los contratos | **Worker de datos, en grupos** (opción A), con los **seis años de la ventana del mapa**, comprimidos con gzip y solo en el corte vigente. La API nunca consulta SECOP. Ver «Actualización 2026-12-05 (2)» |
| 2 | Idioma de la API | **Inglés**: rutas, campos y códigos de error. Los nombres de las rutas podrían pasar a español más adelante. Comentarios explicativos en español solo si de verdad hacen falta |
| 3 | Adiciones y suspensiones | **Solo el resumen** que ya trae silver, mientras no exista el detalle. La lista con fecha y motivo es de fase 2 |
| 4 | Retraso (`retraso_dias`) | **No va en el detalle.** Es una alerta: entra por el flujo de señales y patrones (TASK-13) |
| 5 | Orden con TASK-11 | El detalle se entrega con su **URL propia** y el enlace queda listo. El criterio «se abre desde la lista» se cierra cuando TASK-11 exista |

**Fin inicial (`originalEnd`):** no se publica por ahora (Jouler, 2026-12-05; pregunta abierta 2 de [spec.md](spec.md#7-preguntas-abiertas)). La página calcula el fin inicial como el fin menos los días agregados.

### Decisión 1: opciones que se compararon

| Opción | Costo | Cabe hoy | Contra |
| --- | --- | --- | --- |
| **A. Worker de datos, en grupos** (elegida) | $ 0, sin tarjeta | Sí: 4.096 grupos gzip de unos 100 kB (dos años) | Hay que cambiar `corte-mensual.yml` (lo hace una persona). Con los seis años de la ventana eran 7,9 GB (medido el 2026-11-18) |
| B. Cloudflare R2 | Gratis hasta un tope, con tarjeta | Sí | El equipo ya lo descartó por exigir tarjeta (`docs/ci-cd.md`) |
| C. Neon PostgreSQL | Gratis hasta 1 GB por proyecto | No: se necesitan unos 8 GB | Habría que pagar o reducir la ventana a un año |
| D. Cloudflare D1 | Gratis hasta 500 MB por base | No | El plan gratuito escribe 100.000 filas al día: cargar el corte tomaría meses |
| E. Consultar datos.gov.co en cada visita | $ 0 | — | Rompe el ADR 0002: la app dependería de la fuente y perdería las reglas de silver y la seudonimización |

Límites de Neon y D1 consultados el 2026-11-17 en [neon.com/docs/introduction/plans](https://neon.com/docs/introduction/plans), [D1: límites](https://developers.cloudflare.com/d1/platform/limits/) y [D1: precios](https://developers.cloudflare.com/d1/platform/pricing/).

### Actualización 2026-12-05: solo dos años y grupos comprimidos (reemplazada por la siguiente)

El equipo decidió que el selector de año de los contratos empiece con 2026 y 2025. El detalle publica solo los contratos firmados en el año del corte y el anterior (variable de dbt `anios_contratos`, por defecto 1); el mapa y los resúmenes conservan su ventana completa.

| | Antes (seis años) | Ahora (año del corte y el anterior) |
| --- | --- | --- |
| Contratos | 6,78 M (medido, corte 2026-11) | unos 2,25 M (estimado con el mapa del corte 2026-12: 1,16 M de 2025 y 1,09 M de 2026) |
| Peso por corte | 7,9 GB sin comprimir | unos 2,6 GB sin comprimir, unos 0,4 GB con gzip (estimado con la compresión real del paquete de 2026-11, ×6,6) |
| Archivos por corte | 16.384 de 480 kB | 4.096 gzip de unos 100 kB (unos 550 contratos cada uno) |
| Cortes con contratos en el Worker | Solo el vigente | Los dos publicados: unos 11.700 archivos de 20.000, con espacio para las listas de TASK-11 |

- **CPU:** descomprimir un grupo y buscar la línea tomó menos de 1,5 ms en un equipo local (Node, grupo sintético de 550 contratos). El tope del plan gratuito es 10 ms por petición. En el Worker no está medido.
- **Contratos más antiguos:** su `id` no está en el grupo, así que la API responde `404 contract_not_found`, como con un `id` que no existe. Qué muestra la página en ese caso (por ejemplo, «por ahora publicamos contratos de 2025 y 2026») pasa por el flujo de diseño.
- **Más años después, sin pagar:** un segundo Worker de datos solo de archivos estáticos para los años anteriores, que se actualiza con menos frecuencia. Cada Worker tiene su propio límite de 20.000 archivos. La API lo consulta cuando el contrato no está en el del corte. Con el plan de pago de Workers (USD 5 al mes, exige tarjeta) el límite sube a 100.000 archivos por Worker y cabría todo en uno ([límites](https://developers.cloudflare.com/workers/platform/limits/), consultado el 2026-12-05).
- **Armar en el navegador los años antiguos no reduce el peso:** la página igual le pide el contrato a la API, y la API necesita los datos en algún lado. Lo que cambia el peso es dónde se guardan, no dónde se arma la página.

### Actualización 2026-12-05 (2): los seis años del mapa, sin consultar SECOP

Reemplaza la anterior (Jouler, 2026-12-05). Que un año entero desaparezca de golpe en enero no es aceptable, y la app **nunca** consulta SECOP mientras alguien la usa: si datos.gov.co se cae o cambia un dato, no puede afectar lo que mostramos (riesgo reputacional). Por eso:

- **Detalle:** se publican todos los contratos de la ventana del mapa, el año del corte y los cinco anteriores (variable de dbt `anios_ventana`, 2021–2026 en 2026). Todo contrato que el mapa cuenta, y que la lista de TASK-11 muestre, tiene su detalle. La API lo lee del Worker de datos, lo arma y lo deja en caché, como antes.
- **Solo el corte vigente lleva contratos:** con los dos cortes no cabrían, junto con las listas de TASK-11, en los 20.000 archivos del plan gratuito. Del corte anterior queda solo el mapa.
- **Contratos anteriores a la ventana:** no salen en el mapa ni en las listas, así que solo se llega a ellos con un enlace directo. La API responde `404 contract_not_found` con `reason: "before_window"` cuando el número lo sugiere, y la página explica que mostramos los contratos de los últimos seis años (ver «Errores», 2026-12-05).
- **Opciones descartadas:** consultar datos.gov.co desde la API para los años antiguos (opción E: dependencia y riesgo reputacional), y pagar Workers (USD 5 al mes) para que quepan dos cortes.

| | Dos años (versión anterior) | Seis años (ahora) |
| --- | --- | --- |
| Contratos (corte 2026-12, medido) | 2.247.142 | 6.874.351, igual a la suma del mapa para 2021–2026 |
| Peso con gzip | 389 MB | 1,15 GB |
| Export en un equipo local | 65 s | 3 min 18 s |
| Archivos | 4.096 por corte, en los dos cortes | 4.096, solo en el vigente (cada uno de unos 280 kB) |
| Archivos del Worker de datos | unos 11.700 | unos 6.400, más unos 8.900 de las listas de TASK-11 (estimado): unos 15.300 de 20.000 |

- **Subida al Worker de datos del PR #51 (2026-12-05):** 5.252 archivos y 1,1 GB en 68 s. Veintiún contratos al azar de 2021 a 2026, de SECOP I y II, respondieron 200 en la API del preview en 0,1–0,7 s.
- **CPU:** descomprimir un grupo de seis años y analizar una línea tomó 1,7 ms de mediana y 4,1 ms en el percentil 90 en un equipo local (Node). El tope del plan gratuito es 10 ms por petición. En el Worker no está medido.

### Actualización 2026-12-06: contratos sin municipio identificado

Pedido de Jouler en TASK-11 ([especificación de las listas](../municipality-contracts/spec.md), sección 7.2 y 8): los contratos que el mapa cuenta solo en su departamento (no hay municipio confiable) también tienen detalle, porque aparecen en la lista del departamento.

- El gold `contract_detail` pasa de «municipio confiable» a «al menos departamento», con los mismos niveles que `mapa_niveles_corte`. Esos contratos llegan con `location.municipality: null` y su departamento. Los que no tienen ningún lugar siguen sin detalle.
- La API los acepta con su esquema estricto (`municipality` puede ser `null`; nada más cambia).
- Medido con el corte 2026-12: 7.511.567 contratos (6.874.351 en municipios y 637.216 sin municipio), 1,26 GB con gzip en los mismos 4.096 grupos (unos 307 kB cada uno; antes 1,15 GB).
- La página todavía no tiene el diseño de este caso (pasa por el flujo de diseño). Mientras tanto muestra el departamento en lugar del municipio y vuelve a `/mapa/departamento/<código>`.

## Convenciones

| Tema | Regla |
| --- | --- |
| Nombres de campos | Inglés, camelCase (decisión 2) |
| Identificador | El `id_contrato` de SECOP, sin transformar |
| Dinero | Centavos de peso, entero exacto (`…Cents`), como en la API actual |
| Fechas | ISO 8601 (`"2025-06-09"`) |
| Municipio y departamento | Código DIVIPOLA como texto, con su cero inicial |
| Dato faltante | `null`, nunca `0`. La interfaz muestra «Sin datos» |
| Errores | `{ "error": "<código>" }` con un código estable; el 404 agrega `reason` |

## Endpoint

### `GET /api/contracts/:id`

`id` cumple `^(CO\d{1,3}\.PCCNTR\.\d{1,12}|\d{1,12}(-\d{1,12}){3})$` y tiene 40 caracteres como máximo.

| Estado | Cuerpo | Cuándo |
| --- | --- | --- |
| 200 | `ContractDetail` | El contrato está en el corte vigente |
| 400 | `{ "error": "invalid_contract_id" }` | El id no cumple el patrón. No se consultan los datos |
| 404 | `{ "error": "contract_not_found", "reason": "…", "cut": "2026-12" }` | El id es válido y no está en el corte vigente. `reason` dice por qué parece faltar (ver «Errores») |
| 503 | `{ "error": "corte_no_disponible" }` | No hay corte publicado o un archivo no cumple el esquema (código que ya existe) |

Caché: `public, max-age=300, stale-while-revalidate=86400`, como el mapa.

```ts
interface ContractDetail {
  cut: string;                    // "2026-11"
  id: string;                     // "CO1.PCCNTR.7954915"
  source: 'secop_i' | 'secop_ii';
  sourceUrl: string | null;       // registro del proceso en SECOP
  description: string | null;     // objeto del contrato, tal como viene
  type: string | null;            // "Obra", "Prestación de servicios"
  isPublicWorks: boolean;
  procurementMethod: string | null;
  methodJustification: string | null;
  status: ContractStatus;
  sourceStatus: string | null;    // estado tal como lo escribe SECOP
  provisional: boolean;           // firmado hace poco: SECOP puede no haberlo cargado completo
  buyer: { name: string; taxId: string | null };
  supplier: Supplier;
  location: {
    municipality: { code: string; name: string } | null; // null: sin municipio identificado (TASK-11)
    department: { code: string; name: string };
  };
  dates: {
    signed: string;
    start: string | null;
    end: string | null;           // fecha vigente, con prórrogas
    addedDays: number | null;     // null si no se reportan días adicionados
  };
  amounts: {
    currentCents: number | null;  // valor actual, con adiciones
    initialCents: number | null;  // valor al firmar
    changePct: number | null;     // 0.21 = 21 % más que al firmar; negativo si bajó; null si no se puede calcular
    exceedsLegalAdditionLimit: boolean; // subió más del 50 % (Ley 80, art. 40)
    reliable: boolean;            // false: el valor trae una alerta de magnitud
    paidCents: number | null;     // null = pago no reportado; nunca 0 por defecto
  };
}

type ContractStatus =
  | 'not_started' | 'active' | 'suspended' | 'finished' | 'expired_unclosed';

type Supplier =
  | { kind: 'company'; name: string; taxId: string | null }
  | { kind: 'natural_person' }    // TASK-08: sin nombre, sin documento, sin seudónimo
  | { kind: 'unknown' };          // SECOP no trae el documento
```

### Errores

Pedido de Jouler, 2026-12-05: que «no existe» distinga un contrato anterior a la ventana de uno que todavía no llega al corte.

```ts
type NotFound =
  | { error: 'contract_not_found'; reason: 'before_window'; cut: string; windowFrom: number; windowTo: number }
  | { error: 'contract_not_found'; reason: 'after_cut' | 'unknown'; cut: string };
```

| `reason` | Cuándo | La página dice |
| --- | --- | --- |
| `before_window` | SECOP II: el número `n` de `CO1.PCCNTR.<n>` es menor que `secopII.windowStartId`. SECOP I: el año de dos cifras con que empieza el id (`20-…` → 2020) es anterior a `windowFrom` | «Parece un contrato anterior a {windowFrom}…» y la búsqueda de SECOP |
| `after_cut` | SECOP II: `n` es mayor que `secopII.maxId`. SECOP I: el año del id es el siguiente al del corte | «Puede que este contrato sea más nuevo que nuestros datos…» con la fecha del corte |
| `unknown` | Cualquier otro caso (también un id de SECOP II con otro prefijo que `CO1`, cuya numeración no está medida), o el corte no trae `indice.json` o no cumple su esquema. Nunca es un 503 | El mensaje genérico |

- **Son estimaciones, no certezas,** y la página las dice como tales («Parece…»). Medido en el corte 2026-12 (`contract_detail`): los ids de SECOP II son consecutivos, el mayor es 10.238.604 y los contratos firmados en 2021 tienen `n` desde unos 2.100.000 en el percentil 1 (hay unos pocos ids más antiguos, de procesos abiertos años antes). En SECOP I, el año del id es el del proceso y coincide con el de la firma en el ~97 % de los contratos. Un contrato de la ventana sin ningún lugar (ni municipio ni departamento) no tiene detalle y suele caer en `unknown`.
- **Índice del corte:** `export-contracts` escribe `datos/<corte>/contratos/indice.json` junto a los grupos y lo empaqueta en `contratos-0.tar` (no suelto en el Release, para que no se mezcle con los JSON del mapa):

  ```json
  { "windowFrom": 2021, "windowTo": 2026, "secopII": { "maxId": 10238604, "windowStartId": 2100000 } }
  ```

  `windowTo` es el año del corte y `windowFrom`, ese año menos cinco (la misma ventana que `anios_ventana` en dbt; una prueba del pipeline falla si difieren). `maxId` y `windowStartId` cuentan solo los ids `CO1.PCCNTR.<n>` y son `null` si el corte no trae contratos de SECOP II (o del primer año). La API lo lee **solo cuando no encuentra el contrato**; si falta o no se puede leer, responde `unknown`.

### Ejemplo (contrato real del corte 2026-11)

```json
{
  "cut": "2026-11",
  "id": "CO1.PCCNTR.7954915",
  "source": "secop_ii",
  "sourceUrl": "https://community.secop.gov.co/Public/Tendering/OpportunityDetail/Index?noticeUID=CO1.NTC.8249008&isFromPublicArea=True&isModal=true&asPopupView=true",
  "description": "Aunar esfuerzos administrativos; técnicos y financieros entre el MUNICIPIO DE PASTO y JUNTA DE ACCIÓN COMUNAL DE LA VEREDA MOJONDINOY para la ejecución del mantenimiento rutinario de las vías rurales del Corregimiento de El Encano…",
  "type": "Obra",
  "isPublicWorks": true,
  "procurementMethod": "Contratación directa",
  "methodJustification": "Convenios Solidarios Regimen articulo 92 Ley 2166 de 2021",
  "status": "expired_unclosed",
  "sourceStatus": "Modificado",
  "provisional": false,
  "buyer": { "name": "ALCALDIA DE PASTO", "taxId": "891280000" },
  "supplier": { "kind": "company", "name": "JAC Mojondinoy", "taxId": "800167184" },
  "location": {
    "municipality": { "code": "52001", "name": "Pasto" },
    "department": { "code": "52", "name": "Nariño" }
  },
  "dates": { "signed": "2025-06-09", "start": "2025-07-09", "end": "2026-09-30", "addedDays": 273 },
  "amounts": {
    "currentCents": 6781538313,
    "initialCents": 5609556600,
    "changePct": 0.2089,
    "exceedsLegalAdditionLimit": false,
    "reliable": true,
    "paidCents": null
  }
}
```

La fuente y la fecha del corte que muestra la pantalla salen de `GET /api/mapa/corte`, que ya existe.

## Campos: origen y fase

| Campo | Origen (silver `contratos`) | Conjunto de datos | Fase |
| --- | --- | --- | --- |
| `id`, `source`, `sourceUrl` | `id_contrato`, `fuente`, `url_proceso` | `jbjy-vk9h`, `f789-7hwg` | MVP |
| `description`, `type`, `isPublicWorks` | `objeto`, `tipo_contrato`, `es_obra` | Los mismos | MVP |
| `procurementMethod`, `methodJustification` | `modalidad`, `justificacion_modalidad` | Los mismos | MVP |
| `status`, `sourceStatus`, `provisional` | `estado_ejecucion` (calculado, regla S07), `estado_origen`, `mes_provisional` (S14) | Los mismos | MVP |
| `buyer` | `nombre_entidad`, `nit_entidad` | Los mismos | MVP |
| `supplier` | `tipo_persona_contratista`, `nombre_contratista`, `contratista_id` (calculado, regla S12 y TASK-08) | Los mismos | MVP |
| `location` | `cod_mpio_ejecucion` (calculado, regla S08) y nombres de DIVIPOLA | `gra4-pcp2`, `gdxc-w37w` | MVP |
| `dates` | `fecha_firma`, `fecha_inicio`, `fecha_fin`, `dias_adicionados` | `jbjy-vk9h`, `f789-7hwg` | MVP |
| `amounts` | `valor_actual`, `valor_inicial` (SECOP II: del proceso, `p6dx-8zbt`), `pct_sobrecosto`, `adicion_supera_50pct`, `valor_confiable`, `valor_pagado` con `pago_reportado` | Los mismos | MVP |
| Retraso | `retraso_dias` | Calculado | TASK-13 (decisión 4) |
| Competencia (invitados, respuestas) | `proveedores_invitados`, `respuestas_al_proceso` | `p6dx-8zbt` | TASK-13 |
| Lista de adiciones y suspensiones | — | `cb9c-h8sn`, `u99c-7mfm` | Fase 2 |
| Señales | — | Calculado (TASK-07) | TASK-13 |

## Datos personales (TASK-08)

Se aplica [`docs/datos-personales.md`](https://github.com/EKOU-Solutions/EKOU-Elephants/pull/27) (PR #27, todavía en revisión), con su criterio más conservador:

- Persona natural: la API responde solo `{ "kind": "natural_person" }`. No salen el nombre, el documento ni el seudónimo `k1_…`.
- Persona jurídica, consorcio o unión temporal: razón social y NIT.
- Entidad pública: nombre y NIT. No hay nombres de servidores públicos en silver.
- `description` se publica como viene de SECOP.
- Una prueba del pipeline falla si un contrato con persona natural lleva nombre o documento en el archivo publicado.

## Ajustes al implementar (2026-11-18)

Cambios pequeños que salieron de los datos reales; no cambian las decisiones:

- `increasePct` pasó a llamarse `changePct`: más de 100.000 contratos bajaron de valor, así que el cambio puede ser negativo.
- `description` puede ser `null` (un contrato del corte no trae objeto) y `dates.signed` nunca lo es.
- `status` tiene cinco valores. Los contratos cancelados o anteriores a la firma no entran al mapa ni tienen detalle.
- Un valor que no cabe como entero exacto (8 contratos con errores de magnitud) sale como `null` y con `reliable: false`.

## Archivos publicados

`datos/<corte>/contratos/<grupo>.ndjson.gz` (y `indice.json`, ver «Errores»): 4.096 archivos del corte vigente, comprimidos con gzip, cada uno con unos 1.830 contratos de la ventana del mapa (desde el 2026-12-06, también los sin municipio identificado), uno por línea, con la forma `ContractDetail` sin `cut`.

- **Grupo:** los primeros 16 bits del SHA-256 del `id`, llevados a 4.096 grupos, en hexadecimal de cuatro cifras (`CO1.PCCNTR.7954915` → `0bc2`). La regla está en `pipeline/src/ekou_pipeline/contracts.py` y en `src/modules/contracts/adapters/data-worker/`; una prueba en cada lado fija los mismos valores.
- **Línea:** empieza siempre por `{"id":"<id>",`. La API descomprime el grupo, busca esa línea como texto y solo analiza esa, para no gastar CPU en el archivo entero.
- **Medido con el corte 2026-11 (2026-11-18), con los seis años y sin comprimir:** 6.778.189 contratos, 7,9 GB en total. El export tardó 1,5 minutos y el empaquetado otro tanto. Con los seis años y gzip, el corte 2026-12 da 1,15 GB (ver «Actualización 2026-12-05 (2)»).
- **Release:** los grupos viajan en cuatro archivos `contratos-<n>.tar` (`ekou-pipeline export-contracts --pack`), porque el Release solo admite archivos sueltos. No se comprimen otra vez: los grupos ya son gzip.
- **Solo el corte vigente** lleva contratos en el Worker de datos. Durante el cambio de corte, una petición que leyó el `latest.json` anterior puede no encontrar su grupo y responde 404 una vez; la caché de la página evita que se repita.

Comprobado el 2026-12-05: Cloudflare aceptó 1,1 GB en un Worker de archivos estáticos del plan gratuito (el de datos del PR #51), en 68 s. Su documentación no fija un límite de peso total.
