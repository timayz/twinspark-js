# TwinSpark fix plan

Source reviewed: `twinspark.js` on `main` of
https://github.com/sansolovyov/twinspark-js (2,128 lines, read on 2026-11-27).
Line numbers below refer to that revision. All findings come from reading the
code; none has been reproduced yet, so each item starts with a failing test.

## How to work through this

- One finding = one commit = one regression test written first.
- Phases are ordered by user impact and by dependency: phase 1 changes the
  request lifecycle that phases 2 and 4 build on.
- Items marked **(behaviour change)** alter something users may rely on. This
  is a fork (see Decisions), so each gets a changelog entry, not an opt-in
  flag.
- Regression tests live in `www/test/regress/` (one file per phase), not in
  the examples. A bug that is reproduced but not fixed yet is a
  `regress.failing` test; its fix turns it into a plain `regress`.
- `main` only takes squash-merged pull requests (see Decisions), so one
  finding = one pull request.
- Commit messages and pull request titles follow Conventional Commits
  (`fix: ...`, `feat: ...`, `test: ...`, `ci: ...`, `build: ...`, `docs: ...`);
  a behaviour change is marked with `!` (`fix!: ...`).

## Phase 0 — Setup

- [x] Clone the repo into this folder and push it to `timayz/twinspark-js`
      (`origin`); keep the original as an `upstream` remote so its later
      fixes can still be pulled in.
- [x] Remove the GitHub Pages deploy workflow, which publishes to upstream's
      domain.
- [x] Get the existing test suite running. It is the examples site: gostatic
      renders it into `public/`, then `headless-tests.js` runs `/test/morph/`
      and `/examples/` in headless Chrome. `make test` passes an empty
      `CHROMIUM_BIN` (make expands `$(which chrome)` itself), so run the CI
      steps directly: `make deps render`, `npm i`,
      `CHROMIUM_BIN=<chrome binary> ./headless-tests.js public`.
- [x] Add the regression harness: `www/test/regress/`, run by
      `headless-tests.js` between the morph tests and the examples.
- [x] Check whether the suite covers XHR, history and morph (2026-12-09).
      The examples test the happy path only: fragment swap, partial
      response, triggers, `ts-req-before`, data and form collection,
      targets, `ts-req-history` (pushed path only), `aria-busy`, actions,
      children, scripts, JSON. Morph has its own page. Nothing covered
      errors, timeout, `ts-req-strategy`, batching, push swaps, response
      headers, redirects or back/forward; the transport PR adds tests for
      errors, strategies, POST bodies and response headers.
- [x] Add `--language_in ECMASCRIPT_2020` to `CCOPTS` in the Makefile, so the
      CI build rejects syntax the browser floor lacks (see Decisions). Not
      built locally (no Java here); the CI `types` job is the check.
- [x] Reproduce items 1, 9 and 14 first to validate the review before investing
      in the rest. All three reproduce (2026-12-09) and are `regress.failing`
      tests. Item 9 is narrower than first written: see its row.

## Phase 1 — Request lifecycle

Start with the transport switch, moved here from phase 5 now that `fetch` is
allowed (see Decisions). Items 1, 4 and 5 then build on the new transport
instead of patching XHR code that is about to go.

