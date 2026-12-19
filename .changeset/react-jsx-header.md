---
"@fluixi/start": minor
---

The dev server now automatically inserts `/** @jsxImportSource react */` into React `.tsx` and `.jsx` files that do not set their JSX source, when it starts and as files are added or changed (never at build), and you can disable this by setting `frameworks.react.jsxHeader` to `false`.
