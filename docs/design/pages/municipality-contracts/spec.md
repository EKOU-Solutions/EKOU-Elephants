# Contratos del municipio y del departamento · Especificación

> Paso 2b de [Construir una página](../../../../.claude/skills/elephant-designer/references/build-page.md) · Escrita el 2026-12-05, actualizada el 2026-12-06 con las respuestas de Jouler · Estado: **aprobada por Jouler el 2026-12-06** (Aprobación 1) · Contrato: [contract.md](contract.md) (propuesto el 2026-12-05; esta especificación le pide cambios, sección 8) · Datos: [data.md](data.md) · Bocetos: [bocetos.html](bocetos.html).
>
> Elegido por Jouler el 2026-12-05: **A · Los 3 más grandes, y la lista en su propia vista**. El 2026-12-06 sumó la **lista del departamento** (con los contratos sin municipio identificado) y homologó con el detalle el valor nulo, el no confiable y el $ 0.

## 1. Propósito

**Pregunta:** «¿Qué contratos se firmaron en mi municipio (o mi departamento) este año, los más grandes primero, y qué entidad los firmó?»

**Audiencia:** público general en celular que llega por un enlace compartido a su municipio o departamento y quiere ver en qué se prometió la plata; periodistas y veedurías que necesitan llegar al contrato exacto y citar la lista con su año, fuente y fecha.

**Prueba de 10 segundos:** desde que la sección de contratos entra en pantalla (ficha completa, después de desplazarse por las filas 2 a 7 del resumen; o al abrir la vista de la lista), la persona puede decir (1) cuántos contratos se firmaron ese año, (2) cuál es el más grande, cuánto vale y para qué fue, (3) que cada fila se abre, y (4) que es lo prometido en contratos, no lo gastado, y que la lista no acusa a nadie.

**Dónde vive:** en la ficha del mapa ([spec del mapa](../map/spec.md)), en el municipio y en el departamento, con la misma forma:

- **Vista previa:** **amplía la fila 8** del [resumen](../resumen-municipal/spec.md) («Contratos firmados (SECOP)»), que en el departamento es el mismo componente. El conteo de la fila 8 es su encabezado (no se repite) y debajo van las 3 filas y el botón. Su línea de fuente (P4) **reemplaza** la línea «Contratos: …» de la fila 9 del resumen (Jouler, 2026-12-06): una sola fuente y una sola fecha de contratos.
- **Vista de la lista:** el cuerpo de la ficha completa cambia a la lista, con su dirección propia: `/mapa/{código}/contratos?anio={año}` (municipio) y `/mapa/departamento/{código}/contratos?anio={año}` (departamento), siguiendo las direcciones del mapa. Sigue siendo la ficha: mismo borde, mismas alturas, el mapa detrás.

El selector de año de la ficha gobierna las dos.

**Qué contratos entran:**

- **Municipio:** los firmados en el año y ubicados en el municipio. **Verificado** (coordinación, 2026-12-06): el conteo de la fila 8 es igual al `total` de la lista (San Carlos 23678, 2026: 120 y 120; los dos con SECOP I y II).
- **Departamento:** los de sus municipios **más los sin municipio identificado** (se sabe el departamento, no el municipio), igual que el total de la ficha del departamento («{a} contratos en sus municipios y {b} sin municipio identificado», por ejemplo Nariño: 38.056 y 4.290 en la ventana). El `contratado` del resumen del departamento ya cuenta todos los del departamento (`mapa_niveles_corte`).
- **Fuera de toda lista:** los contratos sin lugar identificado (16.282 en el país, en la ventana): no tienen municipio ni departamento. La lista no los menciona; el mapa ya los cuenta aparte en Colombia («Dónde quedó cada contrato»).

## 2. Contenido y jerarquía

### Vista previa (en el resumen)

