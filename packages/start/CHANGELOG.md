# @fluixi/start

## 1.0.0-alpha.123

### Patch Changes

- Updated dependencies [727599d]
- Updated dependencies [0fd1797]
  - @fluixi/compiler@1.0.0-alpha.123
  - @fluixi/vite-plugin@1.0.0-alpha.123

## 1.0.0-alpha.122

### Patch Changes

- Updated dependencies [8ec68b5]
- Updated dependencies [2c0ac74]
- Updated dependencies [327723f]
  - @fluixi/compiler@1.0.0-alpha.122
  - @fluixi/vite-plugin@1.0.0-alpha.122

## 1.0.0-alpha.121

### Minor Changes

- 83b0f29: Packages listed in `frameworks.react.packages` or `frameworks.vue.packages` are now bundled for the server, so libraries that import their own CSS render on the server without `ssrNoExternal`.
- 73ed25b: ActionForm and `@fluixi-ui/form` now post to the current page using a `?_action=<name>` query (with `_args` for `with`). When JavaScript has not loaded, the server runs the action and renders the page with the submission result or error that `useSubmission` can read. Only same-site posts are allowed (other posts receive a 403), and `redirect()` in the action navigates the browser to a site-internal path. `action.url` now reflects the page address instead of the action name.
- ffa1a5e: `setupReactRoots(Component)` now places the app's providers around every React root, `setupVueApps(fn)` now runs on every Vue app for `app.use(vuetify)`, start now registers `src/react.setup.tsx` and `src/vue.setup.ts` when present (or `frameworks.<name>.setup`, and `setup: false` turns that off), and `frameworks: { react: true }` now takes React's files from `src/react/`.
- e8da699: The dev server now automatically inserts `/** @jsxImportSource react */` into React `.tsx` and `.jsx` files that do not set their JSX source, when it starts and as files are added or changed (never at build), and you can disable this by setting `frameworks.react.jsxHeader` to `false`.
- 29f76fa: React components from `frameworks.react` files or its packages can now be used directly as tags in Fluixi files, with the compiler automatically wrapping them, `load:` on them working, JSX types accepting their props, and the TypeScript plugin offering a quick-fix to wrap unwrapped React tags. `frameworks.vue.packages` does the same for Vue packages, and tags in `html` templates are wrapped like JSX.
- ffa1a5e: Whether an import is a React or Vue guest is now decided on the file Vite resolves it to, so aliases like `@/components` and packages with only import exports are wrapped, and `~/` resolves to `src/` in every start app; a `~/*` entry in tsconfig paths replaces it.

### Patch Changes

- 7fdcb51: tsconfig paths now resolve correctly when a string holds `/*`, as `@/*` in paths and `src/**/*.ts` in include do; such a tsconfig no longer loses its aliases.
- Updated dependencies [30b1139]
- Updated dependencies [b4d2be8]
- Updated dependencies [29f76fa]
- Updated dependencies [ff98a1a]
- Updated dependencies [ba84c18]
- Updated dependencies [dec32e4]
- Updated dependencies [ffa1a5e]
- Updated dependencies [c4a6cb5]
  - @fluixi/compiler@1.0.0-alpha.121
  - @fluixi/vite-plugin@1.0.0-alpha.121

## 1.0.0-alpha.120

### Minor Changes

- 647b9d9: The new `frameworks` option takes objects like `{ react: 'src/react/**', vue: true }` to automatically load the appropriate Vite plugin and keep the Fluixi compiler off those files.

### Patch Changes

- 143f6bb: `startClient` now hydrates a file-routed server page when the entry provides no routes, the generated routes module registers its list, and a development warning is shown if a server page is rendered again instead of being hydrated.
- 72eff2e: The client now loads lazy components that were rendered on the server before hydration, using JSON metadata and module names for each `() => import()` call.
- 5931cb6: The dev server now pre-bundles `@fluixi/start/server-fn` so that a "use server" function's stub calls are available in the browser runtime.
- Updated dependencies [647b9d9]
  - @fluixi/vite-plugin@1.0.0-alpha.120
  - @fluixi/compiler@1.0.0-alpha.120

## 1.0.0-alpha.119

### Minor Changes

- dcf1a57: The fluixi.config now accepts a new `stream` option (true or `{ timeout }`) to send server-rendered pages in parts, the shell's head now includes the title, status and known stylesheets with the mount element closing after the shell and lazy stylesheets linked per part, and every inline script the stream writes carries the Content Security Policy nonce middleware puts on `locals.nonce`.
- ad8ce18: An app's server entry can export `stylesheets(request)`, returning the import names of on-demand stylesheets the page needs, and start puts their built files in the head before the body renders, including streamed pages and the single-page shell a start server sends (in dev, rendered and streamed pages only). Builds also tell `@fluixi/core` where these stylesheets are, so createTheme's before-paint script can link them on prerendered pages and single-page shells. A hook that throws is logged, and the page goes out without them.

### Patch Changes

- 8a5f6f3: Start now tags each loaded module with its id and links the rendered lazy component's stylesheet in the head for server-rendered and streamed pages, so the component appears styled immediately.
- 291aa48: The first request after server start now streams the page, with resources recording their Suspense boundaries at creation. Prerendered pages are rendered whole.
- Updated dependencies [0d78b73]
  - @fluixi/vite-plugin@1.0.0-alpha.119
  - @fluixi/compiler@1.0.0-alpha.119

## 1.0.0-alpha.118

### Patch Changes

- 3ff5a27: The dev server now pre-scans route files and the element hydration import, so opening a route no longer reloads the page.
- 0d93bdc: The server now bundles `@fluixi/start` with `@fluixi/core`, so `useRouteData` sees the route data during server render.
- Updated dependencies [d6300e0]
- Updated dependencies [b6bcd8b]
  - @fluixi/compiler@1.0.0-alpha.118
  - @fluixi/vite-plugin@1.0.0-alpha.118

## 1.0.0-alpha.117

### Patch Changes

- dcf91aa: The route scanner now includes `routeData` when it appears in an export list, fixing missing data on re-exported routes.
- Updated dependencies [d38862a]
  - @fluixi/compiler@1.0.0-alpha.117
  - @fluixi/vite-plugin@1.0.0-alpha.117

## 1.0.0-alpha.116

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.116
- @fluixi/vite-plugin@1.0.0-alpha.116

## 1.0.0-alpha.115

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.115
- @fluixi/vite-plugin@1.0.0-alpha.115

## 1.0.0-alpha.114

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.114
- @fluixi/vite-plugin@1.0.0-alpha.114

## 1.0.0-alpha.113

### Minor Changes

- 57138ea: The new `hydratable` compiler option (default `true`) can be set to `false` for code that is never server rendered to omit hydration markers, producing smaller components and runtime. `@fluixi/start` apps with `ssr: false` get it automatically.
- e635f72: Server rendering of class elements now resides in `@fluixi/web-components/server`, so browser bundles no longer include it. Apps built with `@fluixi/start` need no change; elsewhere, import `@fluixi/web-components/server` before rendering on the server.

### Patch Changes

- ce8c5f6: The Vite plugin now defines `__DEV__` as false in production builds, causing Fluixi development code to be omitted from the bundle while preserving any user-defined `__DEV__` value.
- Updated dependencies [57138ea]
- Updated dependencies [33fd1bc]
- Updated dependencies [cda67d0]
- Updated dependencies [f0bdef1]
- Updated dependencies [ce8c5f6]
  - @fluixi/compiler@1.0.0-alpha.113
  - @fluixi/vite-plugin@1.0.0-alpha.113

## 1.0.0-alpha.112

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.112
- @fluixi/vite-plugin@1.0.0-alpha.112

## 1.0.0-alpha.111

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.111
- @fluixi/vite-plugin@1.0.0-alpha.111

## 1.0.0-alpha.110

### Minor Changes

- c758d7a: A page shell can now be a component (`src/document.tsx`) that renders `Html`, `Head`, `Main` and `Scripts` from `@fluixi/start/document` per request, allowing request-derived values like `lang` or a theme class, while only the app inside `Main` hydrates and `index.html` remains the default.
- 2fdecc3: The document component now works in an SPA (ssr false: rendered once to index.html at build), with prerendering, and on the Cloudflare, Netlify and Vercel adapters.
- 89bf3d0: The `Img` component from `@fluixi/start/image` now provides an unstyled `<img>` with srcset, width/height, sizes, priority, fill, quality, loader, and unoptimized options. `createImageHandler` moves to `@fluixi/start/image/server`.

### Patch Changes

- cddf140: The dev server now reports when a document component replaces an existing `index.html`.
- f6015b9: The image endpoint now finds `sharp` installed by the app under a strict layout (pnpm), serves resized images while keeping the source encoding (a PNG stays a PNG with its transparency and an SVG passes through), and caps the request `q` at the configured quality.
- ef03615: The build now includes a `static: true` prerender option that lists links to non-prerendered pages and pages calling server functions, which fail on a static host.
- 3af1e92: Netlify and Vercel builds no longer copy `public/` into the server function; the platform serves those files itself.
- 1d76f1e: The route scan now warns when two page files answer the same address: only the first renders.
- ecbcf9e: The build now refuses to publish env names ending in `TOKEN`, `API_KEY`, `APIKEY`, `DSN`, `DATABASE_URL` or `SECRETS` (e.g., `GITHUB_TOKEN`, `STRIPE_API_KEY`), while `TOKEN_ENDPOINT` still passes.
- f65c412: The image endpoint now optimizes images in development when sharp is installed, instead of serving them untouched.
- Updated dependencies [f1a6609]
- Updated dependencies [f1a6609]
- Updated dependencies [f1a6609]
- Updated dependencies [11b381f]
- Updated dependencies [8d8d454]
- Updated dependencies [9099ab8]
- Updated dependencies [9099ab8]
- Updated dependencies [3578435]
- Updated dependencies [11b381f]
- Updated dependencies [2e58dd2]
- Updated dependencies [80c6567]
- Updated dependencies [092d4aa]
- Updated dependencies [9c9b0c4]
- Updated dependencies [c98e9c9]
  - @fluixi/compiler@1.0.0-alpha.110
  - @fluixi/vite-plugin@1.0.0-alpha.110

## 1.0.0-alpha.109

### Minor Changes

- a6ba51a: New: `forwardUpgrade({ to, prefix })` from `@fluixi/start/server` pipes WebSocket upgrades under the specified prefix (default `/api`) to the target origin, setting the host to the target and forwarding the caller's IP via `x-forwarded-for`, while forwarding refusals, returning a 502 when unreachable, and closing both sides when either ends.
- 18caf11: `fluixi start` now runs the default-exported `defineServer({ start, upgrade, shutdown })` from `src/server.ts`, listening, handling upgrades, and shutting down on SIGTERM or SIGINT with a configurable timeout. `fluixi dev` runs the same file, and a build with `src/server.ts` fails for a serverless adapter.

### Patch Changes

- 3bf7cb2: `provideAppInitializer` now runs before the app renders, executing per request on the server and once in the browser before hydration, and `beforeFirstRender` tasks are run once per request or page.
- 3e5278a: fluixiRoutesPlugin, scanRoutes and generateRouteModule are now internal to `@fluixi/start` and `@fluixi/core/plugins` is removed. Import `fluixi` from `@fluixi/vite-plugin` instead. `@fluixi/core` no longer lists the compiler, the Vite plugin or vite-plugin-node-polyfills as peers.
- f1fc408: The build now refuses `publicEnv().X` or `env('X')` in browser code for undeclared X even when `env.public` is empty. Server `publicEnv()` now returns only declared names and `VITE_` names, never the full `process.env`, and in production it uses the build values from `dist/server/public-env.json`.
- 30f31a2: `@fluixi/start` now replays clicks, input and key presses that occur on a server-rendered page before hydration by inserting an event-capture script at the top of `<head>`, and you can disable this with the new `eventReplay` option (default true).
- 3c788e3: A server function error now results in a 500 Internal Server Error with no message in the response in production, while development still shows the message and 4xx errors remain unchanged.
- 323e365: `seo()` now restores `<html>` attributes such as `lang` and `htmlAttrs` to their original values when the page that set them is removed, and on initial load the server records the template's original `<html>` values in a `data-fh-original` attribute.
- 22b99b9: A page hydrated from the server now watches its `routeDeps` and reloads its data when they change.
- dfc029a: createImageHandler now follows redirects of a remote source one by one, checking each target against allowed domains and only http/https, refusing with 403 on disallowed hosts and returning 502 after more than 5 redirects.
- 9d264eb: The service imported by both `src/middleware.ts` and the app is now a single instance in production, as it is in development.
- 97d105d: `inject()` in middleware now creates a separate root injector for each request that is disposed when the response is ready, and `requestScope()` and `endRequestScope()` are added to `@fluixi/dom`.
- c530572: The library now builds with mix-builder 0.4.3, sharing chunks across ES module entries so each module and its state appears only once and the published ES module files are 50-80 % smaller, with CDN globals using a single copy of the signal graph.
- 66fa4cf: A page that throws while the server renders it now returns a 500 response with the router error view while preserving layouts, instead of a 200 empty shell.
- 8fda14e: Importing `addInterceptor` or `defineMiddleware` from `@fluixi/start` in page code no longer throws a node:fs/promises error in development.
- Updated dependencies [21b0560]
- Updated dependencies [2122aa0]
- Updated dependencies [ed50785]
- Updated dependencies [c530572]
- Updated dependencies [002cce9]
- Updated dependencies [aa0270f]
- Updated dependencies [0a275da]
- Updated dependencies [22875b1]
- Updated dependencies [7ac76c1]
  - @fluixi/compiler@1.0.0-alpha.109
  - @fluixi/vite-plugin@1.0.0-alpha.109

