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
