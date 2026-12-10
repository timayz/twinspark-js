/* History */

XHRMock.get(/^\/regress\/history-query/, {body: '<form id="regress-history-query">done</form>'});

regress('pushed URL keeps the query string of a GET form', async (box, t) => {
  var prev = location.href;
  mount(box, `
    <form id="regress-history-query" method="get" action="/regress/history-query" ts-req ts-req-history>
      <input name="a" value="1">
      <button>go</button>
    </form>`);
  box.querySelector('button').click();
  await t.delay(100);
  try {
    t.eq('path', location.pathname, '/regress/history-query');
    t.eq('query string', location.search, '?a=1');
  } finally {
    history.replaceState(null, null, prev);
  }
});


XHRMock.get('/regress/history-snapshot', {body: '<p id="regress-history-snapshot">done</p>'});

regress('page is stored in history without the busy state', async (box, t) => {
  var prev = location.href;
  mount(box, `
    <a href="/regress/history-snapshot" ts-req ts-req-history
       ts-target="#regress-history-snapshot">go</a>
    <p id="regress-history-snapshot">waiting</p>`);
  var el = box.querySelector('a');
  var busy, active;
  // the page is stored right before this event
  var onpush = _ => {
    busy = el.hasAttribute('aria-busy');
    active = el.classList.contains('ts-active');
  };
  window.addEventListener('ts-pushstate', onpush);
  el.click();
  await waitFor(() => busy !== undefined);
  try {
    t.eq('aria-busy when stored', busy, false);
    t.eq('active class when stored', active, false);
  } finally {
    window.removeEventListener('ts-pushstate', onpush);
    history.replaceState(null, null, prev);
  }
});


XHRMock.get(/^\/regress\/history-fragment/, {body: '<a>done</a>'});

regress('pushed URL keeps the fragment', async (box, t) => {
  var prev = location.href;
  mount(box, `
    <a href="/regress/history-fragment?x=1#section" ts-req ts-req-history ts-data="a=1">go</a>`);
  box.querySelector('a').click();
  await t.delay(100);
  try {
    t.eq(location.pathname + location.search + location.hash,
         '/regress/history-fragment?x=1&a=1#section');
  } finally {
    history.replaceState(null, null, prev);
  }
});


regress('twinspark loads in a browser without performance.navigation', async (box, t) => {
  var doc = await frame(box, {}, '', win => {
    Object.defineProperty(win.performance, 'navigation', {value: undefined});
  });
  var win = doc.defaultView;
  t.eq('performance.navigation', win.performance.navigation, undefined);
  t.assert('twinspark is there', !!win.twinspark);
});


// Pages for tests of Back and Forward, which run in an iframe not to navigate
// the page with tests. `name` makes URLs, and so stored pages, of a test its own.
function regressHistoryPage(name, page, next) {
  var link = next ?
      `<a href="/regress/${name}-${next}" ts-req ts-req-history ts-target="#page">next</a>` : '';
  return `<div id="page"><b>${page}</b> ${link}</div>`;
}

function regressHistoryMock(name) {
  XHRMock.get(`/regress/${name}-one`, {body: regressHistoryPage(name, 'one', 'two')});
  XHRMock.get(`/regress/${name}-two`, {body: regressHistoryPage(name, 'two')});
}

regressHistoryMock('forward');

regress('Back and Forward restore pushed pages', async (box, t) => {
  var doc = await frame(box, {history: 20}, regressHistoryPage('forward', 'start', 'one'));
  var win = doc.defaultView;
  var shown = () => doc.querySelector('b').textContent;
  var path = () => win.location.pathname;

  doc.querySelector('a').click();
  await waitFor(() => shown() == 'one');
  doc.querySelector('a').click();
  await waitFor(() => shown() == 'two');
  t.eq('pushed twice', path(), '/regress/forward-two');

  win.history.back();
  await waitFor(() => shown() == 'one');
  t.eq('back', shown() + ' at ' + path(), 'one at /regress/forward-one');

  win.history.forward();
  await waitFor(() => shown() == 'two', 500);
  t.eq('forward', shown() + ' at ' + path(), 'two at /regress/forward-two');

  win.history.back();
  await waitFor(() => shown() == 'one');
  win.history.back();
  await waitFor(() => shown() == 'start');
  t.eq('back to the first page', shown(), 'start');

  win.history.forward();
  await waitFor(() => shown() == 'one', 500);
  t.eq('forward from the first page', shown() + ' at ' + path(), 'one at /regress/forward-one');
  t.assert('restored page is activated', !!doc.querySelector('a'));
  doc.querySelector('a').click();
  await waitFor(() => shown() == 'two' && path() == '/regress/forward-two');
  t.eq('and works', shown() + ' at ' + path(), 'two at /regress/forward-two');
});


