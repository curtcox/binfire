# Links and routing

Every way text reaches binfire ends in `route(text)`: paste, share-in, a tapped
link, a QR or camera scan, an audio frame, or a `url` transfer payload. Build
the link forms with `makeLink`.

## Link forms

`D` is `linkDomain` and `S` is `scheme` from `config/binfire.config.json`.

| Link | Meaning |
| --- | --- |
| `https://D/a/<slug>[?query]#<fragment>` | State for registered app `<slug>`. Target is `canonicalOrigin` + `?query` + `#fragment`. |
| `https://D/open#u=<percent-encoded URL>` | Any registered app URL. |
| `https://D/c[?app=<slug>]#<CID>` | A HashBin document. The optional `app` is a hint. |
| `https://D/s#<manifest CID>` | A packaged site. |
| `S://a/<slug>…`, `S://open#u=…`, `S://c#…`, `S://s#…` (and the same with `O://`) | Same paths with the custom scheme. The first path segment is the URL host. `S:///a/…` (empty host) is also accepted. |

**Schemes.** Each port registers two custom schemes:

- the public scheme `S` (from config);
- a private scheme `O` equal to that port's app ID (reverse-DNS, for example
  `app.binfire.ios`). `O` comes from `ids` in the config, and
  `tools/configure.mjs` writes it into each port's runtime config as
  `ownScheme`.

Several ports, or a fork, can be installed on one device, and then they all
claim `S`. So binfire never relies on `S` to reach *itself*:

- the OAuth redirect is `O://oauth`. HashBin also requires reverse-DNS native
  schemes;
- share extensions hand text over as `O://share#t=…`;
- UI tests use `O://`.

`route` treats `O://…` exactly like `S://…`. Schemes compare
case-insensitively.

The host `D` is matched case-insensitively. A `www.` prefix is not accepted. A
trailing `/` after `a/<slug>`, `open`, `c` or `s` is accepted. Fragments are
never sent to the server.

[link-paths.json](link-paths.json) defines the path segments, their shapes and
where each HTTPS path is registered. `slug` registers a path prefix and matches
one slug in the app. `exact-or-slash` registers both forms of a single-segment
path. `exact` registers the path as written. Custom schemes are registered by
scheme, and the app checks the path when it receives the URL.

The HTTPS `/oauth` return page is registered for Apple Universal Links and
the web fallback. Android sign-in returns through the private scheme, so
Android App Links leave the HTTPS return page in the browser. `/share` is a
custom-scheme hand-off. OAuth callbacks are reserved for the auth session
and return `unknown-link` if passed to `route` as content.

## `route(text)` → Route

Before any rule below, in this order:

1. Inputs larger than `limits.maxStateBytes` + 4096 UTF-8 bytes →
   `{ action: "error", error: "too-large" }`. This is checked first, before
   any scanning (bound before decode).
2. Trim ASCII whitespace.
3. If what remains contains any C0 control character (U+0000–U+001F) or DEL
   → `show-text`. Spaces inside are allowed.

A Route is a JSON object:

| `action` | Fields | Meaning |
| --- | --- | --- |
| `open-app` | `app`, `url`, `state`, `run`, `view` | Load `url` in the app's WebView. `state`, `run` and `view` come from `classifyState(url)`. |
| `load-cid` | `cid`, `app` (hint or `null`) | Fetch and verify, then choose the app by `documentType` (state.md) unless there's a hint. |
| `open-site` | `cid` | Load a site manifest by CID. |
| `show-text` | `text` | Not something binfire opens. Show it with **Open in browser** (when `text` is an `http(s)` URL) and **Copy**. Never auto-navigate. |
| `error` | `error` | Malformed binfire link. |

Rules, in order:

1. Text that is a valid CID, optionally after a leading `#` → `load-cid` with
   `app: null`.
2. Text that does not parse as an absolute URL → `show-text`. Hosts are
   compared literally (case-insensitive ASCII). A percent-escaped or otherwise
   non-canonical host never matches a binfire, HashBin or registry host.
3. **binfire links** (scheme `S` or `O`, or `https` with host `D`). The path is the
   URL path, or for scheme `S` the host followed by the path, with leading and
   trailing slashes removed:
   - `a/<slug>`: if the slug is not in the registry → `error: "unknown-app"`.
     Otherwise the target is `canonicalOrigin` + the link's raw query (if any)
     + the link's raw fragment (if any). Then go to `open-app` with that target.
   - `open`: the fragment parsed as a query string must have `u`, and its value
     must be an absolute URL. Otherwise → `error: "bad-link"`. If `u` matches
     a registry app → `open-app` with `url` set to `u` unchanged. Otherwise →
     `show-text` with `text` set to `u`.
   - `c`: the fragment must be a valid CID, else → `error: "invalid-cid"`.
     `app` is the `app` query value when it is a registry slug, else `null`.
     → `load-cid`.
   - `s`: the fragment must be a valid CID, else → `error: "invalid-cid"`.
     → `open-site`.
   - `share` (custom schemes `S` and `O` only, as used by share extensions to hand
     text to the app): the fragment parsed as a query string must have `t`,
     else → `error: "bad-link"`. The result is `routeShared(t)`, which is not
     recursive: if `t` is itself a `S://share` or `O://share` link it routes as
     `unknown-link`. On `https://D/share` → `error: "unknown-link"`.
   - anything else → `error: "unknown-link"`.
