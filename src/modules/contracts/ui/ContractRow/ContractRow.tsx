import { Alert } from '../../../../components/ui/Alert/Alert';
import { Icon } from '../../../../components/ui/Icon/Icon';
import { LegendKey } from '../../../../components/ui/LegendKey/LegendKey';
import type { ContractListItem } from '../../domain/contract-list';
import type { PlaceNames } from '../formatDescription';
import styles from './ContractRow.module.css';
import {
  endsSentence,
  NO_DESCRIPTION,
  type RowList,
  type RowValue,
  rowText,
} from './contractRowText';

type Props = {
  /** Un contrato de la lista, como lo entrega `GET /api/contracts`. */
  contract: ContractListItem;
  /** Lista del municipio (por defecto; Bogotá incluida) o del departamento: decide la línea del lugar. */
  list?: RowList;
  /** Nombre del departamento de la ficha: quita ese prefijo de la entidad («NARIÑO - …»). */
  department?: string;
  /** Nombres de DIVIPOLA para escribir con mayúscula el lugar que sigue a «municipio de» en el objeto. */
  places?: PlaceNames;
};

const VALUE_CLASS: Record<RowValue['kind'], string | undefined> = {
  amount: styles.figure,
  zero: styles.figure,
  unreliable: styles.registered,
  noData: styles.noData,
};

/** Text only a screen reader hears: it joins the visible pieces into sentences. */
const Said = ({ children }: { children: string }) => (
  <span className={styles.said}>{children}</span>
);

/**
 * Un contrato en una lista: su valor primero, la fecha de firma, el objeto, el lugar (en el
 * departamento) y la entidad que contrata. Toda la fila es un enlace al detalle. Su nombre es el
 * texto visible en orden de lectura: «{valor}, firmado el {fecha}. {objeto}. Contrata: {entidad}»;
 * con valor por revisar, el aviso va justo después del valor.
 */
export function ContractRow({ contract, list = 'municipality', department, places }: Props) {
  const { value, date, description, place, buyer } = rowText(contract, {
    list,
    department,
    places,
  });
  const object = description ?? NO_DESCRIPTION;
  return (
    <a
      id={`c-${contract.id}`}
      className={styles.row}
      href={`/contratos/${encodeURIComponent(contract.id)}`}
    >
      <span className={styles.head}>
        <span className={VALUE_CLASS[value.kind]}>
          {value.kind === 'noData' ? <LegendKey kind="unknown" /> : null}
          {value.figure}
        </span>
        <Said>{value.kind === 'unreliable' ? `. ${value.note} Firmado el ` : ', firmado el '}</Said>
        <span className={styles.date}>{date}</span>
        <Said>. </Said>
      </span>
      {value.kind === 'unreliable' ? (
        <span className={styles.note} aria-hidden="true">
          <Alert variant="note" tone="warning" title={value.note} />
        </span>
      ) : null}
      {value.kind === 'zero' ? (
        <span className={styles.zeroNote}>
          {value.note}
          <Said>. </Said>
        </span>
      ) : null}
      <span className={description === null ? styles.missing : styles.description}>
        {object}
        <Said>{endsSentence(object) ? ' ' : '. '}</Said>
      </span>
      <span className={styles.meta}>
        {place ? (
          <span className={styles.place}>
            {place.unknown ? <LegendKey kind="unknown" /> : null}
            {place.text}
            <Said>{endsSentence(place.text) ? ' ' : '. '}</Said>
          </span>
        ) : null}
        <span className={place ? `${styles.buyer} ${styles.afterPlace}` : styles.buyer}>
          <span className={styles.buyerText}>Contrata: {buyer}</span>
        </span>
      </span>
      <Icon name="chevron-right" size={20} className={styles.chevron} />
    </a>
  );
}

/** La fila mientras carga: bloques grises lisos, sin trama (la trama es «Sin datos»). */
export function ContractRowLoading() {
  return (
    <span className={styles.loading} aria-hidden="true">
      <span className={styles.blockFigure} />
      <span className={styles.blockLine} />
      <span className={styles.blockLine} />
      <span className={styles.blockShort} />
    </span>
  );
}
