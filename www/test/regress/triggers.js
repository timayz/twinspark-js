/* Triggers and actions */

// `regresscount <key>` action counts how many times it was run
window.regressCounts = {};
twinspark.func({regresscount: function(key, o) {
  regressCounts[key] = (regressCounts[key] || 0) + 1;
}});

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


regress('trigger modifier "changed" on an input without a name', async (box, t) => {
  mount(box, `
    <input ts-trigger="keyup changed" ts-action="regresscount changed-text">
    <input type="checkbox" ts-trigger="click changed" ts-action="regresscount changed-checkbox">
    <div ts-trigger="keyup changed" ts-action="regresscount changed-div"></div>`);
  var [text, checkbox] = box.querySelectorAll('input');
  var div = box.querySelector('div');
  var keyup = el => el.dispatchEvent(new Event('keyup'));

  text.value = 'a';
  keyup(text);
  keyup(text);
  text.value = 'ab';
  keyup(text);
  keyup(text);
  await t.delay(50); // actions are not run right away
  t.eq('text input, value changed twice', regressCounts['changed-text'], 2);

  checkbox.click();
  checkbox.dispatchEvent(new Event('click'));
  checkbox.click();
  await t.delay(50);
  t.eq('checkbox, checked changed twice', regressCounts['changed-checkbox'], 2);

  keyup(div);
  keyup(div);
  await t.delay(50);
  t.eq('element without a value, modifier does nothing', regressCounts['changed-div'], 2);
});


regress('"once" of one trigger does not turn off another', async (box, t) => {
  mount(box, '<a href="#" ts-trigger="click once, mouseover" ts-action="prevent, regresscount once">go</a>');
  var el = box.querySelector('a');
  var mouseover = () => el.dispatchEvent(new Event('mouseover'));

  el.click();
  mouseover();
  mouseover();
  el.click();
  await t.delay(50); // actions are not run right away
  t.eq('one click and two mouseovers', regressCounts.once, 3);

  twinspark.activate(box);
  el.click();
  mouseover();
  await t.delay(50);
  t.eq('"once" is still used up after activating again', regressCounts.once, 4);
});

regress('"delay" of one trigger does not cancel another', async (box, t) => {
  mount(box, '<a href="#" ts-trigger="keyup delay 50, mouseover delay 50" ts-action="regresscount delay">go</a>');
  var el = box.querySelector('a');
  el.dispatchEvent(new Event('keyup'));
  el.dispatchEvent(new Event('mouseover'));
  await t.delay(150);
  t.eq('both fire', regressCounts.delay, 2);

  el.dispatchEvent(new Event('keyup'));
  el.dispatchEvent(new Event('keyup'));
  await t.delay(150);
  t.eq('the same trigger is still debounced', regressCounts.delay, 3);
});


XHRMock.post('/regress/submitter', (req, res) => {
  return res.status(200).body(`<p id="regress-submitter">${req.body()}</p>`);
});

// Safari before 15.4 has no `SubmitEvent.submitter`
function regressNoSubmitter(win) {
  delete win.SubmitEvent.prototype.submitter;
}

regress('submit button is sent without SubmitEvent.submitter', async (box, t) => {
  var doc = await frame(box, {}, `
    <form method="post" action="/regress/submitter" ts-req ts-target="#regress-submitter">
      <input name="a" value="1">
      <button name="action" value="save"><span>Save</span></button>
    </form>
    <p id="regress-submitter">waiting</p>`, regressNoSubmitter);
  var out = () => doc.querySelector('p').textContent;

  doc.querySelector('button').click();
  await waitFor(() => out() != 'waiting');
  t.eq('click on a button', out(), 'action=save&a=1');

  doc.querySelector('p').textContent = 'waiting';
  doc.querySelector('span').click();
  await waitFor(() => out() != 'waiting');
  t.eq('click on an element inside a button', out(), 'action=save&a=1');

  doc.querySelector('p').textContent = 'waiting';
  doc.querySelector('form').insertAdjacentHTML(
    'beforeend', '<button name="action" value="remove">Remove</button>');
  doc.querySelector('[value=remove]').click();
  await waitFor(() => out() != 'waiting');
  t.eq('click on a button added later', out(), 'action=remove&a=1');
});