| Orden | Contenido | Campo(s) | Componente | Tokens | Si falta / es nulo | Fase |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | La fila 8 del resumen, como encabezado: `h2` «Contratos firmados en {año}» y su cifra: «{N} contratos · $ {X} millones» con «Es lo prometido en contratos, no lo gastado.» En el departamento, debajo: «{a} en sus municipios y {b} sin municipio identificado» | `contratado.contratos`, `contratado.valor` del resumen (= `total` de la lista); `totalSinMunicipio` (departamento) | `Counter` (el de la fila 8, ya aprobado) | `--el-size-subsection`, `--el-color-line` | El vacío de la fila 8; sin filas debajo (sección 4) | MVP |
| P2 | «Los 3 de mayor valor:» y las 3 primeras filas | `items[0..2]` de la página 1 | `ContractRow` (nuevo) | ver «Fila de contrato» | Menos de 3: «Los 2 contratos:» o «El único contrato:» | MVP |
| P3 | Botón «Ver los {N} contratos de {año}» | `total`, `year` | `Button` secundario con `href` | `--el-control-height` | `total ≤ 3`: no aparece | MVP |
| P4 | «Fuente: SECOP I y II (Colombia Compra Eficiente) · datos al {fechaCorte} · valor actual de cada contrato» | `cut` + `fechaCorte` de `GET /api/mapa/corte` | Texto de pie | `--el-size-small`, `--el-color-text-muted` | Ver «Fecha de la fuente» | MVP |

### Vista de la lista

| Orden | Contenido | Campo(s) | Componente | Tokens | Si falta / es nulo | Fase |
| --- | --- | --- | --- | --- | --- | --- |
| L1 | «Volver»: «← {lugar}» (municipio o departamento) | nombre del lugar (de la ficha) | Patrón «Volver»: `Button` secundario con `Icon` `arrow-left`, en `<nav aria-label="Volver">` ([Navigation.mdx](../../../../.storybook/docs/patterns/Navigation.mdx)) | `--el-control-height` | — | MVP |
| L2 | Rótulo («{departamento} · DANE {código}» o «DANE {código}») y `h1` «Contratos firmados en {año} en {lugar}» | `municipality` o `department`, `year` | Encabezado de la ficha (`BottomSheet`) | `--el-size-title-mobile`, `--el-size-small` | — | MVP |
| L3 | Selector de año (el de la ficha) | `year`; 2021–2026 | `Select` | `--el-size-small` | — | MVP |
| L4 | «**{total} contratos**, del mayor al menor valor.» (departamento: «… {a} en sus municipios y {b} sin municipio identificado: sabemos el departamento, no el municipio.», la glosa de la decisión 26 del mapa) + «Es lo prometido en contratos, no lo gastado.» | `total`, `totalSinMunicipio` | Texto | `--el-size-small`, `el-num` | — | MVP |
| L5 | Filas de contrato, 50 por página, en el orden de la API | `items[]` | `ContractRow` dentro de `<ol>` | ver «Fila de contrato» | Ver «Fila de contrato» | MVP |
| L6 | «Mostrando {n} de {total}» y «Ver 50 más» (o «Ver los últimos {r}», «Ver el último») | `page`, `pages`, `total` | Texto en `role="status"` + `Button` secundario | `--el-control-height` | Última página: «Fin de la lista: {total} de {total}.» | MVP |
| L7 | «Los contratos sin datos del valor o con el valor por revisar van al final de la lista.» | regla de orden (contrato) | Texto | `--el-size-small`, `--el-color-text-muted` | Siempre, bajo L6 | MVP |
| L8 | Línea de fuente (como P4) | `cut`, `fechaCorte` | Texto de pie | `--el-size-small`, `--el-color-text-muted` | — | MVP |
| — | Señales de cada contrato y filtros por señal | — (TASK-13) | `RiskTag` / `Active filter` | — | No se muestran | Fase 2 |

### Fila de contrato (`ContractRow`)

Toda la fila es **un enlace** a `/contratos/{id}`, de 44 px de alto mínimo. Su nombre accesible es su texto completo, en el orden de lectura.

| Orden | Contenido | Campo | Regla | Tokens | Si falta / es nulo |
| --- | --- | --- | --- | --- | --- |
| 1 | Valor, primero y en negrita, a la izquierda | `currentCents`, `reliable` | Ver «Valor de la fila» | `--el-size-subsection`, `--el-weight-heading`, `--el-numbers` | Ver «Valor de la fila» |
| 1b | Fecha de firma, a la derecha del valor | `signed` | «7 abr 2026» | `--el-size-small`, `--el-color-text-muted` (Jouler, 2026-12-06: sin token nuevo de 12 px) | Nunca nulo |
| 2 | Objeto, hasta 2 líneas con «…» | `description` | Ver «Mayúsculas en el objeto» | `--el-size-body` | `null` → «SECOP no trae el objeto de este contrato.» en `--el-color-text-muted` |
| 3 | Solo en la lista del departamento: «En {municipio}» o la marca «Sin municipio identificado» | `municipality` | La marca lleva `Legend key` con la trama gris y el texto (el municipio es un dato que falta, no un cero) | `--el-size-small`, `--el-color-unknown-surface` | `null` → la marca |
| 4 | «Contrata: {entidad}», 1 línea con «…» | `buyer` | Sin el prefijo del departamento; ver «Entidad». «Contrata:» evita leer la entidad como quien recibió la plata (la lista no trae al contratista) | `--el-size-small`, `--el-color-text-muted` | Nunca nulo |
| 5 | Indicador de que se abre, a la derecha | — | `Icon` `chevron-right`, decorativo (`aria-hidden`) | `--el-color-text-muted` | — |

