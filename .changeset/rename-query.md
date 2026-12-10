---
"@fluixi/reactive": patch
"@fluixi/core": patch
"@fluixi/compiler": patch
---

`cachedResource` is now `query` (available as `$query` in apps) and `clearCachedResources` is now `clearQueries` under the `@fluixi/reactive/query` subpath. Update imports and calls to use `query` and `clearQueries` from `@fluixi/reactive/query` instead of the removed names.
