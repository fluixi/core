/**
 * Request-scoped cookie reads, and the cookie codec of `@utilsbi/cookie` with the defaults a server
 * should send: middleware appends `serializeCookie` output to its Response's `set-cookie` header.
 */
import { getRequestEvent } from '@fluixi/server';
import { deleteCookie as deleteWith, parseCookies, SERVER_COOKIE_DEFAULTS, serializeCookie as serializeWith, type CookieOptions } from '@utilsbi/cookie';

export { isCookieName, parseCookies } from '@utilsbi/cookie';
export type { CookieOptions } from '@utilsbi/cookie';

/** A `Set-Cookie` value: the whole site, HTTPS only, out of page scripts' reach, same-site, unless `options` says otherwise. */
export function serializeCookie(name: string, value: string, options: CookieOptions = {}): string {
  return serializeWith(name, value, { ...SERVER_COOKIE_DEFAULTS, ...options });
}

/** A `Set-Cookie` value that removes a cookie set with the same defaults. */
export function deleteCookie(name: string, options: Omit<CookieOptions, 'maxAge' | 'expires'> = {}): string {
  return deleteWith(name, { ...SERVER_COOKIE_DEFAULTS, ...options });
}

function requestHeaders(): Headers | null {
  const req = getRequestEvent()?.request as { headers?: Headers } | undefined;
  return req?.headers ?? null;
}

/** Read one cookie from the CURRENT request (request-scoped). */
export function getCookie(name: string): string | null {
  return parseCookies(requestHeaders()?.get('cookie'))[name] ?? null;
}

/** All cookies on the current request. */
export function getCookies(): Record<string, string> {
  return parseCookies(requestHeaders()?.get('cookie'));
}
