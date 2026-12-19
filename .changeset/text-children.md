---
"@fluixi/dom": minor
"@fluixi/compiler": minor
"@fluixi/core": minor
"@fluixi/react": minor
"@fluixi/vue": minor
---

A React or Vue component whose children are only text now renders on the server and receives that text as its children (React) or default slot (Vue), with the compiler marking those children using the new `TEXT_CHILDREN` symbol from `@fluixi/dom`. Children with markup still render in the browser only.
