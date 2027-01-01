# @fluixi/template-runtime

## 1.0.0-alpha.123

### Patch Changes

- Updated dependencies [727599d]
- Updated dependencies [0fd1797]
  - @fluixi/compiler@1.0.0-alpha.123
  - @fluixi/template-parser@1.0.0-alpha.123

## 1.0.0-alpha.122

### Patch Changes

- Updated dependencies [8ec68b5]
- Updated dependencies [2c0ac74]
- Updated dependencies [327723f]
  - @fluixi/compiler@1.0.0-alpha.122
  - @fluixi/template-parser@1.0.0-alpha.122

## 1.0.0-alpha.121

### Patch Changes

- Updated dependencies [30b1139]
- Updated dependencies [b4d2be8]
- Updated dependencies [29f76fa]
- Updated dependencies [ff98a1a]
- Updated dependencies [ba84c18]
- Updated dependencies [dec32e4]
- Updated dependencies [ffa1a5e]
- Updated dependencies [c4a6cb5]
  - @fluixi/compiler@1.0.0-alpha.121
  - @fluixi/template-parser@1.0.0-alpha.121

## 1.0.0-alpha.120

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.120
- @fluixi/template-parser@1.0.0-alpha.120

## 1.0.0-alpha.119

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.119
- @fluixi/template-parser@1.0.0-alpha.119

## 1.0.0-alpha.118

### Patch Changes

- Updated dependencies [d6300e0]
- Updated dependencies [b6bcd8b]
  - @fluixi/compiler@1.0.0-alpha.118
  - @fluixi/template-parser@1.0.0-alpha.118

## 1.0.0-alpha.117

### Patch Changes

- Updated dependencies [d38862a]
  - @fluixi/template-parser@1.0.0-alpha.117
  - @fluixi/compiler@1.0.0-alpha.117

## 1.0.0-alpha.116

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.116
- @fluixi/template-parser@1.0.0-alpha.116

## 1.0.0-alpha.115

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.115
- @fluixi/template-parser@1.0.0-alpha.115

## 1.0.0-alpha.114

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.114
- @fluixi/template-parser@1.0.0-alpha.114

## 1.0.0-alpha.113

### Minor Changes

- cc64846: Each CDN global file now includes an unminified development copy under `dist/cdn/dev/`, and the `@fluixi/cdn` package ships `*.development.js` files and corresponding map files that point to the development bundles.

### Patch Changes

- 8079702: The CDN files and import-map bundles are now production builds, so development warnings and devtools reporting are omitted and the files are smaller.
- Updated dependencies [57138ea]
- Updated dependencies [33fd1bc]
- Updated dependencies [cda67d0]
- Updated dependencies [f0bdef1]
- Updated dependencies [ce8c5f6]
  - @fluixi/compiler@1.0.0-alpha.113
  - @fluixi/template-parser@1.0.0-alpha.113

## 1.0.0-alpha.112

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.112
- @fluixi/template-parser@1.0.0-alpha.112

## 1.0.0-alpha.111

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.111
- @fluixi/template-parser@1.0.0-alpha.111

## 1.0.0-alpha.110

### Patch Changes

- Updated dependencies [f1a6609]
- Updated dependencies [f1a6609]
- Updated dependencies [11b381f]
- Updated dependencies [8d8d454]
- Updated dependencies [9099ab8]
- Updated dependencies [3578435]
- Updated dependencies [2e58dd2]
- Updated dependencies [80c6567]
- Updated dependencies [9c9b0c4]
- Updated dependencies [c98e9c9]
- Updated dependencies [933bfdd]
  - @fluixi/compiler@1.0.0-alpha.110
  - @fluixi/template-parser@1.0.0-alpha.110

## 1.0.0-alpha.109

### Patch Changes

- c530572: The library now builds with mix-builder 0.4.3, sharing chunks across ES module entries so each module and its state appears only once and the published ES module files are 50-80 % smaller, with CDN globals using a single copy of the signal graph.
- Updated dependencies [21b0560]
- Updated dependencies [2122aa0]
- Updated dependencies [ed50785]
- Updated dependencies [c530572]
- Updated dependencies [002cce9]
- Updated dependencies [aa0270f]
- Updated dependencies [0a275da]
- Updated dependencies [22875b1]
- Updated dependencies [7ac76c1]
  - @fluixi/compiler@1.0.0-alpha.109
  - @fluixi/template-parser@1.0.0-alpha.109

## 1.0.0-alpha.108

### Patch Changes

- Updated dependencies [8519d9b]
  - @fluixi/compiler@1.0.0-alpha.108
  - @fluixi/template-parser@1.0.0-alpha.108

## 1.0.0-alpha.107

### Patch Changes

- Updated dependencies [00445ed]
  - @fluixi/compiler@1.0.0-alpha.107
  - @fluixi/template-parser@1.0.0-alpha.107

## 1.0.0-alpha.106

### Patch Changes

