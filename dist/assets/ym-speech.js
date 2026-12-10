/* YM v13: Android's WebView has no speechSynthesis. This provides it using the app's native text-to-speech. */
(function () {
  var cap = window.Capacitor;
  var native = cap && cap.Plugins && cap.Plugins.YmNative;
  if (!native || window.speechSynthesis) return;

  var queue = [];
  var current = null;
  var paused = false;
  var run = 0;

  function Utterance(text) {
    this.text = String(text || '');
    this.lang = 'en-US';
    this.rate = 1;
    this.voice = null;
    this.onend = null;
    this.onerror = null;
  }

  function pump() {
    if (paused || current || !queue.length) return;
    var item = queue.shift();
    var mine = ++run;
    current = item;
    native.speak({ text: item.text, lang: item.lang, rate: item.rate || 1 }).then(
      function () {
        if (mine !== run) return;
        current = null;
        if (item.onend) item.onend({});
        pump();
      },
      function (err) {
        if (mine !== run) return;
        current = null;
        if (item.onerror) item.onerror({ error: (err && err.message) || 'synthesis-failed' });
        pump();
      }
    );
  }

  function halt() {
    run++;
    current = null;
    native.stop().catch(function () {});
  }

  window.SpeechSynthesisUtterance = Utterance;
  window.speechSynthesis = {
    speak: function (u) { queue.push(u); pump(); },
    cancel: function () { queue = []; paused = false; halt(); },
    pause: function () {
      if (paused) return;
      paused = true;
      if (current) { queue.unshift(current); halt(); }
    },
    resume: function () { paused = false; pump(); },
    getVoices: function () { return []; },
    addEventListener: function () {},
    removeEventListener: function () {}
  };
})();
