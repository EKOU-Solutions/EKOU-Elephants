# Contratos del municipio · Datos

> Paso 1 de [Construir una página](../../../../.claude/skills/elephant-designer/references/build-page.md). Fuente: export de las listas del corte 2026-12 (`export_lists` sobre `contract_detail`, equipo local, 2026-12-05) y la API del preview del PR #99 (`https://pr-99-ekou-elephants-api.ekousolutions.workers.dev/api/contracts`), consultada el 2026-12-05.

## Volumen

| | Valor |
| --- | --- |
| Listas (municipio × año, 2021–2026) | 6.670 |
| Contratos por lista: mediana | 340 |
| Percentil 90 · percentil 99 | 1.211 · 12.536 |
| La más larga | Bogotá 2025: 228.220 contratos, 4.565 páginas de 50 |
| Listas que caben en una página de 50 | 2,6 % |
| Entidades distintas por lista: mediana · percentil 90 | 11 · 24 |

**Lo que cambia el diseño:** casi toda lista necesita paginación o «ver más», y en las ciudades grandes nadie va a recorrer la lista entera. La lista sirve para ver los contratos más grandes y abrir uno, no para leerla completa.

## Campos

| Campo | Llenado | Típico | Extremos | Notas |
| --- | --- | --- | --- | --- |
| `description` | 99,999 % | 214 caracteres de mediana; 387 en el percentil 90 | 1.450 caracteres; la API lo recorta a 200 con «…» (el 56 % llega recortado) | El **54 %** viene todo en MAYÚSCULAS y el **8 %** trae saltos de línea. Algunos textos traen tildes rotas de la fuente («RECONSTRUCCIoN», «TeCNICA») |
| `buyer` | 100 % | 40 caracteres de mediana; 65 en el percentil 90 | 166: «CUNDINAMARCA - IMDRS SIBATÉ - INSTITUTO MUNICIPAL DEL DEPORTE; LA RECREACIÓN; APROVECHAMIENTO DEL TIEMPO LIBRE; LA EDUCACIÓN EXTRAESCOLAR Y EDUCACIÓN FÍSICA DE SIBATÉ» | Muchas veces trae el departamento como prefijo («CÓRDOBA - ALCALDÍA MUNICIPIO DE SAN CARLOS») |
| `currentCents` | 99,994 % | — | Máximo $4,2 billones, $4.205.028 millones (Ministerio de Minas y Energía, Barranquilla). Mínimos de pocos miles de pesos. $0 en el 0,56 % | Nulo (0,006 %) = valor desconocido o con alerta de magnitud; van al final. $0 es real («SECOP lo registra por $0», pregunta abierta 9 del detalle) |
| `signed` | 100 % | — | — | Fecha de firma |
| `source` | 100 % | SECOP II 65 %, SECOP I 35 % | — | — |

**Datos sensibles:** la lista no trae al contratista; no hay datos de personas naturales (TASK-08).

## Muestras reales

**San Carlos (Córdoba), 2026: 120 contratos** (el municipio de la captura de Jouler):

| Valor | Entidad | Objeto (inicio) | Firma |
| --- | --- | --- | --- |
| $1.424 millones | CÓRDOBA - ALCALDÍA MUNICIPIO DE SAN CARLOS | RECONSTRUCCIoN Y REFORZAMIENTO ESTRUCTURAL A BLOQUE DE AULAS EXISTENTES EN LA INSTITUCIoN… | 7 abr 2026 |
| $984 millones | ICBF REGIONAL CORDOBA | PRESTAR LOS SERVICIOS DE EDUCACIÓN INICIAL EN EL MARCO DE LA ATENCIÓN INTEGRAL A LA PRIMER… | 9 ene 2026 |
| $647 millones | DEPARTAMENTO DE CORDOBA | CONVENIO INTERADMINISTRATIVO PARA EL FORTALECIMIENTO INSTITUCIONAL DE LOS GASTOS OPERACION… | 4 nov 2026 |
| … | | | |
| $6 millones (el menor) | | PRESTACIoN DE SERVICIOS DE APOYO PARA EL FORTALECIMIENTO CUL… | |

**Pasto, 2026: 7.605 contratos.** El primero: INVIAS, «MANTENIMIENTO; REHABILITACIÓN Y SERVICIO DE OPERACIÓN DEL TÚNEL DAZA…», $300.302 millones.

## Sorpresas

1. **Mayúsculas y tildes rotas** en la mitad de los objetos: la fila se lee como un grito. ¿Se muestran tal cual (es la fuente) o se pasan a minúscula con la primera en mayúscula? Pregunta para el diseño; la API los entrega tal cual.
2. **El valor varía en seis órdenes de magnitud** dentro de una misma lista: la cifra tiene que seguir siendo legible de $6 millones a $300.302 millones.
3. **La entidad repite el municipio o el departamento** («CÓRDOBA - ALCALDÍA MUNICIPIO DE SAN CARLOS») en una ficha que ya dice dónde estamos.
