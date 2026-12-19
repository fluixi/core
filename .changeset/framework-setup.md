---
"@fluixi/react": minor
"@fluixi/vue": minor
"@fluixi/start": minor
---

`setupReactRoots(Component)` now places the app's providers around every React root, `setupVueApps(fn)` now runs on every Vue app for `app.use(vuetify)`, start now registers `src/react.setup.tsx` and `src/vue.setup.ts` when present (or `frameworks.<name>.setup`, and `setup: false` turns that off), and `frameworks: { react: true }` now takes React's files from `src/react/`.
