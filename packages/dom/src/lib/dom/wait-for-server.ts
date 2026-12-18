import { isServer } from './server/host.js';
import { getRequestContext } from './server/request-context.js';

/**
 * Makes an async server render (`renderToStringAsync`, a streamed render) wait for `promise`
 * before it writes the page, as it waits for resources. For work Fluixi does not see, such as
 * another framework rendering its part of the page. Does nothing outside a server render.
 */
export function waitForServer(promise: Promise<unknown>): void {
  if (!isServer()) return;
  const ctx = getRequestContext();
  ctx?.pending.add(promise);
  ctx?.guests.add(promise);
}
