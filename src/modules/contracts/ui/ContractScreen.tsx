import { listOrigin } from './listOrigin';
import { useEffect, useRef, useState } from 'react';
import type { ContractDetail } from '../domain/contract';
import {
  ContractDetailPage,
  type ContractDetailState,
  type NotFoundWhy,
  type ShareOutcome,
} from './ContractDetailPage/ContractDetailPage';
import { notFoundTitle, pageTitle, sourceOfId } from './contractText';

type Fetch = (url: string, init: { signal: AbortSignal }) => Promise<Response>;

const CONTRACT_PATH = /^\/contratos\/([^/]+)\/?$/;

/** «/contratos/CO1.PCCNTR.7954915» → the SECOP id as it is; null when the path names no contract. */
export function contractIdFromPath(pathname: string): string | null {
  const id = CONTRACT_PATH.exec(pathname)?.[1];
  if (!id) return null;
  try {
    return decodeURIComponent(id);
  } catch {
    return null;
  }
}

/**
 * 'app' when the person came from another page of Elephants and there is a page to go back to;
 * 'link' for a shared link or a new tab, where «Volver» would lead nowhere.
 */
export function arrivalOrigin(
  referrer: string,
  origin: string,
  historyLength: number,
): 'app' | 'link' {
  return referrer.startsWith(`${origin}/`) && historyLength > 1 ? 'app' : 'link';
}

type CutDate = { corte: string; fechaCorte: string } | undefined;

const isYear = (value: unknown): value is number => Number.isInteger(value);

/**
 * Why the API says the contract is missing (`reason` of a 404). Anything unexpected is the
 * generic message: the reason only adds a hint, it never breaks the page.
 */
export function notFoundWhy(id: string, body: unknown, cut: CutDate): NotFoundWhy | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const { reason, cut: bodyCut, windowFrom, windowTo } = body as Record<string, unknown>;
  if (reason === 'before_window' && isYear(windowFrom) && isYear(windowTo))
    return { reason, id, source: sourceOfId(id), windowFrom, windowTo };
  if (reason === 'after_cut' && typeof bodyCut === 'string')
    return {
      reason,
      id,
      source: sourceOfId(id),
      cut: bodyCut,
      // Only the date of the same cut: right after a new cut the two answers can differ.
      cutDate: cut?.corte === bodyCut ? cut.fechaCorte : undefined,
    };
  return undefined;
}

/**
 * Reads a contract from our API (contract: docs/design/pages/contract-detail/contract.md) and the
 * date of its cut. 400 and 404 mean the contract does not exist; a 404 may say why. Any other
 * failure is «no disponible». A missing cut date never fails the page: it says only the month.
 */
export async function loadContract(
  id: string | null,
  origin: 'app' | 'link',
  signal: AbortSignal,
  fetcher: Fetch = fetch,
): Promise<ContractDetailState> {
  if (id === null) return { status: 'not_found', origin };
  const cutDate: Promise<CutDate> = fetcher('/api/mapa/corte', { signal })
    .then(async (response) =>
      response.ok ? ((await response.json()) as { corte: string; fechaCorte: string }) : undefined,
    )
    .catch(() => undefined);
  try {
    const response = await fetcher(`/api/contracts/${encodeURIComponent(id)}`, { signal });
    if (response.status === 400) return { status: 'not_found', origin };
    if (response.status === 404) {
      const body = await response.json().catch(() => undefined);
      const why = notFoundWhy(id, body, await cutDate);
      return why ? { status: 'not_found', origin, why } : { status: 'not_found', origin };
    }
    if (!response.ok) return { status: 'unavailable' };
    const contract = (await response.json()) as ContractDetail;
    const cut = await cutDate;
    // Right after a new cut the two answers can belong to different cuts: never date one with the other.
    return {
      status: 'ready',
      contract,
      cutDate: cut?.corte === contract.cut ? cut.fechaCorte : undefined,
    };
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    return { status: 'unavailable' };
  }
}

/**
 * A served «no existe» learns in the browser where the person came from; everything else it says,
 * such as why the contract seems to be missing, stays.
 */
export function withOrigin(
  state: ContractDetailState,
  origin: 'app' | 'link',
): ContractDetailState {
  return state.status === 'not_found' ? { ...state, origin } : state;
}

/** What the page needs from the browser to share and copy; both can be missing. */
type Sharing = Partial<Pick<Navigator, 'share' | 'clipboard'>>;

/** The system share menu; without one, the link is copied instead. */
export async function share(
  data: { title: string; url: string },
  browser: Sharing = navigator,
): Promise<ShareOutcome> {
  try {
    if (browser.share) {
      await browser.share(data);
      return 'done';
    }
    return (await copy(data.url, browser)) ? 'copied' : 'failed';
  } catch (error) {
    // Closing the share menu is not a failure.
    return (error as Error).name === 'AbortError' ? 'done' : 'failed';
  }
}

/** Whether the text reached the clipboard; never throws (no clipboard on http or in old browsers). */
export async function copy(text: string, browser: Sharing = navigator): Promise<boolean> {
  try {
    if (!browser.clipboard) return false;
    await browser.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * The tab says what the page is: «{titular} · {entidad}» for a contract, without the brand (Jouler,
 * 2026-12-05); the other states keep it, they are short and not indexed.
 */
export function tabTitle(state: ContractDetailState): string {
  if (state.status === 'ready') return pageTitle(state.contract);
  const title = state.status === 'not_found' ? notFoundTitle(state.why?.reason) : 'Contrato';
  return `${title} · EKOU Elephants`;
}

export interface ContractScreenProps {
  /**
   * The state the server already rendered (ADR-0004): the first load is skipped and the page keeps
   * its focus and its title. «Reintentar» still loads.
   */
  initial?: ContractDetailState;
}

/** The contract detail page in the app, at `/contratos/{id}`. */
export function ContractScreen({ initial }: ContractScreenProps = {}) {
  const [state, setState] = useState<ContractDetailState>(initial ?? { status: 'loading' });
  const [back, setBack] = useState<ReturnType<typeof listOrigin>>();
  const [attempt, setAttempt] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const served = initial !== undefined && attempt === 0;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` re-runs the load on «Reintentar»
  useEffect(() => {
    setBack(listOrigin(contractIdFromPath(window.location.pathname) ?? ''));
    const origin = arrivalOrigin(document.referrer, window.location.origin, window.history.length);
    if (served) {
      // The server cannot know where the person came from: it offers «Ir al mapa».
      setState((now) => withOrigin(now, origin));
      return;
    }
    const control = new AbortController();
    setState({ status: 'loading' });
    loadContract(contractIdFromPath(window.location.pathname), origin, control.signal).then(
      setState,
      () => {
        // Aborted: this effect was replaced, its answer no longer matters.
      },
    );
    return () => control.abort();
  }, [attempt]);

  // The tab says what the page is, and focus lands on the `h1` once there is something to read.
  // A served page already has its title, and the browser starts reading it from the top.
  useEffect(() => {
    if (served) return;
    document.title = tabTitle(state);
    if (state.status !== 'loading') title.current?.focus({ preventScroll: true });
  }, [state, served]);

  return (
    <ContractDetailPage
      state={state}
      listBack={back}
      titleRef={title}
      onRetry={() => setAttempt((n) => n + 1)}
      onBack={() => window.history.back()}
      onShare={() => share({ title: document.title, url: window.location.href })}
      onCopy={copy}
    />
  );
}
