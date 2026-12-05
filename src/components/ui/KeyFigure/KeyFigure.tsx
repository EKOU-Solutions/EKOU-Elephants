import type { ReactNode } from 'react';
import { formatNumber, shortPesos } from '../format';
import { LegendKey } from '../LegendKey/LegendKey';
import styles from './KeyFigure.module.css';

type Common = {
  /** Frase de contexto. En porcentaje, `{part}` y `{total}` se reemplazan. */
  context: string;
  /** Fuente y periodo, siempre presentes. Puede llevar un enlace a la fuente (v1.14.0). */
  source: ReactNode;
  /**
   * Opcional (v1.14.0): `false` quita la línea fuerte de arriba, para cuando la cifra va bajo un
   * título de sección que ya la trae. Por defecto, con línea.
   */
  topRule?: boolean;
};

/** Proporción: `part` de `total`, en porcentaje. */
type Share = Common & {
  /** Qué mide. */
  label: string;
  /** Numerador. */
  part: number;
  /** Denominador. Si es 0, la cifra es «Sin datos», nunca 0%. */
  total: number;
  value?: never;
  unit?: never;
  amountCents?: never;
};

/** Cantidad: un conteo con su frase debajo (v1.3.0, página del Mapa). */
type Count = Common & {
  /** Opcional: si la frase de contexto ya nombra lo que se cuenta, la cifra va sin etiqueta. */
  label?: string;
  /** Conteo. `null` es «Sin datos» con la trama gris, nunca 0. */
  value: number | null;
  /**
   * Opcional (v1.11.0): lo que se cuenta, pegado a la cifra («822 contratos»), para que se lea de un
   * vistazo; la frase de contexto sigue después. Sin datos no se muestra.
   */
  unit?: string;
  part?: never;
  total?: never;
  amountCents?: never;
};

/** Monto en pesos (v1.14.0, detalle de contrato): la cifra corta («$ 67,8 millones»). */
type Amount = Common & {
  /** Opcional: si la frase de contexto ya dice qué es el monto, la cifra va sin etiqueta. */
  label?: string;
  /**
   * Centavos de peso, como los entrega la API. Desde un millón se muestra corto, con un decimal
   * («$ 67,8 millones», «$ 8,8 billones»); por debajo, exacto («$ 850.000»). La frase de contexto
   * lleva el valor exacto. `null` es «Sin datos» con la trama gris, nunca $ 0.
   */
  amountCents: number | null;
  part?: never;
  total?: never;
  value?: never;
  unit?: never;
};

type Props = Share | Count | Amount;

/** Un número grande que se entiende solo, incluso en una captura compartida. */
export function KeyFigure(props: Props) {
  const { label, context, source, topRule = true } = props;
  const amount = props.amountCents !== undefined;
  const count = props.value !== undefined;
  const noData = amount
    ? props.amountCents === null
    : count
      ? props.value === null
      : props.total === 0;
  let figure: ReactNode;
  if (noData) {
    figure =
      count || amount ? (
        <span className={styles.noData}>
          <LegendKey kind="unknown" className={styles.noDataKey} />
          Sin datos
        </span>
      ) : (
        'Sin datos'
      );
  } else if (amount) {
    figure = shortPesos(props.amountCents ?? 0);
  } else if (count) {
    figure = (
      <>
        {formatNumber(props.value ?? 0, 0)}
        {props.unit ? <span className={styles.countUnit}> {props.unit}</span> : null}
      </>
    );
  } else {
    figure = (
      <>
        {formatNumber((100 * props.part) / props.total)}
        <span className={styles.unit}>%</span>
      </>
    );
  }
  const text =
    count || amount
      ? context
      : context
          .replaceAll('{part}', formatNumber(props.part, 0))
          .replaceAll('{total}', formatNumber(props.total, 0));
  return (
    <div className={topRule ? styles.rule : undefined}>
      {label ? <p className={styles.label}>{label}</p> : null}
      <p className={`${styles.value}${amount && !noData ? ` ${styles.amount}` : ''}`}>{figure}</p>
      <p className={styles.context}>{text}</p>
      <p className={styles.source}>{source}</p>
    </div>
  );
}
