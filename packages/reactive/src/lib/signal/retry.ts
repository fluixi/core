/**
 * Trying a fetch again after it fails, and stopping one nobody needs any more.
 */
import { hasPage } from './graph/realm.js';

/** What a query's fetcher receives besides its key. */
export interface FetchInfo {
  /** Aborted when the entry is dropped or no one reads it any more. */
  signal: AbortSignal;
}

/** How many times to try again, or a function deciding from the attempt count (from 1) and the error. */
export type RetryOption = number | ((count: number, error: unknown) => boolean);

/** Two more tries in a browser; none in a server render, which should not wait on them. */
export const defaultRetry = (): number => (hasPage() ? 2 : 0);

/** 1 s, 2 s, 4 s and so on, at most 30 s. */
export const retryDelay = (count: number): number => Math.min(1000 * 2 ** (count - 1), 30_000);

/** A numeric `status` from 400 to 499: the request itself is wrong, and asking again gives the same answer. */
const isClientError = (error: unknown): boolean => {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500;
};

export function shouldRetry(option: RetryOption, count: number, error: unknown): boolean {
  if (typeof option === 'function') return option(count, error);
  return count <= option && !isClientError(error);
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    signal.addEventListener('abort', stop, { once: true });
  });
}

/** Runs `run`, trying again as `option` allows, until it succeeds, gives up, or `signal` aborts. */
export async function withRetry<T>(run: () => Promise<T> | T, signal: AbortSignal, option: RetryOption): Promise<T> {
  for (let count = 1; ; count++) {
    try {
      return await run();
    } catch (error) {
      if (signal.aborted || !shouldRetry(option, count, error)) throw error;
      await wait(retryDelay(count), signal);
    }
  }
}
