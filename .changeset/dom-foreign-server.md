---
"@fluixi/dom": minor
---

`waitForServer(promise)` now holds a server render until the promise settles, `installServerRenderer()` lets a React or Vue server entry render Fluixi components, `hydrate(code, el, { scope: true })` now delegates events on `el`, and hydration now skips elements marked `data-fx-foreign`.
