---
"@fluixi/dom": patch
---

Fluixi handlers now run before ancestor listeners in a tree mounted inside another framework's DOM, allowing `stopPropagation` to prevent them.