En la lista del departamento, 3 y 4 van en una línea si caben («En Pasto · Contrata: ALCALDIA DE PASTO») y en dos si no. No se muestra `source` (va en la línea de fuente) ni `id` (está en el detalle).

### Valor de la fila (homologado con el detalle)

Mismos casos y mismas palabras que las [variantes del valor del detalle](../contract-detail/spec.md#variantes-del-valor-fila-8), en forma compacta. Orden de la lista: primero los confiables con valor, del mayor al menor; al final, los de valor por revisar y los nulos, por `id` (decisión del contrato, confirmada el 2026-12-06).

| Caso | Campos | En la fila |
| --- | --- | --- |
| Normal | `reliable: true`, `currentCents > 0` | «$ 1.424 millones» (ver «Formato») |
| $ 0 | `currentCents: 0` | «$ 0» y, justo debajo de la cifra (el mismo lugar de la nota de «por revisar»), «SECOP lo registra por $ 0» (el texto de #51; ver sección 7) |
| Valor por revisar | `reliable: false`, con monto | «SECOP registra $ {X} millones», en peso normal, no en negrita (como el detalle: la cifra nunca va sola), y debajo un `Alert` nota en línea, tono advertencia (ícono `triangle-alert` + texto): «Valor por revisar: puede tener un error de registro en SECOP.» Es la forma corta del aviso del detalle («Esta cifra puede tener un error de registro en SECOP») |
| Sin datos | `currentCents: null` | Cuadro de trama y «Sin datos del valor», en el lugar de la cifra (regla «Sin datos no es cero»; el detalle dice «Sin datos» con la trama) |

### Formato de la cifra

En las filas de una lista, **siempre en millones** (Jouler, 2026-12-06; excepción registrada en el [contrato de presentación de datos](../../guide/design-system.md#contrato-de-presentación-de-datos)): la escala se compara por la longitud de la cifra. El detalle y las cifras destacadas siguen la regla general (billones).

| Valor (`currentCents / 100`) | Se muestra | Ejemplo |
| --- | --- | --- |
| Desde $ 10 millones | Millones enteros, punto de miles | «$ 1.424 millones», «$ 300.302 millones», «$ 4.205.028 millones» |
| De $ 1 a 10 millones | Millones con un decimal, coma decimal | «$ 6,2 millones» |
| Menos de $ 1 millón | Pesos exactos | «$ 850.000» |

La unidad va en cada fila: una fila recortada en una captura se entiende sola. El valor exacto está en el detalle.

### Mayúsculas en el objeto (transformación solo de presentación)

Reglas medidas sobre los 3.297 contratos reales de la muestra local del corte 2026-12 (`datos-locales/datos/2026-12/contratos/`, 2026-12-06): 2.491 (76 %) vienen en mayúsculas, 487 de ellos con tildes rotas y 395 con saltos de línea.

- **Dónde:** en el cliente, en una función pura del módulo (`formatDescription`, en `src/modules/contracts/`), que usa `ContractRow`. **No** en la API, ni en el pipeline, ni en los datos guardados: la API entrega el texto tal cual y el detalle lo muestra tal cual, con «Objeto, según SECOP». Es solo presentación: ni la búsqueda, ni el orden, ni un enlace dependen de ella.
- **Cuándo:** solo si el texto entero viene en mayúsculas. Regla exacta: tiene al menos una letra y **ninguna pareja de minúsculas seguidas**. Así cuenta «RECONSTRUCCIoN Y REFORZAMIENTO…» (la «o» suelta es una tilde rota) y no cuenta «Aunar esfuerzos para…». Si no se cumple, solo se aplica el paso 1.
- **Pasos, en orden:**
  1. Saltos de línea y espacios repetidos → un espacio (en todos los textos).
  2. **Tildes rotas:** en una palabra con dos o más mayúsculas, cada vocal minúscula suelta es una vocal con tilde: a→á, e→é, i→í, o→ó, u→ú. En la muestra solo aparecen esas cinco: «EJECUCIoN» → «EJECUCIÓN», «PuBLICO» → «PÚBLICO», «TeCNICA» → «TÉCNICA», «VEHiCULO» → «VEHÍCULO», «BOYACa» → «BOYACÁ», «ASi» → «ASÍ». Palabras con una sola mayúscula («No», «El») no se tocan.
  3. Se guardan aparte, sin cambiar: las **siglas** de la lista de abajo, los **números romanos** de dos o más letras («II», «IV», «XXXVII»; regla de romano válido, para no tomar «CIVIL»), «No.» seguido de número («Convenio No. 837455») y toda palabra con un dígito («EPC-CI-026-2025», «17 YD3»).
  4. El resto pasa a minúscula con `toLocaleLowerCase('es-CO')`.
  5. Mayúscula en la primera letra del texto y en la primera después de «. ».
  6. Se conserva el «…» del recorte de la API.
- **Siglas que se conservan** (Jouler, 2026-12-06; sacadas de la muestra, con su frecuencia, más las que pidió Jouler): ESE (62), BPIN (27), ICBF (23), INDER (19), SISBEN y SISBÉN (22), SENA (16), APS (14), PGIRS (13), MIPG (13), EBS (13), PAE (9), TIC (9), SIA (9), RTVC (9), SGR (8), ESP (7), SECOP (7), INVIAS (7), PIC (6), IPS (6), ITM (5), SDIS (5), NNAJ (5), PDSP (5), SUI (5), DNP (5), ICCU (5), ESM (4), SST (4), RUNT (4), UMATA (3), IE (3), IDRD (3), PTAP (3), CRA (3), PTAR (2), IED (2), NNA (2), SAS (2), ICA (2), JEP (2), SGP, UNGRD, PBOT, SIMAT, PEI, EPS, EICE, ZOMAC, LGBTIQ, ANI, DIAN, IDU, EPM, JAC, JAL, NIT. La lista vive en un solo archivo del módulo y se amplía con datos, no a mano en cada pantalla. Costo aceptado: «ESE» también es el demostrativo «ese»; en la muestra, las 62 veces son la Empresa Social del Estado.
- **Nombres de lugar:** llevan mayúscula inicial cuando van justo después de «municipio de» o «departamento de» («para el municipio de Granada»; segunda ronda, pregunta 1). **Lo que no se arregla:** los demás nombres de lugares y personas pasan a minúscula («tolima», «túnel daza»).
- **Pruebas:** con los textos reales de la muestra y de [data.md](data.md): los tres de San Carlos, el de Pasto, «EJECUCIoN DEL CONVENIO INTERADMINISTRATIVO EPC-CI-026-2025 ADQUISICIoN DE UN VEHiCULO COMPACTADOR DE RESIDUOS SoLIDOS DE 17 YD3 PARA EL MUNICIPIO DE GRANADA» → «Ejecución del convenio interadministrativo EPC-CI-026-2025 adquisición de un vehículo compactador de residuos sólidos de 17 YD3 para el municipio de Granada», uno con «XXXVII», uno con «No. 837455», uno con salto de línea, uno ya en minúsculas (no cambia) y uno con «ESE» y «CIVIL».

### Entidad

- Se quita el prefijo «{DEPARTAMENTO} - » solo si coincide con el departamento de la ficha (o de la fila, en la lista del departamento), sin distinguir tildes ni mayúsculas. En la muestra, 883 de 3.297 entidades traen prefijo; el más común es «NARIÑO - ».
- El resto queda **como llega**, con sus mayúsculas: es un nombre con siglas, no un texto. No pasa por la transformación del objeto.
- La más larga (166 caracteres, IMDRS Sibaté) se corta a una línea; el nombre completo está en el detalle.

### Fecha de la fuente

- La ficha ya tiene el corte vigente (`GET /api/mapa/corte`: `corte` y `fechaCorte`, [contrato del mapa](../map/contract.md)). Si `corte` es igual al `cut` de la lista, la línea dice «datos al {fechaCorte}» (por ejemplo, «datos al 2 dic 2026»).
- Si no coinciden (el corte cambió entre una respuesta y otra), dice «corte de {mes} de {año}» con el `cut` de la lista. Nunca se inventa un día.

## 3. Comportamiento

- **Entrar a la lista:** «Ver los {N} contratos de {año}» lleva a la dirección de la lista (nueva entrada en el historial); el cuerpo de la ficha completa cambia sin mover el mapa. Un enlace compartido a esa dirección abre la ficha **completa** (excepción a la media altura del mapa: quien comparte la lista quiere mostrar la lista).
- **Tocar una fila:** abre `/contratos/{id}`. Es un enlace real: Ctrl/Cmd o mantener presionado abre otra pestaña.
- **Ver 50 más:** pide la página siguiente y la agrega debajo. El botón dice «Cargando…» y queda deshabilitado; el foco se queda en él; `role="status"` anuncia «Mostrando {n} de {total}». La URL se actualiza con `replaceState` a `…&paginas={n}`.
- **URL de cada estado compartible** (municipio; el departamento igual con `/mapa/departamento/{código}`):
  - `/mapa/{código}?anio={año}`: la ficha con el resumen y la vista previa.
  - `/mapa/{código}/contratos?anio={año}`: la lista, primeros 50.
  - `…&paginas={n}`: las primeras `n` páginas, pedidas en orden, **máximo 10** (500 filas; Jouler, 2026-12-06). Con más: se cargan 10 y se avisa «Mostrando los primeros 500 de {total}. Usa «Ver 50 más» para seguir.». Con `paginas` mayor que `pages`, se cargan todas.
  - `…#c-{id}`: se desplaza a esa fila y le pone el foco si está entre las cargadas; si no, abre arriba, sin aviso.
  - Sin `anio`: el año por defecto de la ficha. Año fuera de la ventana (400): el año por defecto y «No tenemos ese año; mostramos {año}.».
- **Volver desde el detalle al mismo lugar:**
  - Antes de navegar, la lista escribe con `replaceState` su URL con `paginas` y `#c-{id}` de la fila tocada, y la guarda en `sessionStorage` (`elephants:lista-origen`: URL, nombre del lugar e `id` del contrato tocado).
  - **Atrás del navegador:** vuelve a esa URL. Si el navegador restaura la página (bfcache), queda igual; si no, la lista pide de nuevo las páginas (en caché 300 s), se desplaza a la fila y le pone el foco.
  - **Volver del detalle** (cambia en esta tarea; ver sección 7): si `sessionStorage` tiene una lista de origen **y su `id` es el de este contrato**, el detalle muestra «← Contratos de {lugar}» y lleva a esa URL. Si no (llegó por un enlace), muestra «← {municipio}» hacia `/mapa/{código}` como hoy, o «← {departamento}» hacia `/mapa/departamento/{código}` si el contrato no tiene municipio.
- **Volver al resumen:** «← {lugar}» de la lista lleva a la ficha del lugar con `?anio=` y la ficha completa en la sección de contratos (foco en su `h2`). Atrás hace lo mismo si se entró desde el resumen.
- **Cambiar de año en la lista:** nueva entrada en el historial con `?anio={nuevo}`, sin `paginas` ni fragmento; vuelve al contrato 1. El foco se queda en el selector; `role="status"` anuncia «Mostrando {total} contratos de {año}».
- **Encabezado de la ficha en la lista:** «Copiar enlace» copia la URL de la lista con `anio` y `paginas`, sin el fragmento. «Ver {departamento} y tabla» (municipio) y la tabla de municipios (departamento) no aparecen en la lista; «Volver al mapa» sigue la regla del mapa. En escritorio, las migas siguen igual; tocar el lugar vuelve al resumen.
- **La ficha en la lista:** media altura muestra el borde, «← {lugar}», el `h1` y la línea L4; la completa, todo. Tocar el mapa con la ficha completa la baja a media. Elegir otro lugar en el mapa o el buscador sale de la lista y abre la ficha de ese lugar (regla del mapa).
- **Foco al llegar:** por el botón → `h1` de la lista. Por enlace → regla del mapa (carga normal). Con fragmento → la fila del fragmento.
- **Teclado y puntero:** cada fila es un enlace en el orden de tabulación. Nada depende del puntero: el puntero y el foco marcan la fila con fondo `--el-color-surface-subtle` y el foco visible.
- **Movimiento:** la vista cambia sin animación propia; el desplazamiento a la fila de origen es instantáneo con `prefers-reduced-motion` y suave sin él. Las filas nuevas aparecen sin fundido.
- **Pedidos:** la vista previa pide la página 1 solo cuando la ficha llega a completa; la lista reutiliza esa respuesta. Ningún pedido va a SECOP.

## 4. Estados

| Estado | Vista previa | Vista de la lista |
| --- | --- | --- |
| Carga | `h2` y tres filas en bloques grises lisos (sin trama: la trama es «Sin datos») con «Cargando los contratos de {año}…» en `role="status"`; conserva su altura | Encabezado, selector y cinco filas en bloques lisos con el mismo texto |
| Normal | P1–P4 | L1–L8 |
| Cargando más | — | Botón «Cargando…» deshabilitado; las filas cargadas se quedan |
| Vacío (`total: 0`, un cero real) | Solo la fila 8, con su texto de vacío ya aprobado. Sin filas, sin botón, **sin trama** | Sin trama: «**0 contratos.** No encontramos contratos firmados en {año} y ubicados con certeza en {lugar}. Cambia el año arriba para ver otro.» Al llegar por enlace y al cambiar de año |
| Lista de una página | Igual | Sin «Ver 50 más»; «Fin de la lista: {total} de {total}.» |
| Valor nulo, por revisar o $ 0 | Ver «Valor de la fila» | Igual |
| Objeto `null` | «SECOP no trae el objeto de este contrato.» | Igual |
| Sin municipio (departamento) | Marca «Sin municipio identificado» con trama | Igual |
| Error de red, 5xx o 503 | `Alert` (peligro): «No pudimos cargar los contratos. El resto de la ficha sigue disponible.» + «Intentar de nuevo» | El mismo bajo el encabezado; selector y «← {lugar}» siguen funcionando |
| Error en «Ver 50 más» | — | Las filas se quedan; al pie, `Alert` en línea «No pudimos cargar los siguientes 50.» + «Intentar de nuevo» (foco en ese botón) |
| 404 `page_not_found` | — | No llega a la persona: `paginas` se ajusta a `pages` |
| Año inválido (400) | El año por defecto y la línea de aviso | Igual |
| Fase 2 | Señales y filtros por señal (TASK-13): no se muestran | Igual |

## 5. Maquetación

- **390 px (primero):** una columna dentro de la ficha. Fila: valor a la izquierda y fecha a la derecha en la primera línea; objeto debajo, a todo el ancho menos 24 px del indicador; lugar (departamento) y entidad debajo. Filas separadas por `--el-rule` `--el-color-line`, sin tarjetas ni sombras. Botones a todo el ancho, 44 px.
- **320 px:** si el valor más largo («$ 4.205.028 millones») y la fecha no caben en una línea, la fecha baja bajo el valor. Nunca desplazamiento horizontal. La nota «Valor por revisar…» ocupa hasta dos líneas.
- **1280 px:** la ficha es el panel fijo de 400 px a la derecha; misma columna. El mapa sigue a la vista con el lugar marcado. Fondo de la fila con el puntero o el foco. No hay tabla aparte.

## 6. Textos

Tono directo, español de Colombia, sin jerga:

- Títulos: «Contratos firmados en {año}» (vista previa) · «Contratos firmados en {año} en {lugar}» (lista).
- Siempre junto al conteo: «Es lo prometido en contratos, no lo gastado.» Departamento: «{a} en sus municipios y {b} sin municipio identificado».
- «Los 3 de mayor valor:» · «Ver los {N} contratos de {año}» · «Ver 50 más» · «Ver los últimos {r}» · «Mostrando {n} de {total}» · «Fin de la lista: {total} de {total}.» · «Los contratos sin datos del valor o con el valor por revisar van al final de la lista.»
- Singulares: «1 contrato» · «El único contrato:» · «Ver el último» · con `total ≤ 3` no hay botón.
- Valor: «Sin datos del valor» (con trama) · «Valor por revisar: puede tener un error de registro en SECOP.» · «SECOP lo registra por $ 0».
- Fila: «Contrata: {entidad}» · «En {municipio}» · «Sin municipio identificado» · en Bogotá, «Registrado solo como Bogotá, D.C.» (con trama).
- Encabezado de la lista de Bogotá (L4), una vez: «{n} contratos están registrados solo como Bogotá, D.C., sin la localidad» (decisión 5 de la segunda ronda).
- Fuente: «Fuente: SECOP I y II (Colombia Compra Eficiente) · datos al {fecha} · valor actual de cada contrato».
- Nombre del enlace de la fila (lector de pantalla): «{valor}, firmado el {fecha}. {objeto}. [En {municipio} / Sin municipio identificado.] Contrata: {entidad}». Con valor por revisar, el aviso va después del valor.
- Nunca «corrupción», «robo» ni «sospechoso». La lista no trae al contratista, así que no hay nombres de personas naturales (TASK-08). Ningún texto califica un contrato por su tamaño.

## 7. Cambios al detalle de contrato (en esta tarea)

Sobre la [spec del detalle](../contract-detail/spec.md); se aplican en TASK-11 (Jouler, 2026-12-06).

1. **Volver** (fila 1): con lista de origen en `sessionStorage` cuyo `id` es el de este contrato (si se abrió otro contrato por otro camino, no aplica), «← Contratos de {lugar}» hacia esa URL; sin ella, como hoy («← {municipio}» hacia `/mapa/{código}`), o «← {departamento}» hacia `/mapa/departamento/{código}` si no tiene municipio. El 404 «Volver» ya cubre el regreso a la lista (observación 5 de Jouler).
2. **Contratos sin municipio identificado** (unos 637.216 en la ventana) **tienen detalle**:
   - Lugar (fila 3): «{departamento} · sin municipio identificado», con la marca de trama de la lista.
   - Título de la pestaña: igual («{titular} · {entidad} · EKOU Elephants»).
   - Descripción y Open Graph: «… Contrato de obra en {departamento} (sin municipio identificado). Entidad: …», en lugar de «en {municipio}, {departamento}».
   - Texto del 404: «… los firmados desde 2021 de los que sabemos al menos el departamento.»
3. **$ 0:** #51 implementa «SECOP lo registra por $ 0», pero la spec del detalle de esta rama todavía dice «SECOP lo registra sin valor» y tiene abierta su pregunta 9. Se sincronizan en esta tarea: la fila «Valor $ 0» de «Variantes del valor» pasa al texto de #51 y la pregunta 9 se cierra.

## 8. Lo que esta especificación le pide a la API y a los datos

| Qué | Cambio |
| --- | --- |
| Lista del municipio, `items[]` | `reliable: boolean` nuevo (sin `totalPorRevisar`: va con las alertas). `currentCents` llega **también cuando no es confiable**; `null` queda solo para valor desconocido. Orden sin cambio: confiables con valor del mayor al menor; al final, no confiables y nulos por `id` |
| Lista del departamento, ruta nueva | `GET /api/contracts?department=<DANE de 2 cifras>&year=<AAAA>&page=<n>`, 50 por página, mismos errores. Respuesta: la de la lista más `department`, `totalSinMunicipio`, y en cada ítem `municipality: { code, name } \| null` (`null` = sin municipio identificado) |
| `total` del departamento | Igual a `contratosEnMunicipios + contratosSoloDepartamento` del año en el mapa y al `contratado.contratos` del resumen del departamento. El corte mensual debería comprobarlo, como ya comprueba la suma de las listas del municipio |
| Archivos de las listas | `datos/<corte>/listas-contratos/departamento/<código>/<año>-<parte>.ndjson.gz`, mismo formato (primera línea `{"total":…,"totalSinMunicipio":…}`). Unos 3.500 archivos más: el Worker de datos queda en unos 17.800 de 20.000 (estimación de coordinación, 2026-12-06) |
| Detalle | Incluir los contratos con departamento y sin municipio: `location.municipality: null`. El export del detalle (gold `contract_detail`) deja de filtrar a «municipio confiable» y pasa a «al menos departamento». Los 4.096 grupos no cambian en número, solo en peso |
| Bogotá (11001) | Su lista incluye los contratos registrados solo como Bogotá, D.C. (departamento 11): `totalSinMunicipio` en la respuesta y `municipality: null` en esos ítems, con su propia marca en la fila (segunda ronda, pregunta 2) |
| Fuera | Los contratos sin lugar (16.282) no entran en ninguna lista ni tienen detalle nuevo |

## 9. Componentes

| Pieza | Componente | Estado en el catálogo | Paso |
| --- | --- | --- | --- |
| Ficha, alturas, panel de escritorio | `BottomSheet` | Núcleo | Usar |
| Selector de año | `Select` | Núcleo | Usar (el de la ficha) |
| Conteo de la fila 8 | `Counter` | Núcleo | Usar |
| Botones y «Volver» | `Button` (con `href`), `Icon` `arrow-left` | Núcleo | Usar |
| Errores, año inválido, «Valor por revisar» | `Alert` (bloque y nota en línea), `Icon` `triangle-alert` | Núcleo | Usar |
| Marca «Sin municipio identificado» y «Sin datos del valor» | `Legend key` con la trama | Núcleo | Usar |
| Fila de contrato | `ContractRow` en `src/modules/contracts/ui/ContractRow/` (`Módulos/Contracts/ContractRow`, junto a `ContractTerm`) | **Núcleo desde la v1.15.0** (2026-12-06; variante 1, «›» en la línea de la cifra) | `/crear-componente`: estados normal, puntero/foco, por revisar, $ 0, sin datos del valor, objeto nulo, con municipio, sin municipio, carga |
| Indicador de la fila | `Icon` `chevron-right` | **Agregado en la v1.15.0** | Agregarlo dentro del `/crear-componente` de `ContractRow` (Lucide `ChevronRight`, etiqueta «Abrir») |
| Vista previa y vista de la lista | `PlaceContracts` y `PlaceContractsList` en `src/modules/mapa/ui/` (municipio y departamento) | Nuevos, de página | Paso 4, una historia por estado |

## 10. Preguntas abiertas

Ninguna. Las tres de la segunda ronda se respondieron el 2026-12-06 (tabla «Segunda ronda» al final).

## 11. Crítica de `elephant-ux`

- **2026-12-05:** acogido: prueba de 10 segundos desde la sección; la vista previa amplía la fila 8; una sola fuente; vacío sin trama y carga en bloques lisos; nulo con trama; «Contrata:»; encabezado de la lista; singulares; vacío al cambiar de año; aviso del tope; fragmento fuera de lo cargado; «← Contratos de {lugar}».
- **2026-12-06** (solo las partes cambiadas): acogido: glosa «sabemos el departamento, no el municipio»; «← Contratos de {lugar}» solo si el `id` guardado es el de este contrato; «SECOP registra $ X millones» para el valor por revisar, como el detalle; la nota del $ 0 bajo la cifra; lugar del detalle «{departamento} · sin municipio identificado»; 404 más corto; sincronizar el $ 0 de la spec del detalle (sección 7.3). Llevado a preguntas: nombres de lugar (1), Bogotá (2), valor por revisar en la vista previa (3).

## Decisiones de Jouler (2026-12-06)

| # | Pregunta | Respuesta |
| --- | --- | --- |
| 1 | Conteo y fuente de la fila 8 | Verificado: iguales. La línea de fuente de la lista reemplaza la de contratos de la fila 9 |
| 2 | Siglas y tildes rotas | Sí a las dos, con pruebas sobre textos reales |
| 3 | Volver del detalle | En esta tarea: «← Contratos de {lugar}» al llegar desde la lista |
| 4 | Tope de `paginas` | 10 páginas |
| 5 | Departamento | **Cambia:** lista también en el departamento, con los sin municipio identificado marcados, y detalle para ellos |
| 6 | Fecha de 12 px | Texto pequeño de 14 px, sin token nuevo |
| 7 | Valor nulo y no confiable | **Cambia:** homologado con el detalle; la API suma `reliable` y entrega el monto no confiable |
| 8 | Billones | Filas de lista siempre en millones; excepción registrada en el contrato de presentación |

## Segunda ronda (Jouler, 2026-12-06)

| # | Pregunta | Respuesta |
| --- | --- | --- |
| 1 | Nombres de lugar en el objeto | Sí: mayúscula inicial para el nombre de DIVIPOLA justo después de «municipio de» o «departamento de» |
| 2 | Bogotá | Sí: la lista de 11001 incluye los «registrados solo como Bogotá, D.C. (departamento)», con su propia marca, y la API suma `totalSinMunicipio` |
| 3 | Valor por revisar en la vista previa | No por ahora: se refina con las alertas (TASK-13). Sin `totalPorRevisar` |
| 4 | Conteo de Bogotá (11001) en la ficha | Sí: la ficha de Bogotá muestra el `total` de su lista (con los registrados solo como Bogotá, D.C.) y la nota «incluye {n} registrados solo como Bogotá, D.C.», para que ficha y lista digan lo mismo. Ejemplo 2026: 215.027, incluye 20.981 |
| 5 | Marca de Bogotá en la fila y variante de `ContractRow` | La marca «Registrado solo como Bogotá, D.C.» lleva la trama; las demás filas de Bogotá no llevan línea de lugar. El encabezado de la lista de Bogotá (L4) la explica una vez: «{n} contratos están registrados solo como Bogotá, D.C., sin la localidad». Variante elegida de la fila: **1, el «›» en la línea de la cifra** (paso 3, `/crear-componente`) |

**Aprobación 1:** Jouler aprobó esta especificación el 2026-12-06.
