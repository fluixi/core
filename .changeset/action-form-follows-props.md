---
"@fluixi/core": patch
---

ActionForm now updates its attributes from their values and executes onInput, onSubmit and other event handlers, with an onSubmit that calls `preventDefault` cancelling the action.
