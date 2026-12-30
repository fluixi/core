---
"@fluixi/reactive": patch
"@fluixi/dom": patch
"@fluixi/core": patch
---

For, keyed `For` and `Index` lists now release the scopes of removed rows, fixing a memory leak in long-lived lists.