## 1.0.0-alpha.108

### Minor Changes

- 672386c: `fluixi worker` runs the app's jobs module (default export `createJobs` from `src/jobs.ts`) and `fluixi build` outputs it to `dist/server/jobs.js` (including API-only apps), `--port` answers GET /health with a 503 status while starting or stopping, SIGTERM waits `worker.stopTimeoutSeconds` for running jobs, `fluixi dev` runs the worker beside the server and restarts it when its files change, and `worker.inline` runs it inside `fluixi start`.
- 622d590: `send()` starts the engine as a sender without any polling, `work()` starts it as a worker upgrading a sender in the same process, and `JobEngine.start` accepts a `{ worker }` option.
- 84191aa: `redirect(to, { status })`, thrown in a route's `routeData`, answers a server render with that status and `Location` before the page is sent, and replaces the address in the browser; a page already streaming redirects from itself. `setResponseRedirect` and `takeResponseRedirect` in `@fluixi/dom` let a host honour it.

### Patch Changes

- Updated dependencies [8519d9b]
  - @fluixi/compiler@1.0.0-alpha.108
  - @fluixi/vite-plugin@1.0.0-alpha.108

## 1.0.0-alpha.107

### Patch Changes

- Updated dependencies [00445ed]
  - @fluixi/compiler@1.0.0-alpha.107
  - @fluixi/vite-plugin@1.0.0-alpha.107

## 1.0.0-alpha.106

### Patch Changes

- e71f42c: The published builds replaced `process.env.NODE_ENV` with `"production"` at publish time, which turned off development-only behavior such as hydration warnings and the release in data-fluixi, in development too. The builds keep the expression, and the app bundler decides its value per build.
- Updated dependencies [e71f42c]
- Updated dependencies [d0152b3]
  - @fluixi/compiler@1.0.0-alpha.106
  - @fluixi/vite-plugin@1.0.0-alpha.106

## 1.0.0-alpha.105

### Patch Changes

- 688ca61: In a production browser build the `data-fluixi` attribute on the mount element is empty because the check reads `process.env.NODE_ENV` exactly as a bundler replaces it, while the previous `process.env?.NODE_ENV` survived the build and read as `development`. `fluixi start` sets `NODE_ENV` to `production` when the deployment leaves it unset.
  - @fluixi/compiler@1.0.0-alpha.105
  - @fluixi/vite-plugin@1.0.0-alpha.105

## 1.0.0-alpha.104

### Minor Changes

- 614b752: The mount element carries a single `data-fluixi` attribute in place of `fluixi`, `fx-dom` and `fx-reactive`; its value is the release in development and empty in production. `@fluixi/start` writes this attribute on the server so it appears in the page source, and `window.Fluixi` retains all three version strings.
- e52244c: When an error is thrown by a page, server function, or middleware on a production server, the error is logged and the visitor receives a 500 response with a plain HTML page or the text "Internal Server Error" for non-page requests, never the stack trace; an application can provide its own error page via `public/error.html`; the Fluixi development environment continues to display the stack trace.
- c2d8f84: `defineConfig` accepts a `dedupe` array of package names that are resolved once from the app root in addition to the framework's own deduped packages; if a listed package cannot be resolved by the app, it is ignored.

### Patch Changes

- Updated dependencies [da310b5]
- Updated dependencies [91e9073]
  - @fluixi/compiler@1.0.0-alpha.104
  - @fluixi/vite-plugin@1.0.0-alpha.104

## 1.0.0-alpha.103

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.103
- @fluixi/vite-plugin@1.0.0-alpha.103

## 1.0.0-alpha.102

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.102
- @fluixi/vite-plugin@1.0.0-alpha.102

## 1.0.0-alpha.101

### Patch Changes

- Updated dependencies [a6841a4]
  - @fluixi/compiler@1.0.0-alpha.101
  - @fluixi/vite-plugin@1.0.0-alpha.101

## 1.0.0-alpha.100

### Minor Changes

- 9d88d84: For code loaded at run time, the `share()` function creates separate chunks for each specified module and writes an import map to `share.json` that is placed in the `<head>` before any module script, and the `share` option in `@fluixi/start` adds this plugin and keeps those packages external in the server build, which needs `nodeAdapter`.

### Patch Changes

- 94153dc: `@fluixi/oauth2` installs `@fluixi/auth` and `@fluixi/session` directly, so applications using `@fluixi/oauth2` may remove `@fluixi/auth` from their dependencies if it's only used for OAuth2. Its peers include `@fluixi/dom` and `@fluixi/storage`, and Fluixi packages depend on each other through `^` ranges.
- Updated dependencies [5f91c50]
- Updated dependencies [94153dc]
- Updated dependencies [9d88d84]
  - @fluixi/compiler@1.0.0-alpha.100
  - @fluixi/vite-plugin@1.0.0-alpha.100

## 1.0.0-alpha.99

### Minor Changes

- 3ed276b: The runtime packages of `@fluixi/start`, `@fluixi/core`, `@fluixi/server` and `@fluixi/template-runtime` are peer dependencies, so an app that updates one package keeps a single runtime instance.

### Patch Changes

- 4ec5021: `@fluixi/start/di` re-exports `@fluixi/di` and server functions and API routes end the request context they create, releasing request services; `@fluixi/oauth2` imports `@fluixi/di` instead of `@fluixi/start/di`.
  - @fluixi/compiler@1.0.0-alpha.99
  - @fluixi/vite-plugin@1.0.0-alpha.99

## 0.1.0-alpha.88

### Patch Changes

- 86e38e1: The request store and server-function context runner are held in the global registry like the locals bag, and `@fluixi/server` installs its async store only when none is already present. In a built app, server functions ran outside the request context, so `getLocals()` was empty and an auth library saw every call as signed out.
- Updated dependencies [86e38e1]
  - @fluixi/dom@1.0.0-alpha.98
  - @fluixi/server@1.0.0-alpha.98
  - @fluixi/compiler@1.0.0-alpha.98
  - @fluixi/core@1.0.0-alpha.98
  - @fluixi/reactive@1.0.0-alpha.98
  - @fluixi/vite-plugin@1.0.0-alpha.98
  - @fluixi/head@1.0.0-alpha.65

## 0.1.0-alpha.87

### Patch Changes

- @fluixi/reactive@1.0.0-alpha.97
- @fluixi/dom@1.0.0-alpha.97
- @fluixi/core@1.0.0-alpha.97
- @fluixi/compiler@1.0.0-alpha.97
- @fluixi/vite-plugin@1.0.0-alpha.97
- @fluixi/head@1.0.0-alpha.64
- @fluixi/server@1.0.0-alpha.97

## 0.1.0-alpha.86

### Patch Changes

- Updated dependencies [a4e5272]
  - @fluixi/core@1.0.0-alpha.96
  - @fluixi/reactive@1.0.0-alpha.96
  - @fluixi/dom@1.0.0-alpha.96
  - @fluixi/compiler@1.0.0-alpha.96
  - @fluixi/vite-plugin@1.0.0-alpha.96
  - @fluixi/head@1.0.0-alpha.63
  - @fluixi/server@1.0.0-alpha.96

## 0.1.0-alpha.85

### Minor Changes

- 06a5af9: The compiler now sets JSX through oxc when Vite bundles with Rolldown and through esbuild otherwise, start now builds single-file bundles with the option each bundler expects, the env check now includes the file name in its error under Vite 8, and fluixi check and fluixi doctor now work in a TypeScript 7 app by falling back to the CLI's classic TypeScript.

### Patch Changes

- e4cf090: A server-rendered page now links the CSS of components its route shares with other routes and preloads those shared chunks, so the components are styled immediately.
- Updated dependencies [0b23d7d]
- Updated dependencies [6919cbc]
- Updated dependencies [f2272f6]
- Updated dependencies [d1eea79]
- Updated dependencies [d9fb1c4]
- Updated dependencies [f4528b2]
- Updated dependencies [06a5af9]
  - @fluixi/compiler@1.0.0-alpha.95
  - @fluixi/vite-plugin@1.0.0-alpha.95
  - @fluixi/dom@1.0.0-alpha.95
  - @fluixi/core@1.0.0-alpha.95
  - @fluixi/server@1.0.0-alpha.95
  - @fluixi/reactive@1.0.0-alpha.95
  - @fluixi/head@1.0.0-alpha.62

## 0.1.0-alpha.84

### Patch Changes

- Updated dependencies [ab71317]
- Updated dependencies [fc31dad]
- Updated dependencies [8362b9a]
- Updated dependencies [4cb16a6]
- Updated dependencies [27a74db]
- Updated dependencies [82d75a7]
- Updated dependencies [3921c35]
- Updated dependencies [232b766]
- Updated dependencies [43d46e2]
- Updated dependencies [f0b00eb]
- Updated dependencies [20ef9f9]
- Updated dependencies [97fae85]
- Updated dependencies [2daa24b]
- Updated dependencies [5de732d]
- Updated dependencies [c5f2df6]
- Updated dependencies [3cef411]
  - @fluixi/vite-plugin@1.0.0-alpha.94
  - @fluixi/compiler@1.0.0-alpha.94
  - @fluixi/dom@1.0.0-alpha.94
  - @fluixi/core@1.0.0-alpha.94
  - @fluixi/server@1.0.0-alpha.94
  - @fluixi/reactive@1.0.0-alpha.94
  - @fluixi/head@1.0.0-alpha.61

## 0.1.0-alpha.83

### Minor Changes

- 2fb0e05: `fluixi dev` and `fluixi build` now write `src/api.gen.ts` with an `ApiRoutes` interface that maps each API path template to the type of its route file. Commit it: `createClient<ApiRoutes>()` from `@fluixi/api/client` types its calls from it.
- 407217b: New `clientAddress(request)` returns the caller's address as seen by the platform, or `undefined` when unknown. Behind a reverse proxy on Node it returns the proxy's address.
- 9a05eb9: `forward({ to, prefix })` middleware routes requests under a prefix (default `/api`) to another origin, streaming them and preserving all set-cookie headers. It answers 502 when the target is unreachable; WebSocket upgrades are not forwarded.
- de25d02: `appendResponseHeader(name, value)` now adds a header, such as Set-Cookie, to the current request's response (merged by @fluixi/start) and returns false if the headers have already been sent or it is called outside a request.
- cd49ddc: `apiOnly: true` now runs an app with only src/api routes and returns a JSON 404 for paths outside the API.
- b2e1ff3: `streamDocument` now returns a `Promise<Response>` and cookies and other headers set while a streamed page renders its shell reach the response, a render failing before the head is sent answers 500, and `appendResponseHeader` takes an optional request.
- ceb7864: New `trustProxy` config option: it gives the number of reverse proxies, and `clientAddress()` reads the X-Forwarded-For header that many hops back while request URLs use X-Forwarded-Proto and X-Forwarded-Host. Off by default, since any client can send these headers.

### Patch Changes

