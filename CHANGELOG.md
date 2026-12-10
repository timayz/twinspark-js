# Changelog

Changes in this fork since it diverged from
[sansolovyov/twinspark-js](https://github.com/sansolovyov/twinspark-js) at
`99072e0`.

## Unreleased

### Changed

- **Breaking:** requests are made with `fetch` instead of `XMLHttpRequest`.
  - `req.opts.xhr` (properties copied to the `XMLHttpRequest`) is replaced by
    `req.opts.fetch`, options passed to `fetch()`. For example,
    `xhr.withCredentials = true` becomes `fetch.credentials = 'include'`. In a
    batch, options of all requests are merged; before, only those of the last
    request were used.
  - `response.xhr` is gone from the `detail` of `ts-req-error` and from the
    response passed to `ts-req-after`.
- A request which fails with a network error now ends: `ts-req-error` is sent
  and `aria-busy` and the active class are removed. Before, the element was
  left busy forever and `ts-req-strategy="first"` blocked any further request.
  The `response` of `ts-req-error` has `status: 0` and `error` set to
  `network` or `timeout`.

- **Breaking:** `ts-req-strategy="queue"`, the default, now queues: a request
  is sent after the previous request of the same element is done. Before,
  requests were sent right away, and a slow response could overwrite a newer
  one. Use different elements for requests which have to run in parallel.

### Fixed

- A request which finishes while a newer one is running on the same element
  no longer removes `aria-busy`, the active class and the
  `ts-req-strategy="first"` lock of the newer one.
- `aria-busy` and the active class are removed as soon as the response
  arrives, before it is swapped, and not some time later. The page stored in
  history for the Back button no longer contains them.
- The `req` action works with only a URL (`req /url`); it threw before.
- `twinspark.executeReqs(twinspark.makeReq(el, null))` works; it threw without
  an event.
- Requests from, or targeting, SVG elements work; they threw before. `TS-
  Origin` and `TS-Target` headers of an element with three or more classes
  join all of them with dots (`a.one.two.three`, not `a.one.two three`).
- A request to a URL with a fragment (`/page#section`) swaps its target and
  not the whole `<body>`, and data of a GET request goes to the query string
  and not after the fragment.
- Settings `data-insert-class`, `data-remove-class` and `data-active-class`
  are read; they were ignored and the default classes were always used.
- A `ts-swap-push` which fails (its target is not on the page) no longer
  breaks the rest of the response: other swapped elements are activated,
  transitions settle and no `ts-req-error` is sent.
- The `ts-swap-push` header accepts the `morph-all` strategy.
- Morph updates a textarea which was edited by a user; it kept the text typed
  by the user, unlike an `<input>`.
- The `load` trigger fires within 100 ms even when the browser is busy; it
  could be late by seconds or never fire.
- A target replaced by an element with the same id is settled (it transitions
  from its old `class`, `style`, `width` and `height`); it was treated as a
  new element and got `ts-insert`. An id with a quote in it no longer breaks a
  swap.
- The `load` trigger of an element inserted by morph fires once, not twice.
- `ts-req-history` pushes the URL with the query string of a GET request (data
  of a form or `ts-data`); it was dropped.
- Twinspark loads in a browser without the deprecated
  `performance.navigation`; it threw at startup.
- The Forward button restores a page pushed with `ts-req-history`; it changed
  the URL and left the previous page on screen.
- Going Back or Forward to a page which is not stored anymore (see `data-
  history`) reloads it; the URL changed and the content of another page stayed
  on screen.
- The title of a response (`ts-title` header or `<title>`) is applied when its
  URL is pushed or replaced in history, and restored on Back and Forward; it
  was ignored.
- The `log` action prints its arguments; it printed an internal object.
- The `notempty` trigger fires, and `empty` fires only when an element becomes
  empty; `empty` fired on every change of children and `notempty` never.
- The `changed` modifier of a trigger works on an input without a `name`; such
  a trigger never fired.
- Triggers of one element no longer share the state of their modifiers: `once`
  of one trigger does not turn off the others, and `delay` of one does not
  cancel another.
- Without `SubmitEvent.submitter` (Safari before 15.4) the value of a submit
  button is sent when the click is on an element inside it, or on a button
  added to the form later.
- The `remove` trigger fires when an ancestor of its element is removed or
  replaced, and no longer fires when the element is only moved. The `remove`
  event does not bubble.
- Triggers `outside` and `windowScroll` stop when their element is removed
  from a page, and are not doubled when it is activated again.
- Pages stored for Back and Forward are no longer deleted in excess when two
  URLs are pushed close together; with a low `data-history` every stored page
  could be deleted.
- **Breaking:** a command in `ts-action` has to be registered with
  `twinspark.func()`. Global functions (`window.something`) are no longer
  looked up, since that let anyone able to set an attribute call `eval`;
  neither are `constructor`, `toString` and the like.
- **Breaking:** debug messages (events, actions, history) are logged only when
  the script has a `data-debug` attribute; they were always logged.
- New: `ts-req-timeout` attribute sets how long requests of an element wait
  for a response (`500`, `5s`), overriding `data-timeout`.
- Actions (`ts-action`, `ts-trigger`) can be written on several lines and
  indented with tabs. An unclosed quote in an action is reported and no longer
  cuts the last character of its argument.
- **Breaking:** the `parent` modifier of a target (`ts-target="parent div"`)
  no longer matches the element it is on, only its ancestors.
- Morph is faster on content with many siblings: about twice on a page of
  mixed elements, about a third on a large table.
- A swap which fails is reported as an error of swapping: `ts-req-error` has
  the response in `detail.response` and the error in `detail.exception`; the
  exception used to be in place of the response. A request which can not be
  made (its target is not on a page) is reported, with `ts-req-error`; it
  failed silently.
- An error in an action (`ts-action`, `ts-req-before`, `ts-req-after`) is
  given to the error handler (`twinspark.setERR`); it was an unhandled
  rejection.
- New: `ts-swap` response header sets the swap strategy, as documented (only
  `skip` worked), and makes a response with an error status be swapped,
  without `ts-req-error`: a form can come back with its validation errors and
  status 422.
- Coming Back to a page after leaving it for another site restores it
  reliably: it is stored in `sessionStorage` on `pagehide`, since a write to
  IndexedDB during unload was often lost. `beforeunload` is not used anymore,
  which keeps a page eligible for the back/forward cache.
