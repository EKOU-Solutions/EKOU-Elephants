# ¿Qué llama la atención en una obra?

Imagina una obra que se adjudicó por $300 millones. Solo respondió un proveedor. El contrato ahora vale $450 millones y el plazo pasó de 26 a 105 días.

La ficha muestra **tres señales en una sola obra**. La persona puede abrir los documentos en SECOP y buscar respuestas a tres preguntas.

| Lo que se ve en la ficha | Qué revisar en el expediente |
| --- | --- |
| Solo respondió un proveedor | ¿Qué requisitos y plazos tenía la convocatoria? |
| El valor subió un 50 %, es decir, $150 millones | ¿Se contrataron trabajos adicionales o cambiaron las cantidades? |
| Se añadieron 79 días a los 26 iniciales | ¿Qué motivos quedaron registrados en las prórrogas? |

Una señal por sí sola no prueba una irregularidad. El valor vigente puede diferir de lo pagado. El plazo contractual tampoco nos dice si se entregó la obra.

La variante D destaca el titular y las alertas con el mismo fondo. Cada alerta lleva un ícono y una explicación. Si respondieron 13 proveedores y solo cambió el valor por encima del umbral, se destaca únicamente el valor.

## ¿Cuándo aparece cada señal?

**Participación (P1).** En una convocatoria competitiva de SECOP II contamos proveedores distintos que respondieron. Uno activa la señal. Más de uno permite descartar esa señal. Cero, un dato ausente o más proveedores que respuestas deja la participación sin evaluar. Contar proveedores invitados daría otra respuesta.

**Aumento de valor (P4 y P3).** Comparamos el valor actual con el inicial en SECOP I o con el adjudicado en los procesos competitivos de SECOP II. El cálculo es la diferencia dividida por la cifra de referencia. El tramo del 45 % al 50 % incluye ambos extremos. Un aumento superior al 50 % cae en el segundo tramo. La obra recibe como máximo una señal de valor. Aplicamos los umbrales a centavos exactos antes de redondear para la pantalla. Son criterios para priorizar la lectura de documentos. Determinar si una modificación cumple la ley exige revisar el caso.

**Ampliación de plazo (P5).** En SECOP II sumamos a la fecha de inicio la duración publicada del proceso, respetando su unidad. La diferencia entre esa fecha de fin inicial y la vigente debe coincidir con los días añadidos reportados. Marcamos la señal cuando los días adicionales superan dos veces el plazo inicial. Con un plazo inicial de 26 días, añadir 52 días queda justo en el límite. Añadir 53 ya activa la señal. Si las fechas indican 79 días extra y el campo reporta cero, mostramos «Sin dato». Esta precaución puede dejar prórrogas reales fuera del conteo.

En el MVP quedan pendientes los plazos breves de convocatoria (P2), el fraccionamiento (P6) y la concentración (P7). El [estudio de patrones](patrones-sospechosos.md) explica los antecedentes. Las reglas operativas de esta página acotan ese estudio.

## ¿Qué pasa cuando falta información?

- **Sin señales en lo revisado** significa que pudimos aplicar las reglas pertinentes y ninguna se activó.
- **Sin dato** identifica cada comprobación que quedó pendiente. Si solo se puede evaluar una parte, conservamos lo que sí se sabe. Si falta todo, la ficha dice «No podemos evaluar esta obra».
- **No aplica** identifica una regla fuera de su ámbito. Por ejemplo, en SECOP I no evaluamos participación ni plazo.
- Una ficha sin bloque de señales puede estar fuera del alcance o pertenecer a un corte anterior.

Cuando un proceso de SECOP II reúne varios contratos, evitamos asignar a una sola obra las ofertas, los montos o la duración de todo el proceso. Para la comparación de valor exigimos una referencia positiva, un valor vigente no negativo y cifras confiables y representables en centavos. El presupuesto base no sustituye al monto adjudicado. En plazo exigimos una duración inicial positiva.

## ¿Qué significa el color del mapa?

El mapa cuenta contratos con al menos una señal. La obra del ejemplo suma **uno** al total y aparece en los tres desgloses. Cada desglose muestra también cuántas obras se pudieron revisar para esa regla. Los dos tramos de valor comparten denominador.

Para comparar municipios usamos como referencia las obras de todo el país del mismo año de firma, modalidad, fuente y conjunto de reglas evaluables. Así, un municipio con muchos registros de SECOP I se compara con obras que tienen información equivalente.

1. En cada grupo calculamos la fracción de contratos evaluables con alguna señal.
2. Sumamos esas fracciones para las obras evaluables del lugar. El resultado es la cantidad esperada. Por ejemplo, 60 obras con una frecuencia del 10 % y 40 con una del 20 % dan 14 esperadas.
3. Si encontramos 24, calculamos (24 + 5) / (14 + 5) = 1,53. Sumar cinco a ambos lados reduce el efecto de pocos casos. El ejemplo queda en naranja.

| Color | Lectura | Índice ajustado |
| --- | --- | --- |
| Gris | Menos de lo habitual | Menor de 0,80 |
| Amarillo claro | Similar | Desde 0,80 hasta antes de 1,25 |
| Naranja | Más de lo habitual | Desde 1,25 hasta antes de 2 |
| Rojo | El doble o más | Desde 2 |
| Rayado | Sin datos para comparar | Ningún contrato evaluable |

