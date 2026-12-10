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
