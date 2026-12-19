---
"@fluixi/core": minor
"@fluixi/start": minor
---

ActionForm and `@fluixi-ui/form` now post to the current page using a `?_action=<name>` query (with `_args` for `with`). When JavaScript has not loaded, the server runs the action and renders the page with the submission result or error that `useSubmission` can read. Only same-site posts are allowed (other posts receive a 403), and `redirect()` in the action navigates the browser to a site-internal path. `action.url` now reflects the page address instead of the action name.
