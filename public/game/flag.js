window.kompyouterDaily = true
window.kompyouterLoaded = 0
;(() => {
  var devvitPost = window.postMessage
  var channel = new MessageChannel()
  channel.port1.onmessage = () => {
    window.dispatchEvent(
      new MessageEvent('message', {data: 'dispatchCoroutine', source: window}),
    )
  }
  window.postMessage = (message, ...rest) => {
    if (message === 'dispatchCoroutine') {
      channel.port2.postMessage(0)
      return
    }
    return devvitPost.apply(window, [message, ...rest])
  }

  var nativeFetch = window.fetch
  window.kompyouterGzip = false
  function counted(reader, first) {
    var pending = first
    return new ReadableStream({
      pull: controller => {
        if (pending) {
          controller.enqueue(pending)
          pending = null
          return
        }
        return reader.read().then(chunk => {
          if (chunk.done) {
            controller.close()
            return
          }
          window.kompyouterLoaded += chunk.value.byteLength
          controller.enqueue(chunk.value)
        })
      },
    })
  }
  window.fetch = (input, init) => {
    var url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url
    if (/composeResources/.test(url))
      return nativeFetch(input, Object.assign({}, init, {cache: 'force-cache'}))
    if (!/\.wasm$/.test(url)) return nativeFetch(input, init)
    return nativeFetch(`${url}.gz`, init).then(response => {
      var reader = response.body.getReader()
      return reader.read().then(chunk => {
        var head = chunk.value
        window.kompyouterLoaded += head.byteLength
        var gzip = head[0] === 0x1f && head[1] === 0x8b
        window.kompyouterGzip = gzip
        var body = counted(reader, head)
        var wasm = gzip
          ? body.pipeThrough(new DecompressionStream('gzip'))
          : body
        return new Response(wasm, {
          headers: {'Content-Type': 'application/wasm'},
        })
      })
    })
  }
})()
