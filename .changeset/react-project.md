---
"@fluixi/start": minor
---

React's files no longer require `/** @jsxImportSource react */` when `tsconfig.json` references `tsconfig.react.json`: start writes that project from `frameworks.react` and the app type-checks with `tsc -b`. Start now warns if `tsconfig.json` does not exclude React's files.
