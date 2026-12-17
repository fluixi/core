---
"@fluixi/reactive": patch
"@fluixi/dom": patch
"@fluixi/core": patch
---

The streamed boundary now leaves failed data to the browser's error boundary, logs the error on the server, and completes the response without causing unhandled rejections.
