/* ============================================================
 * SS HELPER v1.0 — Songscription Helper (console tool)
 * ------------------------------------------------------------
 * Dán vào DevTools Console trên trang songscription.ai
 * TRƯỚC khi upload / bấm transcribe.
 *
 * Tool chỉ LƯU LẠI những gì trang web đang hiển thị cho bạn
 * (sheet trong viewer, audio preview, log API để xem).
 * Tool KHÔNG mở khóa nội dung trả phí (MIDI/PDF/MusicXML
 * của gói Plus/Pro) — hàng trả phí thì không lấy.
 *
 * Lệnh: ssHelp() | ssScan() | ssSheet() | ssSheet(true)
 *       ssAudio() | ssLog() | ssCopy() | ssClear() | ssPanel()
 * ============================================================ */
(function () {
  'use strict';

  var TAG = '%c[SS]';
  var CSS = 'color:#fff;background:#6d28d9;padding:1px 5px;border-radius:3px;font-weight:bold';
  var V = '1.0';
  var LS_LOG = '__SS_LOG_V1__';

  if (window.__SS_HELPER__) {
    console.log(TAG + ' Tool da co san (v' + window.__SS_HELPER__.version + '). Go ssHelp() de xem huong dan.', CSS);
    try { window.__SS_HELPER__.panel(); } catch (e) {}
    return;
  }

  /* ============ PURE HELPERS (unit-testable) ============ */

  var NOISE = /(doubleclick|googletag|google-analytics|googlesyndication|googleads|adservice|facebook|fbcdn|sentry|hotjar|heap|segment\.io|amplitude|mixpanel|posthog|clarity|fullstory|intercom|crisp\.chat|tawk\.to|pusher|logrocket|datadog|newrelic|bugsnag|cloudflareinsights|plausible|umami|matomo|chartbeat|quantserve|scorecardresearch|criteo|taboola|outbrain|sharethis|addthis|analytics|telemetry|\/favicon|fonts\.googleapis|fonts\.gstatic|\.(js|mjs|css|png|jpe?g|gif|webp|ico|woff2?|ttf|otf|map|html)(\?|#|$))/i;

  var API_HINT = /(api|transcri|upload|song|audio|score|sheet|notation|job|task|order|file|render|export|convert|preview|credit|user|account|session)/i;

  var MEDIA_EXT = /\.(mp3|m4a|m4b|aac|wav|wave|ogg|oga|opus|flac|weba|webm|mp4|m4v|mov|mkv|mid|midi|rmi)(\?|#|$)/i;

  var MEDIA_CT = /^(audio\/|video\/|application\/octet-stream)/i;

  function nowStr() {
    try {
      var d = new Date();
      var p = function (n) { return (n < 10 ? '0' : '') + n; };
      return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    } catch (e) { return '??:??:??'; }
  }

  function trimUrl(u, n) {
    u = String(u || '');
    if (!n) n = 140;
    return u.length > n ? u.slice(0, n) + '…' : u;
  }

  function sanitize(name) {
    var s = String(name || 'file').toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^[.-]+|[.-]+$/g, '');
    if (s.length > 80) s = s.slice(0, 80);
    return s || 'file';
  }

  function guessExt(ct, url) {
    ct = String(ct || '').toLowerCase();
    if (ct.indexOf('audio/mpeg') >= 0 || ct.indexOf('audio/mp3') >= 0) return '.mp3';
    if (ct.indexOf('audio/wav') >= 0 || ct.indexOf('audio/x-wav') >= 0 || ct.indexOf('audio/wave') >= 0) return '.wav';
    if (ct.indexOf('audio/mp4') >= 0 || ct.indexOf('audio/x-m4a') >= 0 || ct.indexOf('audio/m4a') >= 0 || ct.indexOf('audio/aac') >= 0) return '.m4a';
    if (ct.indexOf('audio/ogg') >= 0 || ct.indexOf('application/ogg') >= 0) return '.ogg';
    if (ct.indexOf('audio/opus') >= 0) return '.opus';
    if (ct.indexOf('flac') >= 0) return '.flac';
    if (ct.indexOf('audio/webm') >= 0 || ct.indexOf('video/webm') >= 0) return '.webm';
    if (ct.indexOf('video/mp4') >= 0) return '.mp4';
    if (ct.indexOf('video/quicktime') >= 0) return '.mov';
    if (ct.indexOf('audio/midi') >= 0 || ct.indexOf('x-midi') >= 0) return '.mid';
    var m = MEDIA_EXT.exec(String(url || ''));
    if (m) {
      var e = m[1].toLowerCase();
      if (e === 'wave') return '.wav';
      if (e === 'mid' || e === 'midi' || e === 'rmi') return '.mid';
      if (e === 'weba') return '.webm';
      if (e === 'oga') return '.ogg';
      return '.' + e;
    }
    return '.bin';
  }

  function looksApiUrl(u) {
    u = String(u || '');
    try {
      var p = new URL(u, 'http://x.local');
      return /\/api(\/|$)/i.test(p.pathname) || API_HINT.test(p.pathname + p.search);
    } catch (e) { return API_HINT.test(u); }
  }

  function absUrl(u, base) {
    u = String(u || '');
    if (/^(blob:|data:)/i.test(u)) return u;
    try { return new URL(u, base || (typeof location !== 'undefined' ? location.href : 'http://x.local')).href; } catch (e) { return u; }
  }

  function classify(url, ct) {
    ct = String(ct || '');
    var noise = NOISE.test(url);
    var media = !noise && (MEDIA_CT.test(ct) || MEDIA_EXT.test(url));
    var api = !noise && !media && (/\bjson\b/i.test(ct) || looksApiUrl(url));
    return { noise: noise, media: media, api: api };
  }

  function stitchLayout(dims, maxSide) {
    if (!maxSide) maxSide = 12000;
    var items = dims || [];
    if (!items.length) return { width: 0, scaled: [], parts: [] };
    var W = 0, i;
    for (i = 0; i < items.length; i++) W = Math.max(W, Math.max(1, items[i].w));
    W = Math.min(W, 8192);
    var scaled = [];
    for (i = 0; i < items.length; i++) {
      scaled.push({ w: W, h: Math.max(1, Math.round(items[i].h * W / Math.max(1, items[i].w))) });
    }
    var parts = [], cur = [], H = 0;
    for (i = 0; i < scaled.length; i++) {
      if (cur.length && H + scaled[i].h > maxSide) {
        parts.push({ items: cur.slice(), height: H });
        cur = []; H = 0;
      }
      cur.push(i); H += scaled[i].h;
    }
    if (cur.length) parts.push({ items: cur.slice(), height: H });
    return { width: W, scaled: scaled, parts: parts };
  }

  /* ============ STATE ============ */

  var state = {
    calls: [],
    blobs: {},        // absUrl -> {blob, type, size, t}
    lastCopied: null,
    restored: 0,
    _sinceSave: 0
  };

  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }

  function persistLog() {
    var trim = state.calls.slice(-200).map(function (c) {
      return { t: c.t, k: c.k, m: c.m, u: c.u, s: c.s, sz: c.sz, ct: c.ct, api: c.api, media: c.media };
    });
    lsSet(LS_LOG, JSON.stringify(trim));
  }

  function loadLog() {
    var raw = lsGet(LS_LOG);
    if (!raw) return;
    try {
      var arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length) {
        state.calls = arr.concat(state.calls);
        state.restored = arr.length;
      }
    } catch (e) {}
  }

  /* ============ RECORD ============ */

  function record(kind, method, url, status, info) {
    try {
      info = info || {};
      if (/^(blob:|data:)/i.test(url)) return null;
      var cl = classify(url, info.ct);
      if (cl.noise) return null;
      var ent = {
        t: nowStr(),
        k: kind,
        m: String(method || 'GET').toUpperCase(),
        u: trimUrl(url, 160),
        s: status,
        sz: info.sz || 0,
        ct: info.ct || '',
        api: !!cl.api,
        media: !!cl.media,
        p: info.prev ? String(info.prev).slice(0, 600) : null
      };
      state.calls.push(ent);
      if (state.calls.length > 400) state.calls.splice(0, state.calls.length - 400);
      state._sinceSave++;
      if (state._sinceSave >= 8) { persistLog(); state._sinceSave = 0; }
      if (cl.media) captureMedia(url, info.res);
      return ent;
    } catch (e) { return null; }
  }

  function captureMedia(url, res) {
    var key = absUrl(url);
    if (state.blobs[key]) return;
    try {
      if (!res || typeof res.clone !== 'function') return;
      res.clone().blob().then(function (b) {
        if (!b || !b.size) return;
        if (b.size > 80 * 1024 * 1024) return; // 80MB guard
        state.blobs[key] = { blob: b, type: b.type, size: b.size, t: nowStr() };
        logBox('Đã giữ sẵn audio: ' + trimUrl(key, 80) + ' (' + Math.round(b.size / 1024) + ' KB) → bấm AUDIO để tải', '#eab308');
      }).catch(function () {});
    } catch (e) {}
  }

  /* ============ HOOKS ============ */

  function hookFetch() {
    if (typeof window.fetch !== 'function') return;
    var of = window.fetch;
    window.fetch = function (input, init) {
      var url, method;
      try {
        url = absUrl(typeof input === 'string' ? input : (input && input.url) || '');
        method = String((init && init.method) || (input && input.method) || 'GET');
      } catch (e) { url = ''; method = 'GET'; }
      var p = of.apply(this, arguments);
      if (url) {
        p.then(function (res) {
          try {
            var ct = '';
            var sz = 0;
            try { ct = res.headers.get('content-type') || ''; } catch (e) {}
            try { sz = Number(res.headers.get('content-length')) || 0; } catch (e) {}
            var cl = classify(url, ct);
            var prev = null;
            if (!cl.media && /\bjson\b|\btext\b/i.test(ct) && (sz === 0 || sz < 300000)) {
              try {
                res.clone().text().then(function (tx) {
                  var cur = null;
                  for (var i = state.calls.length - 1; i >= 0; i--) {
                    if (state.calls[i].u === trimUrl(url, 160) && !state.calls[i].p) { cur = state.calls[i]; break; }
                  }
                  if (cur) cur.p = String(tx).slice(0, 600);
                }).catch(function () {});
              } catch (e) {}
            }
            record('fetch', method, url, res.status, { ct: ct, sz: sz, res: res });
          } catch (e) {}
        }).catch(function (err) {
          record('fetch', method, url, 'ERR', { ct: '', sz: 0, prev: String(err && err.message || err).slice(0, 200) });
        });
      }
      return p;
    };
    try {
      ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'].forEach(function (k) {
        try { window.fetch[k] = of[k]; } catch (e) {}
      });
      window.fetch.polyfill = of.polyfill;
    } catch (e) {}
  }

  function hookXHR() {
    if (typeof window.XMLHttpRequest !== 'function') return;
    var OX = window.XMLHttpRequest;
    function PX() {
      var x = new OX();
      var _m = 'GET', _u = '';
      var oOpen = x.open;
      x.open = function (m, u) {
        try { _m = String(m || 'GET'); _u = absUrl(u); } catch (e) {}
        return oOpen.apply(x, arguments);
      };
      x.addEventListener('load', function () {
        try {
          if (!_u || /^(blob:|data:)/i.test(_u)) return;
          var ct = ''; var sz = 0;
          try { ct = x.getResponseHeader('content-type') || ''; } catch (e) {}
          try { sz = Number(x.getResponseHeader('content-length')) || 0; } catch (e) {}
          if (!sz) {
            try { sz = x.response ? (x.response.byteLength !== undefined ? x.response.byteLength : String(x.response).length) : 0; } catch (e) { sz = 0; }
          }
          var prev = null;
          if (/\bjson\b|\btext\b/i.test(ct) && sz < 300000) {
            try {
              if (typeof x.responseType === 'undefined' || x.responseType === '' || x.responseType === 'text') {
                prev = String(x.responseText || '').slice(0, 600);
              }
            } catch (e) {}
          }
          record('xhr', _m, _u, x.status, { ct: ct, sz: sz, prev: prev });
        } catch (e) {}
      });
      x.addEventListener('error', function () {
        try { if (_u) record('xhr', _m, _u, 'ERR', { ct: '', sz: 0 }); } catch (e) {}
      });
      return x;
    }
    try {
      PX.prototype = OX.prototype;
      ['UNSENT', 'OPENED', 'HEADERS_RECEIVED', 'LOADING', 'DONE'].forEach(function (k, i) {
        try { PX[k] = OX[k]; } catch (e) {}
      });
      window.XMLHttpRequest = PX;
    } catch (e) {}
  }

  /* ============ DOWNLOAD CORE ============ */

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function dlBlob(name, blob) {
    try {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.style.display = 'none';
      (document.body || document.documentElement).appendChild(a);
      a.click();
      setTimeout(function () {
        try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) {}
      }, 8000);
      return true;
    } catch (e) {
      console.warn(TAG + ' Không tải được ' + name + ': ' + (e && e.message || e), CSS);
      return false;
    }
  }

  /* ============ SHEET CAPTURE ============ */

  function isSheetCanvas(cv) {
    try {
      return cv && cv.width >= 250 && cv.height >= 80;
    } catch (e) { return false; }
  }

  function svgSize(el) {
    try {
      var w = parseFloat(el.getAttribute('width')) || parseFloat(el.style && el.style.width) || 0;
      var h = parseFloat(el.getAttribute('height')) || parseFloat(el.style && el.style.height) || 0;
      if ((!w || !h) && el.getAttribute('viewBox')) {
        var vb = el.getAttribute('viewBox').split(/[\s,]+/).map(Number);
        if (vb.length === 4) { w = w || vb[2]; h = h || vb[3]; }
      }
      if ((!w || !h) && el.clientWidth) { w = w || el.clientWidth; h = h || el.clientHeight; }
      return { w: Math.round(w), h: Math.round(h) };
    } catch (e) { return { w: 0, h: 0 }; }
  }

  function collectSheet() {
    var canvases = [], svgs = [], i, el, sz;
    try {
      var cl = document.querySelectorAll('canvas');
      for (i = 0; i < cl.length; i++) {
        if (isSheetCanvas(cl[i])) canvases.push(cl[i]);
      }
      var sl = document.querySelectorAll('svg');
      for (i = 0; i < sl.length; i++) {
        el = sl[i];
        sz = svgSize(el);
        if (sz.w >= 250 && sz.h >= 120) svgs.push(el);
      }
    } catch (e) {}
    return { canvases: canvases, svgs: svgs };
  }

  function canvasToPng(cv, scale) {
    return new Promise(function (resolve) {
      try {
        if (!cv.getContext) { resolve(null); return; }
        var s = scale || 2;
        var out = document.createElement('canvas');
        out.width = Math.min(Math.round(cv.width * s), 8192);
        out.height = Math.min(Math.round(cv.height * s), 8192);
        var ctx = out.getContext('2d');
        if (!ctx) { resolve(null); return; }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(cv, 0, 0, out.width, out.height);
        out.toBlob(function (b) {
          if (b && b.size) resolve({ blob: b, src: cv, w: out.width, h: out.height });
          else resolve(null);
        }, 'image/png');
      } catch (e) {
        resolve({ err: e });
      }
    });
  }

  function svgToPng(svgEl, scale) {
    return new Promise(function (resolve) {
      var img = null;
      try {
        var sz = svgSize(svgEl);
        if (!sz.w || !sz.h) { resolve(null); return; }
        var clone = svgEl.cloneNode(true);
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', sz.w);
        clone.setAttribute('height', sz.h);
        var txt = new XMLSerializer().serializeToString(clone);
        img = new Image();
        img.onload = function () {
          try {
            var s = scale || 2;
            var c = document.createElement('canvas');
            c.width = Math.min(Math.round(sz.w * s), 8192);
            c.height = Math.min(Math.round(sz.h * s), 8192);
            var ctx = c.getContext('2d');
            if (!ctx) { resolve(null); return; }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(img, 0, 0, c.width, c.height);
            c.toBlob(function (b) {
              resolve(b && b.size ? { blob: b, src: img, w: c.width, h: c.height } : null);
            }, 'image/png');
          } catch (e) { resolve({ err: e }); }
        };
        img.onerror = function () { resolve(null); };
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(txt);
      } catch (e) { resolve({ err: e }); }
    });
  }

  function collectImages() {
    var c = collectSheet();
    var jobs = [];
    var i;
    for (i = 0; i < c.canvases.length; i++) jobs.push({ type: 'canvas', idx: i + 1, el: c.canvases[i] });
    for (i = 0; i < c.svgs.length; i++) jobs.push({ type: 'svg', idx: i + 1, el: c.svgs[i] });
    return jobs;
  }

  async function ssSheet(stitch) {
    var jobs = collectImages();
    if (!jobs.length) {
      logBox('Không thấy canvas/SVG nào trông giống sheet trên trang này. Nếu sheet nằm trong iframe chéo-domain hoặc viewer vẽ bằng WebGL thì tool không chụp trực tiếp được → dùng ssLog() xem API + chụp màn hình.', '#f87171');
      return { ok: false, files: [], skipped: [], reason: 'no-sheet' };
    }
    var imgs = [], skipped = [], files = [], r, i, j;
    var nCv = 0, nSvg = 0;
    for (i = 0; i < jobs.length; i++) {
      j = jobs[i];
      r = j.type === 'canvas' ? await canvasToPng(j.el, 2) : await svgToPng(j.el, 2);
      if (r && r.blob) {
        r.ktype = j.type;
        r.kidx = j.idx;
        imgs.push(r);
        if (j.type === 'canvas') nCv++; else nSvg++;
      } else if (r && r.err) {
        skipped.push({ type: j.type, idx: j.idx, err: String(r.err && r.err.message || r.err).slice(0, 120) });
      } else {
        skipped.push({ type: j.type, idx: j.idx, err: 'render null' });
      }
    }
    if (!imgs.length) {
      logBox('Có ' + jobs.length + ' mục giống sheet nhưng chụp lỗi (thường là canvas bị chặn chéo-domain). Thử chụp màn hình thường.', '#f87171');
      return { ok: false, files: [], skipped: skipped };
    }
    if (stitch) {
      var dims = imgs.map(function (m) { return { w: m.w, h: m.h }; });
      var layout = stitchLayout(dims, 12000);
      for (i = 0; i < layout.parts.length; i++) {
        var part = layout.parts[i];
        var f = Math.min(1, 12000 / part.height);
        var w2 = Math.round(layout.width * f);
        var h2 = Math.round(part.height * f);
        var c = document.createElement('canvas');
        c.width = w2; c.height = h2;
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w2, h2);
        var y = 0;
        for (var q = 0; q < part.items.length; q++) {
          var it = imgs[part.items[q]];
          var sc = layout.scaled[part.items[q]];
          var ih = Math.max(1, Math.round(sc.h * f));
          var iw = Math.max(1, Math.round(sc.w * f));
          try { ctx.drawImage(it.src, 0, y, iw, ih); } catch (e) { /* tainted */ }
          y += ih;
        }
        await new Promise(function (resolve) {
          c.toBlob(function (b) {
            if (b) {
              var nm = 'ss-sheet-full-' + (i + 1) + '.png';
              dlBlob(nm, b);
              files.push(nm);
            }
            resolve();
          }, 'image/png');
        });
        await sleep(400);
      }
      logBox('Đã ghép ' + imgs.length + ' mục thành ' + files.length + ' PNG dài (canvas ' + nCv + ' + svg ' + nSvg + ')', '#34d399');
    } else {
      nCv = 0; nSvg = 0;
      for (i = 0; i < imgs.length; i++) {
        var isCv = imgs[i].ktype === 'canvas';
        var idx = isCv ? ++nCv : ++nSvg;
        var nm = 'ss-sheet-' + (isCv ? 'cv' : 'svg') + '-' + idx + '.png';
        dlBlob(nm, imgs[i].blob);
        files.push(nm);
        await sleep(400);
      }
      logBox('Đã tải ' + files.length + ' PNG' + (skipped.length ? ' (bỏ qua ' + skipped.length + ' lỗi)' : ''), '#34d399');
    }
    return { ok: true, files: files, skipped: skipped, canvas: nCv, svg: nSvg };
  }

  /* ============ AUDIO ============ */

  function perfMedia() {
    var out = [];
    try {
      var es = performance.getEntriesByType('resource') || [];
      for (var i = 0; i < es.length; i++) {
        if (MEDIA_EXT.test(es[i].name)) out.push(es[i].name);
      }
    } catch (e) {}
    return out;
  }

  function pageMediaSources() {
    var list = [], i;
    try {
      var els = document.querySelectorAll('audio,video');
      for (i = 0; i < els.length; i++) {
        var s = els[i].currentSrc || els[i].src || '';
        if (s && !/^data:/i.test(s)) list.push(absUrl(s));
      }
    } catch (e) {}
    Object.keys(state.blobs).forEach(function (k) { list.push(k); });
    perfMedia().forEach(function (u) { list.push(absUrl(u)); });
    return list.filter(function (u, ix, a) { return a.indexOf(u) === ix; });
  }

  async function ssAudio() {
    var list = pageMediaSources();
    if (!list.length) {
      logBox('Không thấy file audio/video nào. Playback của trang nhiều khi sinh âm bằng WebAudio (không có file để tải) → chỉ nghe được trên trang. Vẫn có thể có file ẩn: bấm SCAN hoặc ssLog() xem các request media.', '#f87171');
      return { ok: false, files: [], failed: [], reason: 'no-media' };
    }
    var files = [], failed = [], i;
    for (i = 0; i < list.length; i++) {
      var url = list[i];
      try {
        var blob = null;
        var type = '';
        if (state.blobs[url]) {
          blob = state.blobs[url].blob;
          type = blob.type || state.blobs[url].type || '';
        } else {
          var r = await fetch(url, { credentials: 'include' });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          blob = await r.blob();
          if (!blob.size) throw new Error('file rỗng');
          type = blob.type || '';
        }
        var nm = 'ss-audio-' + (files.length + 1) + guessExt(type, url);
        dlBlob(nm, blob);
        files.push(nm);
        await sleep(400);
      } catch (e) {
        failed.push({ url: trimUrl(url, 100), err: String(e && e.message || e).slice(0, 120) });
      }
    }
    if (files.length) {
      logBox('Đã tải ' + files.length + ' file audio' + (failed.length ? ' (' + failed.length + ' lỗi)' : ''), '#34d399');
      if (failed.length) console.log(TAG + ' URL lỗi (thử mở tab mới vẫn tải được):', CSS, failed);
    } else {
      logBox('Có media nhưng tải không thành công (CORS/auth). Mở URL bằng tab mới vẫn tải được — xem ssLog().', '#f87171');
    }
    return { ok: files.length > 0, files: files, failed: failed };
  }

  /* ============ LOG / COPY ============ */

  function ssLog(n) {
    n = n || 30;
    var list = state.calls.slice(-n);
    console.log(TAG + ' ' + state.calls.length + ' request đã log (hiện ' + list.length + ' cuối). Xanh lục = API, vàng = media.', CSS);
    try {
      console.table(list.map(function (c) {
        return { t: c.t, k: c.k, m: c.m, s: c.s, sz: c.sz, api: c.api ? 'Y' : '', media: c.media ? 'Y' : '', u: c.u };
      }));
    } catch (e) {
      list.forEach(function (c) {
        console.log('  ' + c.t + '  ' + c.k + ' ' + c.m + ' ' + c.s + '  ' + (c.media ? '[MEDIA] ' : c.api ? '[API] ' : '') + c.u);
      });
    }
    return list.length;
  }

  function ssCopy() {
    var payload = {
      tool: 'SS HELPER v' + V,
      page: (typeof location !== 'undefined' ? location.href : ''),
      time: nowStr(),
      calls: state.calls.map(function (c) {
        return { t: c.t, k: c.k, m: c.m, s: c.s, sz: c.sz, ct: c.ct, api: c.api, media: c.media, u: c.u, p: c.p ? String(c.p).slice(0, 400) : null };
      }),
      mediaBlobs: Object.keys(state.blobs)
    };
    var text = JSON.stringify(payload);
    state.lastCopied = text;
    var done = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(function () {
        logBox('Đã copy ' + text.length + ' ký tự (log API + danh sách media) vào clipboard', '#34d399');
      }).catch(function () {});
      done = true;
    }
    if (!done) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        (document.body || document.documentElement).appendChild(ta);
        ta.select();
        done = document.execCommand('copy');
        ta.remove();
        if (done) logBox('Đã copy ' + text.length + ' ký tự vào clipboard', '#34d399');
      } catch (e) { done = false; }
    }
    if (!done) console.log(TAG + ' Copy thất bại — dữ liệu đang nằm ở __SS_HELPER__.lastCopied', CSS);
    return done;
  }

  function ssClear() {
    var n = state.calls.length;
    state.calls = [];
    state.blobs = {};
    state._sinceSave = 0;
    lsDel(LS_LOG);
    logBox('Đã xóa ' + n + ' log + ' + Object.keys(state.blobs).length + ' blob trong bộ nhớ', '#fbbf24');
    return n;
  }

  /* ============ SCAN ============ */

  function ssScan() {
    var c = collectSheet();
    var auds = [];
    try {
      var els = document.querySelectorAll('audio,video');
      for (var i = 0; i < els.length; i++) {
        auds.push({ tag: els[i].tagName.toLowerCase(), src: trimUrl(absUrl(els[i].currentSrc || els[i].src || ''), 110) });
      }
    } catch (e) {}
    var ifr = [];
    try {
      var fs = document.querySelectorAll('iframe');
      for (var q = 0; q < fs.length; q++) ifr.push(trimUrl(absUrl(fs[q].src || ''), 100));
    } catch (e) {}
    var perf = perfMedia();
    var out = {
      sheetCanvas: c.canvases.length,
      sheetSvg: c.svgs.length,
      audioVideo: auds.length,
      iframes: ifr.length,
      mediaUrls: perf.length,
      mediaBlobDaGiu: Object.keys(state.blobs).length,
      apiLog: state.calls.length
    };
    console.log(TAG + ' Quét trang → ' + JSON.stringify(out), CSS);
    if (c.canvases.length) {
      try {
        console.table(c.canvases.map(function (cv, ix) { return { '#': ix + 1, w: cv.width, h: cv.height, id: cv.id || '' }; }));
      } catch (e) {}
    }
    if (auds.length) console.log(TAG + ' audio/video:', CSS, auds);
    if (perf.length) console.log(TAG + ' URL media từ tài nguyên đã tải:', CSS, perf.map(function (u) { return trimUrl(u, 110); }));
    if (ifr.length) console.log(TAG + ' iframe (chéo-domain thì không chụp trực tiếp được):', CSS, ifr);
    logBox('Quét xong: ' + c.canvases.length + ' canvas, ' + c.svgs.length + ' svg, ' + auds.length + ' audio/video, ' + out.mediaBlobDaGiu + ' blob đã giữ', '#60a5fa');
    return out;
  }

  function ssAll() {
    return Promise.resolve(ssScan()).then(function () { return ssSheet(true); }).then(function () { return ssAudio(); });
  }

  /* ============ PANEL ============ */

  function mkEl(tag, css, txt) {
    var el = document.createElement(tag);
    if (css) {
      Object.keys(css).forEach(function (k) { try { el.style[k] = css[k]; } catch (e) {} });
    }
    if (txt != null) el.textContent = txt;
    return el;
  }

  function logBox(msg, color) {
    console.log(TAG + ' ' + msg, CSS);
    try {
      var st = document.getElementById('ss-panel-status');
      if (st) {
        st.textContent = msg.length > 90 ? msg.slice(0, 90) + '…' : msg;
        st.style.color = color || '#e5e5f0';
      }
    } catch (e) {}
  }

  function panel() {
    var old = document.getElementById('ss-panel');
    if (old) { old.remove(); return null; }
    var P = mkEl('div', {
      position: 'fixed', right: '14px', bottom: '14px', zIndex: 2147483647,
      background: '#0d0d1a', color: '#e5e5f0', border: '1px solid #7c3aed',
      borderRadius: '10px', padding: '10px', font: '12px/1.5 ui-monospace,Menlo,Consolas,monospace',
      width: '230px', boxShadow: '0 4px 18px rgba(0,0,0,.5)'
    });
    P.id = 'ss-panel';
    var head = mkEl('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' });
    var title = mkEl('b', { color: '#c4b5fd' }, 'SS HELPER v' + V);
    var close = mkEl('span', { cursor: 'pointer', color: '#8888aa', padding: '0 4px' }, '✕');
    close.addEventListener('click', function () { try { P.remove(); } catch (e) {} });
    head.appendChild(title);
    head.appendChild(close);
    var cnt = mkEl('div', { color: '#9ca3af', marginBottom: '6px', whiteSpace: 'nowrap' }, '...');
    cnt.id = 'ss-panel-cnt';
    var status = mkEl('div', { color: '#9ca3af', marginTop: '6px', maxHeight: '48px', overflow: 'hidden' }, 'Sẵn sàng.');
    status.id = 'ss-panel-status';
    var btns = mkEl('div', {});
    var defs = [
      ['SCAN', ssScan, '#60a5fa'],
      ['SHEET PNG', function () { ssSheet(false); }, '#a78bfa'],
      ['GHÉP 1 ẢNH', function () { ssSheet(true); }, '#a78bfa'],
      ['AUDIO', function () { ssAudio(); }, '#fbbf24'],
      ['LOG', function () { ssLog(30); }, '#34d399'],
      ['COPY ALL', function () { ssCopy(); }, '#34d399'],
      ['HELP', function () { ssHelp(); }, '#e5e5f0'],
      ['XÓA', function () { ssClear(); }, '#f87171']
    ];
    defs.forEach(function (d) {
      var b = mkEl('span', {
        display: 'inline-block', padding: '4px 7px', margin: '2px',
        background: '#1d1d33', border: '1px solid #39395a', borderRadius: '6px',
        cursor: 'pointer', color: d[2], userSelect: 'none'
      }, d[0]);
      b.addEventListener('click', function () { try { d[1](); } catch (e) { logBox('Lỗi: ' + (e && e.message || e), '#f87171'); } });
      btns.appendChild(b);
    });
    var note = mkEl('div', { color: '#6b7280', marginTop: '5px', fontSize: '10px' }, 'Chỉ lưu phần free hiển thị (30s / trial 14 ngày: 2 phút). Không mở khóa nội dung trả phí.');
    P.appendChild(head);
    P.appendChild(cnt);
    P.appendChild(btns);
    P.appendChild(status);
    P.appendChild(note);
    (document.body || document.documentElement).appendChild(P);
    var upd = function () {
      try {
        if (!document.getElementById('ss-panel')) return;
        cnt.textContent = 'API: ' + state.calls.filter(function (c) { return c.api; }).length +
          ' | req: ' + state.calls.length +
          ' | blob: ' + Object.keys(state.blobs).length;
      } catch (e) {}
    };
    upd();
    try { window.setInterval(upd, 1200); } catch (e) {}
    return P;
  }

  /* ============ HELP ============ */

  function ssHelp() {
    try {
      console.groupCollapsed(TAG + ' HƯỚNG DẪN SS HELPER v' + V, CSS);
      console.log('1. Dán tool TRƯỚC khi upload/bấm transcribe (để không bỏ sót request).');
      console.log('2. Upload bài hát, chờ transcription chạy xong.');
      console.log('3. ssScan()     → xem trang có gì: canvas/svg (sheet), audio, iframe, blob.');
      console.log('   ssSheet()    → chụp các sheet đang hiển thị thành PNG (mỗi canvas/svg 1 file).');
      console.log('   ssSheet(true)→ ghép tất cả thành 1 PNG dài duy nhất.');
      console.log('   ssAudio()    → tải audio/preview mà trang đang có (nếu có file thật).');
      console.log('   ssLog()      → xem các request API đã bắt (giữa quá trình transcribe).');
      console.log('   ssCopy()     → copy toàn bộ log API (dán cho bot/mình xem nếu cần).');
      console.log('   ssPanel()    → ẩn/hiện panel góc dưới phải (có nút bấm sẵn).');
      console.log('   ssClear()    → xóa log + blob đã giữ.');
      console.log('4. LƯU Ý: tool chỉ lưu phần trang free hiển thị — gói Free thường trực 30 giây/bài; đang trong 14-day free trial thì được tới 2 phút/bài (hết trial về 30s). MIDI/PDF/MusicXML là gói trả phí → tool không mở khóa. Sheet tải ra là ẢNH PNG (không sửa nốt được).');
      console.log('5. Muốn MIDI full bài + sheet chỉnh sửa được: dùng pipeline bot (yt-dlp + transcribe + stems) rồi mở .mid bằng MuseScore 4 — miễn phí, không giới hạn.');
      console.groupEnd();
    } catch (e) {}
    return V;
  }

  /* ============ BOOT ============ */

  function banner() {
    console.log(TAG + ' ═══ SS HELPER v' + V + ' — Songscription Helper ═══', CSS);
    console.log(TAG + ' Đã bắt fetch + XHR từ BÂY GIỜ. Dán TRƯỚC khi upload để không bỏ sót.', CSS);
    console.log(TAG + ' Lệnh: ssHelp() | ssScan() | ssSheet() | ssSheet(true) | ssAudio() | ssLog() | ssCopy() | ssPanel()', CSS);
    if (state.restored) {
      console.log(TAG + ' Phục hồi ' + state.restored + ' log API từ lần dán trước (localStorage).', CSS);
    }
  }

  loadLog();
  hookFetch();
  hookXHR();

  var api = {
    version: V,
    scan: ssScan,
    sheet: ssSheet,
    audio: ssAudio,
    all: ssAll,
    log: ssLog,
    copy: ssCopy,
    clear: ssClear,
    panel: panel,
    help: ssHelp,
    lastCopied: null,
    _test: {
      state: state,
      NOISE: NOISE,
      API_HINT: API_HINT,
      MEDIA_EXT: MEDIA_EXT,
      MEDIA_CT: MEDIA_CT,
      record: record,
      classify: classify,
      guessExt: guessExt,
      sanitize: sanitize,
      trimUrl: trimUrl,
      absUrl: absUrl,
      looksApiUrl: looksApiUrl,
      stitchLayout: stitchLayout,
      isSheetCanvas: isSheetCanvas,
      svgSize: svgSize,
      persistLog: persistLog,
      loadLog: loadLog
    }
  };

  window.__SS_HELPER__ = api;
  try {
    Object.defineProperty(api, 'lastCopied', {
      get: function () { return state.lastCopied; }
    });
  } catch (e) { api.lastCopied = null; }

  window.ssScan = ssScan;
  window.ssSheet = ssSheet;
  window.ssAudio = ssAudio;
  window.ssAll = ssAll;
  window.ssLog = ssLog;
  window.ssCopy = ssCopy;
  window.ssClear = ssClear;
  window.ssPanel = panel;
  window.ssHelp = ssHelp;

  banner();
  panel();
})();
