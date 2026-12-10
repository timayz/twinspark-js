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
