---
"@fluixi/vite-plugin": minor
---

The browser build now lists each stylesheet loaded with `import()` by its import name and the URLs of the built files in a `stylesheets.json` file next to the assets, while statically imported stylesheets are omitted, aliased imports appear under the resolved alias, server builds write nothing, and disabling `cssCodeSplit` triggers a warning and lists none.
