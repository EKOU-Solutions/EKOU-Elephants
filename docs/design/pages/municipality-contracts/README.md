# Contratos del municipio y del departamento

Estado: **Especificación aprobada** (Aprobación 1, Jouler, 2026-12-06) y componentes hechos (2026-12-06); siguiente: maqueta en Storybook. Sección de la ficha del municipio del mapa. Tarea: TASK-11 [#18](https://github.com/EKOU-Solutions/EKOU-Elephants/issues/18). Rama: `feature/TASK-11-contratos-municipio`. Inicio: 2026-12-05.

| Paso | Archivo | Estado |
| --- | --- | --- |
| 0. Contrato | [contract.md](contract.md) | Propuesto el 2026-12-05, con las decisiones de Jouler; ruta `GET /api/contracts` implementada con pruebas |
| 1. Datos | [data.md](data.md) | Hecho el 2026-12-05 (corte 2026-12 y preview del PR #99) |
| 2a. Experiencia | [bocetos.html](bocetos.html) | 2026-12-05: Jouler eligió **A · Los 3 más grandes, y la lista en su propia vista** (`/mapa/<código>/contratos` dentro de la ficha), objetos en MAYÚSCULAS a minúscula con la primera en mayúscula, nulos al final |
| 2b. Especificación | [spec.md](spec.md) | 2026-12-05: escrita y revisada por `elephant-ux`. 2026-12-06: actualizada con las respuestas de Jouler (lista del departamento con los sin municipio identificado, valor homologado con el detalle, siglas y tildes, filas siempre en millones) y revisada de nuevo. **Aprobada por Jouler el 2026-12-06** |
| 3. Componentes | `src/modules/contracts/ui/ContractRow/`, `formatDescription.ts` | **Hecho el 2026-12-06:** `ContractRow` (núcleo, guía v1.15.0) con todos sus estados e ícono `chevron-right`, por `/crear-componente`. Jouler eligió la variante 1 («›» en la línea de la cifra) y la marca de Bogotá con trama, explicada una vez en el encabezado de la lista (decisión 5 de la segunda ronda). Revisado por `elephant-ux` y `elephant-tester`. La API y los datos necesitan los cambios de la [sección 8 de spec.md](spec.md#8-lo-que-esta-especificación-le-pide-a-la-api-y-a-los-datos) |
| 4. Maqueta en Storybook | — | Pendiente |
| 5. Validación | — | Pendiente |
| 6. Aprobación 2 | — | Pendiente |

## Preguntas abiertas

Ver [spec.md, sección 10](spec.md#10-preguntas-abiertas).
