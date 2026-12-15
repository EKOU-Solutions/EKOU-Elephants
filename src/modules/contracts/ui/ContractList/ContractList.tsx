import { type MouseEvent, useEffect, useRef, useState } from 'react';
import { Alert } from '../../../../components/ui/Alert/Alert';
import { Button } from '../../../../components/ui/Button/Button';
import { formatNumber } from '../../../../components/ui/format';
import {
  CAPITAL_DISTRICT,
  type ContractListPage,
  LIST_PAGE_SIZE,
} from '../../domain/contract-list';
import { ContractRow, ContractRowLoading } from '../ContractRow/ContractRow';
import { shortDate } from '../contractText';
import type { PlaceNames } from '../formatDescription';
import styles from './ContractList.module.css';
import { type ListState, loadList, MAX_LINK_PAGES } from './loadList';

type Props = {
  /** Código DANE de municipio o departamento. */
  code: string;
  /** Nombre del lugar de la ficha. */
  name: string;
  /** Departamento para abreviar la entidad. */
  department: string;
  /** Año de firma seleccionado. */
  year: number;
  /** Corte mensual del mapa. */
  cut: string;
  /** Fecha ISO del corte del mapa. */
  cutDate: string;
  /** Total de la ficha para el mismo año. */
  expected: number;
  /** Lista completa o vista previa en el resumen. */
  full: boolean;
  /** Páginas solicitadas en el enlace compartido. */
  pages: number;
  /** Actualiza la dirección después de cargar más. */
  onMore: (pages: number) => void;
  /** Abre la lista en la ficha. */
  onOpen: () => void;
  /** Guarda el origen antes de ir al contrato. */
  onContract: (id: string) => void;
  /** Nombres de DIVIPOLA para los objetos escritos en mayúsculas. */
  places?: PlaceNames;
};

const PREVIEW_SIZE = 3;
const RETRY = 'Intentar de nuevo';

export function ContractList(props: Props) {
  return (
    <ListRequest
      key={`${props.code}-${props.year}-${props.cut}-${props.expected}-${props.full}`}
      {...props}
    />
  );
}

function ListRequest(props: Props) {
  const { code, year, expected, pages, full, onMore } = props;
  const [state, setState] = useState<ListState>({ status: 'loading' });
  const [initial] = useState(full ? Math.min(pages, MAX_LINK_PAGES) : 1);
  const control = useRef<AbortController | null>(null);

  useEffect(() => {
    const request = new AbortController();
    control.current = request;
    loadList({ code, year, expected }, initial, request.signal).then((result) => {
      if (!request.signal.aborted) setState(result);
    });
    return () => request.abort();
  }, [code, year, expected, initial]);

  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || state.status !== 'ready' || !state.data) return;
    restored.current = true;
    const hash = window.location.hash;
    const item = state.data.items.find(
      ({ id }) => hash === `#c-${encodeURIComponent(id)}` || hash === `#c-${id}`,
    );
    if (!item) return;
    const row = document.getElementById(`c-${item.id}`);
    row?.focus({ preventScroll: true });
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    row?.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' });
  }, [state]);

  async function handleLoad() {
    const signal = control.current?.signal;
    if (!signal || state.status === 'loading') return;
    setState({ ...state, status: 'loading' });
    const target = Math.max(initial, (state.data?.page ?? 0) + 1);
    const result = await loadList(props, target, signal, state.data);
    if (signal.aborted) return;
    setState(result);
    if (result.status === 'ready' && result.data && result.data.page > initial)
      onMore(result.data.page);
  }

  return (
    <>
      {full && (
        <p className={styles.announcement} role="status">
          {state.data && `Mostrando ${contractCount(state.data.total)} de ${year}`}
        </p>
      )}
      <ContractListView {...props} state={state} onLoad={handleLoad} />
    </>
  );
}

function contractCount(total: number) {
  return `${formatNumber(total)} ${total === 1 ? 'contrato' : 'contratos'}`;
}

function breakdown(data: ContractListPage, full: boolean) {
  const n = data.totalSinMunicipio ?? 0;
  const amount = formatNumber(n);
  if ('department' in data) {
    const text = `${formatNumber(data.total - n)} en sus municipios y ${amount} sin municipio identificado`;
    return full ? `${text}: sabemos el departamento, no el municipio.` : text;
  }
  if (data.municipality !== CAPITAL_DISTRICT) return null;
  if (!full)
    return `Incluye ${amount} ${n === 1 ? 'registrado' : 'registrados'} solo como Bogotá, D.C.`;
  return `${amount} ${n === 1 ? 'contrato está registrado' : 'contratos están registrados'} solo como Bogotá, D.C., sin la localidad.`;
}

