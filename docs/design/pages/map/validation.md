# Map page: validation (step 5)

Date: 2026-11-15. Mockup built by `build.py` from `sample/` (cut 2026-11, data to 7 Nov 2026) with guide v1.1.0. Checked in Chrome served from `http://127.0.0.1` (the extension does not open `file://`); widths simulated with iframes of fixed width.

## Results

| Check | Result |
| --- | --- |
| Contrast pairs (`guide/build.py`) | Pass. The page adds no colour: every value is a guide token. Muted text on surface measured 8.28:1 (dark). The neutral fill against the surface stays at the audit's 1.30:1 light / 1.50:1 dark; the set outline in `--el-color-control-border` carries the shape (decision 9). |
| Risk by colour alone | Not applicable: no risk is shown. «Sin datos» always has the hatch **and** the words, in the map, the key figure and the table cell. |
| Overflow at 320, 390, 768, 1280 px | None (`scrollWidth = clientWidth` in national, department, municipality, Bogotá, and the longest names «Villa de San Diego de Ubaté» and «Archipiélago de San Andrés, Providencia y Santa Catalina»). The table scrolls inside its own region (`tabindex=0`, `role=region`). |
| Zoom buttons over the map | The fit reserves 60 px on the right, so the shapes never sit under the buttons (overlap 0 px at every width). |
| 200 % zoom | Checked as a 640 px viewport (1280 px at 200 %): one column, no overflow, labels inside the frame. |
| Keyboard | Order: back → zoom buttons → search → results → «Copiar enlace» → source links → table region → table links. Visible focus ring from `--el-color-focus` (screenshot, light). Map shapes are not focusable by design: the table is the keyboard route (spec §4). |
| Accessible names | Icon buttons «Acercar», «Alejar», «Ver todo»; map `role=img` with a `<title>` pointing to the table; labels over the map are `aria-hidden` (the name is in the `h1`). |
| Headings | One `h1` per view; `h2` for legend, counts and table. |
| Search | «granada» → 4 results with department; «bogota» → Bogotá once; «zzq» → empty message; 1 letter → hint only; result count in `role=status`. Choosing a result: focus on `h1`, «Seleccionado: …» announced, field cleared. |
| States | Loading, 400 (`#mapa/123`), 404 (`#mapa/99999`), 503 with «Reintentar» all render with the guide's alert. |
| Stressed cases | Longest names above; `null` (94884 Puerto Colombia, Guainía: hatch + «Sin datos» + reason); repeated names (Granada ×3, Puerto Colombia ×2); Bogotá (one counter, «registrados solo como Bogotá, D.C. (departamento)»). No empty list exists in the contract: every department has municipalities. |
| `impeccable detect` | 0 findings at 1280×800, 768×1024, 390×844, 320×640 on national, Guainía and 94884. Fixed during validation: line length of the mockup note, an unbalanced `h2`. Advisory kept: «repeating-stripes-gradient» = the grey hatch swatch (accepted, fixed constraint). |
| 10-second test | On a 390×844 phone arriving at `/mapa/05001`, the name sits at 115 px and the figure ends at 655 px: both visible without scrolling, with room for a site header. At 320×640 the figure ends at 550 px. The national view says «Elige un departamento» and «todavía no mide riesgo» in the dek, and the legend repeats it. |

## Points raised for Approval 2 (approved 2026-11-15)

1. **Archipelago.** First fix (one panel per island) rejected by the user: «no se deben ver así». **Now (spec decision 12, revised):** one panel, both islands at the same scale, the 90 km of sea between them reduced, shapes untouched, with a note in the legend. Checked at 320, 390 and 700 px, light, dark and Fase 2: San Andrés about 100×256 px and Providencia 95×157 px at 390 px; both labels inside the frame; no overflow. The national inset uses the same panel.
2. **Window wording.** The mockup uses «del 1 ene 2021 al 7 nov 2026» everywhere (decided wording). **Resolved:** the two spec rows that still read «entre … y …» were aligned.
3. In light theme the hatch inside a department (Guainía) reads faintly against the neutral fill. Decision 11 keeps the hatch unchanged; recorded for TASK-07.

## Changes after the first review (2026-11-15)

- **Dropdown navigation** (spec decision 13, withdrawn 2026-11-16; the selects are no longer on the page): checked national → Guainía → 94884 → Bogotá → Medellín by URL; the selects follow the view, focus lands on the `h1`, no overflow at 320, 390, 768 px.
- **Fase 2 preview with fictional risk** (spec decision 14), toggled from the mockup bar «Color del mapa»: 33 departments and every municipality get a fictional level (null stays hatched), legend, tag and table column labelled «ficticio», warning alert on every view, national dek changed so it no longer says the map does not measure risk. Checked light and dark at 320, 390, 768 px; the table scrolls inside its region. `impeccable detect` ran on the real view only (the preview is switched in the page, not by URL).

- **Hover outline cut** (reported by the user): neighbours drawn after the hovered shape covered half its outline. The hovered or focused shape is now drawn last; checked with a zoomed screenshot (continuous outline).

