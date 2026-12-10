---
"@fluixi/reactive": patch
---

`query` now retries a failed fetch with a retry option (default 2 in a browser, 0 on the server, and no retry for 4xx statuses), and the fetcher receives `{ signal }` that aborts when the entry is dropped or no longer read.