regress('trigger "remove"', async (box, t) => {
  var item = key => `<span ts-trigger="remove" ts-action="regresscount remove-${key}"></span>`;
  mount(box, `
    <div class="direct">${item('direct')}</div>
    <div class="ancestor"><p>${item('ancestor')}</p></div>
    <div class="moved">${item('moved')}</div>
    <div class="swapped"><p>${item('swapped')}</p></div>`);

  box.querySelector('.direct span').remove();
  box.querySelector('.ancestor').remove();
  box.append(box.querySelector('.moved span'));
  box.querySelector('.swapped').innerHTML = '';
  await t.delay(100);
  t.eq('element is removed', regressCounts['remove-direct'], 1);
  t.eq('its ancestor is removed', regressCounts['remove-ancestor'], 1);
  t.eq('element is moved', regressCounts['remove-moved'], undefined);
  t.eq('content of its ancestor is replaced', regressCounts['remove-swapped'], 1);
});


regress('listeners on window and document go away with their element', async (box, t) => {
  mount(box, `
    <div>
      <p ts-trigger="outside" ts-action="regresscount gone-outside"></p>
      <p ts-trigger="windowScroll" ts-action="regresscount gone-scroll"></p>
    </div>`);
  var events = () => {
    document.body.click();
    window.dispatchEvent(new Event('scroll'));
  };

  events();
  await t.delay(50);
  t.eq('"outside" works', regressCounts['gone-outside'], 1);
  t.eq('"windowScroll" works', regressCounts['gone-scroll'], 1);

  twinspark.activate(box);
  twinspark.activate(box);
  events();
  await t.delay(50);
  t.eq('"outside" is not doubled by activating again', regressCounts['gone-outside'], 2);
  t.eq('"windowScroll" is not doubled by activating again', regressCounts['gone-scroll'], 2);

  box.querySelector('div').remove();
  events();
  await t.delay(50);
  t.eq('no "outside" after removal', regressCounts['gone-outside'], 2);
  t.eq('no "windowScroll" after removal', regressCounts['gone-scroll'], 2);
});


regress('only registered commands can be run from ts-action', async (box, t) => {
  mount(box, '<a href="#">go</a>');
  var el = box.querySelector('a');
  var exec = command => {
    try {
      return 'returned ' + twinspark.exec(command, [], {el: el, src: command});
    } catch(e) {
      return 'threw ' + e.message;
    }
  };

  window.regressGlobal = () => 'global was called';
  try {
    t.eq('global function', exec('regressGlobal'), 'threw Unknown action command: regressGlobal');
  } finally {
    delete window.regressGlobal;
  }
  t.eq('method of Object', exec('toString'), 'threw Unknown action command: toString');
  t.eq('constructor', exec('constructor'), 'threw Unknown action command: constructor');

  twinspark.func({regressregistered: o => 'registered was called'});
  t.eq('registered command', exec('regressregistered'), 'returned registered was called');
});


regress('actions are parsed with any whitespace between words', async (box, t) => {
  var parse = s => twinspark.parseAction(s)
      .map(action => action.commands.map(c => [c.name, ...c.args].join(' ')).join(' | '))
      .join(' ; ');

  t.eq('spaces', parse('target "parent p", class+ on; log a  b'),
       'target parent p | class+ on ; log a b');
  t.eq('new lines and tabs', parse('target "parent p",\n\tclass+\ton;\n  log\na\tb\n'),
       'target parent p | class+ on ; log a b');
  t.eq('whitespace in quotes is kept', parse('log "a\tb\nc"'), 'log a\tb\nc');
});

regress('unclosed quote in an action is reported', async (box, t) => {
  var errors = [];
  var parsed;
  // there is no way to get a current handler, this one is like the default
  twinspark.setERR((...args) => errors.push(args.join(' ')));
  try {
    parsed = twinspark.parseAction("log 'hello world");
  } finally {
    twinspark.setERR(console.error.bind(console, 'TwinSpark error:'));
  }
  t.eq('reported', errors.length, 1);
  t.assert('with the action', errors[0] && errors[0].includes("log 'hello world"));
  t.eq('parsed as if it was closed', parsed[0].commands[0].args.join('|'), 'hello world');
});


regress('target modifier "parent" does not match the element itself', async (box, t) => {
  mount(box, `
    <div class="outer">
      <div class="inner"><span></span></div>
    </div>`);
  var inner = box.querySelector('.inner');
  t.eq('from an element which matches', twinspark.query(inner, 'parent div').className, 'outer');
  t.eq('from an element which does not',
       twinspark.query(box.querySelector('span'), 'parent div').className, 'inner');
});
