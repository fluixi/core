---
"@fluixi/dom": minor
"@fluixi/core": minor
---

`query`, `queryAll`, `closest`, `addClass`, `removeClass`, `toggleClass`, `hasClass`, `getAttribute`, `removeAttribute`, `setStyles`, `getStyle`, `removeChildren`, `appendChildren`, `scrollIntoView`, `toAttributeName`, `isEventHandler`, `shouldSetAsProperty`, `isReactElement`, `isJSXTemplate`, `registerGlobal`, and `getGlobal` are no longer exported from `@fluixi/dom` or re-exported by `@fluixi/core`. Import `delegate`, `waitForElement`, `observeIntersection`, `observeResize`, `getOffset` (as `pageOffset`) and `isVisible` (as `isInViewport`, since it tested the viewport) from `@utilsbi/dom` instead.