4. `https://<hashbin content host>/<CID>` (256t.us), with exactly one path
   segment that is a valid CID → `load-cid` with `app: null`.
5. A URL that matches a registry app (registry.md) → `open-app` with `url`
   set to the input unchanged.
6. Anything else → `show-text` with the trimmed input.

binfire never rewrites a recovery-origin URL to the canonical origin when
opening it. `makeLink` uses the canonical origin.

Definitions used above:

- **Raw query:** the substring after the first `?` and before the first `#`.
- **Raw fragment:** the substring after the first `#`.

Ports split these out of the input string themselves. Platform URL types
normalize escapes differently, so they must not be used to rebuild a target.
Query values (`run`, `view`, `app`, `u`) are decoded the way
`URLSearchParams` decodes them: `+` becomes a space, then percent-decode as
UTF-8. Hosts compare case-insensitively.

**`encodeURIComponent`** means exactly JavaScript's version: everything
except `A–Z a–z 0–9 - _ . ! ~ * ' ( )` is percent-encoded as UTF-8 with
uppercase hex. Kotlin's `URLEncoder` and Swift's `addingPercentEncoding` both
differ from this, so ports implement it themselves (fixture
`encodeURIComponent`).

## `makeLink(url)` → string

For a URL that matches app `A`:

- If the URL's base is `A.canonicalOrigin`, its path is exactly the base path,
  **and** the raw query and raw fragment contain only RFC 3986 query/fragment
  characters (`A–Z a–z 0–9 - . _ ~ ! $ & ' ( ) * + , ; = : @ / ?` and
  `%` followed by two hex digits) → `https://D/a/<slug>` + raw query + raw
  fragment. The `index.html` form is not shortened. A raw space, non-ASCII
  character or stray `%` would break when the link is shared as text, so such
  URLs use the next form.
- Otherwise → `https://D/open#u=` + `encodeURIComponent(url)`.

For a URL that matches no app, `makeLink` returns null. binfire never makes
links to unregistered URLs.

`makeCIDLink(cid, slug?)` → `https://D/c#<cid>`, or `https://D/c?app=<slug>#<cid>`.
`makeSiteLink(cid)` → `https://D/s#<cid>`.

The custom scheme forms are only for receiving. Ports always send `https`
links, so they still work for people who don't have binfire.

## `routeShared(text)` → Route

Used for text that arrives through the share target (iOS Share Extension,
Android `ACTION_SEND`) and the paste button. Messages often wrap a link in
words, so:

1. `r = route(text)`. If `r.action` is not `show-text`, return `r`.
2. Otherwise, split the text on ASCII whitespace into tokens, in order. For
   each token:
   - Strip leading characters from `< ( [ { " '`.
   - Strip trailing characters from `> . , ; : ! ? " '`.
   - Strip a trailing `)`, `]` or `}` only while the token has more closing
     than opening brackets of that kind, so `#print(1)` survives.
   - Then re-apply the trailing strip, and repeat until nothing changes.
   - If the token starts with `https://`, `http://` or `<scheme>://`, or is a
     CID (optionally after a leading `#`), compute `route(token)`. The first
     token whose route action is not `show-text` wins.
3. If no token wins, return `show-text` with the whole trimmed text.

Tapped links (Universal Links, App Links, the custom scheme) use plain
`route`. Shared and tapped links open as given. Only content received over
QR, BLE, audio or files gets `withRunZero` (PLAN §10).

## `withRunZero(url)` → string

Used for received content (QR, BLE, audio, files). If the URL's query already
has a `run` key, the URL is returned unchanged. Otherwise `run=0` is added to
the raw query:

- with no query, insert `?run=0` before the `#` (or at the end);
- otherwise, append `&run=0` to the raw query.

Nothing else in the URL changes.

## `routeReceived(text)` → Route

Used for text that arrives over QR, BLE, audio or a received bundle. It is
`route(text)`, then:

- `open-app`: `url` becomes `withRunZero(url)`, and `run` is recomputed
  from the new URL (`classifyState`). `state` and `view` are unchanged.
- `load-cid`: add `run: false`. When the document opens in an app (directly,
  or after the chooser), the URL is `withRunZero(canonicalOrigin + "#" + cid)`.
- Other actions are unchanged.

## `withoutRun(url)` → string

Used by the **Run** button. It removes every `run` key (and its value) from the
raw query, keeping the other pairs and their order and spelling. If no pairs
are left, the `?` is dropped too. The fragment never changes.

## Fixture `links.json`

```json
{ "config": { "linkDomain": "binfire.app", "scheme": "binfire", "ownScheme": "app.binfire.test", "content": "https://256t.us" },
  "route":    [{ "input": "…", "expect": { "action": "…", … } }],
  "makeLink": [{ "url": "…", "link": "…" }],
  "withRunZero": [{ "url": "…", "result": "…" }],
  "withoutRun":  [{ "url": "…", "result": "…" }],
  "routeShared": [{ "input": "…", "expect": { … as in route … } }],
  "routeReceived": [{ "input": "…", "expect": { … as in route … } }] }
```

Fields that don't apply to an action are left out of `expect`, and ports
compare only the fields present.
