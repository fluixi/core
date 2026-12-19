# Loading strategies

`resolve` says **where** a component comes from. `load:` says **when** its code should be
fetched.

They are separate because they vary independently. Where `<RevenueChart>` lives is the
same everywhere and belongs in config; whether *this particular usage* should wait for the
viewport is a property of the usage.

```tsx
<Summary total={total()} />                    {/* eager, entry chunk */}
<ExportDialog load:interaction />              {/* own chunk, on the first interaction with it */}
<AuditLog load:media="(min-width: 1024px)" />  {/* own chunk, desktop only */}
<RevenueChart load:visible="200px" />          {/* own chunk, just before it scrolls in */}
```

No import, no `lazy()`, no wrapper component. The compiler emits the dynamic import and
the deferred binding.

## The strategies

| Directive | When the module is fetched |
| --- | --- |
| `load:eager` | Immediately, in the parent chunk. The default. |
| `load:idle` | When the browser goes idle. |
| `load:visible` | When the element approaches the viewport. |
| `load:interaction` | On the first interaction with the component. |
| `load:media` | When a media query matches. |
| `load:never` | Never, no client code at all. |
| `load:client` | Once the page runs, and never on the server. |

The server renders a deferred component in full, except under `load:client`. Until its code arrives, the page
keeps what the server sent in its place: it shows, but does not respond yet. Once the code loads
the component renders and takes over. A `load:media` component whose query never matches keeps
the server's content for good. In a page reached by client navigation there is no server
content, so the slot stays empty until the code loads; for `load:never`, which has no code in
the browser build, it stays empty.

### `load:visible`

Takes an optional margin, passed through as the observer's `rootMargin`:

```tsx
<RevenueChart load:visible />          {/* on intersection */}
<RevenueChart load:visible="200px" />  {/* 200px early */}
```

Prefer the margin. Starting the fetch exactly on intersection means the user watches a
blank space while the network works.

### `load:interaction`

Fetches on the first interaction with the component: the events are listened for on the HTML
the server rendered for it. What the user
does there before the code arrives (the click after the `pointerdown`, text typed in a field)
is played again on the component once it renders, so the interaction that woke it is not lost.
Rendered in the browser instead (a page reached by a client navigation, or an app without
server rendering), the component has nothing on the page yet, and the first interaction
anywhere on the page starts it. A component wrapped with `deferred()` and given an element as
`fallback` listens on that element.

Defaults to `pointerdown`, `focusin` and `keydown`, the three that reliably precede a real
interaction, keyboard and pointer alike. Name your own to narrow it:

```tsx
<ExportDialog load:interaction />
<ExportDialog load:interaction="pointerdown" />
```

### `load:media`

The query is required, since there is no sensible default:

```tsx
<AuditLog load:media="(min-width: 1024px)" />
```

### `load:never`

A statement that the component has no place in the client bundle at all, server-rendered
output only. Unlike the others this is not about timing, so it is never collapsed away
(below), and pairing it with an eager usage of the same module is reported as the
contradiction it is.

### `load:client`

The mirror of `load:never`: the component exists in the browser only. The server build has no
import of its module, so the server neither runs it nor renders it, and sends nothing in its
place. In the browser the module loads as soon as the page has hydrated, and the component renders
where the tag is. Use it for code that reads `window` or `document` when it is imported, as many
map, chart and editor libraries do, which would otherwise fail the server render.

```tsx
<PlacesMap load:client />
```

For a placeholder while it loads, put it in `ClientOnly`: the server sends the fallback, which
stays until the component renders.

```tsx
<ClientOnly fallback={<p>Loading the map</p>}>
  <PlacesMap load:client />
</ClientOnly>
```

Like `load:never` it is never collapsed, and a use of the same module without `load:` in the file
is reported: that import would bring the module back to the server.

## The strategy has to be static

`load:` is read at compile time, because it decides how the module is emitted. A runtime
value cannot answer that, so a `${...}` hole is rejected rather than silently ignored.

## Deferring nothing is not free

If a module is already in the parent chunk, because something else uses it eagerly, then
deferring it elsewhere buys nothing and costs a wrapper, a promise and a re-render. The
compiler notices and demotes those references back to eager.

Collapsing happens per **module**, not per component name: `<Button>` eager and
`<ButtonGroup load:visible>` from the same package means the package is already loaded, so
deferring the second is pointless.

## Verifying it

Rendering passes either way, so an assertion has to be about the build output, which
chunk each component landed in. `examples/load-strategies` in the repository does exactly
that: it runs a real build and checks that the three deferred components are in their own
chunks and absent from the entry.
