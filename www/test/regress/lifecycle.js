/* Request lifecycle */

XHRMock.get('/regress/network-error', () => Promise.reject(new Error('network error')));

regress('network error settles the request', async (box, t) => {
  mount(box, '<a href="/regress/network-error" ts-req>go</a>');
  var el = box.querySelector('a');
  var errors = [];
  el.addEventListener('ts-req-error', e => errors.push(e.detail.response));
  el.click();
  await waitFor(() => errors.length);
  await waitFor(() => !el.hasAttribute('aria-busy'));
  t.eq('ts-req-error is sent', errors.length, 1);
  t.eq('error kind', errors[0] && errors[0].error, 'network');
  t.eq('status', errors[0] && errors[0].status, 0);
  t.assert('aria-busy is removed', !el.hasAttribute('aria-busy'));
  t.assert('active class is removed', !el.classList.contains('ts-active'));
});


XHRMock.get('/regress/status-500', {status: 500, body: '<p>oops</p>'});

regress('non-2xx response is an error and is not swapped', async (box, t) => {
  mount(box, '<a href="/regress/status-500" ts-req>go</a>');
  var el = box.querySelector('a');
  var errors = [];
  el.addEventListener('ts-req-error', e => errors.push(e.detail.response));
  el.click();
  await waitFor(() => errors.length);
  await waitFor(() => !el.hasAttribute('aria-busy'));
  t.eq('ts-req-error is sent', errors.length, 1);
  t.eq('status', errors[0] && errors[0].status, 500);
  t.eq('content', errors[0] && errors[0].content, '<p>oops</p>');
  t.eq('not swapped', el.textContent, 'go');
  t.assert('aria-busy is removed', !el.hasAttribute('aria-busy'));
});


(function() {
  var n = 0;
  XHRMock.get('/regress/last', XHRMock.delay((req, res) => {
    return res.status(200).body(`<a href="/regress/last" ts-req>response ${++n}</a>`);
  }, 100));
})();

regress('strategy "last" aborts the active request silently', async (box, t) => {
  mount(box, '<a href="/regress/last" ts-req ts-req-strategy="last">go</a>');
  var el = box.querySelector('a');
  var errors = 0;
  box.addEventListener('ts-req-error', _ => errors++);
  el.click();
  await t.delay(40);
  el.click();
  await t.delay(40);
  t.assert('still busy after abort', el.hasAttribute('aria-busy'));
  await t.delay(300);
  // the mock still answers an aborted request, so the second one gets 2
  t.eq('only the last response is swapped',
       box.querySelector('a').textContent, 'response 2');
  t.eq('no ts-req-error', errors, 0);
});


(function() {
  var n = 0;
  XHRMock.get('/regress/first', XHRMock.delay((req, res) => {
    return res.status(200).body(`<a href="/regress/first" ts-req>response ${++n}</a>`);
  }, 100));
})();

regress('strategy "first" drops requests while one is active', async (box, t) => {
  mount(box, '<a href="/regress/first" ts-req ts-req-strategy="first">go</a>');
  var el = box.querySelector('a');
  el.click();
  await t.delay(40);
  el.click();
  await t.delay(300);
  t.eq(box.querySelector('a').textContent, 'response 1');
});


XHRMock.post('/regress/post', (req, res) => {
  return res.status(200).body(
    `<form>${req.header('content-type')}|${req.body()}</form>`);
});

regress('POST form is sent urlencoded', async (box, t) => {
  mount(box, `
    <form method="post" action="/regress/post" ts-req>
      <input name="a" value="1"><input name="b" value="x y">
      <button>go</button>
    </form>`);
  box.querySelector('button').click();
  await t.delay(100);
  t.eq(box.querySelector('form').textContent,
       'application/x-www-form-urlencoded|a=1&b=x+y');
});


XHRMock.get('/regress/fetch-opts', (req, res) => {
  return res.status(200).body(
    `<a>${req.init().credentials}|${req.header('accept')}</a>`);
});