El departamento reúne las obras de sus municipios y vuelve a calcular el índice con los totales. La vista por año usa el año de firma. Una modificación posterior actualiza el contrato en su año de firma. El color depende del corte y puede cambiar si SECOP completa información. Conviene mirar siempre el número de obras evaluables.

## ¿Cuántos contratos procesamos y cuáles publicamos?

Para la página de metodología se puede usar esta frase con las cifras del corte y el periodo elegido.

> De los contratos del periodo, X se ubicaron en un municipio. De esos, Y eran contratos de obra incluidos en la revisión. Pudimos evaluar al menos una señal en Z. Encontramos una o más señales en N.

Los cuatro datos salen de la respuesta nacional de departamentos. X es `contratosEnMunicipios`, Y es `senales.obras`, Z es `senales.evaluables` y N es `senales.conSenal`. El total de contratos de la ventana es `contratos` e incluye también los ubicados solo en un departamento y los que no tienen ubicación. Para hablar de toda la ingesta hay que medir por separado los contratos únicos procesados antes del filtro de fechas. Las filas crudas pueden contener duplicados.

Las listas y las fichas incluyen los contratos que podemos ubicar en un municipio o, al menos, en un departamento. El corte toma el año en curso y los cinco anteriores. Excluye contratos cancelados, registros anteriores a la firma y fechas efectivas de firma posteriores al cierre del mes.

Para calcular señales exigimos además una ubicación municipal de confianza media o superior en DIVIPOLA. Entre esos contratos revisamos los clasificados como obra que declaran tipo «Obra» y cuya justificación no menciona profesionales. Si solo conocemos el departamento, la ficha permite consultar objeto, partes, valor y fechas. Ese contrato queda fuera del cálculo de señales, incluso si aparece en la lista de Bogotá.

## ¿Dónde se calcula y cómo se comprueba?

Todo se calcula al preparar el corte mensual. El navegador recibe los resultados y dibuja la ficha y el mapa. Cambiar de año consulta las cifras ya calculadas.

| Paso | Archivo | Qué hace |
| --- | --- | --- |
| Vincular fuentes | [Contratos SECOP II](../pipeline/transform/models/intermediate/int_contratos_secop_ii.sql) | Cruza contrato y proceso por portafolio en el mismo corte. Conserva si hubo adjudicación con monto positivo. |
| Seleccionar fichas | [Filtro compartido](../pipeline/transform/macros/detail_scope.sql) | Mantiene la misma ventana para detalle y señales. |
| Revisar obras | [Reglas por contrato](../pipeline/transform/models/gold/contract_signals.sql) | Determina los resultados y las cifras que se pueden atribuir al contrato. |
| Agrupar | [Totales por lugar](../pipeline/transform/models/gold/territory_signals.sql) y [colores](../pipeline/src/ekou_pipeline/signals.py) | Calcula la referencia nacional, los conteos por territorio y el índice. |
| Publicar | [Fichas](../pipeline/src/ekou_pipeline/contracts.py) y [mapa](../pipeline/src/ekou_pipeline/mapa.py) | Escribe los grupos comprimidos y los JSON del Worker de datos. |
| Mostrar | [Ficha](../src/modules/contracts/ui/ContractDetailPage/signalReview.tsx) y [mapa](../src/modules/mapa/ui/MapPage/signalSummary.tsx) | Explica cada resultado con fuente, fecha, cifras y pasos para verificarlo. |

`GET /api/contracts/:id` devuelve `signals` cuando corresponde. `participation` puede ser `single` o `multiple`, `value` puede ser `below`, `near` o `above` y `term` puede ser `below` o `extended`. Las tres admiten `missing` y `not_applicable`. La evidencia incluye `bidders`, `initialDays` y `extensionDays`. Los valores monetarios están en `amounts`. La fecha del corte se consulta en `/api/mapa/corte`.

Las rutas de [municipios y departamentos](../src/modules/mapa/domain/mapa.ts) y sus [resúmenes anuales](../src/modules/mapa/domain/resumen-municipal.ts) admiten `senales`. Los archivos municipales guardan las cifras por año en `senalesPorAnio`. La API entrega solo el periodo solicitado. Para desplegar, actualizar primero la API y la web que aceptan ambos formatos y después publicar el nuevo corte. Los lectores anteriores validan estrictamente las claves.

Antes de publicar, ejecutar desde `pipeline/` la prueba `uv run pytest`. El [corte de ejemplo](../pipeline/tests/test_transform.py) cubre los límites, los procesos compartidos y la coherencia entre ficha y resumen. [La validación de dbt](../pipeline/transform/tests/signal_consistency.sql) comprueba duplicados, denominadores y totales en cada corte. En la raíz ejecutar `npm run check` y `npm run test:stories`. En Storybook buscar «Señales» en ContractDetailPage y MapPage. Las historias usan ejemplos. Para validar cobertura real comparar los conteos de las tres reglas con un corte completo antes del lanzamiento.
