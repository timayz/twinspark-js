/* Swapping */

XHRMock.get('/regress/push-missing', {body: `
  <p class="main">main</p>
  <p ts-swap-push="#regress-push-missing">nowhere to go</p>
  <p id="regress-push-ok" ts-swap-push="#regress-push-ok">
    <span ts-trigger="load" ts-action="class+ activated">pushed</span>
  </p>`});

regress.failing('failed push swap does not break other swaps', async (box, t) => {
  mount(box, `
    <p class="main"><a href="/regress/push-missing" ts-req ts-target="parent p">go</a></p>
    <p id="regress-push-ok">waiting</p>`);
  box.querySelector('a').click();
  await t.delay(200);
  t.eq('main swap is done', box.querySelector('.main').textContent, 'main');
  var pushed = box.querySelector('#regress-push-ok span');
  t.assert('later push swap is done', !!pushed);
  t.assert('later push swap is activated',
           pushed && pushed.classList.contains('activated'));
});