regress('req.opts.fetch is passed to fetch', async (box, t) => {
  mount(box, '<a href="/regress/fetch-opts" ts-req>go</a>');
  var el = box.querySelector('a');
  el.addEventListener('ts-req-before', e => {
    e.detail.req.opts.fetch.credentials = 'include';
  });
  el.click();
  await t.delay(100);
  t.eq(box.querySelector('a').textContent, 'include|text/html+partial');
});


XHRMock.get('/regress/headers', {
  body: '<p class="one">one swapped</p><p class="two">two swapped</p>',
  headers: {'ts-swap-push': 'replace: #regress-headers-two <= .two',
            'ts-history': '/regress/headers-pushed'}});

regress('response headers are read', async (box, t) => {
  var prev = location.href;
  mount(box, `
    <p class="one"><a href="/regress/headers" ts-req ts-target="parent p">go</a></p>
    <p id="regress-headers-two">two</p>`);
  box.querySelector('a').click();
  await t.delay(100);
  try {
    t.eq('main swap', box.querySelector('.one').textContent, 'one swapped');
    t.eq('ts-swap-push', box.querySelector('.two').textContent, 'two swapped');
    t.eq('ts-history', location.pathname, '/regress/headers-pushed');
  } finally {
    history.replaceState(null, null, prev);
  }
});


(function() {
  var n = 0;
  XHRMock.get('/regress/overlap', XHRMock.delay((req, res, ms) => {
    return res.status(200).body(`<p id="regress-overlap">${ms}</p>`);
  }, () => ++n % 2 ? 50 : 300));
})();

regress('finished request leaves the state of a newer one alone', async (box, t) => {
  mount(box, `
    <a href="/regress/overlap" ts-req ts-target="#regress-overlap">go</a>
    <p id="regress-overlap">waiting</p>`);
  var el = box.querySelector('a');
  var out = () => box.querySelector('p').textContent;
  el.click();              // answered in 50ms
  await t.delay(20);
  el.click();              // answered in 300ms
  await waitFor(() => out() == '50');
  await t.delay(100);      // let an idle callback run
  t.eq('first response is swapped', out(), '50');
  t.assert('still busy with the second request', el.hasAttribute('aria-busy'));
  t.assert('still has the active class', el.classList.contains('ts-active'));
  await waitFor(() => out() == '300');
  t.eq('second response is swapped', out(), '300');
  t.assert('aria-busy is removed', !el.hasAttribute('aria-busy'));
  t.assert('active class is removed', !el.classList.contains('ts-active'));
});


(function() {
  var n = 0;
  window.regressQueueLog = [];
  XHRMock.get('/regress/queue', (req, res) => {
    var i = ++n;
    regressQueueLog.push('request ' + i);
    // the first response is the slowest
    return new Promise(resolve => setTimeout(() => {
      regressQueueLog.push('response ' + i);
      resolve(res.status(200).body(`<p id="regress-queue">${i}</p>`));
    }, i == 1 ? 200 : 20));
  });
})();

regress('strategy "queue" sends a request after the previous one is done', async (box, t) => {
  mount(box, `
    <a href="/regress/queue" ts-req ts-target="#regress-queue">go</a>
    <p id="regress-queue">waiting</p>`);
  var el = box.querySelector('a');
  el.click();
  await t.delay(30);
  el.click();
  await t.delay(30);
  el.click();
  await waitFor(() => regressQueueLog.length == 6);
  t.eq('order', regressQueueLog.join(', '),
       'request 1, response 1, request 2, response 2, request 3, response 3');
  t.eq('last response is shown', box.querySelector('p').textContent, '3');
  await waitFor(() => !el.hasAttribute('aria-busy'));
  t.assert('aria-busy is removed', !el.hasAttribute('aria-busy'));
});


XHRMock.get('/regress/action-req', {body: '<a>done</a>'});

