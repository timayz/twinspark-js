/* Checks that the harness itself works */

XHRMock.get('/regress/smoke', {body: '<p id="smoke">swapped</p>'});

regress('harness: a request is mocked and swapped', async (box, t) => {
  mount(box, '<p id="smoke"><a href="/regress/smoke" ts-req ts-target="parent p">go</a></p>');
  box.querySelector('a').click();
  await t.delay(50);
  t.eq(box.querySelector('#smoke').textContent, 'swapped');
});
