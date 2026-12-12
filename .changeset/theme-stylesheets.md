---
"@fluixi/core": minor
---

createTheme now keeps the page on the theme shown until a load promise settles, then applies the attribute and fires onChange while value() updates immediately, the head attribute follows the shown theme, you can provide a stylesheet(theme) option to link the theme's stylesheet before paint, written while the page parses so every browser waits for it, unless it's already linked, and setStylesheetUrls registers server-provided stylesheet URLs.
