---
"@fluixi/compiler": minor
"@fluixi/start": minor
---

Whether an import is a React or Vue guest is now decided on the file Vite resolves it to, so aliases like `@/components` and packages with only import exports are wrapped, and `~/` resolves to `src/` in every start app; a `~/*` entry in tsconfig paths replaces it.
