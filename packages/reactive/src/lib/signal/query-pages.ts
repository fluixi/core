/**
 * A list read a page at a time ("load more") kept as one query entry: the pages loaded so far.
 * Dropping the entry fetches the same number of pages again, each from the cursor the one
 * before it returned, so the list stays whole when rows moved between pages.
 */
import { createSignal, untrack } from './graph/compat.js';
import { query, type QueryHandle, type QueryOptions } from './query.js';
import type { FetchInfo } from './retry.js';

export interface QueryPagesOptions<P, C> extends QueryOptions {
  /** The cursor of the page after `page`, or `null` / `undefined` when it is the last. */
  next: (page: P, pages: readonly P[]) => C | null | undefined;
}

export type QueryPagesHandle<P> = QueryHandle<{ pages: P[] }> & {
  /** Fetches the next page and adds it for every query reading the list. Rejects if it fails. */
  loadMore: () => Promise<void>;
  /** Whether the last page loaded names a next one. */
  hasMore: () => boolean;
  /** True while `loadMore` runs. */
  loadingMore: () => boolean;
};

export function queryPages<P, C, S>(
  source: () => S | false | null | undefined,
  fetchPage: (key: S, cursor: C | undefined, info: FetchInfo) => Promise<P> | P,
  options: QueryPagesOptions<P, C>,
): QueryPagesHandle<P> {
  // How many pages each key showed, so a refetch brings back as many.
  const loaded = new Map<string, number>();
  const id = (key: S) => JSON.stringify(key);

  const handle = query(
    source,
    async (key: S, info: FetchInfo) => {
      const want = loaded.get(id(key)) ?? 1;
      const pages: P[] = [];
      let cursor: C | undefined;
      while (pages.length < want) {
        const page = await fetchPage(key, cursor, info);
        pages.push(page);
        const following = options.next(page, pages);
        if (following === null || following === undefined) break;
        cursor = following;
      }
      loaded.set(id(key), pages.length);
      return { pages };
    },
    options,
  );

  const [loadingMore, setLoadingMore] = createSignal(false);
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
    try {
      const page = await fetchPage(key, cursor, { signal: new AbortController().signal });
      // The list moved to another key meanwhile: this page belongs to the old one.
      if (id(untrack(source) as S) !== id(key)) return;
      handle.update((current) => {
        const pages = [...(current?.pages ?? []), page];
        loaded.set(id(key), pages.length);
        return { pages };
      });
    } finally {
      setLoadingMore(false);
    }
  };

  return Object.assign(handle, { loadMore, hasMore: () => lastCursor() !== undefined, loadingMore }) as QueryPagesHandle<P>;
}