- 722d8c8: The dev server now picks up API route files added or removed while it runs, so a new route answers at once and `api.gen.ts` follows without a restart.
- e77734a: fluixi dev now sends `/api` requests straight to the app, bypassing Vite's middleware, in every app, not only API-only ones.
- f2f2447: In API-only mode, the dev server now answers preflight requests with the app's middleware instead of Vite's CORS handler.
- 55a57dd: The dev server now inlines stylesheets processed by the app's CSS plugins instead of linking raw styles.
- b3ea476: Node server now sends every `Set-Cookie` header of a response, not only the last.
- bf0907f: In the devtools graph, app modules and the services they provide appear as groups, and the auth service is shown under its module with its state named (user, token, status, roles and the rest) instead of anonymous signals.
- 948b2be: `apiRoutes` now exports each route with its path template for describing the API.
- 92fe73b: The app now loads a single copy of the framework packages, even when a library installs its own, so the app and its libraries share one state.
- 9295123: API routes now run inside the request context, so `requireUser()` and `getSession()` correctly recognize a valid session cookie.
- Updated dependencies [46bf253]
- Updated dependencies [501e7e5]
- Updated dependencies [b324fbc]
- Updated dependencies [1c2333c]
- Updated dependencies [aaf6521]
- Updated dependencies [36bf7d7]
- Updated dependencies [df021bf]
- Updated dependencies [8940d60]
- Updated dependencies [cc2a6f8]
- Updated dependencies [cced6d2]
- Updated dependencies [9136d35]
- Updated dependencies [de2135e]
- Updated dependencies [eab30a6]
- Updated dependencies [3a20e09]
- Updated dependencies [fda2262]
- Updated dependencies [557896f]
- Updated dependencies [66502b7]
- Updated dependencies [bf42597]
- Updated dependencies [bbe4b8a]
- Updated dependencies [eabcfe0]
- Updated dependencies [4ac7bba]
- Updated dependencies [fcc75e2]
- Updated dependencies [dd39ca3]
- Updated dependencies [4bd61db]
- Updated dependencies [23c5f2b]
- Updated dependencies [e325850]
- Updated dependencies [964cf16]
- Updated dependencies [bfe8aa2]
- Updated dependencies [167f094]
- Updated dependencies [586c53a]
- Updated dependencies [b992f7e]
- Updated dependencies [9ef2827]
- Updated dependencies [2f6a83a]
- Updated dependencies [fa72d27]
- Updated dependencies [daae54a]
- Updated dependencies [1f60b01]
- Updated dependencies [dde7a4e]
- Updated dependencies [fb67321]
- Updated dependencies [bf0907f]
- Updated dependencies [de25d02]
- Updated dependencies [d1268d1]
- Updated dependencies [ae0e561]
- Updated dependencies [b0ea788]
- Updated dependencies [090e5c5]
- Updated dependencies [3026d67]
- Updated dependencies [705ff3a]
- Updated dependencies [6764f45]
- Updated dependencies [c278b4c]
- Updated dependencies [b2e1ff3]
- Updated dependencies [330c257]
- Updated dependencies [ffc1b08]
  - @fluixi/reactive@1.0.0-alpha.93
  - @fluixi/compiler@1.0.0-alpha.93
  - @fluixi/dom@1.0.0-alpha.93
  - @fluixi/core@1.0.0-alpha.93
  - @fluixi/head@1.0.0-alpha.60
  - @fluixi/server@1.0.0-alpha.93
  - @fluixi/vite-plugin@1.0.0-alpha.93

## 0.1.0-alpha.82

### Minor Changes

- 7864fb6: - `fluixi check` now validates editor env/auth rules in CI and exits with code 1 on error, with `--strict` treating warnings as errors.
  - `fluixi env` reports which `env.public` names are set, detects .env.example drift, warns about secrets that would ship, and writes environment types.
  - `fluixi doctor` now reports when the same @fluixi package is installed twice, when ts-plugin is missing from tsconfig, and other environment problems.
  - `fluixi info` now displays versions, adapter, modules, pages, and API routes.
- 7a516d3: `env(key)` now reads variables from both public and private environments, and in the browser build non-public names are rejected while runtime-computed keys cause a throw, with keys typed from `env.public` and `.env` and generated into `src/fluixi-env-vars.d.ts`.
- 82c72c0: `pickEnv` now builds a typed, frozen config object from environment variables with defaults, optional fields and parsers, reporting all missing or invalid variables at once, and `env()` on the server also reads the `VITE_` spelling.

### Patch Changes

- 9eb3e98: `@fluixi/start` now supplies the request it is answering, ensuring middleware locals are available during server-side rendering.
- Updated dependencies [ae69e32]
- Updated dependencies [4933804]
- Updated dependencies [9eb3e98]
  - @fluixi/compiler@1.0.0-alpha.92
  - @fluixi/dom@1.0.0-alpha.92
  - @fluixi/core@1.0.0-alpha.92
  - @fluixi/vite-plugin@1.0.0-alpha.92
  - @fluixi/server@1.0.0-alpha.92
  - @fluixi/head@1.0.0-alpha.59

## 0.1.0-alpha.81

### Minor Changes

- 6e98608: `publicEnv()` now returns a type derived from `env.public`, so keys are completed in the editor and undeclared keys cause a type error.

### Patch Changes

- @fluixi/dom@1.0.0-alpha.91
- @fluixi/core@1.0.0-alpha.91
- @fluixi/compiler@1.0.0-alpha.91
- @fluixi/vite-plugin@1.0.0-alpha.91
- @fluixi/head@1.0.0-alpha.58
- @fluixi/server@1.0.0-alpha.91

## 0.1.0-alpha.80

### Minor Changes

- 9d334dc: The browser build now fails and reports the line and variable name when app code reads a name from `publicEnv()` that is not declared in `env.public`.

### Patch Changes

- @fluixi/dom@1.0.0-alpha.90
- @fluixi/core@1.0.0-alpha.90
- @fluixi/compiler@1.0.0-alpha.90
- @fluixi/vite-plugin@1.0.0-alpha.90
- @fluixi/head@1.0.0-alpha.57
- @fluixi/server@1.0.0-alpha.90

## 0.1.0-alpha.79

### Patch Changes

- 4ada5ee: A thrown 401 or 403 in a server function or API route now returns that status with `{ error, redirectTo }` instead of a 500.
  - @fluixi/dom@1.0.0-alpha.89
  - @fluixi/core@1.0.0-alpha.89
  - @fluixi/compiler@1.0.0-alpha.89
  - @fluixi/vite-plugin@1.0.0-alpha.89
  - @fluixi/head@1.0.0-alpha.56
  - @fluixi/server@1.0.0-alpha.89

## 0.1.0-alpha.78

### Patch Changes

- d5ebde7: `publicEnv()` now finds a declared name under its `VITE_` spelling when @fluixi/start is imported from node_modules on a server.
  - @fluixi/dom@1.0.0-alpha.88
  - @fluixi/core@1.0.0-alpha.88
  - @fluixi/compiler@1.0.0-alpha.88
  - @fluixi/vite-plugin@1.0.0-alpha.88
  - @fluixi/head@1.0.0-alpha.55
  - @fluixi/server@1.0.0-alpha.88

## 0.1.0-alpha.77

### Minor Changes

- 655c5d2: `env.public` in `fluixi.config` now declares which variables are exposed to the browser and `publicEnv`/`serverEnv` read it accordingly.
- 79bd79f: A build refuses to publish a secret. Vite inlines every variable carrying the client prefix into `import.meta.env`, and it does so whether any code reads it or not, so naming one `VITE_API_SECRET` puts the value in the bundle for every visitor. Nothing in an application can undo that and nothing in it looks wrong, which is why this is checked rather than documented.

  Names containing `SECRET`, `PASSWORD`, `PRIVATE_KEY` or `CREDENTIALS` fail the build, across every env file an app may carry, with the unprefixed form to use instead. `TOKEN` is deliberately not one of them: `VITE_TOKEN_ENDPOINT` is a URL. `fluixi dev` warns rather than stopping, so the mistake is caught while writing. `FLUIXI_ALLOW_PUBLIC_SECRETS=true` allows a name that only reads like a secret.

- 7bc3e64: `ssrNoExternal` accepts a RegExp as well as a name, so `[/^@acme\//]` bundles a whole scope. A linked package resolves to source and pulls its siblings in with it, so naming them one at a time only ever finds the next one on the next run. A pattern also keeps its matches out of the externals list when an adapter builds an external server bundle.
- f388d49: The new `@fluixi/start/app` exports `defineModule` and `defineApp`; start registers `src/app.config.ts` on both client and server and `src/app.config.server.ts` on the server, and replaces `provideRoot` calls in the entries.
- 6f26bee: Client builds now fail when app code imports a `*.server.*` file, unless the file starts with `"use server"`.
- d7d4089: Import aliases declared in `compilerOptions.paths` now resolve in the bundler as well as the type checker. TypeScript's `paths` only tells the type checker where a specifier lives, so an app that added `"@/*": ["./src/*"]` got a clean typecheck and a build that failed to resolve the import. The dev server and every build step read the same file, following `extends` and honouring `baseUrl`, with the longest prefix winning so a short alias cannot swallow a longer one.
- d6c8562: `fluixi build --format=web-component` emits each component named in a `webComponents` config block as a self-contained file: a page loads it with a `<script type="module">` and needs no Fluixi package installed. `--format=fluixi` emits the same elements with the runtime left as imports, so an app running several of them shares one copy. An app that declares `webComponents` also gets the files beside its own bundles on a normal build.

### Patch Changes

- 54b8466: A build now refuses an app whose API routes could never be reached, naming the line to add. A built server dispatches to `src/api` only when the server entry re-exports the handlers; without it every `/api` request fell through to the page renderer and came back as a rendered page with a 200, so a route written to refuse a request appeared to accept it. The dev server wires this itself, so the gap only showed up once an app was built.

  The generated SSR entry carries the re-export, so a new app is never in that state.

- 5a7e92a: The externalized-server warning now names `ssrNoExternal` when that option bundles every @fluixi dependency.
- 337a424: `@fluixi/start/env` is now listed in `publishConfig.exports`, so it can be imported from the package.
- 18d3696: `fluixi dev` and `fluixi start` now exit with an error naming the port when it cannot be listened on, and serveNode now accepts an `onListenError` callback.
- a6cac6f: The `*.server.*` guard now also catches a file reached through an alias and the development error shows the real importer.
- 52388aa: Streamed pages now carry `seo()` title, meta and html attributes in the served head, with the head sent with the first body chunk.
- 29a639b: A missing file under the build asset directory now returns a 404 response with `text/plain`.
- 29a639b: `withStaticFiles` now rejects requests whose path resolves outside the served directory.
- Updated dependencies [190493a]
- Updated dependencies [190493a]
- Updated dependencies [807fb8a]
- Updated dependencies [734d7e0]
- Updated dependencies [734d7e0]
- Updated dependencies [9dc9e3c]
  - @fluixi/compiler@1.0.0-alpha.87
  - @fluixi/core@1.0.0-alpha.87
  - @fluixi/dom@1.0.0-alpha.87
  - @fluixi/head@1.0.0-alpha.54
  - @fluixi/server@1.0.0-alpha.87
  - @fluixi/vite-plugin@1.0.0-alpha.87

## 0.1.0-alpha.76

### Patch Changes

- 128f233: SSR now bundles `@fluixi/core` instead of externalizing it, so `@fluixi/core/routes` reaches the routes plugin and an installed app gets its route tree rather than the "did not replace it" stub. `@fluixi/devtools` publishes its `./plugins` subpath, which the vite plugin needs to turn the reactive graph on.
  - @fluixi/compiler@1.0.0-alpha.86
  - @fluixi/core@1.0.0-alpha.86
  - @fluixi/dom@1.0.0-alpha.86
  - @fluixi/head@1.0.0-alpha.53
  - @fluixi/server@1.0.0-alpha.86
  - @fluixi/vite-plugin@1.0.0-alpha.86

## 0.1.0-alpha.75

### Patch Changes

- a2f0eb8: fluixi.config.ts now accepts the new options `vitePlugin` and `plugins`, allowing configuration of the fluixi Vite plugin options and additional Vite plugins.
- 5062033: The `@fluixi/start` root export now is safe to import from a browser bundle. Import `loadConfig`, `serveNode`, adapters, or `createImageHandler` from their subpaths instead of the package root.
- Updated dependencies [39a87cd]
- Updated dependencies [ea498ef]
  - @fluixi/core@1.0.0-alpha.85
  - @fluixi/compiler@1.0.0-alpha.85
  - @fluixi/vite-plugin@1.0.0-alpha.85
  - @fluixi/server@1.0.0-alpha.85
  - @fluixi/dom@1.0.0-alpha.85
  - @fluixi/head@1.0.0-alpha.52

## 0.1.0-alpha.74

### Patch Changes

- aa17d01: `@fluixi/cli`, `@fluixi/devtools`, `@fluixi/head`, `@fluixi/router`, `@fluixi/server`, and `@fluixi/start` now provide bundled builds with import resolving to a `.mjs` file and a require condition resolving to a `.cjs` file, and `@fluixi/core` and `@fluixi/compiler` now include the copyright banner in their subpath exports.
- Updated dependencies [9565405]
- Updated dependencies [aa17d01]
- Updated dependencies [bef4cb6]
- Updated dependencies [e077a97]
- Updated dependencies [c3d5026]
  - @fluixi/dom@1.0.0-alpha.84
  - @fluixi/core@1.0.0-alpha.84
  - @fluixi/compiler@1.0.0-alpha.84
  - @fluixi/vite-plugin@1.0.0-alpha.84
  - @fluixi/head@1.0.0-alpha.51
  - @fluixi/server@1.0.0-alpha.84

