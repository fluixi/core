---
"@fluixi/compiler": patch
---

Dev hot reload no longer treats a capitalized function that returns an object literal as a component, so spreading its export as props yields the object itself.
