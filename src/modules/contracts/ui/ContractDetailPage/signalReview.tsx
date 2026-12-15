import { Button } from '../../../../components/ui/Button/Button';
import { Icon } from '../../../../components/ui/Icon/Icon';
import { formatNumber, shortPesos } from '../../../../components/ui/format';
import type { ContractDetail, ContractSignals } from '../../domain/contract';
import { changeLabel, dayCount, SOURCE_NAME, valueChange } from '../contractText';
import styles from './signalReview.module.css';

function MissingFact({ title, reason }: { title: string; reason: string }) {
  return (
    <div className={styles.statistic}>
      <h4>{title}</h4>
      <strong className={styles.metric}>Sin dato</strong>
      <p>{reason}</p>
    </div>
  );
}

function Comparison({ start, end, baseline }: { start: number; end: number; baseline: string }) {
  return (
    <div className={styles.comparison}>
      {(
        [
          [baseline, start],
          ['Actual', end],
        ] as const
      ).map(([name, value]) => (
        <div className={styles.bar} key={name}>
          <span>{name}</span>
          <b>{shortPesos(value)}</b>
          <div className={styles.scale} aria-hidden="true">
            <span style={{ width: `${(100 * start) / end}%` }} />
            {value === end && <span className={styles.increase} />}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The jump and its target always use the same result from the published cut. */
export function signalReview(contract: ContractDetail, signals: ContractSignals, dataDate: string) {
  const { participation, bidders, value, term, initialDays, extensionDays } = signals;
  const { initialCents: start, currentCents: end } = contract.amounts;
  const source = SOURCE_NAME[contract.source];
  const awarded = contract.source === 'secop_ii';
  const single = participation === 'single';
  const multiple = participation === 'multiple';
  const rise = value === 'above' || value === 'near';
  const extended = term === 'extended';
  const count = Number(single) + Number(rise) + Number(extended);
  const missing = [participation, value, term].includes('missing');
  const checked = single || multiple || rise || value === 'below' || extended || term === 'below';
  const status = count ? 'alert' : missing ? 'missing' : 'clear';
  const title =
    count > 1
      ? `${count} señales de alerta`
      : count
        ? '1 señal de alerta'
        : missing
          ? 'Faltan datos para evaluar'
          : checked
            ? 'Sin señales en lo revisado'
            : 'No aplica';
  const icon = count ? 'triangle-alert' : missing ? 'circle-alert' : 'info';
  const label = (
    <strong className={styles.status}>
      <Icon name={icon} />
      {title}
    </strong>
  );

  const change = start !== null && end !== null && start > 0 ? (end - start) / start : null;
  const increase = rise && change !== null ? changeLabel(change, value) : '';
  function headline() {
    if (extended) {
      if (single && rise) return 'Solo respondió un proveedor, subió el valor y se amplió el plazo';
      if (single) return 'Solo respondió un proveedor y se amplió el plazo';
      if (rise) return `El valor subió ${increase} y se amplió el plazo`;
      return 'Los días añadidos superan el doble del plazo inicial';
    }
    if (single && rise) return `Solo respondió un proveedor y el valor subió ${increase}`;
    if (single) return 'Solo un proveedor respondió a la convocatoria';
    if (rise) return `El valor del contrato subió ${increase}`;
    if (missing)
      return checked
        ? 'Solo podemos evaluar una parte de esta obra'
        : 'No podemos evaluar esta obra';
    if (!checked) return 'Estas señales no aplican a esta obra';
    if (multiple && value === 'below' && start === end)
      return 'Respondieron varios proveedores y el valor se mantuvo';
    if (multiple) return 'Respondieron varios proveedores a la convocatoria';
    if (value === 'below') return 'El valor no subió un 45 % o más';
    return 'La ampliación no supera el doble del plazo inicial';
  }
  function action() {
    if (extended && single && rise)
      return 'Revisa los requisitos de la convocatoria y qué cambió para ampliar el plazo y el valor.';
    if (extended && single)
      return 'Revisa quiénes podían participar y los motivos de las prórrogas.';
    if (extended && rise)
      return 'Busca en las modificaciones por qué aumentaron el valor y el plazo.';
    if (extended)
      return 'Revisa las prórrogas y qué cambios en la obra justifican los días añadidos.';
    if (single && rise)
      return 'Revisa quiénes podían participar y qué cambios en la obra explican el aumento.';
    if (single) return 'Revisa qué requisitos y plazos tenían los proveedores para participar.';
    if (rise) return 'Busca en las modificaciones qué trabajos o cantidades cambiaron.';
    if (term === 'missing')
      return 'Busca en el expediente las fechas de inicio y fin y las prórrogas.';
    if (missing)
      return 'Busca el contrato firmado y el informe de evaluación de las ofertas en el expediente.';
    if (term === 'not_applicable') return 'En SECOP I solo podemos revisar el cambio de valor.';
    return 'Puedes consultar el expediente para conocer los detalles de la obra.';
  }

  const participationFact =
    participation === 'missing' ? (
      <MissingFact
        title="Participación"
        reason="No sabemos cuántos proveedores respondieron por esta obra."
      />
    ) : participation === 'not_applicable' ? (
      <div className={styles.participation}>
        <span className={styles.field}>Participación</span>
        <strong>No aplica</strong>
        <span>Solo revisamos las convocatorias competitivas de SECOP II.</span>
      </div>
    ) : (
      <div className={styles.participation} data-highlight={single}>
        <span className={styles.field}>
          {single && <Icon name="triangle-alert" size={18} />}
          {single ? 'Alerta por baja participación' : 'Participación'}
        </span>
        <strong className={styles.amount}>{bidders !== null && formatNumber(bidders, 0)}</strong>
        <span>{single ? 'proveedor respondió' : 'proveedores respondieron'}</span>
      </div>
    );

  const valueFact =
    value === 'not_applicable' ? (
      <div className={styles.cost}>
        <span className={styles.field}>Cambio de valor</span>
        <strong>No aplica</strong>
      </div>
    ) : value === 'missing' || start === null || end === null ? (
      <MissingFact
        title="Cambio de valor"
        reason={
          start === null || start === 0
            ? `Falta el valor ${awarded ? 'adjudicado' : 'inicial'} para calcular cuánto cambió.`
            : 'No tenemos valores comparables para esta obra.'
        }
      />
    ) : (
      <div className={styles.cost} data-highlight={rise}>
        <span className={styles.field}>
          {rise && <Icon name="triangle-alert" size={18} />}
          {rise ? 'Alerta por aumento de valor' : 'Valor del contrato'}
        </span>
        <strong className={styles.amount}>
          {rise ? `${shortPesos(end - start)} más` : shortPesos(end)}
        </strong>
        {rise ? (
          <Comparison start={start} end={end} baseline={awarded ? 'Adjudicado' : 'Inicial'} />
        ) : (
          <span>{valueChange(start, end, contract.source)}</span>
        )}
      </div>
    );
  const termFact =
    term === 'not_applicable' ? null : term === 'missing' ||
      initialDays === null ||
      extensionDays === null ? (
      <MissingFact
        title="Cambio de plazo"
        reason="Faltan datos para comparar el plazo inicial con el actual."
      />
    ) : (
      <div className={styles.cost} data-highlight={extended}>
        <span className={styles.field}>
          {extended && <Icon name="triangle-alert" size={18} />}
          {extended ? 'Alerta por ampliación de plazo' : 'Plazo del contrato'}
        </span>
        <strong className={styles.amount}>
          {extensionDays ? `+${dayCount(extensionDays)}` : dayCount(initialDays)}
        </strong>
        <span>
          {extensionDays
            ? `De ${dayCount(initialDays)} a ${dayCount(initialDays + extensionDays)}`
            : 'Sin días añadidos'}
        </span>
      </div>
    );
  return {
    jump: (
      <a className={styles.jump} data-state={status} href="#contract-signals">
        {label} <Icon name="chevron-down" size={18} />
      </a>
    ),
    content: (
      <div className={styles.review} data-state={status}>
        <div className={styles.brief}>
          <div className={styles.lead}>
            {label}
            <h3 className={styles.headline}>{headline()}</h3>
          </div>
          {participation === 'missing' && value === 'missing' && !checked ? (
            <div className={styles.unavailable}>
              <div className={styles.pair}>
                {participationFact}
                {valueFact}
                {termFact}
              </div>
              <p>Los datos de {source} no permiten comprobar estas cifras para esta obra.</p>
            </div>
          ) : (
            <div className={styles.facts} data-term={!!termFact}>
              {participationFact}
              {valueFact}
              {termFact}
            </div>
          )}
          <p className={styles.follow}>
            <Icon name={count || missing ? 'search' : 'info'} />
            {action()}
          </p>
        </div>
        {!!count && (
          <p>Una señal invita a revisar los documentos. Por sí sola no prueba una irregularidad.</p>
        )}
        <details className={styles.method}>
          <summary>¿Cómo identificamos las señales?</summary>
          <p>
            Marcamos una señal si solo un proveedor respondió a una convocatoria competitiva de
            SECOP II.
          </p>
          <p>
            El aumento de valor genera una señal en dos tramos. El primero va del 45 % al 50 %
            inclusive y el segundo abarca más del 50 %. Comparamos el valor actual con el{' '}
            {awarded ? 'adjudicado' : 'inicial'} sin redondear las cifras.
          </p>
          <p>
            En SECOP II también marcamos una señal cuando los días añadidos superan el doble del
            plazo inicial. Necesitamos las fechas y los días de prórroga para comprobarlo.
          </p>
          <p>
            {source} · {dataDate}.
          </p>
        </details>
        {contract.sourceUrl && (
          <Button
            variant="text"
            href={contract.sourceUrl}
            label={`Ver documentos en ${source}`}
            external
          />
        )}
      </div>
    ),
  };
}