- [x] **`fetch` transport** **(behaviour change)**, as its own commit:
  - Rewrite `xhr()` (447) on `fetch` + `AbortController`; keep the `Response`
    shape minus its `xhr` field.
  - Replace `opts.xhr` (457, 1366) with `RequestInit` options passed through
    to `fetch`, merged across a batch (1420 keeps only the last request's).
  - Store the request's `AbortController` as the element's active request
    (1443, 1529).
  - Swap `www/vendor/xhr-mock.js` in the same commit: it only patches
    `XMLHttpRequest`, and 23 of the 29 examples rely on it. The `fetch` mock
    keeps the API the examples call (`setup`, `get`, `post`, `req.url()`,
    `req.body()`, `res.status().body()`), adds response headers and network
    errors for the new tests, and honours `init.signal`.
  - Done when the existing suite passes on the new mock. Changelog:
    `opts.xhr` and `response.xhr` are gone; they were undocumented but
    reachable from `ts-req-*` event handlers.
  - Done differently from the above: the mock is `www/static/fetch-mock.js`
    (ours, not vendored) and keeps the global name `XHRMock`; its responses
    are plain objects, not `Response`, because the examples' tests wait 1 ms
    and a real body read is slower; the request panel in `site.tmpl` wraps
    `fetch`.
  - The transport took most of item 1 with it: network errors and timeouts
    reject with the typed result, and an abort ends quietly. The timeout
    is tested since item 3, whose tests load twinspark with other settings
    in an iframe (`frame()` in `regress.js`).

| # | Line | Problem | Fix |
|---|------|---------|-----|
| 1 (done with the transport) | 463 | Network errors and aborts never settle the promise: no `ts-req-error`, element stuck with `aria-busy` and active class, `ts-req-strategy="first"` locks forever | On the `fetch` transport, reject with a typed result (`{ok: false, status: 0, error: 'network' \| 'abort' \| 'timeout'}`); time out with `setTimeout` + `abort()`, since `AbortSignal.timeout()` is above the floor; remove the dead abort check at 1455 |
| 4 (done) | 1449-1453 | Idle cleanup can clear the state of a newer request on the same element | Clean up only if the element's active request is still this one (compare the stored `AbortController`); run cleanup synchronously, not in `onidle` |
| 5 (done) | 1528-1542 | Default `queue` strategy does not queue; responses can apply out of order | Chain requests per element on a stored promise **(behaviour change)** |
| 2 (done) | 85 | `req <url>` one-argument form throws (`this` in an arrow function) | Call the three-argument implementation directly instead of `this.dispatcher` |
| 3 (done) | 15-17, 1451, 1491 | `data-insert-class`, `data-remove-class`, `data-active-class` are never read; cleanup removes hard-coded `'ts-active'` | Read camelCase dataset keys; use `activeClass` in cleanup |
| 6 (done) | 1432, 1466 | URLs with `#fragment`: false redirect detection swaps the whole body; query string appended after the hash | Split off the hash before building `fullurl`; compare URLs without fragments |
| 7 (done) | 1512 | `executeReqs(makeReq(el, null))` throws | Use `req.event?.detail?.originalTarget ?? req.event?.target` |
| 8 (done) | 330 | `elid` throws on SVG elements and only replaces the first space | Use `el.getAttribute('class')` and `split(/\s+/).join('.')` |

Tests: simulated network failure, abort, timeout; two overlapping requests on
one element for each strategy; link with a hash; SVG origin.

## Phase 2 — Swapping

| # | Line | Problem | Fix |
|---|------|---------|-----|
| 9 (done) | 1267-1283 | A failed push swap returns `undefined` into `flatMap`; `processScripts(undefined)` throws, elements swapped after the failed one are not activated (the main swap comes first and still is), settle tasks never run | Return `[]` from the `catch` blocks; schedule `ctx.tasks` in a `finally` |
| 10 (done) | 1209 | `ts-swap-push` header cannot use `morph-all` | Anchor the regex and allow hyphens: `/^\s*([\w-]+)\s*:(.+)<=(.+)$/` |
| 11 (done) | 1291-1294 | Every morph re-runs all inline scripts in the target and re-fires `load` triggers on unchanged elements | Decided 2026-12-09: fix only the double `load` of an element inserted by morph. Scripts and `load` triggers of unchanged elements keep running again on every morph, as they do with a `replace` swap; polling with `ts-trigger="load"` and `ts-swap="morph"` depends on it |
| 12 (done) | 939 | Edited textarea keeps its old text after morph | `syncattr(target, reply, 'value', true)` |
| 27 (done) | 266, 2013 | Found while fixing item 13: the `load` trigger waits for `requestIdleCallback` with no timeout, so it is late by seconds, or never fires, while the browser is not idle | Pass `{timeout: 100}`, the delay the fallback for browsers without `requestIdleCallback` already has |
| 13 (done) | 848 | Root element with the same id never gets a settle transition; unescaped id can throw | Use `qsf` (includes the target itself) and `CSS.escape` |

Tests: push swap with a missing target alongside a valid main swap; header
swap with each strategy; morph of a container holding a script, a `load`
trigger and a dirty textarea.

## Phase 3 — History

| # | Line | Problem | Fix |
|---|------|---------|-----|
| 14 (done) | 1327, 1475 | Pushed URL loses the query string on GET requests | Pass `fullurl` to `swapResponse` |
| 15 (done) | 678, 1316 | `ts-title` and `<title>` are never applied | Set `document.title` on push/replace; store and restore it with the snapshot |
| 16 (done) | 678, 695 | Forward navigation leaves stale content (pushed entries have `null` state, the page left on Back is never stored) | Push a non-null state; store the current page in `onpopstate` before restoring |
| 17 (done) | 703 | Missing snapshot leaves the URL changed and the content stale | Fall back to `location.reload()` |
| 18 (done with item 4) | 673 vs 1449 | Snapshot is taken while the origin still has `aria-busy` and the active class | Resolved by item 4 (synchronous cleanup); add a test to pin it |
| 19 (done) | 2092 | Startup throws if `performance.navigation` is absent, before `window.twinspark` is set | Use `performance.getEntriesByType('navigation')[0]?.type === 'back_forward'`, falling back to the old API (Safari < 15 has no navigation entry) |
| 29 (done) | 641 | Found through a test of item 17 failing now and then: two pushes close together both count the stored pages before either deletes, and both delete the excess, so twice as many pages as needed are removed. With a small `data-history` that is every page | Count and delete in one read-write transaction |

Tests: GET form with `ts-req-history`; back then forward across two pushed
pages; back to an evicted entry; title after push and after restore.

## Phase 4 — Triggers and actions

| # | Line | Problem | Fix |
|---|------|---------|-----|
| 20 (done) | 1962, 2003 | `once` and `delay` state is shared per element, so triggers interfere with each other | Keep state per trigger (closure or key by trigger index) |
| 21 (done) | 1981 | `changed` never fires on nameless inputs or non-form elements | Compare `el.value` directly with strict equality against a sentinel initial value |
| 22 (done) | 1946 | `notempty` never fires | `childNodes.length` |
| 23 (done) | 2028 | `remove` fires only for direct removal, not when an ancestor is removed | Fire from the swap/morph removal path for all descendants with a `remove` trigger; keep the observer for external removals |
| 24 (done) | 140 | `log` prints the payload instead of its arguments | `args.slice(0, -1)` |
| 25 (done) | 393, 2016-2024 | Handler array never emptied; `window`/`document` listeners outlive their element | Clear the array in `deactivateEl`; record cross-target listeners on the owning element and remove them on deactivate and on removal |
| 26 (done) | 1609 | Where `SubmitEvent.submitter` is missing (Safari 14–15.3), the fallback stores `e.target`, so a click on an icon or `<span>` inside a submit button drops the button's name and value; buttons swapped in later are not tracked at all | One delegated `click` listener on the form that stores `e.target.closest('button, input[type="submit"]')` |

Tests: `click once, mouseover`; two delayed triggers; `keyup changed` on a
nameless input; swap out a subtree containing `remove`, `outside` and
`windowScroll` triggers and assert nothing fires afterwards; submit through a
`<span>` inside a named submit button with `SubmitEvent.prototype.submitter`
deleted to force the fallback.

## Phase 5 — Design changes

Each of these is a separate change to scope before implementing. As a fork,
fix rather than document wherever both are possible.

- [x] **Command lookup** (1701): drop the `window[command]` fallback and make
      `FUNCS` prototype-free, so attribute injection cannot call `eval`.
      **(behaviour change)** — the changelog points to `twinspark.func()`
      (2103), which already registers commands.
- [x] **Error handling**: allow swapping non-2xx bodies (opt-in per status or
      via a response header); separate swap errors from transport errors;
      route action errors through `ERR`; throw `Error` objects, not strings
      (1321).
- [x] **Request timeout**: per-element override (`ts-req-timeout`) on top of
      the global `data-timeout` (3 s). The `fetch` move is now in phase 1.
- [x] **History storage**: store on `pagehide` instead of `beforeunload`
      (keeps bfcache eligible); keep the reload fallback from item 17.
      Measured 2026-12-09 (item 28): after a real navigation away from a
      pushed page, Back restores the stored page only some of the time (3 of
      8 runs on upstream's code, 6 or 7 of 8 on ours; headless Chrome, page
      served with `no-store`). The page is written to IndexedDB during
      `beforeunload`, which does not wait for the write. Find a way to store
      which does not race with unload.
      Done 2026-12-09: the page being left is also written to
      `sessionStorage`, which is synchronous, on `pagehide`, and read from
      there first. Confirmed cause: in the runs which failed nothing had
      been written to IndexedDB. After: 22 of 22.
- [x] **Debug logging** (275): gate `console.debug` behind `data-debug`.
- [x] **Morph performance** (992, 1000): compute id sets once per pass instead
      of per sibling per reply node.
- [x] **Target modifiers**: fix `parent` (matches self) and `child`/`sibling`
      (match any descendant). **(behaviour change)**
      `parent` is done (2026-12-09). `child` and `sibling` stay as they
      are (decided 2026-12-09): the docs describe exactly what they do ("searches
      downwards from the current element", "from the parent element"), and
      the examples depend on it (`sibling .primary` in the push example
      targets an element inside a sibling, not a sibling).
- [x] **Action parser** (1788): treat all whitespace as a separator; report
      unclosed quotes.

## After the plan

- [x] **dist** (2026-12-09): `dist/twinspark.min.js` was still upstream's
      build. The `dist` job of CI builds it on every pull request and
      commits it to the branch when it has changed.

## Decisions (2026-11-27)

- **Fork, not upstream pull requests.** Behaviour changes ship with a
  changelog entry, with no opt-in flag or compatibility shim. Keeping one
  finding per commit still lets plain bug fixes go upstream later.
- **Repository (2026-12-09): `timayz/twinspark-js`**, a standalone public
  repository with upstream's history, not a GitHub fork. Same rules as
  `timayz/timada`: `main` takes squash-merged pull requests only, no force
  push, no deletion.
- **Browsers: at least those with both `fetch` and `replaceChildren`**:
  Chrome/Edge 86, Firefox 78, Safari 14 (macOS and iOS) and Samsung
  Internet 14. IE and Opera Mini are out. `replaceChildren`
  (`ts-swap="inner"`, 1154) sets the floor; `fetch` is older in every
  browser.
  - No fallbacks for anything older; fixes may use anything the floor has.
  - Language: ES2020 at most. Firefox 78 lacks `??=`, `||=` and
    `Promise.any`, and none of the floor browsers has `.at()`. Phase 0 makes
    the build reject newer syntax.
  - `fetch` and `AbortController` (Chrome 66, Firefox 57, Safari 12.1) are
    both below the floor, so the transport moves to `fetch` with no XHR
    fallback, at the start of phase 1.
  - Web APIs above the floor, so avoid or guard: `AbortSignal.timeout()` and
    `AbortSignal.any()` (Safari 16 and 17.4); `PerformanceNavigationTiming`
    (Safari 15), so item 19 keeps its fallback; `SubmitEvent.submitter`
    (Safari 15.4), whose existing fallback is incomplete (item 26).
  - Tests run in current Chrome only, so they cannot catch a floor
    violation. Firefox and WebKit runs would at least catch engine
    differences.
