---
"@fluixi/dom": minor
"@fluixi/template-parser": minor
"@fluixi/compiler": minor
---

The public exports `escapeHTML`, `escapeFxJson`, `VOID_ELEMENTS`, `takesBooleanText`, `isFunction`, and `isPromise` have been removed; the unused exports `getStableElementId`, `generateID`, and `SVG_ELEMENTS` are also gone. Use `escapeHtml` from `@utilsbi/text`, `VOID_ELEMENTS`, `escapeScriptJson` and `isTrueFalseAttribute` from `@utilsbi/html`, and `isFunction` and `isPromise` from `@utilsbi/is` instead. Void elements, escaping and true/false attributes now come from `@utilsbi/html`, with unchanged output.
