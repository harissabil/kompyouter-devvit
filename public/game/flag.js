window.kompyouterDaily = true;
(function () {
  var devvitPost = window.postMessage;
  var channel = new MessageChannel();
  channel.port1.onmessage = function () {
    window.dispatchEvent(new MessageEvent('message', { data: 'dispatchCoroutine', source: window }));
  };
  window.postMessage = function (message) {
    if (message === 'dispatchCoroutine') {
      channel.port2.postMessage(0);
      return;
    }
    return devvitPost.apply(window, arguments);
  };
})();
