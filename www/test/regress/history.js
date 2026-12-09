/* History */

XHRMock.get(/^\/regress\/history-query/, {body: '<form id="regress-history-query">done</form>'});

regress.failing('pushed URL keeps the query string of a GET form', async (box, t) => {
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
