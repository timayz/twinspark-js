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