- **Drag to move** (spec decision 12c): a real mouse drag at full view moved the map (translate changed) without selecting; a click afterwards opened Caquetá. Touch drag not tested on a device.

## Limits

- `design:accessibility-review` and `design:ux-copy` are not installed; accessibility and copy were checked by hand against the spec and the tone rules (no «corrupción», «robo», «sospechoso»; no natural persons).
- No screen reader was run; announcements were checked through the live-region text.
- Pinch-zoom and drag were not tested on a real touch device; only the buttons and Ctrl + wheel.
- Width checks used iframes in one Chrome window, not device emulation.

## Experiencia en una sola pantalla: validación (paso 5, 2026-11-17)

Pantalla `Módulos/Mapa/MapPage` en Storybook (React, muestra de `sample/`, corte al 7 nov 2026), con `BottomSheet` (f25e0a4) y Map with legend a pantalla completa (4196675); guía v1.6.0. Revisores: `elephant-ux` (experiencia) y `elephant-tester` (reglas, accesibilidad, contrato, código), en paralelo y sin haber construido la pantalla. Comprobado también en `npm run dev` con la API real.

| Comprobación | Resultado |
| --- | --- |
| `npm run design:check` (completo) | Primera pasada: «✗ 952 renders, 228 fallas, 210 avisos «incompleto» de axe». Con cuatro rondas de repetición, cada render pasó en algún intento; las fallas que desaparecen al repetir son «Axe is already running» (choque entre el revisor de Storybook y el del script, en Windows). **No es una corrida limpia**: queda pendiente arreglar el script. Sin violaciones de axe que se repitan ni desplazamiento horizontal |
| `npm run design:check -- --filter mapa` | «✗ 408 renders, 38 fallas, 213 avisos «incompleto»» en la primera pasada; los 408 pasaron en algún reintento |
| Avisos «incompleto» de axe | Todos `color-contrast` sin fondo determinable (ficha con `transform`, rótulos sobre el mapa). Por muestreo de estilos, ninguno real: los rótulos llevan fondo o halo de `surface` y los textos de la ficha usan pares que comprueba `build.py`. Falta confirmarlos uno por uno sobre las capturas en los dos temas |
| Typecheck, lint, formato | Sin errores |
| Pruebas | `vitest src`: 150 pasan. `npm test`: 199 pasan, 1 falla ajena (`scripts/despliegue.test.mjs`) |
| Contrato y «Sin datos» | Tipos del contrato; `null` → trama + «Sin datos» + motivo, nunca 0 (también si faltara el departamento) |
| Rutas | `/mapa`, `/mapa/departamento/<cód>`, `/mapa/<mun>`; `/mapa/departamento/11` → `/mapa/11001`; enlace inválido → «No encontramos ese lugar» con el mapa en Colombia; Atrás funciona |
| Foco y anuncios (§3) | Buscador o tabla → `h1`; toque en el mapa → se queda; miga → se queda, o «← Colombia» si la miga desaparece; «Ver todo» → «Acercar»; un solo anuncio por cambio. Historias con `play` lo comprueban |
| Prueba de 10 segundos (`elephant-ux`) | Pasa en Colombia, departamento, municipio, Bogotá, archipiélago y llegada por enlace a un municipio, a 390 y 375 px. A 320×640 la ficha llega recogida (decisión 32) para que se vea el lugar |
| Orden de lectura a 390 | Municipio: cifra, `h1` y rótulo en el mapa, contorno del departamento con las migas. Colombia: el `h1` de la ficha antes que el mapa; aceptado mientras no haya color de riesgo |
| Peso (`npm run build`) | JS 272 KB (86 KB gz; +4,4 KB gz frente a `main`, casi todo de los componentes nuevos), CSS 23 KB (5,2 KB gz), geometría 369 KB (80 KB br, sin cambio). Primera visita ≈ 199 KB con Brotli |

**Corregido durante la validación:** «+» alejaba en municipios pequeños; estilos de la página sobre otros componentes (ahora son opciones de `FormField`/`Input`, `Button`, `DataTable` y `SearchResults`); encabezado fijo en la tabla; pie de tablas con la fuente; «del Archipiélago»; buscador alineado con la ficha a 768 px; zoom oculto con los resultados abiertos; anuncios dobles; código de la animación anterior retirado (`mapZoom.ts`). Decisiones nuevas del usuario: 30 (buscador con lupa), 31 (Bogotá sin tabla), 32 (ficha recogida si no hay espacio).

**No comprobado:** lector de pantalla real, gestos reales con el dedo y zoom real al 200 %; preview del PR con datos reales. **Prueba en celular real (2026-11-17):** Esteban Jimenez la probó en su celular por la red local (`npm run dev -- --host`, API real) y la aprobó: «esta re melo». **Pendiente:** la prueba de 10 segundos con alguien que no conozca el producto y en un teléfono pequeño.

## Colombia por año: validación (paso 5, 2026-11-28)

