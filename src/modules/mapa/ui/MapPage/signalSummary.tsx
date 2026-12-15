import { formatNumber } from '../../../../components/ui/format';
import { KeyFigure } from '../../../../components/ui/KeyFigure/KeyFigure';
import { LegendKey } from '../../../../components/ui/LegendKey/LegendKey';
import type { ResumenSenales } from '../../domain/mapa';
import { SIGNAL_BANDS, signalText } from '../mapModel';
import styles from './MapPage.module.css';

export function SignalLegend() {
  return (
    <div className={styles.signalLegend}>
      <strong>Contratos de obra con señales frente a lo habitual</strong>
      <div>
        {Object.values(SIGNAL_BANDS).map(({ fill, label }) => (
          <span key={fill}>
            <LegendKey kind={fill} />{' '}
            {label.replace(' de lo habitual', '').replace(' a lo habitual', '')}
          </span>
        ))}
        <span>
          <LegendKey kind="unknown" /> Sin datos
        </span>
      </div>
    </div>
  );
}

export function SignalRow({ signals }: { signals?: ResumenSenales }) {
  if (!signals) return null;
  return (
    <span className={styles.signalRow}>
      <LegendKey kind={signals.nivel ? SIGNAL_BANDS[signals.nivel].fill : 'unknown'} />{' '}
      {signalText(signals)}
    </span>
  );
}

export function SignalFigure({
  signals,
  caption,
  source,
  country,
}: {
  signals: ResumenSenales;
  caption: string;
  source: string;
  country: boolean;
}) {
  const { evaluables, conSenal, obras, nivel } = signals;
  const missing = obras
    ? 'Falta información para evaluar los contratos de obra de este lugar.'
    : 'No encontramos contratos de obra ubicados en un municipio de este territorio.';
  const band = nivel && SIGNAL_BANDS[nivel];
  return (
    <div aria-live="polite">
      <KeyFigure
        label={`Contratos de obra · ${caption}`}
        value={evaluables ? conSenal : null}
        unit={evaluables ? `de ${formatNumber(evaluables)} evaluados` : undefined}
        context={evaluables ? 'con al menos una señal' : missing}
        source={source}
      />
      {band && !country && (
        <p className={styles.comparison}>
          <LegendKey kind={band.fill} /> {band.label}
        </p>
      )}
      <p className={styles.note}>
        Una señal invita a revisar el contrato. Por sí sola no prueba una irregularidad.
      </p>
    </div>
  );
}

export function SignalDetails({ signals, country }: { signals: ResumenSenales; country: boolean }) {
  const { evaluables, obras, participacionEvaluable, valorEvaluable, indice } = signals;
  const coverage = (count: number, reviewed: number) =>
    reviewed ? `${formatNumber(count)} de ${formatNumber(reviewed)}` : 'Sin datos';
  return (
    <>
      {evaluables > 0 && (
        <>
          {!country && (
            <p>
              En contratos comparables se esperaban {formatNumber(signals.esperados, 2)} con
              señales.
            </p>
          )}
          <p className={styles.note}>
            {evaluables < obras && <strong>Cobertura parcial. </strong>}
            Pudimos evaluar {formatNumber(evaluables)} de {formatNumber(obras)} contratos de obra
            ubicados en municipios.
          </p>
          <h2>Contratos por señal</h2>
          <dl className={styles.signalCounts}>
            <div>
              <dt>Un solo proveedor respondió</dt>
              <dd>{coverage(signals.proveedorUnico, participacionEvaluable)}</dd>
            </div>
            <div>
              <dt>El valor subió del 45 al 50 %</dt>
              <dd>{coverage(signals.aumento45a50, valorEvaluable)}</dd>
            </div>
            <div>
              <dt>El valor subió más del 50 %</dt>
              <dd>{coverage(signals.aumentoMayor50, valorEvaluable)}</dd>
            </div>
            <div>
              <dt>Los días añadidos superaron el doble del plazo inicial</dt>
              <dd>{coverage(signals.ampliacionPlazo, signals.plazoEvaluable)}</dd>
            </div>
          </dl>
          <p className={styles.note}>
            Cada fila muestra cuántos contratos tuvieron esa señal entre los que pudimos evaluar
            para esa regla. Un contrato con varias señales cuenta una sola vez en el total.
          </p>
        </>
      )}
      <details className={styles.method}>
        <summary>¿Cómo se calcula el color?</summary>
        <p>
          Solo incluimos contratos de obra ubicados en un municipio. Comparamos cada grupo con
          contratos de todo el país del mismo año, modalidad y fuente (SECOP I o SECOP II) en los
          que pudimos evaluar las mismas señales.
        </p>
        <p>
          Para estimar cuántos contratos con señales se esperaban, usamos la proporción nacional de
          cada grupo. Sumamos cinco al número observado y cinco al esperado antes de dividirlos para
          reducir el efecto de pocos casos.
        </p>
        {indice !== null && !country && (
          <p>
            <strong>Índice ajustado · {formatNumber(indice, 2)} ×</strong>
          </p>
        )}
        <p>
          Menos de lo habitual por debajo de 0,8 ×. Similar desde 0,8 ×. Más desde 1,25 ×. El doble
          o más desde 2 ×.
        </p>
        <p>
          La trama gris indica que no pudimos evaluar ningún contrato. Un cero indica que pudimos
          evaluar contratos y no encontramos esa señal.
        </p>
      </details>
    </>
  );
}
