/* Request lifecycle */

XHRMock.get('/regress/network-error', () => Promise.reject(new Error('network error')));

regress.failing('network error settles the request', async (box, t) => {
  mount(box, '<a href="/regress/network-error" ts-req>go</a>');
  var el = box.querySelector('a');
  var errors = 0;
  el.addEventListener('ts-req-error', _ => errors++);
  el.click();
  await t.delay(200);
  t.eq('ts-req-error is sent', errors, 1);
  t.assert('aria-busy is removed', !el.hasAttribute('aria-busy'));
  t.assert('active class is removed', !el.classList.contains('ts-active'));
});
