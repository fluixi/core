# Why Fluixi

**Build with fine-grained reactivity, or bring your existing React and Vue components.**

Fluixi is a full-stack TypeScript framework. Your pages update through signals, with no virtual
DOM and no re-renders, and the same app holds its routes, server code, authentication and
deployment. The React and Vue components you already have, and the libraries they come from,
render inside it, on the server and in the browser.

```tsx
// src/routes/index.tsx
import { Button } from '~/react/ui/button'; // a shadcn/ui component, written for React

export default function Home() {
  const count = $signal(0);

  return (
    <main>
      <p>Clicked {count()} times</p>
      <Button onClick={() => count.set(count() + 1)}>Add one</Button>
    </main>
  );
}
```

The page is Fluixi. The button is React. A click changes one text node.

## Fast by design

Components run once. A signal knows which parts of the page read it, and a change updates those
parts directly, so there is no tree to compare and no component to run again.

- [Signals](/v1/en/signals), [derived values](/v1/en/derived-values) and
  [stores](/v1/en/stores) on the TC39 Signals model.
- [Streaming](/v1/en/streaming) server rendering and hydration.
- [Load strategies](/v1/en/load-strategies): a component's code arrives when it becomes visible,
  when the browser is idle, on interaction, or only in the browser.

## Everything an app needs

One project and one `fluixi.config.ts` from the first page to production.

- [File routing](/v1/en/routing) with route data and [caching](/v1/en/caching).
- [Server functions](/v1/en/server-functions), [API routes](/v1/en/api-routes), typed
  [API contracts](/v1/en/api-contracts) and [OpenAPI](/v1/en/openapi).
- [Authentication](/v1/en/authentication): sessions, OAuth2 and OpenID Connect, token
  verification.
- [Styling](/v1/en/styling) with scoped CSS, [theming](/v1/en/theming), [i18n](/v1/en/i18n),
  [images](/v1/en/images), [SEO](/v1/en/seo).
- [Static generation](/v1/en/static-generation) and [deployment](/v1/en/deployment).
- Fluixi UI components with switchable skins, and `@fluixi/forms`.

## Adopt without a rewrite

Most teams already have components they trust. Fluixi uses them as they are.

- [React and Vue components](/v1/en/react-and-vue) work as tags in Fluixi pages, render on the
  server and hydrate. Signals can be shared both ways.
- UI libraries come with them: shadcn/ui (`fluixi add shadcn`), MUI, Vuetify, and any other
  library that follows the same rules.
- Fluixi components go the other way too: into a React or Vue app, or anywhere as
  [web components](/v1/en/web-components).

So a team can start a new section in Fluixi, keep the rest, and move the rest when it pays off.

## Made to be checked

Fluixi's compiler knows which values are reactive, so it can tell you when code will not update,
in the terminal with `fluixi check`, in the editor through `@fluixi/ts-plugin`, and at run time in
the devtools. [How Fluixi works](/v1/en/how-it-works) explains the model behind it.

## Status

Fluixi is in alpha. The APIs these pages describe are the ones we intend to keep, and each release
is listed in the [changelog](/v1/en/changelog), but an alpha can still change a name or remove an
API without a deprecation period. [Status](/v1/en/status) says what is settled and what is not.

## With a coding assistant

Assistants have seen far more React than Fluixi, and React habits compile in Fluixi but do not
update. Give yours the rules and the guide before it writes code:

- [`/llms.txt`](https://docs.fluixi.com/llms.txt): the rules, then every page with a one-line summary;
- [`/llms-full.txt`](https://docs.fluixi.com/llms-full.txt): the rules and the whole guide in one file;
- any page as Markdown: add `.md` to its address.

Next: **[Quickstart](/v1/en/quickstart)**, a running app in a few minutes.
