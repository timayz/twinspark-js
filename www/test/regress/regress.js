/* Regression test helpers, on top of tinytest */

// regress(name, async (box, t) => {...}) - `box` is an empty element in the
// work area, `t` is tinytest's api (`t.assert`, `t.eq`, `t.delay`). Use
// `mount(box, html)` to fill and activate it.
//
// regress.failing(...) is for a bug which is reproduced, but not fixed yet:
// it passes while the test inside fails and fails once it starts passing, so
// the fix has to turn it into a plain `regress`.
window.regress = (function() {
  var TESTS = [];

  function workArea() {
    return document.getElementById('work-area');
  }

  function wrap(testfn) {
    return async function(t) {
      var box = document.createElement('div');
      workArea().appendChild(box);
      try {
        await testfn(box, t);
      } finally {
        box.remove();
      }
    };
  }

  // same api as tinytest's, but only records results
  function recorder(t) {
    var results = [];
    return {
      delay: t.delay,
      assert: function() {
        results.push(!!arguments[arguments.length - 1]);
      },
      eq: function() {
        var len = arguments.length;
        results.push(arguments[len - 2] == arguments[len - 1]);
      },
      results: results,
    };
  }

  function regress(name, testfn) {
    TESTS.push({name: name, func: wrap(testfn)});
  }

  regress.failing = function(name, testfn) {
    TESTS.push({
      name: name + ' (known failure)',
      func: wrap(async function(box, t) {
        var rec = recorder(t);
        var failed = false;
        try {
          await testfn(box, rec);
        } catch(e) {
          failed = true;
        }
        failed = failed || rec.results.some(r => !r);
        t.assert('still fails; if it is fixed, change regress.failing to regress',
                 failed);
      })
    });
  };

  window.addEventListener('load', function() {
    setTimeout(() => tt.test(TESTS, {sync: true}), 100);
  });

  return regress;
})();


function mount(box, html) {
  box.innerHTML = html;
  twinspark.activate(box);
  return box;
}


// Resolves when `cond()` is truthy or after `ms`; assert the condition after
// it. For state which is updated at an unknown time (like in idle callback).
// `cond` which throws is not there yet.
function waitFor(cond, ms) {
  var deadline = performance.now() + (ms || 2000);
  function ready() {
    try { return cond(); } catch(e) { return false; }
  }
  return new Promise(function check(resolve) {
    if (ready() || performance.now() > deadline)
      return resolve();
    setTimeout(check, 10, resolve);
  });
}


// Loads twinspark with its own settings (`data-*` attributes of its script) in
// an iframe with `html` as a body, resolves with a document of that iframe.
// Requests made there are served by `XHRMock` of this page. `setup` is called
// with a window of that iframe before twinspark is loaded.
function frame(box, attrs, html, setup) {
  var iframe = document.createElement('iframe');
  iframe.src = 'frame.html';
  return new Promise(resolve => {
    iframe.addEventListener('load', () => {
      resolve(frameLoad(iframe, attrs, html, setup));
    }, {once: true});
    box.appendChild(iframe);
  });
}

// What `frame` does to a page which is loaded in an iframe. Also for a page
// an iframe has navigated to.
function frameLoad(iframe, attrs, html, setup) {
  attrs = Object.assign({history: 0}, attrs);
  var win = iframe.contentWindow;
  var doc = win.document;
  win.fetch = window.fetch;
  doc.body.innerHTML = html;
  setup && setup(win);

  var script = doc.createElement('script');
  script.src = document.querySelector('script[src*="static/twinspark.js"]').src;
  for (var k in attrs) {
    script.setAttribute('data-' + k, attrs[k]);
  }
  return new Promise(resolve => {
    script.onload = () => resolve(doc);
    doc.head.appendChild(script);
  });
}
