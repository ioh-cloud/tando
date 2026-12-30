/* Zero-dependency Tando Browser RUM beacon.
 * Usage: include with <script src="..."></script> or inline in Lontara / Ranu / aws-iohtechco-web.
 * Configure window.TANDO_RUM_APP = 'aws-iohtechco-web' | 'ranu' | 'lontara'.
 */
(function () {
  var ENDPOINT = 'https://tando.iohtechco.com/api/rum/collect';
  var APP = window.TANDO_RUM_APP || window.location.hostname;

  function send(payload) {
    try {
      var body = JSON.stringify(Object.assign({ app: APP, path: window.location.pathname }, payload));
      if (navigator.sendBeacon) {
        navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }));
      } else {
        fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true });
      }
    } catch (_) {}
  }

  send({ event_type: 'pageview' });

  window.addEventListener('error', function (ev) {
    send({ event_type: 'error', message: (ev.message || 'Unhandled error').slice(0, 400) });
  });

  try {
    if ('PerformanceObserver' in window) {
      var lcpObs = new PerformanceObserver(function (list) {
        var entries = list.getEntries();
        var last = entries[entries.length - 1];
        if (last) send({ event_type: 'vital', metric: 'LCP', value: Math.round(last.startTime) });
      });
      lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });

      var clsVal = 0;
      var clsObs = new PerformanceObserver(function (list) {
        list.getEntries().forEach(function (e) { if (!e.hadRecentInput) clsVal += e.value; });
        send({ event_type: 'vital', metric: 'CLS', value: Number(clsVal.toFixed(4)) });
      });
      clsObs.observe({ type: 'layout-shift', buffered: true });
    }
  } catch (_) {}
})();
