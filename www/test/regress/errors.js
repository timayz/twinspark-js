/* Errors */

// Collects what is given to the error handler while `fn` runs. There is no way
// to get a current handler, so a copy of the default one is put back.
async function regressErrors(fn) {
  var errors = [];
  twinspark.setERR((...args) => errors.push(args));
  try {
    await fn();
  } finally {
    twinspark.setERR(console.error.bind(console, 'TwinSpark error:'));
  }
  return errors;
}


XHRMock.get('/regress/swap-error', {body: '<p>done</p>'});

regress('failed swap is reported as such, with its response', async (box, t) => {
  mount(box, '<a href="/regress/swap-error" ts-req ts-req-selector=".missing">go</a>');
  var el = box.querySelector('a');
  var details = [];
  el.addEventListener('ts-req-error', e => details.push(e.detail));

  var errors = await regressErrors(async () => {
    el.click();
    await waitFor(() => details.length);
  });

  t.eq('ts-req-error is sent', details.length, 1);
  var detail = details[0] || {};
  t.eq('response is the response', detail.response && detail.response.status, 200);
  t.assert('exception is an Error', detail.exception instanceof Error);
  t.eq('error handler is called', errors.length, 1);
  t.eq('with a message about swapping', errors[0] && errors[0][0], 'Error swapping response');
  t.assert('aria-busy is removed', !el.hasAttribute('aria-busy'));
});


regress('request which can not be made is reported', async (box, t) => {
  mount(box, '<a href="/regress/swap-error" ts-req ts-target="#regress-nowhere">go</a>');
  var el = box.querySelector('a');
  var details = [];
  var unhandled = 0;
  var onunhandled = _ => unhandled++;
  el.addEventListener('ts-req-error', e => details.push(e.detail));
  window.addEventListener('unhandledrejection', onunhandled);

  var errors = await regressErrors(async () => {
    el.click();
    await t.delay(100);
  });
  window.removeEventListener('unhandledrejection', onunhandled);

  t.eq('ts-req-error is sent', details.length, 1);
  t.assert('exception is an Error', details[0] && details[0].exception instanceof Error);
  t.eq('error handler is called', errors.length, 1);
  t.eq('nothing is left unhandled', unhandled, 0);
  t.assert('element is not busy', !el.hasAttribute('aria-busy'));
});


XHRMock.get('/regress/batch-short', {body: '<p>only one</p>'});

regress('response with too few elements for a batch is an Error', async (box, t) => {
  mount(box, `
    <a href="#" ts-req-batch="/regress/batch-short" ts-trigger="click">one</a>
    <a href="#" ts-req-batch="/regress/batch-short" ts-trigger="click">two</a>`);
  var details = [];
  box.addEventListener('ts-req-error', e => details.push(e.detail));

  await regressErrors(async () => {
    box.querySelectorAll('a').forEach(a => a.click());
    await waitFor(() => details.length == 2);
  });

  t.eq('ts-req-error is sent to both', details.length, 2);
  var exception = details[0] && details[0].exception;
  t.assert('exception is an Error', exception instanceof Error);
  t.assert('with a message',
           exception && /needs at least 2 elements, but 1 were returned/.test(exception.message));
});


twinspark.func({regressthrow: function(o) { throw Error('thrown by a command'); }});

regress('error in an action is reported', async (box, t) => {
  mount(box, '<a href="#" ts-action="prevent, regressthrow, class+ after">go</a>');
  var el = box.querySelector('a');
  var unhandled = 0;
  var onunhandled = _ => unhandled++;
  window.addEventListener('unhandledrejection', onunhandled);

  var errors = await regressErrors(async () => {
    el.click();
    await t.delay(100);
  });
  window.removeEventListener('unhandledrejection', onunhandled);

  t.eq('error handler is called', errors.length, 1);
  var args = errors[0] || [];
  t.eq('with a message', args[0], 'Error in action');
  t.eq('the action', args[1], 'prevent, regressthrow, class+ after');
  t.assert('and the error', args[2] instanceof Error && args[2].message == 'thrown by a command');
  t.eq('nothing is left unhandled', unhandled, 0);
  t.eq('the rest of the action is not run', el.className, '');
});


XHRMock.get('/regress/before-error', {body: '<a>done</a>'});

regress('error in ts-req-before stops the request', async (box, t) => {
  mount(box, '<a href="/regress/before-error" ts-req ts-req-before="regressthrow">go</a>');
  var el = box.querySelector('a');
  var unhandled = 0;
  var onunhandled = _ => unhandled++;
  window.addEventListener('unhandledrejection', onunhandled);

  var errors = await regressErrors(async () => {
    el.click();
    await t.delay(100);
  });
  window.removeEventListener('unhandledrejection', onunhandled);

  t.eq('error handler is called', errors.length, 1);
  t.eq('request is not made', el.textContent, 'go');
  t.eq('nothing is left unhandled', unhandled, 0);
  t.assert('element is not busy', !el.hasAttribute('aria-busy'));
});
