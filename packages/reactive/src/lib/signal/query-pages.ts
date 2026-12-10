/**
 * A list read a page at a time ("load more") kept as one query entry: the pages loaded so far.
 * Dropping the entry fetches the same number of pages again, so the list stays whole when rows
 * moved between pages: in one request with `fetchPages`, otherwise each from the cursor the one
 * before it returned.
 */
import { createEffect, createSignal, onCleanup, untrack } from './graph/compat.js';
import { query, type QueryHandle, type QueryOptions } from './query.js';
import { defaultRetry, withRetry, type FetchInfo } from './retry.js';

export interface QueryPagesOptions<P, C, S = unknown> extends QueryOptions {
  /** The cursor of the page after `page`, or `null` / `undefined` when it is the last. */
  next: (page: P, pages: readonly P[]) => C | null | undefined;
  /**
   * The first `count` pages in one request, for an API that takes a limit: refreshing a list then
   * costs one request instead of one per page. The pages must end with the cursor `loadMore` goes
   * on from. Without it, pages are fetched one after the other.
   */
  fetchPages?: (key: S, count: number, info: FetchInfo) => Promise<P[]> | P[];
}

export type QueryPagesHandle<P> = QueryHandle<{ pages: P[] }> & {
  /**
   * Fetches the next page, trying again as `retry` allows, and adds it for every query reading the
   * list. Rejects if it fails; stops quietly when the key changes or the list goes away.
   */
  loadMore: () => Promise<void>;
  /** Whether the last page loaded names a next one. */
  hasMore: () => boolean;
  /** True while `loadMore` runs. */
  loadingMore: () => boolean;
};

export function queryPages<P, C, S>(
  source: () => S | false | null | undefined,
  fetchPage: (key: S, cursor: C | undefined, info: FetchInfo) => Promise<P> | P,
  options: QueryPagesOptions<P, C, S>,
): QueryPagesHandle<P> {
  const id = (key: S) => JSON.stringify(key);
  // The key the list on screen belongs to: a refetch of that key brings back as many pages as it
  // shows; another key, or a list removed while unused, starts from one page.
  let shownKey: string | undefined;

  const handle: QueryHandle<{ pages: P[] }> = query(
    source,
    async (key: S, info: FetchInfo) => {
      const shown = shownKey === id(key) ? untrack(() => handle.latest) : undefined;
      const want = Math.max(1, shown?.pages.length ?? 1);
      if (want > 1 && options.fetchPages) {
        const pages = await options.fetchPages(key, want, info);
        shownKey = id(key);
        return { pages };
      }
      const pages: P[] = [];
      let cursor: C | undefined;
      while (pages.length < want) {
        const page = await fetchPage(key, cursor, info);
        pages.push(page);
        const following = options.next(page, pages);
        if (following === null || following === undefined) break;
        cursor = following;
      }
      shownKey = id(key);
      return { pages };
    },
    options,
  );

  const [loadingMore, setLoadingMore] = createSignal(false);
  const retry = options.retry ?? defaultRetry();
  // The request `loadMore` runs, stopped when the key changes or the list goes away.
  let more: AbortController | undefined;
  createEffect(() => {
    source();
    onCleanup(() => more?.abort());
  });
  const lastCursor = (): C | undefined => {
    const pages = handle.latest?.pages;
    if (!pages?.length) return undefined;
    return options.next(pages[pages.length - 1]!, pages) ?? undefined;
  };

  const loadMore = async (): Promise<void> => {
    const key = untrack(source);
    const cursor = untrack(lastCursor);
    if (key === null || key === undefined || key === false || cursor === undefined || untrack(loadingMore)) return;
    setLoadingMore(true);
    const controller = (more = new AbortController());
    try {
      const page = await withRetry(() => fetchPage(key, cursor, { signal: controller.signal }), controller.signal, retry);
      // The list moved to another key meanwhile: this page belongs to the old one.
      if (controller.signal.aborted || id(untrack(source) as S) !== id(key)) return;
      handle.update((current) => ({ pages: [...(current?.pages ?? []), page] }));
      shownKey = id(key);
    } catch (error) {
      if (!controller.signal.aborted) throw error;
    } finally {
      if (more === controller) more = undefined;
      setLoadingMore(false);
    }
  };

  return Object.assign(handle, { loadMore, hasMore: () => lastCursor() !== undefined, loadingMore }) as QueryPagesHandle<P>;
}