- Updated dependencies [e71f42c]
- Updated dependencies [d0152b3]
  - @fluixi/compiler@1.0.0-alpha.106
  - @fluixi/template-parser@1.0.0-alpha.106

## 1.0.0-alpha.105

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.105
- @fluixi/template-parser@1.0.0-alpha.105

## 1.0.0-alpha.104

### Patch Changes

- Updated dependencies [da310b5]
  - @fluixi/compiler@1.0.0-alpha.104
  - @fluixi/template-parser@1.0.0-alpha.104

## 1.0.0-alpha.103

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.103
- @fluixi/template-parser@1.0.0-alpha.103

## 1.0.0-alpha.102

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.102
- @fluixi/template-parser@1.0.0-alpha.102

## 1.0.0-alpha.101

### Patch Changes

- Updated dependencies [a6841a4]
  - @fluixi/compiler@1.0.0-alpha.101
  - @fluixi/template-parser@1.0.0-alpha.101

## 1.0.0-alpha.100

### Patch Changes

- 94153dc: `@fluixi/oauth2` installs `@fluixi/auth` and `@fluixi/session` directly, so applications using `@fluixi/oauth2` may remove `@fluixi/auth` from their dependencies if it's only used for OAuth2. Its peers include `@fluixi/dom` and `@fluixi/storage`, and Fluixi packages depend on each other through `^` ranges.
- Updated dependencies [5f91c50]
- Updated dependencies [94153dc]
  - @fluixi/compiler@1.0.0-alpha.100
  - @fluixi/template-parser@1.0.0-alpha.100

## 1.0.0-alpha.99

### Minor Changes

- 3ed276b: The runtime packages of `@fluixi/start`, `@fluixi/core`, `@fluixi/server` and `@fluixi/template-runtime` are peer dependencies, so an app that updates one package keeps a single runtime instance.

### Patch Changes

- @fluixi/compiler@1.0.0-alpha.99
- @fluixi/template-parser@1.0.0-alpha.99

## 0.1.0-alpha.18

### Patch Changes

- Updated dependencies [86e38e1]
  - @fluixi/dom@1.0.0-alpha.98
  - @fluixi/compiler@1.0.0-alpha.98
  - @fluixi/reactive@1.0.0-alpha.98

## 0.1.0-alpha.17

### Patch Changes

- @fluixi/reactive@1.0.0-alpha.97
- @fluixi/dom@1.0.0-alpha.97
- @fluixi/compiler@1.0.0-alpha.97

## 0.1.0-alpha.16

### Patch Changes

- @fluixi/reactive@1.0.0-alpha.96
- @fluixi/dom@1.0.0-alpha.96
- @fluixi/compiler@1.0.0-alpha.96

## 0.1.0-alpha.15

### Patch Changes

- Updated dependencies [0b23d7d]
- Updated dependencies [6919cbc]
- Updated dependencies [f2272f6]
- Updated dependencies [06a5af9]
  - @fluixi/compiler@1.0.0-alpha.95
  - @fluixi/dom@1.0.0-alpha.95
  - @fluixi/reactive@1.0.0-alpha.95

## 0.1.0-alpha.14

### Patch Changes

- Updated dependencies [fc31dad]
- Updated dependencies [8362b9a]
- Updated dependencies [4cb16a6]
- Updated dependencies [27a74db]
- Updated dependencies [82d75a7]
- Updated dependencies [3921c35]
- Updated dependencies [232b766]
- Updated dependencies [43d46e2]
- Updated dependencies [f0b00eb]
- Updated dependencies [20ef9f9]
- Updated dependencies [97fae85]
- Updated dependencies [2daa24b]
- Updated dependencies [5de732d]
- Updated dependencies [c5f2df6]
- Updated dependencies [3cef411]
  - @fluixi/compiler@1.0.0-alpha.94
  - @fluixi/dom@1.0.0-alpha.94
  - @fluixi/reactive@1.0.0-alpha.94

## 0.1.0-alpha.13

### Patch Changes

- Updated dependencies [46bf253]
- Updated dependencies [501e7e5]
- Updated dependencies [b324fbc]
- Updated dependencies [1c2333c]
- Updated dependencies [aaf6521]
- Updated dependencies [36bf7d7]
- Updated dependencies [3a20e09]
- Updated dependencies [fda2262]
- Updated dependencies [557896f]
- Updated dependencies [66502b7]
- Updated dependencies [bf42597]
- Updated dependencies [bbe4b8a]
- Updated dependencies [eabcfe0]
- Updated dependencies [4ac7bba]
- Updated dependencies [fcc75e2]
- Updated dependencies [dd39ca3]
- Updated dependencies [4bd61db]
- Updated dependencies [23c5f2b]
- Updated dependencies [e325850]
- Updated dependencies [167f094]
- Updated dependencies [586c53a]
- Updated dependencies [b992f7e]
- Updated dependencies [2f6a83a]
- Updated dependencies [1f60b01]
- Updated dependencies [de25d02]
- Updated dependencies [3026d67]
- Updated dependencies [705ff3a]
- Updated dependencies [c278b4c]
- Updated dependencies [b2e1ff3]
- Updated dependencies [330c257]
  - @fluixi/reactive@1.0.0-alpha.93
  - @fluixi/compiler@1.0.0-alpha.93
  - @fluixi/dom@1.0.0-alpha.93

