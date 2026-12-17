---
"@fluixi/reactive": patch
"@fluixi/dom": patch
"@fluixi/core": patch
---

`createMemo` now emits a development warning once per memo when it re-runs while components, effects or cleanups from its previous run are still alive, and a new `ownsBranches` option marks a memo that disposes what it renders itself, as control flow does.