## 0.1.0-alpha.73

### Patch Changes

- f1d153c: `fluixiPlugins` now composes `fluixi()` instead of `createVitePlugin()` to correctly set up the reactive graph, source marks, and /\_\_fluixi/graph endpoint. `createVitePlugin` is the bare compiler integration and the graph is composed on top of it by `fluixi()`, so no `@fluixi/start` app had one. Nothing to change in an application.
- Updated dependencies [e005759]
- Updated dependencies [f1d153c]
- Updated dependencies [e005759]
- Updated dependencies [f5b4031]
- Updated dependencies [e005759]
- Updated dependencies [f5b4031]
- Updated dependencies [e005759]
- Updated dependencies [f1d153c]
- Updated dependencies [ae9784f]
- Updated dependencies [f5b4031]
- Updated dependencies [5f6a72f]
- Updated dependencies [f1d153c]
  - @fluixi/compiler@1.0.0-alpha.83
  - @fluixi/core@1.0.0-alpha.83
  - @fluixi/vite-plugin@1.0.0-alpha.83
  - @fluixi/dom@1.0.0-alpha.83
  - @fluixi/head@1.0.0-alpha.50
  - @fluixi/server@1.0.0-alpha.83

## 0.1.0-alpha.72

### Patch Changes

- Updated dependencies [2d8ea95]
  - @fluixi/core@1.0.0-alpha.82
  - @fluixi/dom@1.0.0-alpha.82
  - @fluixi/compiler@1.0.0-alpha.82
  - @fluixi/vite-plugin@1.0.0-alpha.82
  - @fluixi/head@1.0.0-alpha.49
  - @fluixi/server@1.0.0-alpha.82

## 0.1.0-alpha.71

### Patch Changes

- Updated dependencies [231a169]
  - @fluixi/compiler@1.0.0-alpha.81
  - @fluixi/core@1.0.0-alpha.81
  - @fluixi/vite-plugin@1.0.0-alpha.81
  - @fluixi/dom@1.0.0-alpha.81
  - @fluixi/head@1.0.0-alpha.48
  - @fluixi/server@1.0.0-alpha.81

## 0.1.0-alpha.70

### Patch Changes

- 4a30116: The package name remains `@fluixi/core`, and the router subpath is now `@fluixi/core/router` — if you previously tried using `fluixi` or `@fluixi/core/router-next`, update your imports accordingly.
- Updated dependencies [fa19974]
- Updated dependencies [4a30116]
- Updated dependencies [c698a5c]
  - @fluixi/dom@1.0.0-alpha.80
  - @fluixi/core@1.0.0-alpha.80
  - @fluixi/compiler@1.0.0-alpha.80
  - @fluixi/server@1.0.0-alpha.80
  - @fluixi/vite-plugin@1.0.0-alpha.80
  - @fluixi/head@1.0.0-alpha.47

## 0.1.0-alpha.69

### Minor Changes

- 21a13fd: The package is now named `fluixi` instead of `@fluixi/core`, with the same contents and subpaths; all other `@fluixi/*` packages retain their names.
  Replace `@fluixi/core` with `fluixi` in `package.json` and all import statements, and update subpaths like `@fluixi/core/server` to `fluixi/server`.

### Patch Changes

- Updated dependencies [21a13fd]
- Updated dependencies [21a13fd]
- Updated dependencies [21a13fd]
  - fluixi@1.0.0-alpha.79
  - @fluixi/compiler@1.0.0-alpha.79
  - @fluixi/vite-plugin@1.0.0-alpha.79
  - @fluixi/dom@1.0.0-alpha.79
  - @fluixi/head@1.0.0-alpha.46
  - @fluixi/server@1.0.0-alpha.79

## 0.1.0-alpha.68

### Patch Changes

- Updated dependencies [f121072]
  - @fluixi/core@1.0.0-alpha.78
  - @fluixi/compiler@1.0.0-alpha.78
  - @fluixi/dom@1.0.0-alpha.78
  - @fluixi/head@1.0.0-alpha.45
  - @fluixi/server@1.0.0-alpha.78
  - @fluixi/vite-plugin@1.0.0-alpha.78

## 0.1.0-alpha.67

### Minor Changes

- e837607: Let an SSR app configure component resolution, and stop making people hand-write it.

  `fluixi.config.ts` had no seam for it — `createVitePlugin()` was called with no options
  — so an SSR app couldn't say where an unimported tag comes from at all. `resolve` is a
  config field now and reaches the compiler.

  The scaffolded apps carry one pattern rule covering `src/components`, so a generated
  component works as a tag with no config edit, ever:

  ```ts
  resolve: [{ match: /^([A-Z]\w+)$/, module: '/src/components/$1.tsx' }];
  ```

  `fluixi g component` prints that line when a project has no rule yet, and stays quiet
  when it does. It reads the config and never writes it: a config is arbitrary
  TypeScript, and editing it means reprinting someone's file.

### Patch Changes

- Updated dependencies [d93fdf3]
- Updated dependencies [017317d]
- Updated dependencies [daa47d7]
- Updated dependencies [56bb9b9]
- Updated dependencies [5691dc5]
  - @fluixi/compiler@1.0.0-alpha.77
  - @fluixi/dom@1.0.0-alpha.77
  - @fluixi/core@1.0.0-alpha.77
  - @fluixi/vite-plugin@1.0.0-alpha.77
  - @fluixi/server@1.0.0-alpha.77
  - @fluixi/head@1.0.0-alpha.44

## 0.1.0-alpha.66

### Patch Changes

- 8f77029: Link the SSR-rendered CSS in dev, so a page stops flashing unstyled.

  The dev server sent a fully rendered page with no stylesheets at all — the styles
  arrived with the client bundle, so every load painted unstyled first. The build had
  no such gap, which is why this only ever showed up in the environment you look at
  most.

  It now walks the SSR module graph from the server entry, collects the styles the
  render pulled in, and links them with `?direct` (dev serves a `.css` URL as a JS
  module otherwise).

- Updated dependencies [051fdeb]
- Updated dependencies [122e8f5]
- Updated dependencies [2fc0df5]
- Updated dependencies [3b7c1c7]
  - @fluixi/compiler@1.0.0-alpha.76
  - @fluixi/core@1.0.0-alpha.76
  - @fluixi/vite-plugin@1.0.0-alpha.76
  - @fluixi/dom@1.0.0-alpha.76
  - @fluixi/head@1.0.0-alpha.43
  - @fluixi/server@1.0.0-alpha.76

## 0.1.0-alpha.65

### Patch Changes

- 7547cd4: Reference a route's own chunk and stylesheet in the document that renders it.

  A lazily-imported route is its own chunk with its own CSS, and neither was mentioned
  anywhere in the shell. The browser learned they existed only once hydration ran the
  dynamic import, so the route's markup painted before its styles arrived and the chunk
  was fetched a round trip later than it could have been.

  `fluixi build` now resolves each route to the files it compiles into — that is what
  Vite's SSR manifest was being generated for, and nothing had ever read it — and writes
  a URL-pattern map to `dist/server`. The handler looks the path up and emits
  `modulepreload` and `stylesheet` links into the head; deploy adapters inline the same
  map, since a worker cannot read it. The manifest itself is no longer published: it maps
  every source path to its chunk, which is not something a CDN needs to serve.

  Every part of it is optional. An app with no file routes, a path that matches nothing,
  or a build from before this existed yields no links and an unchanged page.

  `@fluixi/core/plugins` exports `scanRoutes`, so the build resolves routes with the same
  scanner the plugin uses instead of a second copy of the conventions.

- 720c617: Serve the shell for a client route on a SPA deploy.

  An app with no server entry got the static output alone, and a cold request for a
  route it handles in the browser found no file: 404 on Vercel, where the config listed
  only the filesystem phase, and on Netlify, which serves no fallback of its own. Both
  now hand back `index.html` for an unmatched path. Cloudflare Pages already does this
  for a project with no `_worker.js`, so its adapter still writes nothing.

- Updated dependencies [087a8d3]
- Updated dependencies [7547cd4]
  - @fluixi/core@1.0.0-alpha.75
  - @fluixi/compiler@1.0.0-alpha.75
  - @fluixi/dom@1.0.0-alpha.75
  - @fluixi/head@1.0.0-alpha.42
  - @fluixi/server@1.0.0-alpha.75
  - @fluixi/vite-plugin@1.0.0-alpha.75

## 0.1.0-alpha.64

### Minor Changes

- 8838294: Adapters now decide how the server is bundled, not just how it is served.

  `dist/server` was always one self-contained file: every `@fluixi/*` package was
  copied into it. That is right for edge and serverless, where there is nothing to
  resolve against at runtime, and wasteful for a Node server, which runs from the
  app directory with the dependencies already installed next to it.

  `Adapter` gains a `bundle` mode — `'external'` on `nodeAdapter`, `'inline'` on
  `webAdapter` — and `fluixi build` follows the adapter named in
  `fluixi.config.ts`:

  ```ts
  import { defineConfig } from '@fluixi/start/config';
  import { nodeAdapter } from '@fluixi/start/adapter';

  export default defineConfig({ adapter: nodeAdapter });
  ```

  On `examples/start-app` that is `entry-server.js` at 4.6 KB instead of 76 KB — the
  app's own code and nothing else — and a build of 0.8 s instead of 1.9 s, for
  byte-identical HTML. `fluixi start` serves with the configured adapter too; one
  that returns `{ fetch }` has no process to run and now says so rather than
  exiting as if it had started.

  Nothing changes for an app that names no adapter — Vite's own heuristic still
  applies. `'external'` externalizes only the `@fluixi/*` packages the app itself
  declares as dependencies: under a strict `node_modules` layout an undeclared
  package is not resolvable from the app root, so externalizing a merely transitive
  one would emit an import Node cannot follow. Each package is listed with every
  subpath its `exports` map publishes, because Vite only honours an exact id in
  `ssr.external` — a bare package name leaves deep imports bundled, and
  `@fluixi/core` external next to `@fluixi/core/router-next` inlined is two routers
  with two sets of module state in one server. `ssrNoExternal` still wins.

  Adapters are also importable from `@fluixi/start/adapter`, so a config file can
  name one without pulling in the CLI commands.

- 08635bd: The compiler no longer runs inside babel.

  `fluixi()` and `serverFunctionsVitePlugin()` compile by rewriting the source
  directly: parse once, splice the emitted code over the spans it replaces. Nothing
  is reprinted, edits carry a source map, and types are left for esbuild to strip.
  The `native` option is gone — that is simply what the plugin does.

  Babel is kept for the case that needs it, the way Next keeps one: a
  `babel.config.js` whose other plugins have to see the output. `fluixi({ babel:
true })` selects it, and `@babel/core` and friends are optional peers, installed
  only by `@fluixi/babel-plugin-jsx`.

  What an app installs from that namespace is now `@babel/parser`, used as a
  parser. `@fluixi/vite-plugin` and `@fluixi/start` declare no babel packages at
  all, and importing `@fluixi/compiler/integrations` loads none — pinned by
  `no-babel-in-core.spec.ts`, which distinguishes a static import from the dynamic
  one behind the opt-in.

  Verified on `examples/start-app` (HTML identical to the babel build), the docs
  site (53 prerendered pages identical), the `@fluixi-ui` playground, and 681 files
  from `store-admin`, `storefront` and the component library.

- 10b4b6f: Deploy adapters for Cloudflare, Netlify and Vercel.

  An adapter can now emit the layout its platform reads, through a `build` hook that
  runs after the client build, the server build and prerendering:

  |                     | writes                                          | deploy                   |
  | ------------------- | ----------------------------------------------- | ------------------------ |
  | `cloudflareAdapter` | `dist/client/_worker.js` + `_routes.json`       | publish `dist/client`    |
  | `netlifyAdapter`    | `.netlify/functions-internal/fluixi-server.mjs` | publish `dist/client`    |
  | `vercelAdapter`     | `.vercel/output/` (Build Output API v3)         | Vercel reads it directly |

  Each serves static files first and only reaches the server on a miss — Cloudflare
  through the `ASSETS` binding, Netlify through `preferStatic`, Vercel through a
  `filesystem` route ahead of the function — so a prerendered page stays a file.

  **`createHandlerFrom` splits the handler from the filesystem.** `createProdHandler`
  reads `index.html` off disk and imports the server entry by path; a worker can do
  neither. The assembly now takes the template and the module as arguments, and each
  adapter generates an entry that imports both statically. One assembly, so an edge
  deploy cannot dispatch differently from `fluixi start`.

  **The entry is bundled as a single file.** On Cloudflare that is not a size choice:
  `_worker.js` is written into the directory you publish, so a split chunk would be a
  publicly downloadable piece of your server. Verified — the published assets are now
  identical to a plain build.

  **The CLI commands move to `@fluixi/start/commands`.** They were re-exported from the
  package root, so `import { defineMiddleware } from '@fluixi/start'` could reach the dev
  server — and an adapter, which inlines everything its entry can reach, carried vite into
  the worker bundle. `@fluixi/cli` imports them from the new subpath.

