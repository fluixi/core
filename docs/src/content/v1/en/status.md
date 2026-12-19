# Status

Fluixi is in alpha. Every package is released at `1.0.0-alpha.N`, and the
[changelog](/v1/en/changelog) lists what each release changed.

## What alpha means

- All `@fluixi/*` packages are released together, under one version number. Keep them on the same
  version; a new app from `npm create fluixi` starts that way.
- A release can rename or remove an API without a deprecation period. The changelog names the
  replacement when it does.
- Releases are frequent. The npm tags `alpha` and `latest` both point to the newest one.

## What is settled

The model these pages describe is the one Fluixi keeps: signals read by calling them and written
with `.set()`, components that run once, control flow with `Show`, `For` and `Switch`, route data through `routeData`, server functions, file
routing and one `fluixi.config.ts`. Names and options around it can still change before 1.0.

## Known limits

- `<Show>` has no `keyed` form: a new object in `when` does not remount the branch.
- There is no way to leave a static part of a page unhydrated; `<ClientOnly>` and
  [`load:client`](/v1/en/load-strategies#loadclient) cover the opposite case.
- [Streaming](/v1/en/streaming) is off unless `stream: true` is set in `fluixi.config.ts`; without it, a page is sent
  once its data has loaded.
- React and Vue components have [their own limits](/v1/en/react-and-vue#limits), mostly about
  Fluixi markup passed to them as children.
- Wrapping React and Vue tags and `load:client` need the compiler's Vite plugin.
  [The Babel plugin](/v1/en/compiler#using-babel-anyway) leaves both to you.

## Reporting a problem

Bugs and questions go to [GitHub issues](https://github.com/fluixi/core/issues). A security issue
goes through the process in
[SECURITY.md](https://github.com/fluixi/core/blob/main/SECURITY.md), not a public issue.
