---
"@fluixi/compiler": patch
---

Number and boolean literals on a custom element are now set as properties instead of attributes, so `<my-box padding={24} />` receives the numeric value 24.