- f2cf2bb: Import the generated server-fn and API tables from real modules

  `virtual:fluixi-server-fns` and `virtual:fluixi-api` could only be typed by an ambient
  `declare module`, which `@fluixi/start` wrote into your `src/` as `fluixi-start-env.d.ts`.

  ```diff
  - import 'virtual:fluixi-server-fns';
  + import '@fluixi/start/server-fns';

  - export { isApiRequest, handleApiRequest } from 'virtual:fluixi-api';
  + export { isApiRequest, handleApiRequest } from '@fluixi/start/api-routes';
  ```

  Named `api-routes` because `@fluixi/start/api` is already the API plumbing you call
  directly. Both virtual specifiers still resolve.

  **i18n deliberately keeps its generated declaration.** `virtual:fluixi-i18n` types
  `messages` off your own JSON (`typeof import('./i18n/en.json')`) and `locales` as a literal
  tuple — that is what makes `t()` keys autocomplete, and no static package entry can express
  it. Moving it would have quietly downgraded those types to `Record<string, unknown>`.

  So `fluixi-start-env.d.ts` now contains only the i18n block, and is not written at all when
  i18n is unconfigured.

### Patch Changes

- 93421e8: Babel is no longer a dependency of `@fluixi/compiler`.

  The IR, the resolve and optimize passes, and codegen import no Babel — that has
  been true for a while, and `dist/index.mjs` proves it — but the package still
  listed five `@babel/*` packages under `dependencies`, so importing
  `@fluixi/compiler` for the component-resolver map or the IR types installed a
  whole compiler toolchain (52 MB in this workspace). `@fluixi/ts-plugin`, which
  imports `@fluixi/compiler/builtins` and nothing else, was paying that.

  `@babel/core`, `@babel/generator`, `@babel/helper-plugin-utils` and
  `@babel/preset-typescript` are now **optional peer dependencies**. The packages
  that always run a Babel compile — `@fluixi/vite-plugin`, `@fluixi/start` and
  `@fluixi/babel-plugin-jsx` — depend on them for real, so no app config changes
  and nothing new has to be installed. `@babel/types` was listed and never
  imported; it is gone.

  `no-babel-in-core.spec.ts` locks the invariant in by walking the import graph from
  each Babel-free entry point (`.` and `./builtins`), following relative imports
  transitively and catching `import 'x'`, `import … from 'x'`, `import('x')` and
  `require('x')`. A stray Babel import in the core is not a style question: for a
  consumer that never installed the optional peer, it is a module that fails to
  resolve.

- 6a41eb8: Keep prerendered pages off the Cloudflare worker.

  In advanced mode the worker sees every request that `_routes.json` does not exclude,
  so a prerendered page woke it just to hand the file back through the `ASSETS`
  binding. On a plan metered by request that spends the page-view budget on static
  files. Every prerendered path is now excluded by name, capped at Cloudflare's
  100-rule limit — past which the remainder still works, it just costs an invocation,
  and the build says so.

  `/` stays included: it is the shell an SSR miss falls back to.

- 93421e8: `@fluixi/core` no longer installs the build toolchain.

  It listed `@fluixi/compiler`, `@fluixi/vite-plugin` and
  `vite-plugin-node-polyfills` under `dependencies` while importing none of them
  from `src/` — they exist for the `@fluixi/core/plugins` subpath, which is
  build-time tooling. Declaring them as runtime dependencies of the _runtime_
  package meant every consumer of `@fluixi/core` installed Vite plugins and a Babel
  toolchain (52 MB in this workspace) to render a component. Component libraries
  built on `@fluixi/core` were passing that on to their own users.

  They are now **optional peer dependencies**: use `@fluixi/core/plugins` and you
  need them, otherwise you do not. `@fluixi/start` reaches that subpath through
  `await import('@fluixi/core/plugins')`, so it declares them itself — apps using
  the meta-framework are unaffected, and the standalone Vite templates already
  declared `@fluixi/vite-plugin` as a devDependency.

  `@fluixi/core`'s runtime closure is now `@fluixi/{dom,jsx,reactive,router,server,utils,head}`,
  none of which reach the compiler.

- 8b37811: Render `/` on Cloudflare, Netlify and Vercel instead of serving the shell.

  `dist/client/index.html` sits at the path a prerendered `/` would occupy, so each
  platform's static layer answered the home page with an empty mount element and never
  reached the app: the ASSETS binding on Pages, `preferStatic` on Netlify, the filesystem
  phase on Vercel. Every other route was already correct — nothing exists at `/about`
  unless it was prerendered. The adapters now decide who owns `/` by whether that file
  holds a rendered page, and the worker asks the ASSETS binding only about a prerendered
  path or a path with a file extension, which is the rule the Node adapter already used.

- 059b38b: Render into the shell, not into the prerendered home page.

  `dist/client/index.html` is both the SSR template and the path a prerendered `/` is
  written to, so an app that prerenders its home page rendered every SSR response into
  that page: two mount elements in one document, the home page's head on every route,
  and hydration adopting the wrong one. The build now stashes the shell as
  `dist/server/template.html` before prerendering overwrites it, and both the Node
  handler and the deploy adapters read that when it exists.

- Updated dependencies [f995106]
- Updated dependencies [93421e8]
- Updated dependencies [8da12e6]
- Updated dependencies [93421e8]
- Updated dependencies [a2cf48c]
- Updated dependencies [b747b26]
- Updated dependencies [6fba3ed]
- Updated dependencies [9817f51]
- Updated dependencies [bb5aea1]
- Updated dependencies [21df035]
- Updated dependencies [08635bd]
- Updated dependencies [f0dd4e3]
- Updated dependencies [f2d3779]
- Updated dependencies [6e586c0]
- Updated dependencies [458f2e4]
- Updated dependencies [9817f51]
- Updated dependencies [e035c4e]
- Updated dependencies [3a9607b]
- Updated dependencies [8e1e0f4]
- Updated dependencies [3903be0]
- Updated dependencies [0fdebdd]
- Updated dependencies [4022c74]
- Updated dependencies [33c3574]
  - @fluixi/compiler@1.0.0-alpha.74
  - @fluixi/vite-plugin@1.0.0-alpha.74
  - @fluixi/core@1.0.0-alpha.74
  - @fluixi/dom@1.0.0-alpha.74
  - @fluixi/server@1.0.0-alpha.74
  - @fluixi/head@1.0.0-alpha.41

## 0.1.0-alpha.63

### Patch Changes

- Updated dependencies [93e06ef]
- Updated dependencies [7e98158]
  - @fluixi/compiler@1.0.0-alpha.73
  - @fluixi/dom@1.0.0-alpha.73
  - @fluixi/core@1.0.0-alpha.73
  - @fluixi/server@1.0.0-alpha.73
  - @fluixi/head@1.0.0-alpha.40

## 0.1.0-alpha.62

### Patch Changes

- Updated dependencies [15f7c3c]
  - @fluixi/compiler@1.0.0-alpha.72
  - @fluixi/core@1.0.0-alpha.72
  - @fluixi/dom@1.0.0-alpha.72
  - @fluixi/head@1.0.0-alpha.39
  - @fluixi/server@1.0.0-alpha.72

## 0.1.0-alpha.61

### Patch Changes

- Updated dependencies [ef528ba]
- Updated dependencies [12ea3a5]
- Updated dependencies [e46e9c0]
  - @fluixi/compiler@1.0.0-alpha.71
  - @fluixi/dom@1.0.0-alpha.71
  - @fluixi/core@1.0.0-alpha.71
  - @fluixi/server@1.0.0-alpha.71
  - @fluixi/head@1.0.0-alpha.38

## 0.1.0-alpha.60

### Patch Changes

- Updated dependencies [d27056f]
- Updated dependencies [77ab4cb]
- Updated dependencies [c87db9a]
- Updated dependencies [509f3f2]
- Updated dependencies [b8ef7fc]
- Updated dependencies [4f4895a]
- Updated dependencies [569fe05]
- Updated dependencies [b820700]
- Updated dependencies [2a317dc]
- Updated dependencies [84b1821]
  - @fluixi/compiler@1.0.0-alpha.70
  - @fluixi/core@1.0.0-alpha.70
  - @fluixi/dom@1.0.0-alpha.70
  - @fluixi/server@1.0.0-alpha.70
  - @fluixi/head@1.0.0-alpha.37

## 0.1.0-alpha.59

### Patch Changes

- Updated dependencies [d7bf256]
  - @fluixi/compiler@1.0.0-alpha.69
  - @fluixi/core@1.0.0-alpha.69
  - @fluixi/dom@1.0.0-alpha.69
  - @fluixi/head@1.0.0-alpha.36
  - @fluixi/server@1.0.0-alpha.69

## 0.1.0-alpha.58

### Patch Changes

- Updated dependencies [03acf33]
- Updated dependencies [7f25a39]
  - @fluixi/dom@1.0.0-alpha.68
  - @fluixi/compiler@1.0.0-alpha.68
  - @fluixi/core@1.0.0-alpha.68
  - @fluixi/server@1.0.0-alpha.68
  - @fluixi/head@1.0.0-alpha.35

## 0.1.0-alpha.57

### Patch Changes

- Updated dependencies [09a321e]
  - @fluixi/dom@1.0.0-alpha.67
  - @fluixi/core@1.0.0-alpha.67
  - @fluixi/compiler@1.0.0-alpha.67
  - @fluixi/server@1.0.0-alpha.67
  - @fluixi/head@1.0.0-alpha.34

## 0.1.0-alpha.56

### Patch Changes

- Updated dependencies [8a53f68]
  - @fluixi/dom@1.0.0-alpha.66
  - @fluixi/core@1.0.0-alpha.66
  - @fluixi/compiler@1.0.0-alpha.66
  - @fluixi/server@1.0.0-alpha.66
  - @fluixi/head@1.0.0-alpha.33

## 0.1.0-alpha.55

### Patch Changes

- Updated dependencies [cdc5af9]
- Updated dependencies [0db63d9]
  - @fluixi/dom@1.0.0-alpha.65
  - @fluixi/compiler@1.0.0-alpha.65
  - @fluixi/core@1.0.0-alpha.65
  - @fluixi/server@1.0.0-alpha.65
  - @fluixi/head@1.0.0-alpha.32

## 0.1.0-alpha.54

### Patch Changes

- Updated dependencies [d075630]
- Updated dependencies [ed14cd1]
- Updated dependencies [fb298c7]
- Updated dependencies [13d488e]
  - @fluixi/core@1.0.0-alpha.64
  - @fluixi/compiler@1.0.0-alpha.64
  - @fluixi/dom@1.0.0-alpha.64
  - @fluixi/head@1.0.0-alpha.31
  - @fluixi/server@1.0.0-alpha.64

## 0.1.0-alpha.53

### Patch Changes

- Updated dependencies [9ac3eaa]
- Updated dependencies [310b9d1]
- Updated dependencies [96c211e]
  - @fluixi/dom@1.0.0-alpha.63
  - @fluixi/core@1.0.0-alpha.63
  - @fluixi/compiler@1.0.0-alpha.63
  - @fluixi/server@1.0.0-alpha.63
  - @fluixi/head@1.0.0-alpha.30

## 0.1.0-alpha.52

### Patch Changes

- Updated dependencies [2f99854]
  - @fluixi/dom@1.0.0-alpha.62
  - @fluixi/compiler@1.0.0-alpha.62
  - @fluixi/core@1.0.0-alpha.62
  - @fluixi/server@1.0.0-alpha.62
  - @fluixi/head@1.0.0-alpha.29

## 0.1.0-alpha.51

### Patch Changes

- Updated dependencies [ee9da1c]
  - @fluixi/dom@1.0.0-alpha.61
  - @fluixi/compiler@1.0.0-alpha.61
  - @fluixi/core@1.0.0-alpha.61
  - @fluixi/server@1.0.0-alpha.61
  - @fluixi/head@1.0.0-alpha.28

## 0.1.0-alpha.50

### Patch Changes