Extensión de la sección 10 de la especificación (boceto A, Aprobación 1 del 2026-11-28): un solo año para todo el mapa, con el selector junto al buscador también en Colombia. Pantalla `Módulos/Mapa/MapPage`, historias `ColombiaAnio*`, `DepartamentoAnio*`, `MunicipioAnio*` y `FocusAfterYearCountry`, con la muestra regenerada del corte 2026-11 (datos al 7 nov 2026). Revisores: `elephant-ux` y `elephant-tester`, en paralelo y sin haber construido la pantalla.

| Comprobación | Resultado |
| --- | --- |
| `npm run design:check` (completo) | «✓ 1328 renders, 0 fallas, 385 avisos «incompleto» de axe (revisión manual).» |
| `npm run design:check -- --filter MapPage` | «✓ 328 renders, 0 fallas, 222 avisos «incompleto»» después de las correcciones |
| Typecheck, lint, formato | Sin errores |
| Pruebas | `vitest src/modules/mapa src/server`: 259 pasan. `npm test`: las 3 fallas de `scripts/despliegue*.test.mjs`, archivos que no se tocaron. Pipeline (`pytest`): 82 pasan |
| Contrato | `?anio=` en departamentos y municipios; 400 `anio_invalido` fuera de `anios`; 503 si el corte no trae años; un año sin contratos es `null` («Sin datos»), nunca 0. Desvío de almacenamiento anotado en `contract.md` |
| Cifras | 2025: 1.268.376 = 1.155.999 + 105.933 + 6.444 (prueba en `mapModel.test.ts`) |
| Peso (`npm run build`) | JS 307 KB (97,6 KB gz), CSS 37,6 KB (7,2 KB gz). No se comparó con `main` |

**Corregido durante la validación:**
- **Selector de año (ux 1).** El selector cerrado de 2026 se cortaba («2026 (h»). Ahora toma el ancho del año elegido (`field-sizing: content`) y el buscador se encoge, siempre en una sola fila, porque las migas y la cámara están a alturas fijas. A 320 px el buscador queda en «Bus…».
- **Lugar del selector (ux 2).** En la ficha completa del celular, el selector de Colombia va bajo el título; antes iba en 7.º lugar.
- **Lector de pantalla (tester 1).** Colombia anuncia «Mostrando 2024», o el error, al cambiar de año.
- **Carga del año (tester 2 y 4).** La carga sale a `watchYear`, con 4 pruebas. Una respuesta cancelada ya no cambia la trama.
- **Historias (tester 3).** Nuevas: carga, error y año inválido en las fichas.
- **Código anterior (tester 5).** El `replaceState` anterior queda limitado a los cortes sin años.

**Puntos menores para la Aprobación 2, sin cambiar:**
- **Ficha en carga y en error (ux 3).** Cambia el orden de los textos y la ficha se encoge, aunque la especificación dice que su altura no se mueve.
- **Aviso de año inválido (ux 4).** El texto dice «que no existe»; la propuesta es «no tenemos datos de ese año». Cambiaría en todas las fichas a la vez.
- **«Este mapa todavía no mide riesgo» (ux 5).** Va en letra pequeña junto a las fuentes. Es pregunta para el equipo.
- **Página generada.** La página generada de Colombia muestra la cifra de toda la ventana hasta que la app carga el año. Es el riesgo aceptado del plan.

**No comprobado:**
- `field-sizing` en Safari de iPhone. Sin él, el selector toma el ancho de su opción más larga.
- Sin entorno de DOM en `vitest`, no hay pruebas del arreglo del año inválido en la dirección ni del botón Atrás.
- Los avisos «incompleto» de axe, uno por uno.
- Un lector de pantalla real y el zoom al 200 %.
- El preview con datos reales: el corte publicado no trae los años; hay que exportar y publicar uno nuevo.
- La prueba en un celular real.

**Aprobación 2 (2026-11-28):** el usuario aprobó la pantalla. Quedan pendientes los tres puntos menores (ux 3, 4 y 5) y la prueba en un celular real cuando haya un corte con años publicado.

**Ajuste de los puntos menores (2026-11-28, `/ajuste`):** se corrigieron ux 3, 4 y 5.
- **Carga y error (ux 3).** La cifra del año anterior guarda su lugar oculta y el estado va encima. La ficha ya no se encoge ni cambia el orden. Si el aviso de error es más alto que la cifra, la ficha crece.
- **Año inválido (ux 4).** El aviso dice «no tenemos datos de ese año» en todas las fichas.
- **Nota de riesgo (ux 5).** En Colombia, «Este mapa todavía no mide riesgo.» va junto a «Elige un departamento.» en texto normal.

Verificado: `design:check --filter MapPage` da «✓ 352 renders, 0 fallas». Typecheck y lint sin errores, y las 259 pruebas del mapa pasan. Se revisaron las capturas de carga y error a 320, 390 y 1280, y del aviso a 390 en oscuro. Siguen pendientes la página generada y lo «No comprobado» de arriba.
