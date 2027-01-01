---
"@fluixi/compiler": patch
"@fluixi/dom": patch
"@fluixi/react": patch
---

A component now gets `class` or `className` under the name written, in JSX and HTML templates. Spread props treat `class` and `className` as one prop, and React components still get `className`. If your component reads only `props.className`, it no longer gets a class written as `class`.
