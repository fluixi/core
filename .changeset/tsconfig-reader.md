---
"@fluixi/start": patch
---

tsconfig paths now resolve correctly when a string holds `/*`, as `@/*` in paths and `src/**/*.ts` in include do; such a tsconfig no longer loses its aliases.
