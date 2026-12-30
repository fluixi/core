---
"@fluixi/reactive": patch
---

Content in `Show`, `Switch` and removed `For` rows no longer runs once more on the closing value, preventing "Cannot read properties of null" errors. After a loop of effects is stopped with an error, subsequent writes function correctly again. Memos that read each other now throw "Signal.Computed cannot read itself" instead of causing a stack overflow.
