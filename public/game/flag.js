window.kompyouterDaily = true;
window.kompyouterLoaded = 0;
(function () {
  var devvitPost = window.postMessage;
  var channel = new MessageChannel();
  channel.port1.onmessage = function () {
    window.dispatchEvent(new MessageEvent('message', { data: 'dispatchCoroutine', source: window }));
  };
  window.postMessage = function (message) {
    if (message === 'dispatchCoroutine') { channel.port2.postMessage(0); return; }
    return devvitPost.apply(window, arguments);
  };

  var nativeFetch = window.fetch;
  function counted(body) {
    var reader = body.getReader();
    return new ReadableStream({
      pull: function (controller) {
        return reader.read().then(function (chunk) {
          if (chunk.done) { controller.close(); return; }
          window.kompyouterLoaded += chunk.value.byteLength;
          controller.enqueue(chunk.value);
        });
      }
    });
  }
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!/\.wasm$/.test(url)) return nativeFetch.apply(window, arguments);
    return nativeFetch(url + '.gz', init).then(function (response) {
      var wasm = counted(response.body).pipeThrough(new DecompressionStream('gzip'));
      return new Response(wasm, { headers: { 'Content-Type': 'application/wasm' } });
    });
  };
})();
