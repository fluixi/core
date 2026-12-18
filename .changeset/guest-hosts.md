---
"@fluixi/react": minor
"@fluixi/vue": minor
"@fluixi/core": minor
---

A React or Vue component placed inside the Fluixi children of another component of its framework now renders into that outer tree as a portal/teleport, allowing React context and Vue provide/inject to reach it, and `toReact` and `toVue` pass the host app's context down.
