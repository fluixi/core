---
"@fluixi/dom": patch
---

mount() now builds its tree with hydration off, so a tree mounted while a hydration runs no longer claims the parent's server nodes, warns of a mismatch and rebuilds them.
