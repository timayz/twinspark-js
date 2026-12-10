/* Swapping */

XHRMock.get('/regress/push-missing', {body: `
  <p class="main">main</p>
  <p ts-swap-push="#regress-push-missing">nowhere to go</p>
  <p id="regress-push-ok" ts-swap-push="#regress-push-ok">
    <span ts-trigger="load" ts-action="class+ activated">pushed</span>
  </p>`});

regress('failed push swap does not break other swaps', async (box, t) => {
  mount(box, `
    <p class="main"><a href="/regress/push-missing" ts-req ts-target="parent p">go</a></p>
    <p id="regress-push-ok">waiting</p>`);
  var errors = 0;
  // origin is replaced by the swap, so the event does not reach `box`
  box.querySelector('a').addEventListener('ts-req-error', _ => errors++);
  box.querySelector('a').click();
  await t.delay(200);
  t.eq('main swap is done', box.querySelector('.main').textContent, 'main');
  var pushed = box.querySelector('#regress-push-ok span');
  t.assert('later push swap is done', !!pushed);
  // `load` is triggered when a browser is idle
  await waitFor(() => pushed && pushed.classList.contains('activated'));
  t.assert('later push swap is activated',
           pushed && pushed.classList.contains('activated'));
  t.eq('no ts-req-error', errors, 0);
});


XHRMock.get('/regress/header-missing', {
  body: '<p class="main">main</p><p class="two">two swapped</p>',
  headers: {'ts-swap-push': 'replace: #regress-header-missing <= .two, ' +
                            'replace: #regress-header-ok <= .two'}});

regress('failed header swap does not break other swaps', async (box, t) => {
  mount(box, `
    <p class="main"><a href="/regress/header-missing" ts-req ts-target="parent p">go</a></p>
    <p id="regress-header-ok">waiting</p>`);
  var errors = 0;
  // origin is replaced by the swap, so the event does not reach `box`
  box.querySelector('a').addEventListener('ts-req-error', _ => errors++);
  box.querySelector('a').click();
  await t.delay(200);
  t.eq('main swap is done', box.querySelector('.main').textContent, 'main');
  t.eq('later header swap is done', box.querySelector('.two').textContent, 'two swapped');
  t.eq('no ts-req-error', errors, 0);
});


XHRMock.get('/regress/header-morph', {
  body: '<p class="main">main</p><p class="two">two morphed</p>',
  headers: {'ts-swap-push': 'morph-all: #regress-header-morph <= .two'}});

regress('ts-swap-push header with a strategy which has a hyphen', async (box, t) => {
  mount(box, `
    <p class="main"><a href="/regress/header-morph" ts-req ts-target="parent p">go</a></p>
    <p id="regress-header-morph">waiting</p>`);
  var target = box.querySelector('#regress-header-morph');
  box.querySelector('a').click();
  await t.delay(200);
  t.eq('content', target.textContent, 'two morphed');
  t.assert('morphed, not replaced', target.isConnected);
});


function regressElement(html) {
  var tpl = document.createElement('template');
  tpl.innerHTML = html.trim();
  return tpl.content.firstChild;
}

regress('morph updates a textarea edited by user', async (box, t) => {
  mount(box, '<div><textarea name="a">hello</textarea><textarea name="b">hello</textarea></div>');
  var [a, b] = box.querySelectorAll('textarea');
  a.value = 'edited';
  b.value = 'edited';
  twinspark.morph(box.firstChild, regressElement(
    '<div><textarea name="a">hello</textarea><textarea name="b">from server</textarea></div>'));
  t.eq('same text from server', a.value, 'hello');
  t.eq('new text from server', b.value, 'from server');
  t.assert('no value attribute', !a.hasAttribute('value') && !b.hasAttribute('value'));
});


XHRMock.get('/regress/settle-root', {
  body: '<p id="regress-settle" class="new">done</p>'});

regress('target with the same id is settled, not inserted', async (box, t) => {
  mount(box, `
    <a href="/regress/settle-root" ts-req ts-target="#regress-settle">go</a>
    <p id="regress-settle" class="old">waiting</p>`);
  // classes at the moment an element is put on a page
  var inserted;
  new MutationObserver(records => records.forEach(r => {
    r.addedNodes.forEach(node => {
      if (node.id == 'regress-settle') inserted = node.className;
    });
  })).observe(box, {childList: true});
  box.querySelector('a').click();
  await waitFor(() => inserted !== undefined);
  t.eq('inserted with the old class', inserted, 'old');
  await t.delay(100);
  t.eq('then gets the new one', box.querySelector('p').className, 'new');
});


XHRMock.get('/regress/settle-quote', {
  body: `<p class="quote"><b id="regress-it's">done</b></p>`});

regress('id with a quote in a response', async (box, t) => {
  mount(box, `
    <a href="/regress/settle-quote" ts-req ts-target="sibling .quote">go</a>
    <p class="quote">waiting</p>`);
  box.querySelector('a').click();
  await t.delay(100);
  t.eq(box.querySelector('p').textContent, 'done');
});


(function() {
  var n = 0;
  window.regressLoads = {};
  twinspark.func({regressload: function(key, o) {
    regressLoads[key] = (regressLoads[key] || 0) + 1;
  }});

  var item = key => `<span ts-trigger="load" ts-action="regressload ${key}">${key}</span>`;
  XHRMock.get('/regress/morph-load', (req, res) => {
    n++;
    return res.status(200).body(`
      <div id="regress-morph-load">
        <a href="/regress/morph-load" ts-req ts-swap="morph" ts-target="#regress-morph-load">go</a>
        ${item('first')}${n > 1 ? item('second') : ''}
      </div>`);
  });
})();

regress('morph triggers "load" of an inserted element once', async (box, t) => {
  mount(box, `
    <div id="regress-morph-load">
      <a href="/regress/morph-load" ts-req ts-swap="morph" ts-target="#regress-morph-load">go</a>
    </div>`);
  box.querySelector('a').click();
  await t.delay(300);
  t.eq('inserted element', regressLoads.first, 1);

  box.querySelector('a').click();
  await t.delay(300);
  // as with any other swap, an element which is in a response is loaded again
  t.eq('element which was there', regressLoads.first, 2);
  t.eq('another inserted element', regressLoads.second, 1);
});
