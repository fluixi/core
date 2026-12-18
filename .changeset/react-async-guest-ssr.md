---
"@fluixi/react": minor
"@fluixi/core": minor
"@fluixi/dom": minor
---

`toReact` now waits during a streamed React render for server-side asynchronous guest frameworks so their markup is included in the server HTML. Adds `renderForHostAsync` to `@fluixi/core/interop` and `getServerRenderForHost` to `@fluixi/dom`; a synchronous `renderToString` still renders such components on the client.