regressHistoryMock('hash');

regress('Back from a fragment of a pushed page leaves it as it is', async (box, t) => {
  var doc = await frame(box, {history: 20}, regressHistoryPage('hash', 'start', 'one'));
  var win = doc.defaultView;
  var shown = () => doc.querySelector('b').textContent;

  doc.querySelector('a').click();
  await waitFor(() => shown() == 'one');
  doc.querySelector('b').textContent = 'changed by user';
  win.location.hash = '#somewhere';
  await t.delay(50);
  win.history.back();
  await waitFor(() => win.location.hash == '');
  await t.delay(200);
  t.eq('fragment is gone', win.location.pathname + win.location.hash, '/regress/hash-one');
  t.eq('page is not restored from history', shown(), 'changed by user');
});


regressHistoryMock('missing');

regress('Back to a page which is not stored anymore reloads it', async (box, t) => {
  // only one page is stored, so the first one is gone after the second push
  var doc = await frame(box, {history: 1}, regressHistoryPage('missing', 'start', 'one'));
  var win = doc.defaultView;
  var iframe = win.frameElement;
  var shown = () => doc.querySelector('b').textContent;

  doc.querySelector('a').click();
  await waitFor(() => shown() == 'one');
  doc.querySelector('a').click();
  await waitFor(() => shown() == 'two');

  win.history.back();
  await waitFor(() => shown() == 'one');
  t.eq('back to a stored page', shown(), 'one');

  var loaded = new Promise(resolve => iframe.addEventListener('load', resolve, {once: true}));
  win.history.back();
  await Promise.race([loaded, t.delay(1000)]);
  t.assert('page is loaded again', iframe.contentDocument !== doc);
  t.assert('from its URL',
           iframe.contentWindow.location.pathname.endsWith('/test/regress/frame.html'));
});


XHRMock.get('/regress/title-one', {
  body: regressHistoryPage('title', 'one', 'two'),
  headers: {'ts-title': 'One'}});
XHRMock.get('/regress/title-two', {
  body: '<title>Two</title>' + regressHistoryPage('title', 'two')});

regress('title is set for a pushed page and restored with it', async (box, t) => {
  var doc = await frame(box, {history: 20}, regressHistoryPage('title', 'start', 'one'));
  var win = doc.defaultView;
  var shown = () => doc.querySelector('b').textContent;
  var start = doc.title;

  doc.querySelector('a').click();
  await waitFor(() => shown() == 'one');
  t.eq('from ts-title header', doc.title, 'One');
  doc.querySelector('a').click();
  await waitFor(() => shown() == 'two');
  t.eq('from <title> of a response', doc.title, 'Two');

  win.history.back();
  await waitFor(() => shown() == 'one');
  t.eq('back', doc.title, 'One');
  win.history.back();
  await waitFor(() => shown() == 'start');
  t.eq('back to the first page', doc.title, start);
  win.history.forward();
  await waitFor(() => shown() == 'one');
  t.eq('forward', doc.title, 'One');
});


XHRMock.get('/regress/title-replace', {
  body: '<a>done</a>',
  headers: {'ts-title': 'Replaced'}});

regress('title is set when URL is replaced', async (box, t) => {
  var doc = await frame(box, {history: 20},
                        '<a href="/regress/title-replace" ts-req ts-req-history="replace">go</a>');
  doc.querySelector('a').click();
  await waitFor(() => doc.querySelector('a').textContent == 'done');
  t.eq('url', doc.defaultView.location.pathname, '/regress/title-replace');
  t.eq('title', doc.title, 'Replaced');
});