- @fluixi/core@1.0.0-alpha.60
- @fluixi/dom@1.0.0-alpha.60
- @fluixi/compiler@1.0.0-alpha.60
- @fluixi/head@1.0.0-alpha.27
- @fluixi/server@1.0.0-alpha.60

## 0.1.0-alpha.49

### Minor Changes

- 725322e: Add on-demand image optimization. `createImageHandler(options)` returns a
  Web `Request` → `Response` handler you mount as an API route: it resizes and
  re-encodes images (AVIF/WebP by `Accept` negotiation), with a target-width
  allow-list, remote-domain allow-listing + local path-traversal guards, immutable
  cache headers, and a small in-memory cache. The codec is pluggable — it uses
  `sharp` when installed, otherwise streams the source through unchanged, so
  `@fluixi/start` never hard-depends on a native module. `imageLoader({ path })`
  produces a matching loader for `@fluixi-ui/image`'s `loader` prop.

### Patch Changes

- @fluixi/core@1.0.0-alpha.59
- @fluixi/dom@1.0.0-alpha.59
- @fluixi/compiler@1.0.0-alpha.59
- @fluixi/head@1.0.0-alpha.26
- @fluixi/server@1.0.0-alpha.59

## 0.1.0-alpha.48

### Patch Changes

- Updated dependencies [3fd0660]
  - @fluixi/core@1.0.0-alpha.58
  - @fluixi/dom@1.0.0-alpha.58
  - @fluixi/compiler@1.0.0-alpha.58
  - @fluixi/head@1.0.0-alpha.25
  - @fluixi/server@1.0.0-alpha.58

## 0.1.0-alpha.47

### Patch Changes

- Updated dependencies [5d92daa]
  - @fluixi/core@1.0.0-alpha.57
  - @fluixi/compiler@1.0.0-alpha.57
  - @fluixi/dom@1.0.0-alpha.57
  - @fluixi/head@1.0.0-alpha.24
  - @fluixi/server@1.0.0-alpha.57

## 0.1.0-alpha.46

### Minor Changes

- d9a5cc4: Re-export `html` and `svg` from `@fluixi/start`, so a meta-framework app can author
  templates without JSX: `import { html } from '@fluixi/start'`.

### Patch Changes

- Updated dependencies [59ddb69]
- Updated dependencies [59ddb69]
- Updated dependencies [8b7f398]
- Updated dependencies [e183e9a]
- Updated dependencies [59ddb69]
- Updated dependencies [4b911bc]
- Updated dependencies [59ddb69]
- Updated dependencies [e09bc16]
  - @fluixi/core@1.0.0-alpha.56
  - @fluixi/dom@1.0.0-alpha.56
  - @fluixi/compiler@1.0.0-alpha.56
  - @fluixi/server@1.0.0-alpha.56
  - @fluixi/head@1.0.0-alpha.23

## 0.1.0-alpha.45

### Patch Changes

- daa7af2: Update READMEs for public npm: drop the GitHub Packages `.npmrc` install instructions (no auth needed on public npm) and replace the GitHub Packages registry badge with an npm version badge.
- Updated dependencies [5cfb7a6]
- Updated dependencies [daa7af2]
  - @fluixi/dom@1.0.0-alpha.55
  - @fluixi/server@1.0.0-alpha.55
  - @fluixi/compiler@1.0.0-alpha.55
  - @fluixi/core@1.0.0-alpha.55
  - @fluixi/head@0.1.0-alpha.22

## 0.1.0-alpha.44

### Patch Changes

- e005c4c: Add the `license` field (MIT) and bundle a `LICENSE` file in every package, so npm shows the license and ships it in the tarball.
- Updated dependencies [e005c4c]
  - @fluixi/compiler@1.0.0-alpha.54
  - @fluixi/core@1.0.0-alpha.54
  - @fluixi/dom@1.0.0-alpha.54
  - @fluixi/head@0.1.0-alpha.21
  - @fluixi/server@1.0.0-alpha.54

## 0.1.0-alpha.43

### Patch Changes

- Updated dependencies [370feff]
  - @fluixi/core@1.0.0-alpha.53
  - @fluixi/compiler@1.0.0-alpha.53
  - @fluixi/dom@1.0.0-alpha.53
  - @fluixi/head@0.1.0-alpha.20
  - @fluixi/server@1.0.0-alpha.53

## 0.1.0-alpha.42

### Patch Changes

- Updated dependencies [0eecc3c]
  - @fluixi/dom@1.0.0-alpha.52
  - @fluixi/compiler@1.0.0-alpha.52
  - @fluixi/core@1.0.0-alpha.52
  - @fluixi/server@1.0.0-alpha.52
  - @fluixi/head@0.1.0-alpha.19

## 0.1.0-alpha.41

### Patch Changes

- Updated dependencies [8d66341]
  - @fluixi/dom@1.0.0-alpha.51
  - @fluixi/compiler@1.0.0-alpha.51
  - @fluixi/core@1.0.0-alpha.51
  - @fluixi/server@1.0.0-alpha.51
  - @fluixi/head@0.1.0-alpha.18

## 0.1.0-alpha.40

### Patch Changes

- f93989f: Fix page content duplicated on hydration when `seo()`/`useHead()` is used in dev.

  `@fluixi/head` carries a page's SEO back from SSR as an inert `<!--fh:…-->` comment prepended to the body; the server lifts it into `<head>` and strips it via `injectAppAndHead`. The prod adapter and prerender did this, but the dev server used plain `injectApp`, leaving the marker as the mount root's first child. The hydration cursor started on that comment, never matched the app's first element, and rebuilt the whole tree next to the server DOM — a duplicated page. (Dev also emitted no head tags as a result.)

  Dev now uses `injectAppAndHead`, so the marker is lifted into `<head>`/`<html>` exactly like prod. As a safety net for streaming/custom servers, `stripHeadMarker` drops any stray leading `fh:` comment on the client before hydration.

- Updated dependencies [f93989f]
  - @fluixi/head@0.1.0-alpha.17
  - @fluixi/core@1.0.0-alpha.50
  - @fluixi/server@1.0.0-alpha.50
  - @fluixi/dom@1.0.0-alpha.50
  - @fluixi/compiler@1.0.0-alpha.50

## 0.1.0-alpha.39

### Patch Changes

- Updated dependencies [6620476]
  - @fluixi/head@0.1.0-alpha.16
  - @fluixi/core@1.0.0-alpha.49
  - @fluixi/server@1.0.0-alpha.49
  - @fluixi/dom@1.0.0-alpha.49
  - @fluixi/compiler@1.0.0-alpha.49

## 0.1.0-alpha.38

### Patch Changes

- Updated dependencies [7da8345]
  - @fluixi/dom@1.0.0-alpha.48
  - @fluixi/compiler@1.0.0-alpha.48
  - @fluixi/core@1.0.0-alpha.48
  - @fluixi/server@1.0.0-alpha.48
  - @fluixi/head@0.1.0-alpha.15

## 0.1.0-alpha.37

### Patch Changes

- Updated dependencies [3ec6f21]
  - @fluixi/compiler@1.0.0-alpha.47
  - @fluixi/core@1.0.0-alpha.47
  - @fluixi/dom@1.0.0-alpha.47
  - @fluixi/head@0.1.0-alpha.14
  - @fluixi/server@1.0.0-alpha.47

## 0.1.0-alpha.36

### Patch Changes

- Updated dependencies [8ff7815]
  - @fluixi/compiler@1.0.0-alpha.46
  - @fluixi/core@1.0.0-alpha.46
  - @fluixi/dom@1.0.0-alpha.46
  - @fluixi/head@0.1.0-alpha.13
  - @fluixi/server@1.0.0-alpha.46

## 0.1.0-alpha.35

### Patch Changes

- Updated dependencies [536a75e]
  - @fluixi/compiler@1.0.0-alpha.45
  - @fluixi/core@1.0.0-alpha.45
  - @fluixi/dom@1.0.0-alpha.45
  - @fluixi/head@0.1.0-alpha.12
  - @fluixi/server@1.0.0-alpha.45

## 0.1.0-alpha.34

### Patch Changes

- Updated dependencies [aa82713]
  - @fluixi/dom@1.0.0-alpha.44
  - @fluixi/compiler@1.0.0-alpha.44
  - @fluixi/core@1.0.0-alpha.44
  - @fluixi/server@1.0.0-alpha.44
  - @fluixi/head@0.1.0-alpha.11

## 0.1.0-alpha.33

### Patch Changes

- Updated dependencies [71d770c]
  - @fluixi/compiler@1.0.0-alpha.43
  - @fluixi/dom@1.0.0-alpha.43
  - @fluixi/core@1.0.0-alpha.43
  - @fluixi/server@1.0.0-alpha.43
  - @fluixi/head@0.1.0-alpha.10

## 0.1.0-alpha.32

### Patch Changes

- 3f0e665: Fix control flow `Show` types to support JSX.Element because before it was required to use `<Show>{()=><Component />}</Show>` the fix now directly allow `<Show><Component /></Show>`
- Updated dependencies [3f0e665]
  - @fluixi/compiler@1.0.0-alpha.42
  - @fluixi/server@1.0.0-alpha.42
  - @fluixi/core@1.0.0-alpha.42
  - @fluixi/head@0.1.0-alpha.9
  - @fluixi/dom@1.0.0-alpha.42

## 0.1.0-alpha.31

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.41
- @fluixi/core@1.0.0-alpha.41
- @fluixi/dom@1.0.0-alpha.41
- @fluixi/head@0.1.0-alpha.8
- @fluixi/server@1.0.0-alpha.41

## 0.1.0-alpha.30

### Patch Changes

- Updated dependencies [853c4bb]
  - @fluixi/dom@1.0.0-alpha.40
  - @fluixi/compiler@1.0.0-alpha.40
  - @fluixi/core@1.0.0-alpha.40
  - @fluixi/server@1.0.0-alpha.40
  - @fluixi/head@0.1.0-alpha.7

## 0.1.0-alpha.29

### Patch Changes

- Updated dependencies [0d139c4]
  - @fluixi/dom@1.0.0-alpha.39
  - @fluixi/compiler@1.0.0-alpha.39
  - @fluixi/core@1.0.0-alpha.39
  - @fluixi/server@1.0.0-alpha.39
  - @fluixi/head@0.1.0-alpha.6

## 0.1.0-alpha.28

### Patch Changes

- Updated dependencies [30e6ecc]
  - @fluixi/dom@1.0.0-alpha.38
  - @fluixi/compiler@1.0.0-alpha.38
  - @fluixi/core@1.0.0-alpha.38
  - @fluixi/server@1.0.0-alpha.38
  - @fluixi/head@0.1.0-alpha.5

## 0.1.0-alpha.27

### Patch Changes

- Updated dependencies [fd5a896]
- Updated dependencies [63976b7]
  - @fluixi/dom@1.0.0-alpha.37
  - @fluixi/core@1.0.0-alpha.37
  - @fluixi/compiler@1.0.0-alpha.37
  - @fluixi/server@1.0.0-alpha.37
  - @fluixi/head@0.1.0-alpha.4

## 0.1.0-alpha.26

### Patch Changes

- Updated dependencies [9b6215f]
  - @fluixi/dom@1.0.0-alpha.36
  - @fluixi/compiler@1.0.0-alpha.36
  - @fluixi/core@1.0.0-alpha.36
  - @fluixi/server@1.0.0-alpha.36
  - @fluixi/head@0.1.0-alpha.3

## 0.1.0-alpha.25

### Patch Changes

- bdcc4a5: Flash-free hydration for lazy file-routes — preload the route chunk before hydrating.

  A server-rendered app with code-split file-routes used to render twice on hydration: the lazy boundary rendered empty on the first pass (chunk not loaded), then re-rendered when the chunk resolved a tick later — building a fresh subtree next to the server DOM instead of adopting it. The app flashed and, with auto-hydration on, duplicated.

  Now the matched route's chunk is downloaded and awaited _before_ hydration, so each lazy route resolves synchronously on the first pass and adopts the server DOM in place.

  - `lazy()` renders synchronously once its module is resolved (no resource/Suspense/late re-render); a cold client-side navigation still suspends and shows the fallback.
  - New `preloadRoutes(routes, pathname)` (`@fluixi/core/router-next`, re-exported by `@fluixi/start/router`): matches the URL and preloads the matched route's lazy chunks.
  - `startClient` takes a `routes` option and awaits `preloadRoutes` before hydrating. Passing `routes` also enables auto-hydration of a server-rendered (non-empty) root — flash-free with no extra config. Apps without it keep the plain client-render path.

  ```ts
  // entry-client.ts
  import App, { appRoutes } from './app';
  startClient(App, { root: '#root', routes: appRoutes });
  ```

  The SSR scaffold (`create-fluixi`) wires this up and ships a small `seo()` example in the index route.

