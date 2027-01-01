# @fluixi/storage

## 1.0.0-alpha.123

## 1.0.0-alpha.122

## 1.0.0-alpha.121

## 1.0.0-alpha.120

## 1.0.0-alpha.119

## 1.0.0-alpha.118

## 1.0.0-alpha.117

### Minor Changes

- 3f63c6d: Helpers now come from `@utilsbi/object`, `@utilsbi/equal` and `@utilsbi/cookie` instead of `@fluixi/utils`. The `@fluixi/core/utils` entry is removed. In `@fluixi/auth`, `isValidCookieName` is renamed to `isCookieName` while `serializeCookie` and `deleteCookie` continue to add the server defaults.

## 1.0.0-alpha.116

### Patch Changes

- @fluixi/utils@1.0.0-alpha.116

## 1.0.0-alpha.115

### Patch Changes

- @fluixi/utils@1.0.0-alpha.115

## 1.0.0-alpha.114

### Patch Changes

- @fluixi/utils@1.0.0-alpha.114

## 1.0.0-alpha.113

### Patch Changes

- Updated dependencies [cc02104]
  - @fluixi/utils@1.0.0-alpha.113

## 1.0.0-alpha.112

### Patch Changes

- @fluixi/utils@1.0.0-alpha.112

## 1.0.0-alpha.111

### Patch Changes

- @fluixi/utils@1.0.0-alpha.111

## 1.0.0-alpha.110

### Patch Changes

- @fluixi/utils@1.0.0-alpha.110

## 1.0.0-alpha.109

### Patch Changes

- c530572: The library now builds with mix-builder 0.4.3, sharing chunks across ES module entries so each module and its state appears only once and the published ES module files are 50-80 % smaller, with CDN globals using a single copy of the signal graph.
- Updated dependencies [c530572]
  - @fluixi/utils@1.0.0-alpha.109

## 1.0.0-alpha.108

### Patch Changes

- @fluixi/utils@1.0.0-alpha.108

## 1.0.0-alpha.107

### Patch Changes

- @fluixi/utils@1.0.0-alpha.107

## 1.0.0-alpha.106

### Patch Changes

- @fluixi/utils@1.0.0-alpha.106

## 1.0.0-alpha.105

### Patch Changes

- @fluixi/utils@1.0.0-alpha.105

## 1.0.0-alpha.104

### Patch Changes

- @fluixi/utils@1.0.0-alpha.104

## 1.0.0-alpha.103

### Patch Changes

- @fluixi/utils@1.0.0-alpha.103

## 1.0.0-alpha.102

### Patch Changes

- @fluixi/utils@1.0.0-alpha.102

## 1.0.0-alpha.101

### Patch Changes

- @fluixi/utils@1.0.0-alpha.101

## 1.0.0-alpha.100

### Patch Changes

- 94153dc: `@fluixi/oauth2` installs `@fluixi/auth` and `@fluixi/session` directly, so applications using `@fluixi/oauth2` may remove `@fluixi/auth` from their dependencies if it's only used for OAuth2. Its peers include `@fluixi/dom` and `@fluixi/storage`, and Fluixi packages depend on each other through `^` ranges.
  - @fluixi/utils@1.0.0-alpha.100

## 1.0.0-alpha.99

### Patch Changes

- @fluixi/utils@1.0.0-alpha.99

## 0.1.0-alpha.5

### Patch Changes

- @fluixi/utils@1.0.0-alpha.98

## 0.1.0-alpha.4

### Patch Changes

- @fluixi/utils@1.0.0-alpha.97

## 0.1.0-alpha.3

### Patch Changes

- @fluixi/utils@1.0.0-alpha.96

## 0.1.0-alpha.2

### Patch Changes

- @fluixi/utils@1.0.0-alpha.95

## 0.1.0-alpha.1

### Patch Changes

- @fluixi/utils@1.0.0-alpha.94

## 0.1.0-alpha.0

### Minor Changes

- d3701e1: The new `documentCookieAdapter` from `@fluixi/storage/browser` uses the same encoding as `cookieStorage`, so server and browser read one value, and `storage.keyPrefix` now exposes the namespace prefix.
- bfa68aa: `localStorageAdapter` and `sessionStorageAdapter` now provide a unified browser storage API that is safe to import on the server and includes detailed quota and security error messages and cross-tab change notifications via subscribe.
- 420dd32: The library now provides a new `createStorage` API, typed by a schema and supporting pluggable adapters, namespaces, expiry, versioned entries, migrations, prefix/glob/predicate search, management helpers (prune, usage, update, getOrSet, touch, snapshot, restore, copyStorage), a strict JSON serializer, and a memory adapter for safe imports in both browser and server environments.
- 1d16e9b: `createStorage({ encryption: { keyProvider } })` now returns an async storage where `set(key, value, { encrypt: true })` stores the item encrypted with AES-256-GCM and `get` automatically decrypts it, while unencrypted items remain unchanged.
- b399027: A ttl set through the storage now also sets the cookie's Expires on `cookieStorage` and `documentCookieAdapter`; `copyStorage` now accepts async and encrypted storages and returns a promise for them.
- 4778ba4: `cookieStorage` and `requestStorage` from `@fluixi/storage/server` now provide typed storage backed by request cookies, sending writes as `Set-Cookie` with secure defaults, enforcing a size limit, and isolating values per request.

### Patch Changes

- ecde4a3: Subscribers now hear writes made through any storage over the same adapter, with the cross-tab listener added once per adapter while something listens and removed after.
- f70df46: createSyncStorage is now exported as the synchronous storage by name, with JSDoc examples for the createStorage overloads, createSyncStorage, and createAsyncStorage.
- Updated dependencies [5dcdf9f]
  - @fluixi/utils@1.0.0-alpha.93
