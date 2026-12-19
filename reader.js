// Scroller: small scroll buttons for any web page.
// The Scroller bookmark runs this code on the page you are reading.
// Tap the bookmark again, or tap the close button, to remove the buttons.
(function () {
  // Clean: the guard against pop-ups. It is set up once per page. The
  // Userscripts app version sets it up early, before the site's ad code runs,
  // and then stops here (window.__scrollerEarly). The bar comes later.
  var guard = setupGuard();
  if (window.__scrollerEarly) return;
  if (window.__scroller) { window.__scroller.stop(); return; }
  // A bar from the other version (bookmark or Userscripts app) is on the page.
  // The two versions cannot see each other's code, only the page. Remove that
  // bar, as a second tap on the bookmark does.
  var other = document.querySelector('div[data-scroller]');
  if (other) { other.dispatchEvent(new Event('scroller-stop')); return; }

  // Raise this number with every update. The start page and the bar show it.
  var VERSION = '37';

  // How Scroller starts:
  // - Bookmark: tapping it starts playing at once, with the saved settings.
  // - Userscripts app: the bar appears by itself on every page. It starts
  //   playing only if it was playing when the last page closed (in the last
  //   30 minutes). The app sets window.__scrollerAuto before this code runs.
  var AUTO = !!window.__scrollerAuto;
  var RESUME_FOR = 30 * 60 * 1000;

  // Speeds in screen points per second. The steps get larger as the speed goes up.
  var SPEEDS = [20, 40, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500, 600, 800,
    1000, 1500, 2000, 3000, 4000, 5000, 7500, 10000, 15000, 20000, 30000, 50000, 75000, 100000];

  // Page mode: wait times in seconds between jumps.
  // 0.05 s and 0.1 s for very fast reading. Then steps of 0.25 s up to 3 s,
  // 0.5 s up to 6 s, 1 s up to 12 s, then larger.
  var WAITS = [0.05, 0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.5, 4, 4.5, 5, 5.5, 6,
    7, 8, 9, 10, 11, 12, 15, 20, 25, 30, 45, 60];
  // Each jump moves this part of the screen. The last line stays in view.
  // Page mode: each jump keeps this part of the screen in view (in percent),
  // so the bottom of the last screen shows at the top of the new one.
  var OVERLAPS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50];

  // Page sizes in percent. Small sizes show more of the page at once.
  var SIZES = [10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400];

  function load(k, d) { try { return +localStorage.getItem(k) || d; } catch (e) { return d; } }

  // ---------- Clean: the pop-up guard ----------
  // It stops these tricks of ad code:
  // - new windows and tabs (also from a hidden frame, and a "tab-under": a copy
  //   of this page in a new tab while this tab goes to the ad),
  // - clicks that ad code makes on links to other sites (also on a part inside
  //   a link, or on a link that is not on the page), and form sends to them,
  // - invisible links that cover the page to catch your taps,
  // - moves of this page to another site that you did not tap, and page
  //   refresh tags that point to another site,
  // - "Allow notifications?" requests and alert boxes that come without a tap
  //   on a button,
  // - the "back button trap" (copies of this page in the history).
  // Your own tap on a link to another site, or on a link that passes you on to
  // another site, asks first (when the bar is on the page).
  // guard.on is true while the bar is on the page and Clean is on.
  function setupGuard() {
    if (window.__scrollerGuard) return window.__scrollerGuard;
    var g = { on: load('scroller-clean', 1) === 1, popups: 0, okUrl: '', okAt: 0, ctrlAt: 0, onBlock: null, askLeave: null };
    window.__scrollerGuard = g;
    function other(url) {
      try { var u = new URL(url, location.href); return /^https?:$/.test(u.protocol) && u.origin !== location.origin; }
      catch (e) { return false; }
    }
    // A link to another site, or a link of this site that passes you on to
    // another site (for example /out?url=https://ad.example).
    function outbound(url) {
      if (other(url)) return true;
      try {
        var u = new URL(url, location.href), found = false;
        u.searchParams.forEach(function (v) { if (/^(https?:)?\/\//i.test(v) && other(v)) found = true; });
        var m = decodeURIComponent(u.pathname).match(/\/(https?:\/\/.+)$/i);
        return found || !!(m && other(m[1]));
      } catch (e) { return false; }
    }
    g.other = other; g.outbound = outbound;
    function blocked(what) { g.popups++; if (g.onBlock) try { g.onBlock(what); } catch (e) {} }
    // An invisible link, or a link that covers most of the screen (a trap that
    // catches your taps), is not a link you meant to tap.
    g.invisible = function (el) {
      var r = el.getBoundingClientRect();
      var big = r.width * r.height > innerWidth * innerHeight * 0.4;
      for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
        var cs = getComputedStyle(n);
        if (parseFloat(cs.opacity) < 0.05 || cs.visibility === 'hidden') return true;
        if (big && (cs.position === 'fixed' || cs.position === 'absolute')) return true;
      }
      return false;
    };
    // Your last real tap on a button or link of the site. A new window, an alert,
    // or a request that comes just after it comes from you.
    var CONTROL = 'a[href],button,[role="button"],[role="link"],input[type="button"],input[type="submit"],summary,label,select,[onclick]';
    function onControlTap(e) {
      if (!e.isTrusted || !e.target || !e.target.closest) return;
      var c = e.target.closest(CONTROL);
      if (c && !g.invisible(c)) g.ctrlAt = Date.now();
    }
    document.addEventListener('pointerdown', onControlTap, true);
    document.addEventListener('click', onControlTap, true);
    function fromYou() { return Date.now() - g.ctrlAt < 1500; }
    g.fromYou = fromYou;
    // A pretend window. Ad code that checks the new window gets this, so it does
    // not try another way (for example, to send this page to the ad).
    function fakeWindow() {
      var w = { closed: false, opener: null, name: '', focus: function () {}, blur: function () {}, postMessage: function () {},
        close: function () { w.closed = true; },
        location: { href: 'about:blank', assign: function () {}, replace: function () {}, reload: function () {} },
        document: { write: function () {}, writeln: function () {}, open: function () {}, close: function () {} } };
      return w;
    }
    function here(url) { try { return new URL(url, location.href).href.split('#')[0] === location.href.split('#')[0]; } catch (e) { return false; } }
    // Block a new window: for another site, an empty one (ad code fills it later),
    // a copy of this page (a "tab-under"), or one that does not come from your tap.
    function badWindow(url) {
      if (!g.on) return false;
      if (!url || /^(about:|javascript:|data:|blob:)/i.test(String(url))) return true;
      return outbound(url) || here(url) || !fromYou();
    }
    function codeClick(el) {
      if (!g.on || !el || !el.closest) return false;
      var a = el.closest('a[href], area[href]');
      return !!(a && outbound(a.href) && !(a.href === g.okUrl && Date.now() - g.okAt < 2000));
    }
    // Put the guard on a window: this page, or a frame of this site (ad code can
    // take a fresh window from a hidden frame to get around the guard).
    function guardWindow(win) {
      if (!win || win.__scrollerGuarded) return;
      win.__scrollerGuarded = true;
      var realOpen = win.open;
      if (win === window) g.realOpen = function (u) { return realOpen.call(window, u, '_blank', 'noopener'); };
      try {
        win.open = function (url) {
          if (badWindow(url)) { blocked('window'); return fakeWindow(); }
          return realOpen.apply(win, arguments);
        };
      } catch (e) {}
      try {
        var H = win.HTMLElement.prototype, F = win.HTMLFormElement.prototype;
        var realClick = H.click;
        H.click = function () {
          if (codeClick(this)) { blocked('link'); return; }
          return realClick.apply(this, arguments);
        };
        var realDispatch = win.EventTarget.prototype.dispatchEvent;
        H.dispatchEvent = function (ev) {
          if (ev && ev.type === 'click' && codeClick(this)) { blocked('link'); return false; }
          return realDispatch.apply(this, arguments);
        };
        ['submit', 'requestSubmit'].forEach(function (k) {
          var real = F[k];
          if (!real) return;
          F[k] = function () {
            if (g.on && outbound(this.action) && this.target && this.target !== '_self') { blocked('form'); return; }
            return real.apply(this, arguments);
          };
        });
      } catch (e) {}
    }
    guardWindow(window);
    try {
      // Frames of this site: put the guard on them as soon as code can reach them.
      var cw = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
      var guardFrame = function (f) { try { var w = cw.get.call(f); if (w && w.document) guardWindow(w); } catch (e) {} };
      g.guardFrame = guardFrame;
      Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', { configurable: true, enumerable: cw.enumerable,
        get: function () { guardFrame(this); return cw.get.call(this); } });
      // Something added to the page: guard its frames at once, and drop a page
      // refresh tag that would send this page to another site.
      var refreshAway = function (n) {
        return n.nodeName === 'META' && /refresh/i.test(n.getAttribute('http-equiv') || '') &&
          outbound(((n.getAttribute('content') || '').match(/url\s*=\s*['"]?([^'";]+)/i) || [])[1] || '');
      };
      var afterAdd = function (n) {
        if (!n || n.nodeType !== 1) return;
        if (n.nodeName === 'IFRAME') guardFrame(n);
        else if (n.firstElementChild) Array.prototype.forEach.call(n.getElementsByTagName('iframe'), guardFrame);
      };
      var N = Node.prototype, E = Element.prototype;
      [['appendChild', N, 0], ['insertBefore', N, 0], ['replaceChild', N, 0], ['append', E, -1], ['prepend', E, -1], ['before', E, -1], ['after', E, -1]].forEach(function (m) {
        var real = m[1][m[0]];
        if (!real) return;
        m[1][m[0]] = function () {
          var args = Array.prototype.slice.call(arguments), nodes = m[2] === 0 ? [args[0]] : args;
          if (g.on && nodes.some(function (n) { return n && n.nodeType === 1 && refreshAway(n); })) {
            blocked('refresh');
            if (m[2] === 0) return args[0];
            args = args.filter(function (n) { return !(n && n.nodeType === 1 && refreshAway(n)); });
          }
          var out = real.apply(this, args);
          if (g.on) nodes.forEach(afterAdd);
          return out;
        };
      });
    } catch (e) {}
    // The "back button trap": the site's code adds copies of this page to the
    // history, so Back stays on the page (and its code then sends you to an ad).
    // A copy of this same page that does not come from your tap is not added.
    try {
      var realPush = history.pushState;
      history.pushState = function (state, title, url) {
        if (g.on && !fromYou() && (url === undefined || url === null || here(String(url)))) { blocked('history'); return; }
        return realPush.apply(history, arguments);
      };
    } catch (e) {}
    // Requests and boxes that do not come from your tap.
    try {
      if (window.Notification && Notification.requestPermission) {
        var realAsk = Notification.requestPermission;
        Notification.requestPermission = function () {
          if (g.on && !fromYou()) { blocked('notification'); return Promise.resolve(Notification.permission === 'granted' ? 'granted' : 'default'); }
          return realAsk.apply(Notification, arguments);
        };
      }
      var realAlert = window.alert, realPrompt = window.prompt;
      window.alert = function () { if (g.on && !fromYou()) { blocked('alert'); return; } return realAlert.apply(window, arguments); };
      window.prompt = function () { if (g.on && !fromYou()) { blocked('alert'); return null; } return realPrompt.apply(window, arguments); };
    } catch (e) {}
    // Clicks on the page. A click made by code, or a tap on an invisible link,
    // on a link to another site: blocked. Your own tap on a visible one: Scroller
    // asks first (when the bar is on the page).
    document.addEventListener('click', function (e) {
      if (!g.on || !e.target || !e.target.closest) return;
      var a = e.target.closest('a[href], area[href]');
      if (!a || !outbound(a.href)) return;
      if (a.href === g.okUrl && Date.now() - g.okAt < 2000) return;
      if (!e.isTrusted || g.invisible(a)) { e.preventDefault(); e.stopImmediatePropagation(); blocked('link'); return; }
      if (g.askLeave) {
        e.preventDefault(); e.stopImmediatePropagation();
        g.askLeave(a.href, a.target && a.target !== '_self' && a.target !== '_top' && a.target !== '_parent');
        return;
      }
      g.okUrl = a.href; g.okAt = Date.now();
    }, true);
    // The site's code sends this page to another site (for example on your
    // first tap). Safari versions that can tell Scroller about this get it blocked.
    try {
      if (window.navigation && navigation.addEventListener) {
        navigation.addEventListener('navigate', function (e) {
          if (!g.on || !e.cancelable || !e.destination || !outbound(e.destination.url)) return;
          if (e.destination.url === g.okUrl && Date.now() - g.okAt < 2000) return;
          e.preventDefault();
          blocked('redirect');
        });
      }
    } catch (e) {}
    return g;
  }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  // Start at the saved value, or the nearest value in the list.
  function nearest(list, v) {
    var n = 0;
    list.forEach(function (x, i) { if (Math.abs(x - v) < Math.abs(list[n] - v)) n = i; });
    return n;
  }
  var si = nearest(SPEEDS, load('scroller-pps', 120));
  var wi = nearest(WAITS, load('scroller-wait', 1));
  // load() treats 0 as "not saved", so 0% is saved as -1.
  var savedKeep = load('scroller-keep', 20);
  var oi = nearest(OVERLAPS, savedKeep < 0 ? 0 : savedKeep);
  // mode is 'scroll' (smooth) or 'page' (jump, then pause).
  var mode = load('scroller-page', 0) ? 'page' : 'scroll', waited = 0;
  var zi = nearest(SIZES, load('scroller-size', 100)), size = SIZES[zi];
  // dir is 1 to move down, -1 to move up.
  var dir = load('scroller-up', 0) ? -1 : 1;
  // autoNext: at the end of a page, go to the next chapter. On at first.
  var autoNext = load('scroller-next', 1) === 1, loading = false, visited = [location.href.split('#')[0]];
  // open: the settings show. With the settings closed, the bar shows only ▲, ▶, and ▼.
  var open = load('scroller-open', 0) === 1;
  // right: the bar is on the right side of the screen.
  var right = load('scroller-right', 0) === 1;
  // tapOn: a tap on the page pauses or continues.
  var tapOn = load('scroller-tap', 1) === 1;
  // clean: block pop-ups, and hide or close ads that cover the page. On at first.
  var clean = load('scroller-clean', 1) === 1;
  var on = false, alive = true, last = 0, lock = null, tgt = null;
  // pos is the exact position. Safari rounds scroll steps, so the code keeps its own.
  var pos = 0, atEnd = 0, stuck = 0, byHand = false, pendWait = 0;
  // prevY: the real place at the last frame. tried: the code moved the page at the last frame.
  var prevY = null, tried = false;
  // movedAt: the time the page last moved. Used by the safety net at the end of a chapter.
  var movedAt = Date.now(), lastSaid = '';
  // Time at the bottom before going to the next chapter, in milliseconds.
  var END_WAIT = 1500;
  // At the bottom, wait up to this long for images that are still loading.
  var IMAGE_WAIT = 6000;
  // Stop waiting for the next chapter to load after this long, in milliseconds.
  var LOAD_LIMIT = 15000;
  // Buttons that were tapped but did not open a new chapter. They are not tapped again.
  var clicked = [];
  var root = document.scrollingElement || document.documentElement;

  // When the size is not 100%, a browser can give the box of an element in
  // other units than the window (innerHeight, scrollY). Safari and Chrome do
  // this in different ways. So the code measures it: it adds a hidden box of
  // 100 points for a moment and reads its size back.
  // rectF changes getBoundingClientRect values to window units.
  // boxF changes clientHeight and clientWidth values to window units.
  var rectF = 1, boxF = 1;
  function measureUnits() {
    rectF = boxF = 1;
    if (size === 100) return;
    try {
      var probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:100px;visibility:hidden;pointer-events:none';
      (document.body || document.documentElement).appendChild(probe);
      var rect = probe.getBoundingClientRect().height, box = probe.offsetHeight;
      probe.remove();
      // On the screen, the box is (size) points tall: 100 points at this size.
      if (rect > 0) rectF = size / rect;
      if (box > 0) boxF = size / box;
    } catch (e) {}
  }
  // The box of an element on the screen, in window units.
  function boxOf(el) {
    var r = el.getBoundingClientRect();
    return { top: r.top * rectF, bottom: r.bottom * rectF, left: r.left * rectF, right: r.right * rectF,
      width: r.width * rectF, height: r.height * rectF };
  }

  // True when the element shows on the screen.
  function onScreen(el, cs) {
    var r = boxOf(el);
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 &&
      r.top < innerHeight && r.left < innerWidth &&
      cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05;
  }

  // Find the part of the page that scrolls.
  function pick() {
    var best = null, gap = 0;
    document.querySelectorAll('body *').forEach(function (el) {
      var g = el.scrollHeight - el.clientHeight;
      // Use an inner box only when it fills most of the screen. A small box
      // (for example a chapter list) is not the page you read.
      // It must also be on the screen. Many sites have a hidden menu with a
      // long chapter list. That menu is not the page you read.
      if (g > gap && el.clientHeight * boxF > innerHeight * 0.7 && el.clientWidth * boxF > innerWidth * 0.5) {
        var cs = getComputedStyle(el);
        if (/(auto|scroll)/.test(cs.overflowY) && onScreen(el, cs)) { best = el; gap = g; }
      }
    });
    return (root.scrollHeight - root.clientHeight >= gap) ? root : best;
  }

  // The button bar, on the left side. A shadow root keeps it apart from the page's own styles.
  var host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;top:50%;transform:translateY(-50%);' +
    'left:max(10px,env(safe-area-inset-left))';
  host.setAttribute('data-scroller', VERSION);
  host.addEventListener('scroller-stop', function () { stop(); });
  var shadow = host.attachShadow({ mode: 'open' });
  var css = '.bar{touch-action:manipulation;display:flex;flex-direction:column;align-items:center;gap:2px;padding:5px;border-radius:999px;background:rgba(20,20,24,.85);' +
    '-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);color:#fff;font:13px -apple-system,system-ui,sans-serif;' +
    '-webkit-user-select:none;user-select:none;box-shadow:0 4px 16px rgba(0,0,0,.3)}' +
    'button{all:unset;width:36px;height:36px;border-radius:50%;text-align:center;line-height:36px;font-size:15px;font-weight:600;color:#fff;cursor:pointer;touch-action:manipulation}' +
    'button:active{background:rgba(255,255,255,.18)}.play{background:#0a5cff}' +
    '.mode{width:40px;height:26px;line-height:26px;border-radius:13px;font-size:11px;background:rgba(255,255,255,.14)}' +
    '.mode{white-space:nowrap}.dir{font-size:17px}.nextoff{opacity:.45;text-decoration:line-through}' +
    '.more{display:flex;flex-direction:column;align-items:center;gap:2px}.toggle{height:28px;line-height:24px;font-size:20px}.toggle.on{background:rgba(255,255,255,.14)}' +
    'span{width:40px;padding:2px 0;text-align:center;font-variant-numeric:tabular-nums;opacity:.85}' +
    '.big{width:64px;height:64px;line-height:64px;font-size:27px;margin:2px 0;-webkit-touch-callout:none;touch-action:none;position:relative}' +
    // Compact bar (settings closed): ▲ and ▼ are twice as tall, same width. ▶ stays round.
    '.compact .up,.compact .down{height:128px;line-height:128px;border-radius:32px}' +
    // Colors: ▲ yellow (with a dark arrow, so it shows well), ▼ green.
    // A pressed button gets brighter.
    '.up{background:#f5c211;color:#1c1c1e}.down{background:#12a150}' +
    '.up.pressed,.up.held,.down.pressed,.down.held{filter:brightness(1.3)}' +
    // The next chapter button: purple, small, with a wide gap below it, so a press
    // meant for ▲ does not hit it.
    '.nextch{display:flex;align-items:center;justify-content:center;width:60px;height:42px;border-radius:14px;' +
    'background:#7048e8;font-size:11px;line-height:1.15;white-space:pre;text-align:center;margin:2px 0 14px}' +
    '.compact .nextch{margin-bottom:44px}.nextch:active{filter:brightness(1.3)}' +
    // The touch area of ▲, ▶, and ▼ is larger than the button you see: it goes
    // to the edge of the bar and past it, and fills the gaps between the buttons.
    // So a press that is a little off still counts, and does not hit another button.
    '.big::after{content:"";position:absolute;left:-26px;right:-26px;top:-3px;bottom:-3px}' +
    '.up::after{top:-14px}.down::after{bottom:-22px}.gap{margin-bottom:14px}' +
    '.play.pressed{background:#3a7bff}' +
    '.small{width:30px;height:30px;line-height:30px;font-size:14px}.keep{font-size:11px;line-height:1.25}.off{display:none}' +
    'i{width:18px;height:1px;background:rgba(255,255,255,.25);margin:4px 0}' +
    '.ver{font-size:10px;opacity:.6;padding:2px 0 4px;cursor:pointer}' +
    '.dbg{display:none;position:absolute;left:82px;bottom:0;width:250px;white-space:pre-wrap;padding:8px 10px;' +
    'border-radius:10px;background:rgba(20,20,24,.9);color:#fff;font:11px/1.45 ui-monospace,Menlo,monospace}' +
    '.ask{display:none;position:absolute;left:82px;top:20%;width:240px;padding:12px;border-radius:12px;background:rgba(20,20,24,.95);color:#fff;' +
    'font:14px -apple-system,system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.4)}' +
    '.ask div{margin-bottom:10px;word-break:break-all}.ask button{width:auto;height:36px;line-height:36px;padding:0 16px;margin-right:8px;' +
    'border-radius:10px;background:rgba(255,255,255,.18)}.ask .askopen{background:#0a5cff}' +
    '.note{display:none;position:absolute;left:82px;top:50%;transform:translateY(-50%);white-space:nowrap;padding:8px 12px;' +
    'border-radius:10px;background:rgba(20,20,24,.85);color:#fff;font:13px -apple-system,system-ui,sans-serif}';
  // Some sites block style tags. A constructed style sheet still works there.
  try {
    var sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    shadow.adoptedStyleSheets = [sheet];
  } catch (e) {
    var st = document.createElement('style');
    st.textContent = css;
    shadow.appendChild(st);
  }

  var bar = document.createElement('div');
  bar.className = 'bar';
  shadow.appendChild(bar);
  var into = bar;
  function el(tag, text, label, fn) {
    var e = document.createElement(tag);
    if (text) e.textContent = text;
    if (label) e.setAttribute('aria-label', label);
    if (fn) e.addEventListener('click', fn);
    into.appendChild(e);
    return e;
  }

  // The top button opens or closes the settings.
  var moreBtn = el('button', '⋯', '', function () {
    open = !open;
    update();
  });
  moreBtn.className = 'toggle';
  var more = document.createElement('div');
  more.className = 'more';
  bar.appendChild(more);
  into = more;
  el('button', '✕', 'Close', stop);
  // Tap the version to show or hide the status panel. It shows what Scroller sees.
  var verEl = el('span', 'v' + VERSION, 'Version ' + VERSION + '. Tap to show status', function () {
    status = !status;
    dbg.style.display = status ? 'block' : 'none';
    showStatus(true);
  });
  verEl.className = 'ver';
  el('i');
  var modeBtn = el('button', '', '', function () {
    mode = mode === 'scroll' ? 'page' : 'scroll';
    waited = 0; pos = tgt ? getY() : 0;
    update();
  });
  modeBtn.className = 'mode';
  var dirBtn = el('button', '', '', function () {
    dir = -dir;
    atEnd = 0;
    update();
  });
  dirBtn.className = 'mode dir';
  var nextBtn = el('button', 'Next', '', function () {
    autoNext = !autoNext;
    update();
  });
  // A tap on the page pauses or continues. Turn it off if a site needs taps on the page.
  var tapBtn = el('button', 'Tap', '', function () {
    tapOn = !tapOn;
    update();
  });
  // Block pop-ups and hide ads. Turn it off if a site needs something that Clean hides.
  var cleanBtn = el('button', 'Clean', '', function () {
    clean = !clean;
    update();
    if (clean) cleanScan(); else cleanUndo();
  });
  // Move the bar to the other side of the screen.
  var sideBtn = el('button', '', '', function () {
    right = !right;
    update();
  });
  // + makes the number larger. In Scroll mode it is the speed. In Page mode it is the wait in seconds.
  el('button', '+', 'Increase', function () {
    if (mode === 'page') wi = Math.min(WAITS.length - 1, wi + 1); else si = Math.min(SPEEDS.length - 1, si + 1);
    update();
  });
  var speedOut = el('span');
  el('button', '−', 'Decrease', function () {
    if (mode === 'page') wi = Math.max(0, wi - 1); else si = Math.max(0, si - 1);
    update();
  });
  // Page mode only: the part of the screen that each jump keeps in view.
  var keepEls = [el('i')];
  var keepPlus = el('button', '+', 'Keep more of the screen', function () { oi = Math.min(OVERLAPS.length - 1, oi + 1); update(); });
  var keepOut = el('span');
  var keepMinus = el('button', '−', 'Keep less of the screen', function () { oi = Math.max(0, oi - 1); update(); });
  keepPlus.className = keepMinus.className = 'small';
  keepOut.className = 'keep';
  keepEls.push(keepPlus, keepOut, keepMinus);
  el('i');
  el('button', 'A+', 'Larger', function () { zi = Math.min(SIZES.length - 1, zi + 1); size = SIZES[zi]; update(); });
  var sizeOut = el('span');
  el('button', 'A−', 'Smaller', function () { zi = Math.max(0, zi - 1); size = SIZES[zi]; update(); });
  // More room between the size buttons and ▲.
  el('i').className = 'gap';
  into = bar;
  // Go to the next chapter now, from any place in the chapter. Playing stays
  // as it is: if Scroller plays, it keeps playing on the next chapter.
  var nextChBtn = el('button', 'Next\nchapter', 'Go to the next chapter now', function () {
    if (loading) return;
    holdEnd();
    if (!tgt) tgt = pick() || root;
    goNext();
  });
  nextChBtn.className = 'nextch';
  // ▲ and ▼ jump one screen at once, while playing or stopped.
  // Larger buttons, so they are easy to tap while reading.
  // Tap ▲ or ▼ to jump one screen. Hold to move fast (see holdStart).
  var upBtn = el('button', '▲', 'Back one screen');
  upBtn.className = 'big up';
  var play = el('button', '▶', 'Start scrolling');
  play.className = 'play big';
  var downBtn = el('button', '▼', 'Forward one screen');
  downBtn.className = 'big down';
  // barPressAt: the time of the last press on one of these buttons.
  var barPressAt = 0;
  function prevent(e) { if (e.cancelable) e.preventDefault(); }
  // The three large buttons work from the press and the release of the finger,
  // not from a "click". So a finger makes no click, and Safari gets no double
  // tap that could zoom the page. onKey is for a click from a keyboard.
  function bigButton(b, onDown, onUp, onKeyClick) {
    var pressed = false, at = 0;
    b.addEventListener('pointerdown', function (e) {
      pressed = true; at = barPressAt = Date.now();
      b.classList.add('pressed');
      try { b.setPointerCapture(e.pointerId); } catch (err) {}
      if (onDown) onDown(e);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) {
      b.addEventListener(t, function (e) {
        if (!pressed) return;
        pressed = false; at = barPressAt = Date.now();
        b.classList.remove('pressed');
        if (onUp) onUp(e, t === 'pointerup');
      });
    });
    b.addEventListener('contextmenu', prevent);
    b.addEventListener('touchend', prevent, { passive: false });
    b.addEventListener('click', function () { if (Date.now() - at > 700) onKeyClick(); });
  }
  bigButton(upBtn, function (e) { holdStart(-1, upBtn, e); }, function () { holdEnd(); }, function () { step(-1); });
  bigButton(downBtn, function (e) { holdStart(1, downBtn, e); }, function () { holdEnd(); }, function () { step(1); });
  bigButton(play, null, function (e, real) { if (real) toggle(); }, function () { toggle(); });

  function short(n) { return n >= 10000 ? n / 1000 + 'k' : String(n); }

  function update() {
    var page = mode === 'page';
    modeBtn.textContent = page ? 'Page' : 'Scroll';
    modeBtn.setAttribute('aria-label', page ? 'Page mode. Tap for Scroll mode' : 'Scroll mode. Tap for Page mode');
    speedOut.textContent = page ? WAITS[wi] + 's' : short(SPEEDS[si]);
    keepOut.textContent = 'keep\n' + OVERLAPS[oi] + '%';
    keepOut.style.whiteSpace = 'pre';
    keepOut.setAttribute('aria-label', 'Each jump keeps ' + OVERLAPS[oi] + '% of the screen');
    keepEls.forEach(function (e) {
      if (page) e.classList.remove('off'); else e.classList.add('off');
    });
    dirBtn.textContent = dir > 0 ? '↓' : '↑';
    nextBtn.className = autoNext ? 'mode' : 'mode nextoff';
    nextBtn.setAttribute('aria-label', autoNext ? 'Next chapter: on. Tap to turn off' : 'Next chapter: off. Tap to turn on');
    tapBtn.className = tapOn ? 'mode' : 'mode nextoff';
    cleanBtn.className = clean ? 'mode' : 'mode nextoff';
    cleanBtn.setAttribute('aria-label', clean ? 'Clean (block pop-ups, hide ads): on. Tap to turn off' : 'Clean (block pop-ups, hide ads): off. Tap to turn on');
    guard.on = clean && alive;
    tapBtn.setAttribute('aria-label', tapOn ? 'Tap the page to pause: on. Tap to turn off' : 'Tap the page to pause: off. Tap to turn on');
    sideBtn.className = 'mode';
    sideBtn.textContent = right ? 'Right' : 'Left';
    sideBtn.setAttribute('aria-label', right ? 'The bar is on the right. Tap to move it to the left' : 'The bar is on the left. Tap to move it to the right');
    if (open) more.classList.remove('off'); else more.classList.add('off');
    if (open) bar.classList.remove('compact'); else bar.classList.add('compact');
    moreBtn.setAttribute('aria-label', open ? 'Hide the settings' : 'Show the settings');
    moreBtn.className = open ? 'toggle on' : 'toggle';
    dirBtn.setAttribute('aria-label', dir > 0 ? 'Moving down. Tap to move up' : 'Moving up. Tap to move down');
    sizeOut.textContent = size + '%';
    document.documentElement.style.zoom = size === 100 ? '' : size / 100;
    host.style.zoom = size === 100 ? '' : 100 / size;
    measureUnits();
    place();
    save('scroller-open', open ? 1 : 2);
    save('scroller-right', right ? 1 : 2);
    save('scroller-tap', tapOn ? 1 : 2);
    save('scroller-clean', clean ? 1 : 2);
    save('scroller-pps', SPEEDS[si]);
    save('scroller-wait', WAITS[wi]);
    save('scroller-keep', OVERLAPS[oi] === 0 ? -1 : OVERLAPS[oi]);
    save('scroller-page', page ? 1 : 0);
    save('scroller-size', size);
    save('scroller-up', dir < 0 ? 1 : 0);
    save('scroller-next', autoNext ? 1 : 2);
  }

  // Put the bar on its side of the screen. If the bar is taller than the
  // screen (settings open on a small screen), make it smaller so it fits.
  function place() {
    host.style.left = right ? 'auto' : 'max(10px,env(safe-area-inset-left))';
    host.style.right = right ? 'max(10px,env(safe-area-inset-right))' : 'auto';
    [note, dbg, ask].forEach(function (p) {
      if (!p) return;
      p.style.left = right ? 'auto' : '82px';
      p.style.right = right ? '82px' : 'auto';
    });
    bar.style.transform = '';
    var h = bar.offsetHeight, room = innerHeight - 16;
    bar.style.transformOrigin = (right ? 'right' : 'left') + ' center';
    if (h > room && room > 100) bar.style.transform = 'scale(' + (room / h).toFixed(3) + ')';
  }

  // Keep the screen on while the page scrolls.
  function wake(v) {
    try {
      if (v && navigator.wakeLock) {
        navigator.wakeLock.request('screen').then(function (l) {
          // You paused before the lock came: give it back, so the screen can sleep.
          if (on && alive) { if (lock) lock.release(); lock = l; } else l.release();
        }, function () {});
      } else if (!v && lock) { lock.release(); lock = null; }
    } catch (e) {}
  }
  function onVisible() {
    if (document.visibilityState === 'visible' && on) wake(true);
    if (document.visibilityState === 'hidden') onLeave();
  }
  // Remember if Scroller was playing when the page closed. The Userscripts app
  // version then keeps playing on the next page.
  function onLeave() {
    if (on) save('scroller-resume', Date.now());
  }

  // Many sites turn on smooth scrolling or "snap" scrolling. Smooth scrolling makes
  // each small step a slow animation. Snap scrolling pulls the page back. So the
  // code turns both off while the page scrolls.
  var smooth = [];
  function instant(v) {
    if (v) {
      [document.documentElement, document.body, tgt].forEach(function (e) {
        if (e && smooth.indexOf(e) < 0) {
          smooth.push(e);
          e.style.setProperty('scroll-behavior', 'auto', 'important');
          e.style.setProperty('scroll-snap-type', 'none', 'important');
        }
      });
    } else {
      smooth.forEach(function (e) {
        e.style.removeProperty('scroll-behavior');
        e.style.removeProperty('scroll-snap-type');
      });
      smooth = [];
    }
  }

  // True while images near the screen are still loading. Hidden images and
  // images far away do not count, because they may never load.
  function imagesPending() {
    var imgs = document.images, vh = innerHeight;
    for (var i = 0; i < imgs.length; i++) {
      var im = imgs[i];
      if (!im.getAttribute('src') || im.complete || im.offsetParent === null) continue;
      var r = boxOf(im);
      if (r.bottom > -vh && r.top < vh * 3) return true;
    }
    return false;
  }

  // Start fresh after a new chapter, or after the page changes.
  function resetEnd() {
    atEnd = 0; stuck = 0; pendWait = 0; waited = 0; last = 0; prevY = null; tried = false;
    movedAt = Date.now();
  }

  function getY() { return tgt === root ? window.scrollY : tgt.scrollTop; }
  function setY(y) { if (tgt === root) window.scrollTo(0, y); else tgt.scrollTop = y; }
  // The visible height of the part that scrolls.
  function screenH() { return tgt === root ? innerHeight : tgt.clientHeight; }
  // The end of the page, from the page height. Safari can give this in other
  // units when the size is not 100%, so the code does not use it to find the
  // end of a chapter. It finds the end when the page stops moving.
  function maxY() { return Math.max(0, tgt.scrollHeight - tgt.clientHeight); }

  // True when the page cannot move down any more.
  function atBottom() {
    // Try a small move. If the page does not move, it is at the bottom.
    var y = getY();
    instant(true);
    setY(y + 2);
    var moved = getY() > y;
    setY(y);
    if (!on) instant(false);
    return !moved;
  }

  function clamp(y) { return Math.max(0, y); }

  // Find a bar that the site fixes to the screen at this height (for example a
  // header at the top). Returns its box, or null.
  function fixedBarAt(yPoint) {
    var e = document.elementFromPoint(innerWidth / 2, yPoint);
    while (e && e !== document.body && e !== document.documentElement) {
      if (e === host) return null;
      var p = getComputedStyle(e).position;
      if (p === 'fixed' || p === 'sticky') {
        var r = boxOf(e);
        return r.height < innerHeight * 0.3 ? r : null;
      }
      e = e.parentElement;
    }
    return null;
  }

  // The size of one jump: the visible part of the screen between the site's
  // fixed bars, less the part that stays in view.
  function jumpSize() {
    var h = screenH();
    var keep = OVERLAPS[oi] / 100;
    if (tgt !== root) return h * (1 - keep);
    var topBar = fixedBarAt(2), bottomBar = fixedBarAt(innerHeight - 2);
    // Count a bar only when it sits at the edge of the screen. A bar that
    // only passes the edge while the page moves is part of the page.
    var top = topBar && Math.abs(topBar.top) <= 4 ? topBar.bottom : 0;
    var bottom = bottomBar && Math.abs(bottomBar.bottom - innerHeight) <= 4 ? innerHeight - bottomBar.top : 0;
    // The bars can never take more than the 30% that fixedBarAt allows each.
    top = Math.max(0, Math.min(top, h * 0.3));
    bottom = Math.max(0, Math.min(bottom, h * 0.3));
    return (h - top - bottom) * (1 - keep);
  }

  // Jump one screen now. d is 1 for down, -1 for up.
  // Hold ▲ or ▼ to move fast. It gets faster the longer you hold, and stops
  // when you let go. It stops at the top or bottom, and does not go to the
  // next chapter by itself (tap ▼ at the bottom for that).
  // A press shorter than this is a tap: one jump. A slow tap must not count as a hold.
  var HOLD_AFTER = 700;
  var hold = null;
  function holdStart(d, btn, e) {
    if (e) e.preventDefault();
    holdEnd();
    // The next chapter is on its way. A second press must not skip a chapter.
    if (loading) return;
    if (!tgt) tgt = pick() || root;
    hold = { d: d, btn: btn, timer: 0, raf: 0 };
    // The first jump, as for a tap. At the bottom, ▼ goes to the next chapter.
    step(d);
    hold.timer = setTimeout(function () {
      if (!hold || loading) return;
      btn.classList.add('held');
      instant(true);
      if (mode === 'page') holdJumps(); else holdScroll();
    }, HOLD_AFTER);
  }
  // Page mode: jump screen after screen, faster and faster (about 3 to 12 a second).
  function holdJumps() {
    var delay = 350;
    (function again() {
      if (!hold || loading) return;
      var before = getY();
      setY(clamp(before + hold.d * jumpSize()));
      if (Math.abs(getY() - before) < 1) { holdEnd(); return; }
      delay = Math.max(80, delay * 0.85);
      hold.timer = setTimeout(again, delay);
    })();
  }
  // Scroll mode: scroll fast, faster and faster (1,500 up to 20,000 points a second).
  function holdScroll() {
    var speed = 1500, prev = 0, still = 0;
    (function frame(ts) {
      if (!hold || loading) return;
      if (prev) {
        var dt = Math.min(ts - prev, 100);
        speed = Math.min(20000, speed * Math.pow(2, dt / 700));
        var before = getY();
        setY(clamp(before + hold.d * speed * dt / 1000));
        still = Math.abs(getY() - before) < 1 ? still + dt : 0;
        if (still > 200) { holdEnd(); return; }
      }
      prev = ts;
      hold.raf = requestAnimationFrame(frame);
    })(0);
  }
  function holdEnd() {
    if (!hold) return;
    clearTimeout(hold.timer);
    cancelAnimationFrame(hold.raf);
    hold.btn.classList.remove('held');
    hold = null;
    // Continue from the new place.
    if (tgt) pos = getY();
    prevY = null; stuck = 0; atEnd = 0; waited = 0; last = 0; pendWait = 0;
    if (!on) instant(false);
  }

  function step(d) {
    // The next chapter is on its way. A second press must not skip a chapter.
    if (loading) return;
    if (!tgt) tgt = pick() || root;
    // ▼ at the bottom of the page goes to the next chapter.
    if (d > 0 && atBottom()) { goNext(); return; }
    instant(true);
    pos = clamp(getY() + d * jumpSize());
    setY(pos);
    if (!on) instant(false);
    // In Page mode, wait the full time before the next jump.
    waited = 0;
    atEnd = 0;
  }

  // Find the next chapter link or button. Returns { url, el }, or null.
  // Each link or button gets points. The one with the most points wins.
  var NEXT_WORDS = /^(next|next chapter|next chap|next ch\.?|next episode|next ep\.?|next page|chapter ›|다음|다음화|次|次へ|次の話|下一|下一章|下一话|下一話|siguiente|suivant|próximo|proximo|weiter)/;
  var CHAPTER = /\b(chapter|chap|ch|episode|ep)\b|화|話|章/;
  function visible(e) { return !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length); }
  function findNext() {
    var best = null, top = 0;
    var cands = document.querySelectorAll('a[href], link[rel~="next"][href], button, [role="button"], [role="link"], [onclick]');
    Array.prototype.forEach.call(cands, function (a) {
      if (host.contains(a) || clicked.indexOf(a) >= 0) return;
      var url = null, href = a.getAttribute('href');
      if (href && !/^(#|javascript:)/i.test(href.trim())) {
        try { url = new URL(href, location.href); } catch (e) { return; }
        if (url.origin !== location.origin || !/^https?:/.test(url.protocol) || guard.outbound(url.href)) return;
        url = url.href.split('#')[0];
        if (visited.indexOf(url) >= 0) return;
      }
      var alt = a.querySelector && a.querySelector('img[alt]');
      var text = ((a.textContent || '') + ' ' + (a.getAttribute('aria-label') || '') + ' ' +
        (a.getAttribute('title') || '') + ' ' + (alt ? alt.alt : '')).replace(/\s+/g, ' ').trim().toLowerCase();
      var own = ((typeof a.className === 'string' ? a.className : '') + ' ' + (a.id || '')).toLowerCase();
      var par = a.parentElement;
      var near = par ? ((typeof par.className === 'string' ? par.className : '') + ' ' + (par.id || '')).toLowerCase() : '';
      if (/prev|이전|前|上一|anterior|précédent/.test(text + ' ' + own) || /\bback\b|^[‹«←<]+$/.test(text)) return;
      if (a.disabled || a.getAttribute('aria-disabled') === 'true' || /disabled/.test(own)) return;
      // Image sliders also have "next" buttons. Skip them.
      if (/swiper|slick|carousel|slider|owl-|glide|splide|gallery|lightbox|bullet/.test(own + ' ' + near)) return;
      var score = 0;
      if (/(^|\s)next(\s|$)/i.test(a.getAttribute('rel') || '')) score += 100;
      if (NEXT_WORDS.test(text)) score += 50;
      else if (/^[›»→>]+$|^next\b|\bnext\b/.test(text)) score += 40;
      if (CHAPTER.test(text)) score += 20;
      if (/next/.test(own)) score += 40;
      else if (/next/.test(near) && !/prev/.test(text + own)) score += 30;
      if (a.nodeName !== 'LINK') score += visible(a) ? 10 : -30;
      if (score > top) { top = score; best = { url: url, el: a }; }
    });
    return top >= 40 ? best : null;
  }

  // The status panel.
  var status = false, nextSeen = '', nextAt = 0;
  var dbg = document.createElement('div');
  dbg.className = 'dbg';
  shadow.appendChild(dbg);
  function describe(e) {
    if (e === root) return 'whole page';
    return 'box ' + e.nodeName.toLowerCase() + (e.id ? '#' + e.id : '') +
      (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  }
  function showStatus(force) {
    if (!status || !alive) return;
    var t = tgt || pick() || root, was = tgt;
    tgt = t;
    var y = Math.round(getY()), end = Math.round(maxY());
    // Look for the next chapter link once a second. It takes time on big pages.
    if (force || Date.now() - nextAt > 1000) {
      nextAt = Date.now();
      var n = findNext(), g = guessNext();
      nextSeen = n ? 'link "' + (n.el.textContent || '').trim().slice(0, 20) + '" ' + (n.url ? new URL(n.url).pathname : '(button)')
        : g ? 'address + 1: ' + new URL(g.url).pathname : 'none';
    }
    tgt = was;
    var imgs = 0, list = document.images;
    for (var i = 0; i < list.length; i++) if (list[i].getAttribute('src') && !list[i].complete) imgs++;
    dbg.textContent =
      'Scrolls: ' + describe(t) + '\n' +
      'Place: ' + y + ' (height says end ' + end + ')\n' +
      'Stuck: ' + (stuck / 1000).toFixed(1) + ' s\n' +
      'Playing: ' + (on ? 'yes' : 'no') + (loading ? ', loading' : '') + ', ' + mode + ', ' + (dir > 0 ? 'down' : 'up') + '\n' +
      'Not moved for: ' + ((Date.now() - movedAt) / 1000).toFixed(1) + ' s\n' +
      'At end: ' + (atEnd / 1000).toFixed(1) + ' s, image wait: ' + (pendWait / 1000).toFixed(1) + ' s\n' +
      'Images loading: ' + imgs + ' of ' + list.length + '\n' +
      'Next: ' + (autoNext ? 'on' : 'OFF') + ', ' + nextSeen + '\n' +
      'Loaded early: ' + (pre ? (pre.ready ? 'yes' : 'in progress') : 'no') + '\n' +
      'Clean: ' + (clean ? 'on' : 'OFF') + ', pop-ups blocked ' + guard.popups + ', ads hidden ' + cleanHid + ', closed ' + cleanClosed + ', frames locked ' + lockedFrames.length + '\n' +
      'Size: ' + size + '%, units ' + rectF.toFixed(2) + ' / ' + boxF.toFixed(2) + '\n' +
      'Last message: ' + (lastSaid || '-');
  }
  var statusT = setInterval(function () {
    // Some sites build their page again and remove the bar. Put it back.
    if (alive && !host.isConnected && document.body) document.body.appendChild(host);
    showStatus(false);
  }, 300);

  // A short message next to the bar.
  var note = document.createElement('div');
  note.className = 'note';
  shadow.appendChild(note);
  var noteT = 0;
  function say(text) {
    lastSaid = text;
    note.textContent = text;
    note.style.display = 'block';
    clearTimeout(noteT);
    noteT = setTimeout(function () { note.style.display = 'none'; }, 4000);
  }

  // Go to the next chapter. Returns false when there is none.
  // Add 1 to a number and keep its leading zeros: 02 -> 03, 09 -> 10, 113 -> 114.
  function bump(str) {
    var n = String(parseInt(str, 10) + 1);
    while (n.length < str.length) n = '0' + n;
    return n;
  }
  // Guess the next chapter address: add 1 to the chapter number in the address.
  // Use the number after a word like "chapter" or "ep". Else use the last number.
  function guessNext() {
    var u = new URL(location.href), path = u.pathname, re = /\d+/g, m, all = [], use = null;
    while ((m = re.exec(path))) all.push(m);
    all.forEach(function (x) {
      if (/(chapter|chap|ch|episode|ep|화|話)[-_\/ .]*$/i.test(path.slice(Math.max(0, x.index - 12), x.index))) use = x;
    });
    use = use || all[all.length - 1];
    if (!use) return null;
    u.pathname = path.slice(0, use.index) + bump(use[0]) + path.slice(use.index + use[0].length);
    u.hash = '';
    return { url: u.href, num: bump(use[0]) };
  }

  function goNext() {
    var next = findNext();
    if (!next) {
      // No link found. Try the next number in the address.
      var guess = guessNext();
      if (guess && visited.indexOf(guess.url) < 0) {
        say('Next chapter (address + 1)…');
        loadNext(guess.url, guess.num);
        return true;
      }
      say('No next chapter link found');
      return false;
    }
    say('Next chapter…');
    if (next.url && next.el.nodeName !== 'BUTTON') {
      loadNext(next.url);
    } else {
      // A button that runs the site's own code. Tap it, as you would.
      var before = location.href;
      loading = true;
      save('scroller-resume', Date.now());
      clicked.push(next.el);
      next.el.click();
      setTimeout(function () {
        loading = false;
        if (!alive) return;
        // The site changed the page without a new load. Start at the top.
        if (location.href !== before) {
          visited.push(location.href.split('#')[0]);
          tgt = pick() || root;
          if (on) instant(true);
          pos = 0; setY(0);
        }
        resetEnd();
      }, 2000);
    }
    return true;
  }

  // Many sites load images only when you get near them. Copy the real
  // image address into place, because the site's own code does not run here.
  function fixImages(rootEl) {
    rootEl.querySelectorAll('img, source').forEach(function (img) {
      ['data-src', 'data-lazy-src', 'data-original', 'data-url', 'data-lazy'].forEach(function (k) {
        // The real image address. The site's own code would copy it into place.
        var v = img.getAttribute(k);
        if (v && /^(https?:|\/|\.)|^[\w-]+[\/.]/.test(v) && v !== img.getAttribute('src')) img.setAttribute('src', v);
      });
      var ss = img.getAttribute('data-srcset') || img.getAttribute('data-lazy-srcset');
      if (ss) img.setAttribute('srcset', ss);
      img.removeAttribute('loading');
    });
  }

  // Open the next chapter as a new page. Tap the bookmark there, and it starts playing.
  function openNext(url) {
    save('scroller-resume', Date.now());
    // Scroller asked for this page, so the pop-up guard lets it through.
    try { guard.okUrl = new URL(url, location.href).href; guard.okAt = Date.now(); } catch (e) {}
    location.href = url;
  }

  // Get a chapter from the site. Gives { url, doc }.
  // guessNum is set when the address is a guess (address + 1).
  function fetchChapter(url, guessNum) {
    // Stop waiting if the site does not answer in time.
    var ctrl = window.AbortController ? new AbortController() : null;
    var limit = setTimeout(function () { if (ctrl) ctrl.abort(); }, LOAD_LIMIT);
    function done() { clearTimeout(limit); }
    return fetch(url, { credentials: 'include', signal: ctrl ? ctrl.signal : undefined }).then(function (r) {
      // A guessed address that does not exist, or that sends you back to
      // another page (for example the title page): there is no next chapter.
      if (guessNum && (r.status === 404 || r.status === 410 || (r.redirected && r.url.indexOf(guessNum) < 0))) {
        throw new Error('none');
      }
      if (!r.ok || new URL(r.url).origin !== location.origin) throw new Error('not ok');
      return r.text().then(function (html) {
        done();
        var doc = new DOMParser().parseFromString(html, 'text/html');
        if (!doc.body || !doc.body.children.length) throw new Error('empty');
        fixImages(doc.body);
        return { url: r.url, doc: doc };
      });
    }).catch(function (e) { done(); throw e; });
  }

  // Get the next chapter early, when the end of this chapter is near. The
  // change at the end is then almost at once. The first images load early too.
  var pre = null, preAt = 0, preCheck = 0;
  // pushed: a chapter was loaded into this page, and the address was changed.
  // The Back button of Safari then changes only the address. So load that page.
  // A link to another place on the same page changes only the part after "#".
  // That must not load the page again.
  var pushed = false, shownUrl = '';
  function onPop() { if (pushed && location.href.split('#')[0] !== shownUrl) location.reload(); }
  window.addEventListener('popstate', onPop);
  // About how many screens are left before the end of the page.
  function screensLeft() {
    if (tgt !== root) return (tgt.scrollHeight - tgt.clientHeight - tgt.scrollTop) / Math.max(1, tgt.clientHeight);
    var end = Math.max(document.body ? boxOf(document.body).bottom : 0, boxOf(document.documentElement).bottom);
    return (end - innerHeight) / Math.max(1, innerHeight);
  }
  function preload() {
    preAt = Date.now();
    var next = findNext(), url, num;
    if (next) {
      // A button that runs the site's own code cannot be loaded early.
      if (!next.url || next.el.nodeName === 'BUTTON') return;
      url = next.url;
    } else {
      var guess = guessNext();
      if (!guess || visited.indexOf(guess.url) >= 0) return;
      url = guess.url; num = guess.num;
    }
    var mine = pre = { url: url, from: location.href, promise: fetchChapter(url, num), ready: false, imgs: [] };
    mine.promise.then(function (got) {
      mine.ready = true;
      var list = got.doc.body.querySelectorAll('img[src]');
      for (var i = 0; i < list.length && i < 8; i++) {
        try {
          var im = new Image();
          im.src = new URL(list[i].getAttribute('src'), got.url).href;
          mine.imgs.push(im);
        } catch (e) {}
      }
    }, function (e) {
      // It did not load in time. Forget it, so the end of the chapter tries again.
      // "none" stays: it means there is no next chapter.
      if (pre === mine && !(e && e.message === 'none')) pre = null;
    });
  }

  // Load the next chapter into this page, so Scroller keeps running.
  // If that does not work on this site, open it as a new page.
  function loadNext(url, guessNum) {
    loading = true;
    visited.push(url);
    var early = pre && pre.url === url ? pre.promise : null;
    pre = null; preAt = 0;
    (early || fetchChapter(url, guessNum)).then(function (got) {
      var doc = got.doc;
      // A site that adds its images with its own code sends a page with few
      // images. The site's code does not run here, so open it as a new page.
      var oldImgs = document.body.querySelectorAll('img').length;
      var newImgs = doc.body.querySelectorAll('img').length;
      if (oldImgs >= 3 && newImgs < oldImgs * 0.3) throw new Error('scripts');
      history.pushState(null, '', got.url);
      pushed = true;
      shownUrl = location.href.split('#')[0];
      visited.push(got.url.split('#')[0]);
      if (doc.title) document.title = doc.title;
      document.body.className = doc.body.className;
      Array.prototype.slice.call(document.body.childNodes).forEach(function (n) { if (n !== host) n.remove(); });
      Array.prototype.slice.call(doc.body.childNodes).forEach(function (n) {
        if (n.nodeName !== 'SCRIPT') document.body.insertBefore(document.adoptNode(n), host);
      });
      fixImages(document.body);
      tgt = pick() || root;
      if (on) instant(true);
      pos = 0;
      setY(0);
      resetEnd();
      // Start again after a moment.
      setTimeout(function () { loading = false; resetEnd(); }, 1000);
      // When the images have loaded, check the page. If it is still almost
      // empty, the site builds its pages with scripts, so open it as a new page.
      var here = location.href, waitedFor = 0;
      (function check() {
        if (!alive || location.href !== here) return;
        if (imagesPending() && waitedFor < IMAGE_WAIT) {
          waitedFor += 500;
          setTimeout(check, 500);
          return;
        }
        if (maxY() < innerHeight * 0.2) openNext(here);
      })();
    }).catch(function (e) {
      loading = false;
      if (!alive) return;
      if (e && e.message === 'none') {
        say('No next chapter');
        setPlay(false);
      } else {
        openNext(url);
      }
    });
  }

  function setPlay(v) {
    on = v; last = 0;
    if (on) {
      started = true;
      tgt = pick() || root;
      instant(true);
      pos = getY();
      resetEnd();
    } else {
      instant(false);
    }
    play.textContent = on ? '❚❚' : '▶';
    play.setAttribute('aria-label', on ? 'Stop scrolling' : 'Start scrolling');
    wake(on);
  }

  // Start or stop.
  function toggle() {
    setPlay(!on);
    // You paused: the next page waits too (Userscripts app version).
    save('scroller-resume', on ? Date.now() : 0);
  }

  function onKey(e) {
    if (e.code === 'Space' && !/INPUT|TEXTAREA/.test(e.target.tagName) && !e.target.isContentEditable) {
      e.preventDefault();
      toggle();
    }
  }
  // When you scroll by hand, scrolling continues from your new place.
  function onHand() { byHand = true; }

  // ---------- Clean: hide and close ads ----------
  // Every second, Scroller looks for ads: ad boxes and ad frames in the page,
  // ad bars fixed to the screen, and large boxes that cover the page. It taps
  // the close button of a box that covers the page. If there is none, it hides
  // the box when it looks like an ad. A box that does not look like an ad (for
  // example a cookie notice) stays. Clean off puts everything back.
  var cleanHid = 0, cleanClosed = 0, hiddenEls = [], styledEls = [], tappedAt = [], lastBlockSay = 0, lockedFrames = [], labelTurn = 0;
  // The label that sites must put on an ad, in some languages.
  var AD_LABEL = /^\s*(advertisements?|advertising|sponsored|ads?|publicit[ée]|anzeige|publicidad|pubblicit[àa]|reklama|iklan|quảng cáo|광고|広告|广告|廣告)\s*$/i;
  var AD_WORDS = /^(ad|ads|adv|advert|adverts|advertising|advertisement|adbox|adsbox|adslot|adunit|adwrap|adcontainer|adbanner|banner-ad|bannerad|sponsor|sponsored|popunder|popads|interstitial|preroll)$/;
  var AD_NETS = /adsterra|propeller|popads|popcash|exoclick|exosrv|juicyads|adcash|hilltop|monetag|clickadu|galaksion|a-ads|ezoic|googlesyndication|doubleclick|adservice|outbrain|taboola|mgid|revcontent|adnxs|pubmatic|criteo|onclicka|admaven|realsrv|tsyndicate|ad-maven|adskeeper/i;
  var AD_SIZES = ['300x250', '728x90', '320x50', '320x100', '160x600', '300x600', '970x90', '970x250', '468x60', '336x280', '250x250', '120x600'];
  var CLOSE_WORDS = /^(×|✕|✖|✗|x|close|close ad|close this ad|skip|skip ad|skip ads|no thanks|no, thanks|dismiss|閉じる|닫기|关闭|關閉|cerrar|fermer|schließen)$/;
  // Your tap on a link to another site (or on a link that passes you on to one):
  // ask first, so an accidental tap on an ad does not take you away.
  var ask = document.createElement('div');
  ask.className = 'ask';
  var askText = document.createElement('div');
  var askOpen = document.createElement('button'), askStay = document.createElement('button');
  askOpen.textContent = 'Open'; askStay.textContent = 'Stay';
  askOpen.className = 'askopen';
  ask.appendChild(askText); ask.appendChild(askOpen); ask.appendChild(askStay);
  shadow.appendChild(ask);
  var askUrl = '', askNew = false, askT = 0;
  function askClose() { ask.style.display = 'none'; askUrl = ''; clearTimeout(askT); }
  askStay.addEventListener('click', askClose);
  askOpen.addEventListener('click', function () {
    var u = askUrl, n = askNew;
    askClose();
    if (!u) return;
    guard.okUrl = u; guard.okAt = Date.now();
    if (n && guard.realOpen) guard.realOpen(u); else location.assign(u);
  });
  guard.askLeave = function (url, newTab) {
    var name = url;
    try { name = new URL(url).hostname || url; } catch (e) {}
    askText.textContent = 'Open a link to ' + name + '?';
    askUrl = url; askNew = newTab;
    ask.style.display = 'block';
    clearTimeout(askT);
    askT = setTimeout(askClose, 10000);
  };
  guard.onBlock = function () {
    if (Date.now() - lastBlockSay > 8000) { lastBlockSay = Date.now(); say('Pop-up blocked'); }
  };
  function words(e) {
    var c = typeof e.className === 'string' ? e.className : (e.getAttribute && e.getAttribute('class')) || '';
    return (c + ' ' + (e.id || '')).toLowerCase().split(/[\s_]+/).concat((c + ' ' + (e.id || '')).toLowerCase().split(/[\s_-]+/));
  }
  function adWords(e) {
    var w = words(e);
    // Names that say "no ads" (for example "no-ads", "ad-free").
    if (/no-?ads?\b|ad-?free|without-?ads/i.test(w.join(' '))) return false;
    for (var i = 0; i < w.length; i++) if (AD_WORDS.test(w[i]) || AD_NETS.test(w[i])) return true;
    return false;
  }
  function adFrame(f) {
    var src = f.getAttribute('src') || '';
    if (AD_NETS.test(src) || AD_NETS.test(f.id || '') || AD_NETS.test(f.getAttribute('name') || '')) return true;
    var size = Math.round(f.offsetWidth) + 'x' + Math.round(f.offsetHeight);
    return guard.other(src) && AD_SIZES.indexOf(size) >= 0;
  }
  // The things you read: never hide them. A box with large images (the manga
  // pages), the bar, the part that scrolls, or many links of this site (menus).
  function keep(e) {
    if (e === document.body || e === document.documentElement || e === host || e.contains(host) || (tgt && tgt !== root && e.contains(tgt))) return true;
    // Big images: the chapter. Images that have not loaded yet have no size
    // (the site loads them later), so count them too.
    var big = 0, waiting = 0, imgs = e.querySelectorAll('img');
    for (var i = 0; i < imgs.length && big < 2 && waiting < 3; i++) {
      if (imgs[i].offsetHeight > 250 && imgs[i].offsetWidth > 250) big++;
      else if (!imgs[i].complete || !imgs[i].naturalWidth) waiting++;
    }
    if (big >= 2 || waiting >= 3) return true;
    // Ads are not taller than two screens.
    if (e.offsetHeight > innerHeight * 2) return true;
    var own = 0, links = e.querySelectorAll('a[href]');
    for (var j = 0; j < links.length && own < 4; j++) if (!guard.other(links[j].href)) own++;
    return own >= 4;
  }
  // An ad: ad words or an ad frame in it, or only links to other sites.
  function adLike(e) {
    if (adWords(e) || (e.nodeName === 'IFRAME' && adFrame(e))) return true;
    var inner = e.querySelectorAll('[class],[id],iframe');
    for (var i = 0; i < inner.length && i < 60; i++) if (adWords(inner[i]) || (inner[i].nodeName === 'IFRAME' && adFrame(inner[i]))) return true;
    var links = e.querySelectorAll('a[href]'), outside = 0;
    for (var j = 0; j < links.length; j++) if (guard.outbound(links[j].href)) outside++;
    if (!links.length || outside < links.length || (e.textContent || '').trim().length >= 200) return false;
    // A notice with a real button (for example "Accept" or "OK") is not an ad.
    var btns = e.querySelectorAll('button, input[type="button"], input[type="submit"]');
    for (var k = 0; k < btns.length; k++) if ((btns[k].textContent || btns[k].value || '').trim().length > 1) return false;
    return true;
  }
  function hide(e) {
    if (e.__scrollerHidden) return;
    e.__scrollerHidden = true;
    hiddenEls.push([e, e.style.getPropertyValue('display'), e.style.getPropertyPriority('display')]);
    e.style.setProperty('display', 'none', 'important');
    cleanHid++;
  }
  function setStyle(e, prop, value) {
    styledEls.push([e, prop, e.style.getPropertyValue(prop), e.style.getPropertyPriority(prop)]);
    e.style.setProperty(prop, value, 'important');
  }
  function cleanUndo() {
    hiddenEls.forEach(function (h) { h[0].__scrollerHidden = false; if (h[1]) h[0].style.setProperty('display', h[1], h[2]); else h[0].style.removeProperty('display'); });
    styledEls.forEach(function (h) { if (h[2]) h[0].style.setProperty(h[1], h[2], h[3]); else h[0].style.removeProperty(h[1]); });
    lockedFrames.forEach(function (l) {
      var fr = l[0];
      fr.__scrollerLocked = false;
      if (l[1] === null) fr.removeAttribute('sandbox'); else fr.setAttribute('sandbox', l[1]);
      if (fr.isConnected) reloadFrame(fr);
    });
    hiddenEls = []; styledEls = []; tappedAt = []; lockedFrames = [];
  }
  // Load a frame again, so its new lock works. It replaces the frame's page in
  // the history: a new history entry would make Back go back in the frame
  // first, and not leave the page.
  function reloadFrame(fr) {
    var src = fr.getAttribute('src');
    try { fr.contentWindow.location.replace(new URL(src, location.href).href); }
    catch (e) { fr.setAttribute('src', src); }
  }
  // How much of the screen the box covers, from 0 to 1.
  function covers(e) {
    var r = boxOf(e);
    var w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
    var h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    return (w * h) / (innerWidth * innerHeight);
  }
  // Tap the close button of a box that covers the page. Returns true if it tapped one.
  function tapClose(box) {
    var cands = box.querySelectorAll('button, a, [role="button"], span, div, i, svg, [onclick]'), now = Date.now();
    for (var i = 0; i < cands.length && i < 400; i++) {
      var c = cands[i];
      if (c.offsetParent === null && c.nodeName !== 'svg') continue;
      var text = (c.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
      var label = ((c.getAttribute('aria-label') || '') + ' ' + (c.getAttribute('title') || '')).toLowerCase();
      var w = words(c), word = false;
      for (var k = 0; k < w.length; k++) if (/^(close|closebtn|close-btn|btn-close|closebutton|dismiss|skip|skip-btn)$/.test(w[k])) word = true;
      if (!(CLOSE_WORDS.test(text) || /\b(close|dismiss|skip)\b/.test(label) || (word && text.length < 20))) continue;
      if (covers(c) > 0.1) continue;
      var link = c.closest('a[href]');
      if (link && guard.other(link.href)) continue;   // a "close" that is really a link to an ad
      var seen = tappedAt.filter(function (t) { return t[0] === c; })[0];
      if (seen && now - seen[1] < 1500) return true;
      if (seen) seen[1] = now; else tappedAt.push([c, now]);
      try { if (typeof c.click === 'function') c.click(); else c.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); } catch (e) {}
      cleanClosed++;
      return true;
    }
    return false;
  }
  function cleanScan() {
    if (!clean || !alive || !document.body) return;
    var acted = false;
    // 1. Ad frames and ad boxes in the page.
    var list = document.querySelectorAll('iframe, [class*="ad" i], [id*="ad" i], [class*="sponsor" i], [id*="sponsor" i], [class*="banner" i], [class*="popup" i], [class*="interstitial" i], ins');
    for (var i = 0; i < list.length && i < 800; i++) {
      var e = list[i];
      if (e.__scrollerHidden || host.contains(e)) continue;
      if (e.nodeName === 'IFRAME' ? adFrame(e) : (adWords(e) || (e.nodeName === 'INS' && /adsbygoogle/.test(e.className)))) {
        if (!keep(e)) { hide(e); acted = true; }
      }
    }
    // Links that the site marks as paid (rel="sponsored").
    var paid = document.querySelectorAll('a[rel~="sponsored"]');
    for (var p = 0; p < paid.length && p < 100; p++) if (!paid[p].__scrollerHidden && !keep(paid[p])) { hide(paid[p]); acted = true; }
    // Boxes with only a label such as "Advertisement" in them, at the top: the
    // ad is in the same box. Many sites give their ad boxes random names, but
    // they must show this label. (Every 5 s, because it looks at many things.)
    if (++labelTurn % 5 === 1) {
      var small = document.querySelectorAll('div, span, p, small, center, h4, h5, h6, label');
      for (var q = 0; q < small.length && q < 4000; q++) {
        var lb = small[q];
        if (lb.childElementCount || !AD_LABEL.test(lb.textContent || '') || host.contains(lb)) continue;
        var box = lb.parentElement;
        if (box && !box.__scrollerHidden && box !== document.body && !keep(box)) { hide(box); acted = true; }
      }
    }
    // 2. Boxes fixed to the screen: the top two levels of the page, where sites put them.
    var tops = document.querySelectorAll('body > *, body > * > *');
    for (var j = 0; j < tops.length && j < 600; j++) {
      var b = tops[j];
      if (b.__scrollerHidden || b === host || b.offsetParent === null && getComputedStyle(b).position !== 'fixed') continue;
      var cs = getComputedStyle(b);
      if (cs.position !== 'fixed' && cs.position !== 'sticky' && !(cs.position === 'absolute' && (parseInt(cs.zIndex, 10) || 0) >= 1000)) continue;
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      var part = covers(b);
      // A box that showed up just after your own tap on a button of the site
      // is yours (for example a menu you opened). Clean does not close it.
      if (!b.__scrollerSeen) {
        b.__scrollerSeen = Date.now();
        if (b.__scrollerSeen - guard.ctrlAt < 2500) b.__scrollerYours = true;
      }
      if (part === 0 || keep(b)) continue;
      // A frame of another site fixed to the screen: an ad (not a "prove you
      // are human" box).
      if (b.nodeName === 'IFRAME' && guard.other(b.getAttribute('src') || '') && !/captcha|challenges\.cloudflare/i.test(b.getAttribute('src') || '')) { hide(b); acted = true; continue; }
      if (part > 0.25) {
        // A box that covers the page: an invisible trap first, then a close button, then an ad.
        if (parseFloat(cs.opacity) < 0.05 || (b.nodeName === 'A' && (guard.outbound(b.href) || !(b.textContent || '').trim() && !b.querySelector('img,picture,video,canvas,svg')))) { setStyle(b, 'pointer-events', 'none'); hide(b); acted = true; continue; }
        if (!b.__scrollerYours && tapClose(b)) { acted = true; continue; }
        if (adLike(b)) { hide(b); acted = true; }
      } else if (adLike(b)) {
        // An ad bar fixed to the top or bottom of the screen.
        hide(b); acted = true;
      }
    }
    // 3. Frames of other sites: lock them, so a tap inside (for example on an ad)
    // cannot open a pop-up or send this page to another site. The frame loads
    // again once with the lock.
    // A frame that has its own lock, but one that lets pop-ups through, gets
    // those parts of its lock taken away.
    var frames = document.querySelectorAll('iframe[src]');
    for (var f = 0; f < frames.length; f++) {
      var fr = frames[f], src = fr.getAttribute('src'), had = fr.getAttribute('sandbox');
      if (fr.__scrollerHidden || fr.__scrollerLocked || !guard.other(src)) continue;
      if (had !== null && !/allow-(popups|top-navigation)/i.test(had)) continue;
      fr.__scrollerLocked = true;
      lockedFrames.push([fr, had]);
      fr.setAttribute('sandbox', had === null ? 'allow-scripts allow-same-origin allow-forms allow-presentation' :
        had.split(/\s+/).filter(function (t) { return !/^allow-(popups|top-navigation)/i.test(t); }).join(' '));
      reloadFrame(fr);
    }
    // 4. An ad that covered the page can leave the page locked. Unlock it.
    if (acted) [document.documentElement, document.body].forEach(function (e) {
      if (/hidden|clip/.test(getComputedStyle(e).overflowY) && !styledEls.some(function (s) { return s[0] === e && s[1] === 'overflow'; })) setStyle(e, 'overflow', 'auto');
    });
  }
  var cleanT = setInterval(cleanScan, 1000);

  // Tap the page to pause or continue. Only the half of the screen away from
  // the bar counts, and only a short tap that does not move. A tap on a link,
  // a button, or another control of the site does its normal work.
  // started: Scroller played on this page. Before that, a tap on the page does
  // nothing, so a tap on an empty place cannot start the scrolling by surprise.
  var tapStart = null, started = false;
  function isControl(n) {
    var first = n;
    for (; n && n.nodeType === 1 && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      if (/^(A|BUTTON|INPUT|SELECT|TEXTAREA|LABEL|SUMMARY|VIDEO|AUDIO|IFRAME)$/.test(n.nodeName)) return true;
      if (n.isContentEditable || n.hasAttribute('onclick')) return true;
      if (/^(button|link|menuitem|tab|checkbox|switch|slider)$/.test(n.getAttribute('role') || '')) return true;
    }
    // Sites mark other things you can tap with a "pointer" cursor. Some sites
    // set it on the whole page; then it tells nothing.
    try {
      if (first && first.nodeType === 1 && getComputedStyle(first).cursor === 'pointer' &&
          getComputedStyle(document.body).cursor !== 'pointer') return true;
    } catch (e) {}
    return false;
  }
  function onTapDown(e) {
    tapStart = null;
    if (!tapOn || !e.isPrimary || e.button > 0 || e.target === host) return;
    tapStart = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId };
  }
  function onTapUp(e) {
    var st = tapStart;
    tapStart = null;
    if (!st || e.pointerId !== st.id || e.target === host || loading || hold) return;
    if (Date.now() - st.t > 350 || Math.abs(e.clientX - st.x) > 10 || Math.abs(e.clientY - st.y) > 10) return;
    var away = right ? e.clientX < innerWidth / 2 : e.clientX > innerWidth / 2;
    if (!away || !started || isControl(e.target)) return;
    toggle();
    tapActedAt = Date.now();
    say(on ? 'Playing' : 'Paused. Tap the page to continue');
  }
  function onTapCancel() { tapStart = null; }

  // Guards against an accidental zoom of the page. Safari zooms on a double
  // tap. Presses that are meant for the bar must never count as one:
  // - a touch next to the bar (a near miss) is taken away from the page,
  // - a touch on the page just after a press on the bar is taken away too,
  // - a tap that paused or continued makes no click on the page.
  var tapActedAt = 0, NEAR = 40;
  function nearBar(x, y) {
    var r = bar.getBoundingClientRect();
    return x > r.left - NEAR && x < r.right + NEAR && y > r.top - NEAR && y < r.bottom + NEAR;
  }
  function onTouchEnd(e) {
    fingers = e.touches ? e.touches.length : 0;
    if (e.target === host) return;   // the bar handles its own touches
    var t = e.changedTouches && e.changedTouches[0], now = Date.now();
    if (now - tapActedAt < 150 || now - barPressAt < 400 || (t && nearBar(t.clientX, t.clientY))) prevent(e);
  }
  // Two fingers (a pinch) while you press the bar: no zoom.
  function onGesture(e) { if (hold || Date.now() - barPressAt < 800) prevent(e); }
  // fingers: how many fingers are on the screen. A finger that holds the page
  // in place must not look like the end of the chapter.
  var fingers = 0, touchAt = 0;
  function onTouchStart(e) { fingers = e.touches ? e.touches.length : 1; touchAt = Date.now(); }
  document.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
  document.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
  document.addEventListener('touchcancel', onTouchEnd, { capture: true, passive: false });
  document.addEventListener('gesturestart', onGesture, { capture: true, passive: false });
  function onResize() { place(); }
  document.addEventListener('pointerdown', onTapDown, { capture: true, passive: true });
  document.addEventListener('pointerup', onTapUp, { capture: true, passive: true });
  document.addEventListener('pointercancel', onTapCancel, { capture: true, passive: true });
  window.addEventListener('resize', onResize);

  var hands = ['touchmove', 'wheel'];
  hands.forEach(function (t) { document.addEventListener(t, onHand, { capture: true, passive: true }); });
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pagehide', onLeave);

  function tick(ts) {
    if (!alive) return;
    if (on && tgt && !loading && !hold) {
      var dt = last ? ts - last : 0;
      last = ts;
      // The part that scrolls was removed by the site. Find it again.
      if (tgt !== root && !tgt.isConnected) { tgt = pick() || root; instant(true); pos = getY(); }
      // Skip a long gap (Safari was in the background), so the page does not jump.
      // Slow frames on a busy page still move, so the page does not freeze.
      if (dt > 0 && dt < 1000) {
        dt = Math.min(dt, 250);
        if (byHand) { pos = getY(); byHand = false; prevY = null; }
        var y = getY(), h = screenH();
        // Near the end of the chapter (3 screens or less), get the next chapter early.
        var now = Date.now();
        // The site changed the page by itself: the early chapter is out of date.
        if (pre && pre.from !== location.href) pre = null;
        if (dir > 0 && autoNext && !pre && now - preCheck > 500 && now - preAt > 3000) {
          preCheck = now;
          if (screensLeft() < 3) preload();
        }
        // Did the page really move? Measure from the last place where it clearly
        // moved, so very slow speeds (small steps) add up. If the code moved the
        // page and it did not move, it is stuck. In Page mode one failed jump is enough.
        if (prevY === null) prevY = y;
        if (Math.abs(y - prevY) >= 0.5) { stuck = 0; prevY = y; movedAt = Date.now(); }
        else if (tried) stuck = mode === 'page' ? 1000 : stuck + dt;
        // A finger holds the page (for up to 4 seconds): this is not the end.
        if (fingers > 0 && Date.now() - touchAt < 4000) stuck = 0;
        // The page does not follow. Continue from the real place, so the code
        // does not run ahead.
        if (stuck >= 200) pos = y;
        tried = false;
        if (mode === 'page') {
          // Wait, then jump one screen.
          waited += dt;
          if (waited >= WAITS[wi] * 1000) {
            waited = 0;
            pos = clamp(y + dir * jumpSize());
            setY(pos);
            tried = true;
          }
        } else {
          pos = clamp(pos + dir * SPEEDS[si] * dt / 1000);
          setY(pos);
          tried = true;
        }
        // The end of the chapter (or the top, when moving up): the code pushes
        // the page and it does not move. This works at every size, because it
        // does not use the page height.
        var edge = dir > 0 ? stuck >= 500 : (y <= 0 || stuck >= 500);
        if (edge && dir > 0 && pendWait < IMAGE_WAIT && imagesPending()) {
          // Images near the bottom are still loading. Wait for them.
          if (pendWait === 0) say('Waiting for images…');
          pendWait += dt;
          atEnd = 0;
        } else {
          if (edge && atEnd === 0 && dir > 0 && autoNext) say('End of chapter. Next chapter soon…');
          atEnd = edge ? atEnd + dt : 0;
          if (!edge) pendWait = 0;
        }
        // Wait a short time at the end. Then go to the next chapter.
        // If there is none, stop.
        if (atEnd > END_WAIT) {
          resetEnd();
          if (!(dir > 0 && autoNext && goNext())) {
            setPlay(false);
          }
        }
      }
    }
    requestAnimationFrame(tick);
  }

  // Close (the close button, or a second tap on the bookmark).
  function stop() {
    holdEnd();
    setPlay(false);
    save('scroller-resume', 0);
    alive = false;
    // Clean ends with the bar: the guard rests, and hidden things come back.
    guard.on = false;
    guard.askLeave = null;
    clearInterval(cleanT);
    cleanUndo();
    window.removeEventListener('pagehide', onLeave);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('popstate', onPop);
    document.removeEventListener('touchstart', onTouchStart, { capture: true });
    document.removeEventListener('touchend', onTouchEnd, { capture: true });
    document.removeEventListener('touchcancel', onTouchEnd, { capture: true });
    document.removeEventListener('gesturestart', onGesture, { capture: true });
    document.removeEventListener('pointerdown', onTapDown, { capture: true });
    document.removeEventListener('pointerup', onTapUp, { capture: true });
    document.removeEventListener('pointercancel', onTapCancel, { capture: true });
    clearInterval(statusT);
    hands.forEach(function (t) { document.removeEventListener(t, onHand, { capture: true }); });
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVisible);
    document.documentElement.style.zoom = '';
    host.remove();
    window.__scroller = null;
  }

  window.__scroller = { stop: stop };
  (document.body || document.documentElement).appendChild(host);
  update();
  cleanScan();
  requestAnimationFrame(tick);
  // Start playing. Wait a moment first, so the page can finish its layout.
  // The Userscripts app version starts only if it was playing on the last page.
  var since = Date.now() - load('scroller-resume', 0);
  if (!AUTO || (since >= 0 && since < RESUME_FOR)) {
    setTimeout(function () { if (alive && !on) setPlay(true); }, 500);
  }
})();