## 0.1.0-alpha.12

### Patch Changes

- Updated dependencies [ae69e32]
- Updated dependencies [4933804]
- Updated dependencies [9eb3e98]
  - @fluixi/compiler@1.0.0-alpha.92
  - @fluixi/dom@1.0.0-alpha.92
  - @fluixi/reactive@1.0.0-alpha.92

## 0.1.0-alpha.11

### Patch Changes

- @fluixi/reactive@1.0.0-alpha.91
- @fluixi/dom@1.0.0-alpha.91
- @fluixi/compiler@1.0.0-alpha.91

## 0.1.0-alpha.10

### Patch Changes

- @fluixi/reactive@1.0.0-alpha.90
- @fluixi/dom@1.0.0-alpha.90
- @fluixi/compiler@1.0.0-alpha.90

## 0.1.0-alpha.9

### Patch Changes

- @fluixi/reactive@1.0.0-alpha.89
- @fluixi/dom@1.0.0-alpha.89
- @fluixi/compiler@1.0.0-alpha.89

## 0.1.0-alpha.8

### Patch Changes

- @fluixi/reactive@1.0.0-alpha.88
- @fluixi/dom@1.0.0-alpha.88
- @fluixi/compiler@1.0.0-alpha.88

## 0.1.0-alpha.7

### Patch Changes

- Updated dependencies [190493a]
- Updated dependencies [807fb8a]
- Updated dependencies [9dc9e3c]
  - @fluixi/compiler@1.0.0-alpha.87
  - @fluixi/dom@1.0.0-alpha.87
  - @fluixi/reactive@1.0.0-alpha.87

## 0.1.0-alpha.6

### Patch Changes

- Updated dependencies [5b18653]
  - @fluixi/reactive@1.0.0-alpha.86
  - @fluixi/compiler@1.0.0-alpha.86
  - @fluixi/dom@1.0.0-alpha.86

## 0.1.0-alpha.5

### Patch Changes

- Updated dependencies [ea498ef]
  - @fluixi/reactive@1.0.0-alpha.85
  - @fluixi/compiler@1.0.0-alpha.85
  - @fluixi/dom@1.0.0-alpha.85

## 0.1.0-alpha.4

### Patch Changes

- Updated dependencies [9565405]
- Updated dependencies [aa17d01]
- Updated dependencies [76e286a]
- Updated dependencies [e077a97]
- Updated dependencies [c3d5026]
- Updated dependencies [c3d5026]
- Updated dependencies [4bd2bf1]
  - @fluixi/dom@1.0.0-alpha.84
  - @fluixi/reactive@1.0.0-alpha.84
  - @fluixi/compiler@1.0.0-alpha.84

## 0.1.0-alpha.3

### Patch Changes

- Updated dependencies [e005759]
- Updated dependencies [f1d153c]
- Updated dependencies [e005759]
- Updated dependencies [f5b4031]
- Updated dependencies [e005759]
- Updated dependencies [f1d153c]
- Updated dependencies [ae9784f]
- Updated dependencies [f1d153c]
- Updated dependencies [f5b4031]
- Updated dependencies [5f6a72f]
  - @fluixi/compiler@1.0.0-alpha.83
  - @fluixi/reactive@1.0.0-alpha.83
  - @fluixi/dom@1.0.0-alpha.83

## 0.1.0-alpha.2

### Patch Changes

- @fluixi/reactive@1.0.0-alpha.82
- @fluixi/dom@1.0.0-alpha.82
- @fluixi/compiler@1.0.0-alpha.82

## 0.1.0-alpha.1

### Patch Changes

- Updated dependencies [231a169]
  - @fluixi/compiler@1.0.0-alpha.81
  - @fluixi/reactive@1.0.0-alpha.81
  - @fluixi/dom@1.0.0-alpha.81

## 0.1.0-alpha.0

### Minor Changes

- c698a5c: The new `@fluixi/template-runtime` package compiles `html` and `svg` templates in the browser, with no build step, and `@fluixi/compiler` now includes a `./compile` subpath that excludes node-specific dependencies.

### Patch Changes

- fa19974: A list no longer rebuilds every node when it changes, as the runtime now creates components itself instead of waiting for `@fluixi/core` to provide a way to create them.
- Updated dependencies [fa19974]
- Updated dependencies [4a30116]
- Updated dependencies [fa19974]
- Updated dependencies [c698a5c]
  - @fluixi/dom@1.0.0-alpha.80
  - @fluixi/compiler@1.0.0-alpha.80
  - @fluixi/reactive@1.0.0-alpha.80