// Pages twinspark has stored for Back and Forward, oldest first
function regressStoredPages() {
  return new Promise(resolve => {
    var open = indexedDB.open('twinspark', 1);
    open.onsuccess = () => {
      var req = open.result.transaction('twinspark').objectStore('twinspark')
          .index('time').getAll();
      req.onsuccess = () => {
        open.result.close();
        resolve(req.result);
      };
    };
  });
}

function regressStorePages(pages) {
  return new Promise(resolve => {
    var open = indexedDB.open('twinspark', 1);
    open.onsuccess = () => {
      var tx = open.result.transaction('twinspark', 'readwrite');
      pages.forEach(page => tx.objectStore('twinspark').put(page));
      tx.oncomplete = () => {
        open.result.close();
        resolve();
      };
    };
  });
}

XHRMock.get('/regress/limit-one', {body: '<b id="regress-limit-one">one</b>'});
XHRMock.get('/regress/limit-two', {body: '<b id="regress-limit-two">two</b>'});

regress('pages pushed in a row do not push each other out of storage', async (box, t) => {
  var doc = await frame(box, {history: 2}, `
    <a href="/regress/limit-one" ts-req ts-req-history ts-target="#regress-limit-one">one</a>
    <a href="/regress/limit-two" ts-req ts-req-history ts-target="#regress-limit-two">two</a>
    <b id="regress-limit-one">waiting</b>
    <b id="regress-limit-two">waiting</b>`);
  var old = [];
  for (var i = 0; i < 10; i++) {
    old.push({url: '/regress/limit-old-' + i, html: 'old', time: i});
  }
  await regressStorePages(old);

  // two pushes one right after another
  doc.querySelectorAll('a').forEach(a => a.click());
  await waitFor(() => doc.defaultView.location.pathname == '/regress/limit-two');
  await t.delay(300);

  // both could be stored in the same millisecond, so the order is not known
  var stored = (await regressStoredPages()).map(page => page.url).sort();
  t.eq('pages which were left by those pushes are stored', stored.join(', '),
       '/regress/limit-one, /test/regress/frame.html');
});


function regressDeleteStoredPage(url) {
  return new Promise(resolve => {
    var open = indexedDB.open('twinspark', 1);
    open.onsuccess = () => {
      var tx = open.result.transaction('twinspark', 'readwrite');
      tx.objectStore('twinspark').delete(url);
      tx.oncomplete = () => {
        open.result.close();
        resolve();
      };
    };
  });
}

// a URL which is really there, to come back to it after leaving
XHRMock.get('/test/regress/frame.html?left=one', {
  body: '<div id="page"><b>one</b></div>',
  headers: {'ts-title': 'One'}});

regress('page is restored after leaving it for another one and coming back', async (box, t) => {
  var doc = await frame(box, {history: 20}, `
    <div id="page"><b>start</b>
      <a href="/test/regress/frame.html?left=one" ts-req ts-req-history ts-target="#page">next</a>
    </div>`);
  var iframe = doc.defaultView.frameElement;
  var loaded = () => new Promise(resolve => iframe.addEventListener('load', resolve, {once: true}));

  doc.querySelector('a').click();
  await waitFor(() => doc.querySelector('b').textContent == 'one');

  var away = loaded();
  iframe.contentWindow.location.href = '/test/regress/frame.html?away';
  await away;
  // writing to IndexedDB while a page is unloaded works now and then, and
  // this is about what happens when it does not
  await regressDeleteStoredPage('/test/regress/frame.html?left=one');

  var back = loaded();
  iframe.contentWindow.history.back();
  await back;
  t.eq('came back', iframe.contentWindow.location.search, '?left=one');

  // the page as a server gives it: empty
  doc = await frameLoad(iframe, {history: 20}, '');
  await waitFor(() => doc.querySelector('b'));
  t.eq('content', doc.body.textContent.trim(), 'one');
  t.eq('title', doc.title, 'One');
});
