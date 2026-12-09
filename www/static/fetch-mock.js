/* Mock of `fetch` for examples and tests.

   XHRMock.setup();
   XHRMock.get('/url', {status: 200, body: '...', headers: {...}});
   XHRMock.post(/^\/regex/, (req, res) => res.status(200).body(req.body()));

   A handler can return a promise. If it throws or the promise is rejected, the
   request fails with a network error. A request no mock matches goes to the
   real `fetch`. The name is historical: this used to be a mock of
   XMLHttpRequest.
*/

window.XHRMock = (function() {
  var HANDLERS = [];
  var realFetch;

  function mockRequest(url, init) {
    var parsed = new URL(url, location.href);
    var query = {};
    parsed.searchParams.forEach((v, k) => query[k] = v);
    var headers = new Headers(init.headers);
    var urlobj = {path:     parsed.pathname,
                  query:    query,
                  toString: () => url};

    return {
      method: () => (init.method || 'GET').toUpperCase(),
      url:    () => urlobj,
      header: name => headers.get(name),
      body:   () => init.body == null ? null : init.body,
      init:   () => init,
    };
  }

  function mockResponse() {
    var res = {
      _status:  200,
      _headers: {},
      _body:    null,
      status:  function(status) { res._status = status; return res; },
      header:  function(name, value) { res._headers[name] = value; return res; },
      headers: function(headers) { Object.assign(res._headers, headers); return res; },
      body:    function(body) { res._body = body; return res; },
    };
    return res;
  }

  function fromObject(mock, res) {
    return res
      .status(mock.status || 200)
      .headers(mock.headers || {})
      .body(mock.body == null ? null : mock.body);
  }

  function matches(handler, req) {
    if (handler.method != req.method())
      return false;
    var url = req.url().toString();
    if (handler.url instanceof RegExp) {
      handler.url.lastIndex = 0; // reset state of global regexp
      return handler.url.test(url);
    }
    return handler.url === url;
  }

  // Not a real `Response`: reading the body of a real one takes a few
  // milliseconds, and examples expect a mocked request to be done in one.
  function fakeResponse(res, url) {
    var parsed = new URL(url, location.href);
    parsed.hash = ''; // as in a real response
    var body = res._body == null ? '' : String(res._body);
    var response = {
      ok:         res._status >= 200 && res._status <= 299,
      status:     res._status,
      statusText: '',
      url:        parsed.href,
      redirected: false,
      headers:    new Headers(res._headers),
      text:       () => Promise.resolve(body),
      json:       () => Promise.resolve(body).then(JSON.parse),
      clone:      () => response,
    };
    return response;
  }

  function aborted() {
    return new DOMException('The user aborted a request.', 'AbortError');
  }

  function mockFetch(input, init) {
    init || (init = {});
    var url = typeof input == 'string' ? input : input.url;
    var req = mockRequest(url, init);
    var signal = init.signal;

    var handler = HANDLERS.find(h => matches(h, req));
    if (!handler)
      return realFetch.apply(window, arguments);

    return new Promise((resolve, reject) => {
      if (signal) {
        if (signal.aborted)
          return reject(aborted());
        signal.addEventListener('abort', _ => reject(aborted()));
      }

      var res = mockResponse();
      new Promise(r => r(typeof handler.mock == 'function' ?
                         handler.mock(req, res) :
                         fromObject(handler.mock, res)))
        .then(res => {
          if (!res) {
            console.error(`fetch-mock: no response for ${req.method()} ${url}`);
            return reject(new TypeError('Failed to fetch'));
          }
          resolve(fakeResponse(res, url));
        })
        .catch(_ => reject(new TypeError('Failed to fetch')));
    });
  }

  function use(method, url, mock) {
    HANDLERS.push({method: method, url: url, mock: mock});
  }

  return {
    setup:    function() {
      realFetch || (realFetch = window.fetch);
      window.fetch = mockFetch;
    },
    teardown: function() {
      if (realFetch) window.fetch = realFetch;
    },
    use:      use,
    get:      use.bind(null, 'GET'),
    post:     use.bind(null, 'POST'),
    put:      use.bind(null, 'PUT'),
    delete:   use.bind(null, 'DELETE'),
  };
})();
