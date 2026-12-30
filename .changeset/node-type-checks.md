---
"@fluixi/dom": patch
"@fluixi/core": patch
---

Nodes are now recognised by `nodeType`, so rendering works with a DOM that defines no global `Node`, `Element`, or `Text` and with nodes from an iframe.
