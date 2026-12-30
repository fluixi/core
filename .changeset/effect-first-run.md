---
"@fluixi/reactive": patch
"@fluixi/dom": patch
---

The first run of an effect now takes fewer steps, and an effect or memo keeps its links to signals it reads again, reducing script time on the first render of a long list by about 9%.