regress('action "req" works with only a URL', async (box, t) => {
  mount(box, '<a href="#" ts-action="prevent, req /regress/action-req">go</a>');
  box.querySelector('a').click();
  await t.delay(100);
  t.eq(box.querySelector('a').textContent, 'done');
});


XHRMock.get('/regress/no-event', {body: '<a>done</a>'});

regress('request made from JS without an event', async (box, t) => {
  mount(box, '<a href="/regress/no-event">go</a>');
  var el = box.querySelector('a');
  var target;
  el.addEventListener('ts-req-before', e => target = e.detail.originalTarget);
  await twinspark.executeReqs(twinspark.makeReq(el, null, false));
  t.eq('swapped', box.querySelector('a').textContent, 'done');
  t.eq('originalTarget', target, undefined);
});


XHRMock.get('/regress/origin', (req, res) => {
  return res.status(200).body(`<p id="regress-origin">${req.header('ts-origin')}</p>`);
});

regress('TS-Origin of an element with several classes', async (box, t) => {
  mount(box, `
    <a class="one two  three" href="/regress/origin" ts-req ts-target="#regress-origin">go</a>
    <p id="regress-origin">waiting</p>`);
  box.querySelector('a').click();
  await t.delay(100);
  t.eq(box.querySelector('p').textContent, 'a.one.two.three');
});

regress('request from an SVG element', async (box, t) => {
  mount(box, `
    <svg class="one two" ts-req="/regress/origin" ts-target="#regress-origin"
         ts-trigger="click" width="10" height="10"></svg>
    <p id="regress-origin">waiting</p>`);
  box.querySelector('svg').dispatchEvent(new Event('click', {bubbles: true}));
  await t.delay(100);
  t.eq(box.querySelector('p').textContent, 'svg.one.two');
});


XHRMock.get(/^\/regress\/fragment/, (req, res) => {
  return res.status(200).body(`<p id="regress-fragment">${req.url()}</p>`);
});

regress('request to a URL with a fragment', async (box, t) => {
  mount(box, `
    <a href="/regress/fragment?x=1#section" ts-req ts-data="a=1"
       ts-target="#regress-fragment">go</a>
    <p id="regress-fragment">waiting</p>`);
  box.querySelector('a').click();
  await t.delay(100);
  t.assert('only the target is swapped', box.isConnected);
  t.eq('data is in the query string, fragment is not sent',
       box.querySelector('p').textContent, '/regress/fragment?x=1&a=1');
});


XHRMock.get('/regress/timeout-never', () => new Promise(() => {}));
XHRMock.get('/regress/timeout-slow', XHRMock.delay({body: '<a>done</a>'}, 300));

regress('ts-req-timeout sets the timeout of a request', async (box, t) => {
  mount(box, '<a href="/regress/timeout-never" ts-req ts-req-timeout="100">go</a>');
  var el = box.querySelector('a');
  var errors = [];
  el.addEventListener('ts-req-error', e => errors.push(e.detail.response));
  var start = performance.now();
  el.click();
  await waitFor(() => errors.length);
  var took = performance.now() - start;
  t.eq('error kind', errors[0] && errors[0].error, 'timeout');
  t.assert(`after about 100ms (${took | 0}ms)`, took >= 100 && took < 1000);
});

regress('ts-req-timeout can be longer than the default', async (box, t) => {
  // default is 100ms here, and a response takes 300ms
  var doc = await frame(box, {timeout: 100},
                        '<a href="/regress/timeout-slow" ts-req ts-req-timeout="2s">go</a>');
  var errors = 0;
  doc.querySelector('a').addEventListener('ts-req-error', _ => errors++);
  doc.querySelector('a').click();
  await waitFor(() => doc.querySelector('a').textContent == 'done' || errors);
  t.eq('no timeout', errors, 0);
  t.eq('swapped', doc.querySelector('a').textContent, 'done');
});
