title: ts-req-timeout
----

# `ts-req-timeout` {.text-center}

How long a request of this element waits for a response, in milliseconds
(`500`) or in seconds (`5s`). Without it a request waits for `data-timeout` of
TwinSpark's script, 3 seconds by default.

```html
<form action="/report" method="post" ts-req ts-req-timeout="30s">
```

When time is out, the request is aborted and `ts-req-error` event is sent,
with `error: "timeout"` in `detail.response`. If requests are
[batched](../ts-req-batch/), the batch waits for the longest timeout among
its elements.
