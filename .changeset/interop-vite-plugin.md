---
"@fluixi/vite-plugin": minor
---

The plugin now supports `include` and `exclude` options to share a project with React's compiler, keeping the JSX import source and adding the `@fluixi/jsx` pragma to Fluixi files, and in dev the runtime the compiled output imports is prebundled at start, so the first page load no longer reloads.
