# @fluixi/jobs

## 1.0.0-alpha.123

### Patch Changes

- Updated dependencies [727599d]
- Updated dependencies [680cb8f]
- Updated dependencies [2030cf6]
- Updated dependencies [74918fb]
- Updated dependencies [f7c07b1]
  - @fluixi/dom@1.0.0-alpha.123

## 1.0.0-alpha.122

### Patch Changes

- Updated dependencies [3ca3f39]
- Updated dependencies [227ba49]
- Updated dependencies [d9987dc]
- Updated dependencies [ddfd311]
- Updated dependencies [be9d068]
- Updated dependencies [09443e7]
- Updated dependencies [75dc1d8]
- Updated dependencies [94ef47f]
- Updated dependencies [2f590cd]
- Updated dependencies [daa1a74]
- Updated dependencies [489b74c]
- Updated dependencies [8ec68b5]
- Updated dependencies [9a3e572]
- Updated dependencies [eccedee]
- Updated dependencies [cdf5a51]
- Updated dependencies [2fed805]
  - @fluixi/dom@1.0.0-alpha.122

## 1.0.0-alpha.121

### Patch Changes

- Updated dependencies [3c63e33]
- Updated dependencies [003ed3c]
- Updated dependencies [2098201]
- Updated dependencies [9275946]
- Updated dependencies [991d79c]
- Updated dependencies [c8e4b50]
- Updated dependencies [29f76fa]
- Updated dependencies [685a248]
- Updated dependencies [6d5f7cd]
- Updated dependencies [d3ad35a]
- Updated dependencies [dec32e4]
- Updated dependencies [c4a6cb5]
  - @fluixi/dom@1.0.0-alpha.121

## 1.0.0-alpha.120

### Patch Changes

- Updated dependencies [647b9d9]
- Updated dependencies [647b9d9]
- Updated dependencies [647b9d9]
- Updated dependencies [8b408e2]
- Updated dependencies [72eff2e]
- Updated dependencies [033af16]
- Updated dependencies [25eef94]
- Updated dependencies [fa7bd6b]
- Updated dependencies [053fffa]
  - @fluixi/dom@1.0.0-alpha.120

## 1.0.0-alpha.119

### Patch Changes

- Updated dependencies [8a5f6f3]
- Updated dependencies [291aa48]
- Updated dependencies [43adb53]
  - @fluixi/dom@1.0.0-alpha.119

## 1.0.0-alpha.118

### Patch Changes

- Updated dependencies [89c1c47]
  - @fluixi/dom@1.0.0-alpha.118

## 1.0.0-alpha.117

### Patch Changes

- Updated dependencies [c062fdd]
- Updated dependencies [84a8412]
- Updated dependencies [d38862a]
- Updated dependencies [d38862a]
  - @fluixi/dom@1.0.0-alpha.117

## 1.0.0-alpha.116

### Patch Changes

- Updated dependencies [b254348]
  - @fluixi/dom@1.0.0-alpha.116

## 1.0.0-alpha.115

### Patch Changes

- Updated dependencies [3baaefe]
  - @fluixi/dom@1.0.0-alpha.115

## 1.0.0-alpha.114

### Patch Changes

- Updated dependencies [e7cec8d]
  - @fluixi/dom@1.0.0-alpha.114

## 1.0.0-alpha.113

### Patch Changes

- Updated dependencies [cc64846]
- Updated dependencies [8079702]
- Updated dependencies [57138ea]
- Updated dependencies [5777fdf]
- Updated dependencies [33fd1bc]
- Updated dependencies [7e4f13e]
- Updated dependencies [62066aa]
- Updated dependencies [3871f65]
- Updated dependencies [bcb5dc3]
- Updated dependencies [03410e3]
- Updated dependencies [cde5492]
- Updated dependencies [cda67d0]
- Updated dependencies [7ddf98a]
- Updated dependencies [f0bdef1]
- Updated dependencies [ebbbd07]
- Updated dependencies [3d27673]
  - @fluixi/dom@1.0.0-alpha.113

## 1.0.0-alpha.112

### Patch Changes

- @fluixi/dom@1.0.0-alpha.112

## 1.0.0-alpha.111

### Patch Changes

- @fluixi/dom@1.0.0-alpha.111

## 1.0.0-alpha.110

### Patch Changes

- Updated dependencies [8de4b88]
- Updated dependencies [2bbf785]
- Updated dependencies [6872737]
- Updated dependencies [fd9c22e]
- Updated dependencies [f1a6609]
- Updated dependencies [5efb203]
- Updated dependencies [b6db4f8]
- Updated dependencies [b2a1a0b]
- Updated dependencies [4795b32]
- Updated dependencies [8fd12ef]
- Updated dependencies [5b42f0b]
  - @fluixi/dom@1.0.0-alpha.110

## 1.0.0-alpha.109

### Patch Changes

- c530572: The library now builds with mix-builder 0.4.3, sharing chunks across ES module entries so each module and its state appears only once and the published ES module files are 50-80 % smaller, with CDN globals using a single copy of the signal graph.
- Updated dependencies [65e3cfe]
- Updated dependencies [51809e7]
- Updated dependencies [3bf7cb2]
- Updated dependencies [53d85d6]
- Updated dependencies [97d105d]
- Updated dependencies [c530572]
- Updated dependencies [862ef6c]
- Updated dependencies [1c9e2d6]
- Updated dependencies [6da921b]
- Updated dependencies [0a275da]
- Updated dependencies [22875b1]
- Updated dependencies [2e6b254]
- Updated dependencies [66fa4cf]
- Updated dependencies [7ac76c1]
  - @fluixi/dom@1.0.0-alpha.109

## 1.0.0-alpha.108

### Minor Changes

- da0c2fd: New package. `defineJob` declares a job with its schema, retries and timeout; `createJobs` runs jobs on an engine: `send` checks the data, a `key` makes a send idempotent, and the sending request's context reaches the handler. Engines: `@fluixi/jobs/pg-boss` (Postgres or embedded PGlite) and `@fluixi/jobs/memory`.
- 50576d0: `createJobs` takes schedules from `defineSchedule`, and `jobs.work()` puts them in place first, removing stored ones no longer declared, while duplicate schedule names or a schedule for a job not given cause an error at `createJobs`.
- 622d590: `send()` starts the engine as a sender without any polling, `work()` starts it as a worker upgrading a sender in the same process, and `JobEngine.start` accepts a `{ worker }` option.

### Patch Changes

- Updated dependencies [24708f1]
- Updated dependencies [84191aa]
  - @fluixi/dom@1.0.0-alpha.108
