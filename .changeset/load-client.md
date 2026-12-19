---
"@fluixi/compiler": minor
"@fluixi/core": minor
"@fluixi/jsx": minor
---

New `load:client` strategy: it loads the component only in the browser after hydration, preventing server-side rendering or import and reporting a use of the same module without `load:` in the same file.
