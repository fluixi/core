---
"@fluixi/core": minor
"@fluixi/react": minor
"@fluixi/vue": minor
---

Each top-level root now receives a unique prefix for `useId` ids, ensuring that two React or Vue guests on one page generate distinct ids on the server and during hydration, and the renderer receives this id in mount options and as the fourth argument of `renderToString`.
