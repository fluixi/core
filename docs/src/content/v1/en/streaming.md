# Streaming

With streaming on, a server-rendered page leaves in parts. The visitor sees the page as soon as
its route data is ready, with a fallback where slower data is still loading, and each part
replaces its fallback when it arrives. Without it, the page is sent once all of its data has
loaded, so the slowest request decides when anything appears.

```ts
// fluixi.config.ts
export default defineConfig({
  stream: true,                  // or { timeout: 5000 }
});
```

## What goes in the first part

The first part, the shell, waits for what the page cannot show without: the route's modules and
its `routeData`. Everything inside a `<Suspense>` that is still loading is sent as its fallback,
then streamed.

```tsx
// src/routes/account.tsx
export function routeData() {
  return getAccount();                       // in the shell
}

export default function Account() {
  const account = useRouteData<Account>();
  const activity = $resource(getActivity);   // streamed

  return (
    <main>
      <h1>{account()?.name}</h1>
      <Suspense fallback={<p>Loading activity</p>}>
        <ActivityList items={activity()} />
      </Suspense>
    </main>
  );
}
```

The title, the status code, the headers and the stylesheets the shell needs leave with it. A
part's own stylesheets come with that part, and its content stays hidden until they have loaded.

To keep a resource in the shell, mark it critical:

```ts
const plan = $resource(getPlan, { critical: true });
```

## Rules

- Shell content must not read data that a boundary streams. Once a node has been sent it cannot
  change; in development Fluixi reports the component and the node that tried. Make that data
  critical, or move the node inside the boundary.
- Data that sets the title or the status code has to be in the shell: a part arrives after both
  have been sent.
- Cookies and headers leave with the shell. A boundary's server work cannot set a cookie; in
  development a header set too late is reported.

## Slow and failing parts

A boundary that has not resolved after `timeout` (10 000 ms by default) stays on its fallback, and
the browser loads its data once the page hydrates. A boundary whose data fails shows its
`ErrorBoundary` in the browser, and the server logs the error.

The page hydrates once the whole response has arrived. Until then it is visible, and clicks and
key presses made on it are replayed after hydration (`eventReplay`).

## Content Security Policy

The stream writes small inline scripts that put each part in place. With a policy that requires
a nonce, put the request's nonce on its locals in middleware, and every script the stream writes
carries it:

```ts
// src/middleware.ts
import { defineMiddleware, getRequestLocals } from '@fluixi/start';

export default defineMiddleware(async (request, next) => {
  const nonce = crypto.randomUUID();
  getRequestLocals(request).nonce = nonce;
  const response = await next();
  const headers = new Headers(response.headers);
  headers.set('content-security-policy', `script-src 'nonce-${nonce}'`);
  return new Response(response.body, { status: response.status, headers });
});
```

## Where it does not apply

- [Static generation](/v1/en/static-generation) writes whole pages: a file has nothing to wait for.
- An app built with `ssr: false` sends no server markup, so there is nothing to stream.
- A reverse proxy that buffers responses holds the parts until the end. With nginx, set
  `proxy_buffering off` for the app's location.

Development streams the same way as production.
