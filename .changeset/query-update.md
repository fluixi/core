---
"@fluixi/reactive": patch
---

`query` handles gain `update(fn)`, and `updateQueries(name, fn)` updates all entries for a given name, so every query reading them shows the new value immediately and `undo()` restores the previous state unless a fetch has occurred since.
