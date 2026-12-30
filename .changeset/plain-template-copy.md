---
"@fluixi/dom": patch
"@fluixi/compiler": patch
"@fluixi/core": patch
---

Rows created in the browser now take about 10% less script time. Elements without a ref no longer have the page's document as their `ownerDocument` until insertion.
