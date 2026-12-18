---
"@fluixi/compiler": minor
---

`use server` at the top of a file now marks all exported functions as server-only, providing only stubs in the browser while keeping imports and helpers on the server, and a commented `use server` is ignored.
