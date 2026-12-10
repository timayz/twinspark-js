/* Settings: `data-*` attributes of twinspark's script */

XHRMock.get('/regress/config', XHRMock.delay({body: '<p id="regress-config">done</p>'}, 50));

regress('data-active-class', async (box, t) => {
  var doc = await frame(box, {'active-class': 'busy'}, `
    <a href="/regress/config" ts-req ts-target="#regress-config">go</a>
    <p id="regress-config">waiting</p>`);
  var el = doc.querySelector('a');
  el.click();
  await waitFor(() => el.hasAttribute('aria-busy'));
  t.eq('class during the request', el.className, 'busy');
  await waitFor(() => !el.hasAttribute('aria-busy'));
  t.eq('swapped', doc.querySelector('p').textContent, 'done');
  t.eq('class after the request', el.className, '');
});

XHRMock.get('/regress/config-insert', {
  body: '<p id="regress-config"><b id="regress-config-new">done</b></p>'});

regress('data-insert-class', async (box, t) => {
  var doc = await frame(box, {'insert-class': 'fresh'}, `
    <a href="/regress/config-insert" ts-req ts-target="#regress-config">go</a>
    <p id="regress-config">waiting</p>`);
  // the class is there only for a moment after an element is inserted
  var seen = [];
  new MutationObserver(records => records.forEach(r => {
    r.addedNodes.forEach(node => {
      if (node.nodeType != 1) return;
      [node, ...node.querySelectorAll('*')].forEach(el => seen.push(...el.classList));
    });
  })).observe(doc.body, {childList: true, subtree: true});
  doc.querySelector('a').click();
  await waitFor(() => doc.querySelector('p').textContent == 'done');
  await t.delay(50);
  t.eq('classes of inserted elements', [...new Set(seen)].join(' '), 'fresh');
});


XHRMock.get('/regress/never', () => new Promise(() => {}));

regress('data-timeout: request without a response times out', async (box, t) => {
  var doc = await frame(box, {timeout: 100}, '<a href="/regress/never" ts-req>go</a>');
  var el = doc.querySelector('a');
  var errors = [];
  el.addEventListener('ts-req-error', e => errors.push(e.detail.response));
  var start = performance.now();
  el.click();
  await waitFor(() => errors.length);
  var took = performance.now() - start;
  t.eq('ts-req-error is sent', errors.length, 1);
  t.eq('error kind', errors[0] && errors[0].error, 'timeout');
  t.assert(`after about 100ms (${took | 0}ms)`, took >= 100 && took < 1000);
  t.assert('aria-busy is removed', !el.hasAttribute('aria-busy'));
});


regress('data-debug: debug messages are logged only when asked for', async (box, t) => {
  var html = '<a href="/regress/config" ts-req ts-target="#regress-config">go</a>' +
      '<p id="regress-config">waiting</p>';
  var run = async attrs => {
    var count = 0;
    var doc = await frame(box, attrs, html, win => {
      win.console.debug = () => count++;
    });
    doc.querySelector('a').click();
    await waitFor(() => doc.querySelector('p').textContent == 'done');
    return count;
  };

  t.eq('by default', await run({}), 0);
  t.assert('with data-debug', await run({debug: ''}) > 0);
});