- Updated dependencies [f3122c2]
- Updated dependencies [bdcc4a5]
  - @fluixi/core@1.0.0-alpha.35
  - @fluixi/dom@1.0.0-alpha.35
  - @fluixi/compiler@1.0.0-alpha.35
  - @fluixi/head@0.1.0-alpha.2
  - @fluixi/server@1.0.0-alpha.35

## 0.1.0-alpha.24

### Minor Changes

- bec9d21: New `@fluixi/head` — built-in reactive, SSR-first SEO/document-head engine. Typed title/meta/OG/Twitter/JSON-LD/canonical/hreflang/icons/verification, last-wins dedupe with nested layout inheritance, SSR serialize + client reconcile (reuses server tags by key, no hydration mismatch, signals update the document live), JSON-LD helpers, head components, and robots.txt/sitemap.xml generators.

  Re-exported as `@fluixi/start/head` (same pattern as `@fluixi/start/router`) so apps have one import surface.

- 6f8a9d4: Wire @fluixi/head into the framework (zero-config SEO). renderRequestAsync collects seo()/useHead metadata during SSR and carries it back; @fluixi/start lifts it into <head>/<html> for SSR + prerender. startClient mounts the head registry so it hydrates (server tags reused by key) and updates live, including on route transitions (seo() auto-disposes on owner unmount). Apps just call seo({...}) — no setup.

### Patch Changes

- Updated dependencies [f0926b6]
- Updated dependencies [bec9d21]
- Updated dependencies [6f8a9d4]
- Updated dependencies [0c2ecb7]
  - @fluixi/dom@1.0.0-alpha.34
  - @fluixi/head@0.1.0-alpha.1
  - @fluixi/server@1.0.0-alpha.34
  - @fluixi/core@1.0.0-alpha.34
  - @fluixi/compiler@1.0.0-alpha.34

## 0.1.0-alpha.23

### Patch Changes

- Updated dependencies [6dfebcd]
  - @fluixi/server@1.0.0-alpha.33
  - @fluixi/core@1.0.0-alpha.33
  - @fluixi/dom@1.0.0-alpha.33
  - @fluixi/compiler@1.0.0-alpha.33

## 0.1.0-alpha.22

### Minor Changes

- d7a38ba: File-based API routes. Files under `src/api/**` (configurable via `apiDir`) export HTTP-method
  handlers — `export function GET(request, { params }) { … }` (also POST/PUT/PATCH/DELETE) — served at
  `/api/*`. The file path is the route: `api/users/[id].ts` → `/api/users/:id`, `api/files/[...path].ts`
  → catch-all, `api/index.ts` → `/api`. Handlers return a Web `Response` (or any value → JSON). Static
  routes beat dynamic beat catch-all; a wrong method is `405`, an unknown `/api/*` path is `404`. Dev
  auto-wires it; prod dispatches via the entry-server re-export
  `export { isApiRequest, handleApiRequest } from 'virtual:fluixi-api'`. New `@fluixi/start/api` entry
  exports the matcher/dispatch helpers.
- d7a38ba: HTTP interceptors — a request/response/error pipeline around `fetch` (Angular-style).
  `addInterceptor({ request, response, error })` registers cross-cutting logic: attach auth headers,
  unwrap or refresh-on-401 responses, log, or recover from network errors. Server-function RPC calls
  route through the chain automatically once any interceptor is registered, and `fetchWithInterceptors`
  is exported for your own data fetching. `addInterceptor` returns a remover; `clearInterceptors`
  resets.
- d7a38ba: Static Site Generation. Set `prerender` in `fluixi.config` and `fluixi build` renders routes to
  static HTML in `dist/client` (deploy to any static host; pages hydrate on the client). `true`
  prerenders `/` and crawls internal `<a href>` links; `{ routes, crawl }` sets explicit paths (for
  dynamic routes with no incoming link) and toggles crawling. Each page is rendered through the real
  production handler, so the static output is byte-identical to what `fluixi start` serves — assets,
  `__FX_DATA__`, hydration markers and all. Also exported `prerender()` for programmatic use.

### Patch Changes

- Updated dependencies [de45743]
  - @fluixi/server@1.0.0-alpha.32
  - @fluixi/core@1.0.0-alpha.32
  - @fluixi/dom@1.0.0-alpha.32
  - @fluixi/compiler@1.0.0-alpha.32

## 0.1.0-alpha.21

### Patch Changes

- Updated dependencies [90ae430]
  - @fluixi/dom@1.0.0-alpha.31
  - @fluixi/core@1.0.0-alpha.31
  - @fluixi/server@1.0.0-alpha.31
  - @fluixi/compiler@1.0.0-alpha.31

## 0.1.0-alpha.20

### Minor Changes