function moreLabel(remaining: number) {
  if (remaining === 1) return 'Ver el último';
  if (remaining <= LIST_PAGE_SIZE) return `Ver los últimos ${remaining}`;
  return `Ver ${LIST_PAGE_SIZE} más`;
}

type ViewProps = Omit<Props, 'onMore' | 'expected'> & {
  /** Datos acumulados y estado del pedido. */
  state: ListState;
  /** Pide la siguiente página o reintenta la pendiente. */
  onLoad: () => void;
};

export function ContractListView({
  code,
  name,
  department,
  year,
  cut,
  cutDate,
  full,
  pages,
  state: { data, status },
  onOpen,
  onContract,
  onLoad,
  places,
}: ViewProps) {
  const loading = status === 'loading';
  const failed = status === 'error';
  if (!data) {
    if (failed)
      return (
        <Alert
          variant="inline"
          tone="danger"
          title="No pudimos cargar los contratos."
          message="El resto de la ficha sigue disponible."
          action={RETRY}
          onAction={onLoad}
        />
      );
    return (
      <div>
        <p role="status">Cargando los contratos de {year}…</p>
        {['first', 'second', 'third', 'fourth', 'fifth']
          .slice(0, full ? 5 : PREVIEW_SIZE)
          .map((key) => (
            <ContractRowLoading key={key} />
          ))}
      </div>
    );
  }
  if (!data.total && !full) return null;

  const list = 'department' in data ? 'department' : 'municipality';
  const path = list === 'department' ? `departamento/${code}` : code;
  const total = formatNumber(data.total);
  const count = contractCount(data.total);
  const detail = breakdown(data, full);
  const rows = full ? data.items : data.items.slice(0, PREVIEW_SIZE);
  const remaining = data.total - rows.length;
  const preview = data.total === 1 ? 'El único contrato:' : 'Los 2 contratos:';
  const date =
    data.cut === cut && cutDate
      ? `datos al ${shortDate(cutDate)}`
      : `corte de ${new Date(`${data.cut}-01T00:00:00Z`).toLocaleDateString('es-CO', { month: 'long', year: 'numeric', timeZone: 'UTC' })}`;
  const capped = pages > MAX_LINK_PAGES && data.page === MAX_LINK_PAGES && remaining > 0;
  function handleLink(event: MouseEvent) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link = event.target instanceof Element && event.target.closest('a');
    if (!link) return;
    if (link.id.startsWith('c-')) onContract(link.id.slice(2));
    else {
      event.preventDefault();
      onOpen();
    }
  }

  return (
    <div className={styles.list} onClickCapture={handleLink}>
      {data.total === 0 ? (
        <p>
          <strong>0 contratos.</strong> No encontramos contratos firmados en {year} y ubicados con
          certeza en {name}. Cambia el año arriba para ver otro.
        </p>
      ) : (
        <>
          {full && (
            <p>
              <strong>{count}</strong>, del mayor al menor valor.
            </p>
          )}
          {detail && <p>{detail}</p>}
          {full ? (
            <p>Es lo prometido en contratos, no lo gastado.</p>
          ) : (
            <p>{data.total >= PREVIEW_SIZE ? 'Los 3 de mayor valor:' : preview}</p>
          )}
          {capped && (
            <p>
              Mostrando los primeros {formatNumber(rows.length)} de {total}. Usa «
              {moreLabel(remaining)}» para seguir.
            </p>
          )}
          <ol className={styles.rows}>
            {rows.map((contract) => (
              <li key={contract.id}>
                <ContractRow
                  contract={contract}
                  list={list}
                  department={department}
                  places={places}
                />
              </li>
            ))}
          </ol>
          {!full && remaining > 0 && (
            <Button
              variant="secondary"
              href={`/mapa/${path}/contratos?anio=${year}`}
              label={`Ver los ${count} de ${year}`}
            />
          )}
          {full && (
            <>
              <p role="status">
                {remaining
                  ? `Mostrando ${formatNumber(rows.length)} de ${total}`
                  : `Fin de la lista: ${total} de ${total}.`}
              </p>
              {failed && (
                <Alert
                  variant="inline"
                  tone="danger"
                  title="No pudimos cargar los siguientes 50."
                />
              )}
              {remaining > 0 && (
                <Button
                  variant="secondary"
                  label={failed ? RETRY : moreLabel(remaining)}
                  loading={loading}
                  loadingLabel="Cargando…"
                  onClick={onLoad}
                />
              )}
              <p className={styles.note}>
                Los contratos sin datos del valor o con el valor por revisar van al final de la
                lista.
              </p>
            </>
          )}
        </>
      )}
      <p className={styles.note}>
        Fuente: SECOP I y II (Colombia Compra Eficiente) · {date} · valor actual de cada contrato
      </p>
    </div>
  );
}
