/* Triggers and actions */

regress('action "log" prints its arguments', async (box, t) => {
  mount(box, '<a href="#" ts-action="prevent, log hello world">go</a>');
  var logged = [];
  var log = console.log;
  console.log = (...args) => logged.push(args);
  try {
    box.querySelector('a').click();
    await t.delay(50);
  } finally {
    console.log = log;
  }
  t.eq('logged once', logged.length, 1);
  t.eq('arguments', JSON.stringify(logged[0]), '["hello","world"]');
});


regress('triggers "empty" and "notempty"', async (box, t) => {
  mount(box, `
    <div ts-trigger="notempty" ts-action="class+ filled"></div>
    <div ts-trigger="empty" ts-action="class+ emptied"><b>child</b></div>`);
  var [filled, emptied] = box.querySelectorAll('div');

  filled.append(document.createElement('b'));
  emptied.append(document.createElement('i'));
  await t.delay(50);
  t.eq('"notempty" when a child is added', filled.className, 'filled');
  t.eq('no "empty" when a child is added', emptied.className, '');

  emptied.replaceChildren();
  await t.delay(50);
  t.eq('"empty" when the last child is removed', emptied.className, 'emptied');
});