- 8cb37e5: Built-in i18n — `@fluixi/core/i18n`. Reactive, SSR-correct internationalization, no dependency.

  ```ts
  import { createI18n } from '@fluixi/core/i18n';

  const i18n = createI18n({
    locale: 'en',
    locales: ['en', 'fr'] as const,
    messages: { en, fr },
  });
  export const { t, n, d, locale, setLocale } = i18n;

  t('welcome', { name: 'Ada' }); // interpolation
  t('cart.items', { count: 3 }); // pluralization via Intl.PluralRules
  n(1234.5);
  d(new Date()); // locale-aware number/date (Intl)
  setLocale('fr'); // reactive — every t() re-evaluates
  ```

  - **SSR request-scoped locale** — per-request on the server (kept in the RequestContext, not a
    shared signal, so two concurrent requests in different languages never bleed); a reactive
    module signal on the client; the server-resolved locale is serialized into `__FX_DATA__` for
    the client to seed (no flash, no hydration mismatch).
  - **Resolves without the reactive owner-context chain** — `t()` reads the locale from the
    request context / module signal, NOT `useContext`, so it works in lazy routes, server
    functions, and loaders. (This is exactly why it sidesteps the "useLocale() undefined under SSR
    on a lazy route" failure — there's no provider owner-chain to lose.)
  - **Platform-native** — pluralization via `Intl.PluralRules`, numbers/dates via
    `Intl.NumberFormat`/`Intl.DateTimeFormat`. Nested **and** flat dotted keys, `{param}`
    interpolation, fallback-locale, and a `detectLocale(acceptLanguage, locales)` helper.

  `@fluixi/start` — **translation auto-discovery + config**. `fluixi.config`'s `i18n` option
  (default `src/i18n`, or `false` to disable, or `{ dir, defaultLocale, locales }`) makes the
  build scan `<dir>/<locale>.json` and expose them as `virtual:fluixi-i18n`
  (`{ messages, locales, defaultLocale }`) — feed it to `createI18n` in one line. The virtual
  modules' TypeScript declarations (`virtual:fluixi-i18n` AND `virtual:fluixi-server-fns`) are now
  **auto-generated** into `src/fluixi-start-env.d.ts` (like the routes plugin's `fluixi-env.d.ts`),
  so apps never hand-write a `declare module` block.

- 2822fc8: i18n auto-discovery now emits **typed** `virtual:fluixi-i18n` declarations. The generated
  `src/fluixi-start-env.d.ts` types `messages` off the actual files —
  `(typeof import('./i18n/en.json'))['default']` per locale, plus a literal `locales` tuple and
  `defaultLocale` — so translation keys flow all the way from `src/i18n/*.json` into
  `createI18n({ messages })` and `t('…')` autocompletes them. Falls back to the open
  `Record<string, unknown>` shape when no JSON files exist yet (or a configured locale has no
  file). Relies on `resolveJsonModule` (Vite's default tsconfig enables it).

### Patch Changes

- Updated dependencies [8cb37e5]
- Updated dependencies [da3aace]
  - @fluixi/core@1.0.0-alpha.30
  - @fluixi/dom@1.0.0-alpha.30
  - @fluixi/compiler@1.0.0-alpha.30
  - @fluixi/server@1.0.0-alpha.30

## 0.1.0-alpha.19

### Minor Changes

- efcf341: Dependency injection + SPA mode — `@fluixi/start` now covers the full app architecture.

  **`@fluixi/start/di` — dependency injection, Angular-style but SSR-correct + reactive.**

  ```ts
  import {
    injectionToken,
    inject,
    provide,
    provideRoot,
  } from '@fluixi/start/di';

  const Logger = injectionToken<Logger>('Logger', {
    factory: () => new ConsoleLogger(),
  });
  class UserService {
    #log = inject(Logger);
  } // function injection — no decorators
  const Users = injectionToken('Users', { factory: () => new UserService() });

  // component / route / server function:
  const users = inject(Users);
  provide([{ provide: Theme, useClass: DarkTheme }]); // owner-scoped, disposed on unmount
  provideRoot([{ provide: Db, useFactory: () => new Db() }]);
  ```

  - `useValue` / `useClass` / `useFactory` (with `deps`) / `useExisting`; tree-shakable token
    `factory` (≈ `providedIn: 'root'`); circular-dependency detection; `onDestroy()` lifecycle.
  - **The reactive owner tree IS the injector hierarchy** — `provide()` attaches a child
    injector to the component's owner; `inject()` walks it; it disposes with the component.
  - **SSR request isolation, for free** — a "root" service is a singleton on the client but a
    FRESH instance per request on the server (the root injector lives in the per-request
    context), so stateful root services never leak across concurrent SSR requests.
  - `runInInjectionContext` to resolve outside a component (e.g. inside a server function).
  - Client-safe (imports only `@fluixi/core` + `@fluixi/dom`'s pure `getRequestContext`).

  **SPA mode — one toolchain for SPA _and_ SSR apps.** `defineConfig({ ssr: false })` serves the
  static shell and lets the client render, while keeping the full @fluixi/start server: file
  routing, middleware, env loading, and `/_server` server functions. Same app code either way —
  flip the flag to choose where first paint happens. `dev`/`build`/`start` all honor it (a SPA
  without a server entry skips the server bundle; with one, server functions still work).

### Patch Changes

- @fluixi/dom@1.0.0-alpha.29
- @fluixi/core@1.0.0-alpha.29
- @fluixi/compiler@1.0.0-alpha.29
- @fluixi/server@1.0.0-alpha.29

## 0.1.0-alpha.18

### Minor Changes

- 663f0b4: Env management + server-function auto-wiring.

  **Env management** — `fluixi dev|build|start` now load `.env` files into `process.env` for
  server code (loaders, `"use server"` functions). Security model is Vite-aligned: only
  `VITE_`-prefixed vars reach the client (`import.meta.env`, inlined into the browser bundle);
  everything else is **server-only** via `process.env` and never ships to the web. Real (OS)
  env vars win, so deploys/secret managers override files. Apps stop hand-rolling dotenv
  loaders (and stop risking secret leaks). `loadServerEnv(root, mode)` exported from
  `@fluixi/start`.

  **Server-function auto-wiring** — `virtual:fluixi-server-fns` now re-exports the dispatcher
  (`isServerFnRequest` / `handleServerFn`), and `fluixi dev` routes `/_server` through it
  directly. So a `"use server"` function just works — no need to manually
  `export { isServerFnRequest, handleServerFn }` from `entry-server`. (Previously, missing that
  re-export made the RPC fall through to the SPA catch-all and return the HTML page — a silent,
  confusing failure.) Prod (`fluixi start`) still reads the dispatcher off the built
  `entry-server`; the canonical one-liner is now `export { isServerFnRequest, handleServerFn }
from 'virtual:fluixi-server-fns'` (registers the fns and exposes the dispatcher in one import).

### Patch Changes

- Updated dependencies [663f0b4]
  - @fluixi/compiler@1.0.0-alpha.28
  - @fluixi/core@1.0.0-alpha.28
  - @fluixi/server@1.0.0-alpha.28

## 0.1.0-alpha.17

### Patch Changes

- @fluixi/core@1.0.0-alpha.27
- @fluixi/compiler@1.0.0-alpha.27
- @fluixi/server@1.0.0-alpha.27

## 0.1.0-alpha.16

### Patch Changes

- @fluixi/core@1.0.0-alpha.26
- @fluixi/compiler@1.0.0-alpha.26
- @fluixi/server@1.0.0-alpha.26

## 0.1.0-alpha.15

### Minor Changes

- 042d86a: Add a typed per-request `locals` seam + the middleware→render bridge.

  `RequestEvent` now carries a `locals` bag (initialized by `createRequestContext`), with
  an augmentable `RequestLocals` interface and a `getLocals()` accessor. This is the
  framework seam middleware writes and loaders / server functions / the render read back —
  the basis for request-scoped data like the authenticated user, without prop threading.
  `getLocals()` returns a fresh empty object off-request so reads never throw.

  The bridge: middleware runs on the raw platform request, outside the render's context, so
  `getRequestLocals(request)` exposes a per-request locals bag (a `WeakMap`, request-keyed →
  concurrency-isolated, GC-friendly). Middleware writes `getRequestLocals(request).x = …`;
  `createRequestContext` adopts that same bag when the app forwards `request` on the render
  event (`renderRequestAsync(App, { url, request })`). `@fluixi/start` re-exports
  `getRequestLocals`/`getLocals` and now passes `request` to the string render path (the
  streaming path already did), so apps that forward it get request-scoped locals end-to-end.
  Re-exported from `@fluixi/server` too.

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.25
- @fluixi/core@1.0.0-alpha.25
- @fluixi/server@1.0.0-alpha.25

## 0.1.0-alpha.14

### Patch Changes

- Updated dependencies [aaad625]
  - @fluixi/core@1.0.0-alpha.24
  - @fluixi/compiler@1.0.0-alpha.24
  - @fluixi/server@1.0.0-alpha.24

## 0.1.0-alpha.13

### Patch Changes

- Updated dependencies [982f86b]
  - @fluixi/core@1.0.0-alpha.23
  - @fluixi/compiler@1.0.0-alpha.23
  - @fluixi/server@1.0.0-alpha.23

## 0.1.0-alpha.12

### Patch Changes

- Updated dependencies [91e6e33]
  - @fluixi/server@1.0.0-alpha.22
  - @fluixi/core@1.0.0-alpha.22
  - @fluixi/compiler@1.0.0-alpha.22

## 0.1.0-alpha.11

### Patch Changes

- Updated dependencies [12dd974]
  - @fluixi/core@1.0.0-alpha.21
  - @fluixi/compiler@1.0.0-alpha.21
  - @fluixi/server@1.0.0-alpha.21

## 0.1.0-alpha.10

### Patch Changes

- Updated dependencies [8640cac]
  - @fluixi/core@1.0.0-alpha.20
  - @fluixi/server@1.0.0-alpha.20
  - @fluixi/compiler@1.0.0-alpha.20

## 0.1.0-alpha.9

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.19
- @fluixi/core@1.0.0-alpha.19
- @fluixi/server@1.0.0-alpha.19

## 0.1.0-alpha.8

### Patch Changes

- Updated dependencies [8f4c8cf]
  - @fluixi/core@1.0.0-alpha.18
  - @fluixi/compiler@1.0.0-alpha.18
  - @fluixi/server@1.0.0-alpha.18

## 0.1.0-next.7

### Minor Changes

- fdfa579: Redesigned CLI experience. A gradient `fluixi` wordmark and a clean, colored layout
  across the toolchain (zero new dependencies — hand-rolled ANSI that degrades to plain
  text when not a TTY / under `NO_COLOR`):

  - **`fluixi dev`** now prints a proper "ready" panel — timing plus `Local` and `Network`
    URLs — instead of a single `localhost:PORT` line.
  - **`fluixi build`** shows a wordmark header, per-step lines, and a timed `built` summary.
  - **`fluixi --help`** / `generate` use the wordmark, colored commands, and ✓/✗ markers.
  - **`npm create @fluixi`** gets a modern interactive flow: gradient intro, gutter prompts,
    and an arrow-key App-mode selector (SSR/SPA), with a styled "Next steps" outro.
  - New `@fluixi/start/ui` export (shared color/wordmark/panel helpers) honoring
    `NO_COLOR`/`FORCE_COLOR`.

### Patch Changes

- @fluixi/compiler@1.0.0-next.17
- @fluixi/core@1.0.0-next.17
- @fluixi/server@1.0.0-next.17

## 0.1.0-next.6

### Minor Changes

- 43a36e2: `getRequestEvent()` now works inside a `"use server"` function — access the request,
  headers, and cookies:

  ```ts
  import { getRequestEvent } from '@fluixi/server';

  const whoami = async () => {
    'use server';
    const req = getRequestEvent()?.request as Request;
    return req.headers.get('user-agent');
  };
  ```

  The RPC dispatcher runs the function inside `@fluixi/server`'s request context (wired by
  a server-only `@fluixi/start/server-fn-setup` bridge that `virtual:fluixi-server-fns`
  imports, keeping the `@fluixi/start/server-fn` runtime client-safe). Response headers set
  on the event (e.g. `Set-Cookie`) are returned with the RPC response.

### Patch Changes

- eb95b6c: Docs: rewrite the package READMEs in the canonical format (logo, badges, overview,
  install, usage, license) and bring them up to date — streaming SSR, middleware, server
  functions, `fluixi generate`, and the SSR/SPA scaffold. Adds the missing `@fluixi/create`
  README. (The root README's package list + architecture were also corrected.)
- f30d5e9: Server functions in lazy routes now register reliably. `serverFunctionsVitePlugin`
  provides `virtual:fluixi-server-fns` — side-effect imports of every module containing a
  `"use server"` directive (found by scanning `src/`). The server entry imports it, so all
  server functions register at startup, including those in lazy-loaded routes that would
  otherwise register only when their chunk loads (causing an RPC registry miss → 404). The
  client never imports the virtual module.
- 3932e9d: SSR fixes:

  - **`<Form>` and `<Link>` render real elements on the server.** Both returned an HTML
    _string_ on the server, which the serializer escaped as text (`&lt;form&gt;…`) — breaking
    the element and the hydration cursor. They now build a real element via the runtime
    (server `ServerNode` / client DOM).
  - **`@fluixi/start`**: `/* @vite-ignore */` on the runtime dynamic imports
    (config/entry-server/middleware) to silence Vite's import-analysis warnings in `dev`.

- Updated dependencies [42730d1]
- Updated dependencies [ef9231f]
- Updated dependencies [ea5c098]
- Updated dependencies [eb95b6c]
- Updated dependencies [43a36e2]
- Updated dependencies [f30d5e9]
- Updated dependencies [3932e9d]
  - @fluixi/core@1.0.0-next.16
  - @fluixi/server@1.0.0-next.16
  - @fluixi/compiler@1.0.0-next.16

## 0.1.0-next.5

### Minor Changes

- 53ba1b0: Server functions — `"use server"`. A function carrying the directive runs only on the
  server and is callable from the client over RPC:

  ```ts
  const getUser = async (id) => {
    'use server';
    return db.users.find(id);
  };
  ```

  - `@fluixi/compiler`: `serverFunctionsVitePlugin` + `transformServerFunctions` apply the
    directive transform per build — the **client** gets an RPC stub (`$$createServerReference`),
    the **server** keeps the body and registers it (`$$registerServerFn`) under a stable id
    shared by both builds. Server-only code never ships to the client.
  - `@fluixi/start`: `@fluixi/start/server-fn` runtime (registry + stub + dispatcher) and a
    `/_server` RPC endpoint wired into `dev` and `start` (with same-origin CSRF protection).
    The dispatcher rides on the entry-server module's exports so it shares the app's
    registry. The plugin is enabled by default in start apps.

  Note: a server function must live in a module reachable from the server entry's eager
  graph to be registered (lazy-route registration via a manifest is a follow-up).

### Patch Changes

- Updated dependencies [53ba1b0]
  - @fluixi/compiler@1.0.0-next.15
  - @fluixi/core@1.0.0-next.15
  - @fluixi/server@1.0.0-next.15

## 0.1.0-next.4

### Patch Changes

- Updated dependencies [bbf21b9]
- Updated dependencies [bbf21b9]
  - @fluixi/server@1.0.0-next.14
  - @fluixi/core@1.0.0-next.14

## 0.1.0-next.3

### Minor Changes

- ccf61af: Add the `@fluixi/start/router` subpath, re-exporting `@fluixi/kettlejs/router-next`
  (Router, Outlet, Link, the hooks, `createMemoryHistory`/`createBrowserHistory`, the
  data layer, types). Apps get routing from the meta-framework's own surface — a single,
  stable dependency — instead of reaching into kettlejs internals:

  ```ts
  import { Router, Outlet, createMemoryHistory } from '@fluixi/start/router';
  ```

  Framework primitives (Suspense, lazy, signals, components) still come from
  `@fluixi/kettlejs`; only routing lives here.

## 0.1.0-next.2

### Minor Changes

- 7d38a50: Add request middleware / guards. A `src/middleware.ts` that default-exports
  `defineMiddleware([...])` runs a `(request, next) => Response` chain before SSR, in
  both `fluixi dev` and `fluixi start`. A middleware can short-circuit (return a
  Response without calling `next` — auth redirects, 401s, rewrites) or call `next()`
  and adjust the downstream response (headers, etc.). Runtime-neutral (Web `Request`/
  `Response`).

  - New `defineMiddleware` / `composeMiddleware` / `normalizeMiddleware` + `Middleware`
    / `MiddlewareNext` types, exported from `@fluixi/start`.
  - `fluixi build` emits `dist/server/middleware.js` when `src/middleware.ts` exists;
    `createProdHandler` composes it around the renderer. Dev loads it per request via
    `ssrLoadModule` so edits hot-reload. Middleware errors become a 500 (guarded).
  - New `middleware` config option (default `src/middleware.ts`).

- eb302cb: Streaming SSR. If `src/entry-server.ts` exports `renderStream(url, request)` (a web
  `ReadableStream<Uint8Array>` of the app body — e.g. via `@fluixi/server`'s
  `renderToBodyStream`), `fluixi dev` and `fluixi start` stream the response: the
  `index.html` head is flushed immediately (the browser starts fetching assets while the
  server awaits data loaders), then the app body is piped into the mount point, then the
  tail. Falls back to the string `render` export when `renderStream` isn't present, and
  composes with middleware. Adds `splitTemplate` / `streamDocument` / `StreamRenderFn`.
- 992c196: Support `fluixi.config.ts` (TypeScript config). `loadConfig` now probes
  `fluixi.config.{ts,mts,mjs,js}` and bundles a TypeScript config on the fly with
  esbuild (bare imports kept external so `import { defineConfig } from '@fluixi/start'`
  and node builtins resolve from the app; relative imports are bundled in), then
  imports it and cleans up the temp file. Plain ESM configs still import directly, and
  no config at all still works (every field has a default).

### Patch Changes

- Updated dependencies [2b6fcd3]
- Updated dependencies [2b6fcd3]
- Updated dependencies [eb302cb]
  - @fluixi/kettlejs@0.4.0-next.13
  - @fluixi/server@0.3.0-next.13

## 0.1.0-next.1

### Minor Changes

- 13d41ee: Deploy adapters (M1-rest). Adds the runtime-neutral production path on top of the fetch handler:

  - `createProdHandler(config)` — builds the SSR `FetchHandler` from a `fluixi build` output (dist/server + dist/client). The same handler runs on Node, Bun, Deno, and edge/worker runtimes.
  - `serveNode(handler, opts)` + `withStaticFiles(handler, dir)` — the Node reference adapter (http + static files from disk).
  - An `Adapter` interface with two reference implementations: `nodeAdapter` (listen + static) and `webAdapter` (`{ fetch }` export for edge/Bun/Deno/Cloudflare; assets served by the platform).

  `fluixi start` is now just `serveNode(withStaticFiles(createProdHandler(), dist/client))`. `dev` and `build` are validated end-to-end; the production `start` path is blocked on a separate SSR/web-components issue (`router-next` pulls `@fluixi/lit`, which references `HTMLElement` at module init in the bundled server build — needs the lit SSR DOM shim).

### Patch Changes

- Updated dependencies [13d41ee]
  - @fluixi/kettlejs@0.4.0-next.12
  - @fluixi/server@0.3.0-next.12

## 0.1.0-next.0

### Minor Changes

- 1a15bce: Add the Fluixi meta-framework (walking skeleton). `@fluixi/start` is the runtime that sits on top of `@fluixi/kettlejs`: `dev` (Vite-middleware SSR dev server with shared-HMR + crash guards), `build` (client + server bundles), and `start` (production SSR server). All rendering flows through a runtime-neutral Web `Request → Response` handler (`createRequestHandler`), with Node as a thin bridge (`toNodeHandler`/`nodeToRequest`/`sendResponse`) — the seam future edge/worker/Bun/Deno adapters plug into. It injects the kettlejs build plugins (file routing + JSX/SSR transform) for zero-config setup, and exposes `defineConfig`/`loadConfig` + conventions (src/entry-server.ts, index.html with `<div id="root">`). `@fluixi/cli` is the `fluixi` command-line tool (`fluixi dev|build|start`) that delegates to it.

### Patch Changes

- Updated dependencies [1a15bce]
  - @fluixi/kettlejs@0.4.0-next.11
  - @fluixi/server@0.3.0-next.11
