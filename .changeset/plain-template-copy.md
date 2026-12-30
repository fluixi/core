---
"@fluixi/dom": patch
"@fluixi/compiler": patch
"@fluixi/core": patch
---

Row creation in browser-only builds now takes about 7 to 9% less script time. Elements without a ref no longer have the page's document as their `ownerDocument` until insertion.
