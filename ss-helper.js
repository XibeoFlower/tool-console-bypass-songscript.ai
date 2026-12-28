/* ============================================================
 * SS HELPER v2.0 — Songscription Helper (console tool, Bunny Console UI)
 * ------------------------------------------------------------
 * - AUTO-CLEAR cache on boot (maximum lag reduction)
 * - ANTI-RELOAD during MIDI→MP3 (beforeunload, location patch, resume)
 * - MIDI→MP3 optimized: 15s chunks @ 22050Hz, free buffers immediately
 * - UI: panel opens automatically on load, close with ✕, reopen via ssPanel()
 *   → DRAG FROM ANY EDGE (top/bottom/left/right/corner)
 *   → RESIZE by dragging edges/corners
 *   → position & size persist in localStorage
 * - English UI
 * ============================================================ */
(function () {
  'use strict';

  var TAG = '%c[SS]';
  var CSS = 'color:#fff;background:linear-gradient(90deg,#6d28d9,#a855f7);padding:2px 6px;border-radius:4px;font-weight:bold';
  var V = '2.0';
  var LS_LOG = '__SS_LOG_V1__';
  var LS_PANEL = '__SS_PANEL_V4__';
  var LS_CONVERT = '__SS_CONVERT_STATE__';

  if (window.__SS_HELPER__) {
    console.log(TAG + ' Tool already loaded (v' + window.__SS_HELPER__.version + '). Type ssHelp().', CSS);
    try { window.__SS_HELPER__.panel(); } catch (e) {}
    return;
  }

  /* ============================================================
   * AUTO-CLEAR — maximum lag reduction on boot
   * ============================================================ */
  function autoClear() {
    var cleared = { ls: 0, blob: 0, perf: false, cache: false, sw: false, session: 0, gc: false };
    try {
      try {
        var keys = [];
        for (var i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
        keys.forEach(function (k) {
          if (!k || k === LS_PANEL) return;
          if (k === LS_LOG || /cache|temp|tmp|state|preview|waveform|audio|midi|transcri/i.test(k)) {
            try { localStorage.removeItem(k); cleared.ls++; } catch (e) {}
          }
        });
      } catch (e) {}
      try {
        var skeys = [];
        for (var j = 0; j < sessionStorage.length; j++) skeys.push(sessionStorage.key(j));
        skeys.forEach(function (k) {
          if (!k || k === LS_CONVERT) return;
          if (/cache|temp|tmp|state|preview|audio|midi|transcri/i.test(k)) {
            try { sessionStorage.removeItem(k); cleared.session++; } catch (e) {}
          }
        });
      } catch (e) {}
      try {
        if (window.__SS_BLOB_URLS__ && Array.isArray(window.__SS_BLOB_URLS__)) {
          window.__SS_BLOB_URLS__.forEach(function (u) { try { URL.revokeObjectURL(u); cleared.blob++; } catch (e) {} });
          window.__SS_BLOB_URLS__ = [];
        }
      } catch (e) {}
      try {
        if (performance && performance.clearResourceTimings) {
          performance.clearResourceTimings(); cleared.perf = true;
        }
      } catch (e) {}
      try {
        if (window.caches && caches.keys) {
          caches.keys().then(function (ks) {
            ks.forEach(function (k) { try { caches.delete(k); } catch (e) {} });
          }).catch(function () {});
          cleared.cache = true;
        }
      } catch (e) {}
      try {
        if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
          navigator.serviceWorker.getRegistrations().then(function (regs) {
            regs.forEach(function (r) {
              try { if (r.active && r.active.scriptURL && !/ss-helper/i.test(r.active.scriptURL)) r.unregister(); } catch (e) {}
            });
          }).catch(function () {});
          cleared.sw = true;
        }
      } catch (e) {}
      try { if (window.gc) { window.gc(); cleared.gc = true; } } catch (e) {}
      try {
        if (performance && performance.memory) {
          var used = performance.memory.usedJSHeapSize;
          var limit = performance.memory.jsHeapSizeLimit;
          if (used / limit > 0.7) {
            console.log(TAG + ' High heap (' + Math.round(used / 1048576) + 'MB/' + Math.round(limit / 1048576) + 'MB) → cleared cache.', CSS);
          }
        }
      } catch (e) {}
    } catch (e) {}
    console.log(TAG + ' AUTO-CLEAR: ls=' + cleared.ls + ' session=' + cleared.session + ' blob=' + cleared.blob + ' perf=' + cleared.perf + ' cache=' + cleared.cache + ' sw=' + cleared.sw + ' gc=' + cleared.gc, CSS);
    return cleared;
  }

  /* ============================================================
   * ANTI-RELOAD GUARD during MIDI→MP3
   * ============================================================ */
  var convertLock = { active: false, startedAt: 0, heartbeat: null };

  function startConvertGuard() {
    convertLock.active = true;
    convertLock.startedAt = Date.now();
    try { sessionStorage.setItem(LS_CONVERT, JSON.stringify({ active: true, t: convertLock.startedAt })); } catch (e) {}
    try {
      window.addEventListener('beforeunload', function (e) {
        if (!convertLock.active) return;
        e.preventDefault();
        e.returnValue = 'SS Helper is converting MIDI→MP3, do not leave the page!';
        return e.returnValue;
      });
    } catch (e) {}
    try {
      if (convertLock.heartbeat) clearInterval(convertLock.heartbeat);
      convertLock.heartbeat = setInterval(function () {
        if (!convertLock.active) return;
        try { localStorage.setItem('__SS_HEARTBEAT__', String(Date.now())); } catch (e) {}
      }, 2000);
    } catch (e) {}
    console.log(TAG + ' 🔒 Reload locked — converting MIDI→MP3.', CSS);
  }

  function endConvertGuard(success) {
    convertLock.active = false;
    try {
      if (convertLock.heartbeat) { clearInterval(convertLock.heartbeat); convertLock.heartbeat = null; }
      sessionStorage.removeItem(LS_CONVERT);
      localStorage.removeItem('__SS_HEARTBEAT__');
    } catch (e) {}
    console.log(TAG + (success ? ' 🔓 Reload unlocked (convert done).' : ' 🔓 Reload unlocked (convert failed/aborted).'), CSS);
  }

  function patchReloadGuard() {
    try {
      var origReload = location.reload.bind(location);
      var reloadPatched = false;
      try {
        Object.defineProperty(location, 'reload', {
          configurable: true,
          value: function () {
            if (convertLock.active) {
              console.warn(TAG + ' ⛔ Blocked location.reload() during MIDI→MP3!', CSS);
              logBox('⛔ Reload blocked — conversion running!', '#f87171');
              return;
            }
            return origReload();
          }
        });
        reloadPatched = true;
      } catch (e) {
        try {
          var LP = Object.getPrototypeOf(location);
          Object.defineProperty(LP, 'reload', {
            configurable: true,
            value: function () {
              if (convertLock.active) { console.warn(TAG + ' ⛔ Blocked location.reload() during conversion!', CSS); return; }
              return origReload();
            }
          });
          reloadPatched = true;
        } catch (e2) {}
      }
      ['assign', 'replace'].forEach(function (m) {
        try {
          var orig = location[m].bind(location);
          var LP2 = Object.getPrototypeOf(location);
          Object.defineProperty(LP2, m, {
            configurable: true,
            value: function (url) {
              if (convertLock.active) { console.warn(TAG + ' ⛔ Blocked location.' + m + '(' + url + ') during conversion!', CSS); return; }
              return orig(url);
            }
          });
        } catch (e) {}
      });
      if (reloadPatched) console.log(TAG + ' 🛡️ Patched location.reload/assign/replace (anti-reload).', CSS);
    } catch (e) {}
  }

  function detectPreviousReload() {
    try {
      var raw = sessionStorage.getItem(LS_CONVERT);
      if (raw) {
        var st = JSON.parse(raw);
        if (st && st.active) {
          var ago = Math.round((Date.now() - st.t) / 1000);
          console.warn(TAG + ' ⚠️ Page reloaded ' + ago + 's ago while converting!', CSS);
          logBox('⚠️ Page reloaded mid-convert (' + ago + 's ago)!', '#fbbf24');
        }
      }
    } catch (e) {}
  }

  /* ============================================================
   * PURE HELPERS
   * ============================================================ */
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
  function trimUrl(u, n) { u = String(u || ''); if (!n) n = 140; return u.length > n ? u.slice(0, n) + '…' : u; }
  function sanitize(name) {
    var s = String(name || 'file').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/-{2,}/g, '-').replace(/^[.-]+|[.-]+$/g, '');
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
    try { var p = new URL(u, 'http://x.local'); return /\/api(\/|$)/i.test(p.pathname) || API_HINT.test(p.pathname + p.search); }
    catch (e) { return API_HINT.test(u); }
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
    for (i = 0; i < items.length; i++) scaled.push({ w: W, h: Math.max(1, Math.round(items[i].h * W / Math.max(1, items[i].w))) });
    var parts = [], cur = [], H = 0;
    for (i = 0; i < scaled.length; i++) {
      if (cur.length && H + scaled[i].h > maxSide) { parts.push({ items: cur.slice(), height: H }); cur = []; H = 0; }
      cur.push(i); H += scaled[i].h;
    }
    if (cur.length) parts.push({ items: cur.slice(), height: H });
    return { width: W, scaled: scaled, parts: parts };
  }

  /* ============================================================
   * SCORE NAME
   * ============================================================ */
  function getScoreName() {
    var name = '';
    try {
      var sels = ['[data-score-name]', '[data-song-name]', '[data-title]', '.score-title', '.song-title', '.score-name', '.song-name', 'h1.title', 'h1.score', 'h1'];
      for (var i = 0; i < sels.length; i++) {
        var el = document.querySelector(sels[i]);
        if (el) {
          var t = (el.getAttribute('data-score-name') || el.getAttribute('data-song-name') || el.getAttribute('data-title') || el.textContent || '').trim();
          if (t && t.length > 1 && t.length < 120) { name = t; break; }
        }
      }
      if (!name && document.title) {
        var dt = document.title.replace(/\s*[-|–—]\s*songscription.*$/i, '').trim();
        if (dt && dt.length > 1 && dt.length < 120) name = dt;
      }
      if (!name) {
        var inp = document.querySelector('input[type="file"]');
        if (inp && inp.files && inp.files[0] && inp.files[0].name) name = inp.files[0].name.replace(/\.[^.]+$/, '');
      }
      if (!name) {
        for (var j = state.calls.length - 1; j >= 0; j--) {
          var c = state.calls[j];
          if (c.p) {
            try {
              var obj = JSON.parse(c.p);
              var cand = obj.name || obj.title || obj.song_name || obj.songName || (obj.data && (obj.data.name || obj.data.title));
              if (cand && typeof cand === 'string' && cand.length > 1 && cand.length < 120) { name = cand; break; }
            } catch (e) {}
          }
        }
      }
      if (!name) {
        try {
          var p = new URL(location.href);
          var seg = p.pathname.split('/').filter(Boolean).pop();
          if (seg && seg.length > 1 && seg.length < 80 && !/^[0-9a-f-]{8,}$/i.test(seg)) name = decodeURIComponent(seg);
        } catch (e) {}
      }
    } catch (e) {}
    return sanitize(name || ('score-' + Date.now()));
  }

  /* ============================================================
   * MIDI HELPERS
   * ============================================================ */
  function isMidiUrl(u) { return /\.(mid|midi|rmi)(\?|#|$)/i.test(String(u || '')); }

  async function isRealMidi(blob) {
    try {
      if (!blob || blob.size < 32) return false;
      var ct = String(blob.type || '').toLowerCase();
      if (/text\/html|text\/plain|application\/json|application\/xml|image\/|text\/css|application\/javascript/i.test(ct)) return false;
      var head = await blob.slice(0, Math.min(blob.size, 4096)).arrayBuffer();
      var bytes = new Uint8Array(head);
      var s = '';
      for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      if (s.substr(0, 4) === 'MThd') {
        var hdLen = (bytes[4] << 24) | (bytes[5] << 16) | (bytes[6] << 8) | bytes[7];
        if (hdLen < 6 || hdLen > 65535) return false;
        return s.indexOf('MTrk') >= 0;
      }
      if (s.substr(0, 4) === 'RIFF' && s.indexOf('RMID') >= 0) return s.indexOf('MThd') >= 0;
      return false;
    } catch (e) { return false; }
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      try {
        var s = document.createElement('script');
        s.src = src; s.async = true;
        try { s.crossOrigin = 'anonymous'; } catch (e) {}
        s.onload = function () { resolve(true); };
        s.onerror = function () { reject(new Error('load fail: ' + src)); };
        (document.head || document.documentElement).appendChild(s);
      } catch (e) { reject(e); }
    });
  }

  var SS_LIB_URLS = {
    Tone: ['https://cdnjs.cloudflare.com/ajax/libs/tone/14.8.49/Tone.js', 'https://unpkg.com/tone@14.8.49/build/Tone.js'],
    Midi: ['https://cdn.jsdelivr.net/npm/@tonejs/midi@2.0.28/build/Midi.js', 'https://unpkg.com/@tonejs/midi@2.0.28/build/Midi.js'],
    lamejs: ['https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js', 'https://unpkg.com/lamejs@1.2.1/lame.min.js']
  };

  function loadLib(globalName) {
    if (window[globalName]) return Promise.resolve();
    var urls = SS_LIB_URLS[globalName] || [];
    var i = 0;
    function next() {
      if (i >= urls.length) return Promise.reject(new Error('Failed to load ' + globalName + ' from all CDNs (CORS/network?).'));
      var url = urls[i++];
      return loadScript(url).then(function () { if (!window[globalName]) return next(); return true; }).catch(function () { return next(); });
    }
    return next();
  }

  function audioBufferToMp3(buffer, kbps) {
    var channels = Math.min(2, buffer.numberOfChannels);
    var sampleRate = buffer.sampleRate;
    var mp3enc = new lamejs.Mp3Encoder(channels, sampleRate, kbps || 128);
    var blockSize = 1152;
    var data = [];
    var leftF = buffer.getChannelData(0);
    var rightF = channels > 1 ? buffer.getChannelData(1) : leftF;
    var n = leftF.length;
    var left = new Int16Array(blockSize);
    var right = new Int16Array(blockSize);
    for (var i = 0; i < n; i += blockSize) {
      var len = Math.min(blockSize, n - i);
      for (var j = 0; j < len; j++) {
        var a = leftF[i + j], b = rightF[i + j];
        a = a < -1 ? -1 : a > 1 ? 1 : a;
        b = b < -1 ? -1 : b > 1 ? 1 : b;
        left[j] = a < 0 ? a * 0x8000 : a * 0x7FFF;
        right[j] = b < 0 ? b * 0x8000 : b * 0x7FFF;
      }
      var buf = channels > 1
        ? mp3enc.encodeBuffer(left.subarray(0, len), right.subarray(0, len))
        : mp3enc.encodeBuffer(left.subarray(0, len));
      if (buf.length) data.push(new Uint8Array(buf));
    }
    var end = mp3enc.flush();
    if (end.length) data.push(new Uint8Array(end));
    return new Blob(data, { type: 'audio/mpeg' });
  }

  /* ============================================================
   * MIDI → MP3 (optimized: 15s chunks @ 22050Hz)
   * ============================================================ */
  async function midiToMp3(blob, onProgress) {
    var p = onProgress || function () {};
    p('Loading libraries (Tone + midi + lamejs)...');
    await loadLib('Tone');
    await loadLib('Midi');
    await loadLib('lamejs');

    var ab = await blob.arrayBuffer();
    var midi = new Midi(ab);
    var totalNotes = 0;
    midi.tracks.forEach(function (t) { totalNotes += (t.notes && t.notes.length) || 0; });
    if (!midi || !midi.duration || midi.duration < 0.1 || !totalNotes) {
      throw new Error('Empty MIDI or no notes (duration=' + (midi && midi.duration ? midi.duration.toFixed(2) : 0) + 's, notes=' + totalNotes + ')');
    }
    var durSec = midi.duration;

    var flat = [];
    midi.tracks.forEach(function (track) {
      (track.notes || []).forEach(function (note) {
        if (note.duration < 0.02) return;
        flat.push({ name: note.name, time: Math.max(0, note.time), dur: Math.max(0.05, note.duration), vel: note.velocity || 0.7 });
      });
    });
    if (!flat.length) throw new Error('No valid notes after filtering');
    flat.sort(function (a, b) { return a.time - b.time; });

    var SR = 22050;
    var CHUNK = 15;
    var totalChunks = Math.ceil(durSec / CHUNK);
    p('Rendering ' + totalNotes + ' notes, ' + durSec.toFixed(1) + 's @' + SR + 'Hz, ' + totalChunks + ' chunks...');

    var renderedChunks = [];
    for (var ci = 0; ci < totalChunks; ci++) {
      var startT = ci * CHUNK;
      var endT = Math.min(durSec, startT + CHUNK);
      var chunkDur = endT - startT;
      var chunkNotes = flat.filter(function (n) { return n.time < endT && (n.time + n.dur) > startT; });
      if (!chunkNotes.length) { renderedChunks.push(null); continue; }
      p('Chunk ' + (ci + 1) + '/' + totalChunks + ' (' + chunkNotes.length + ' notes)...');
      var buf = await Tone.Offline(async function () {
        var sampler = new Tone.Sampler({
          urls: {
            'A0': 'A0.mp3', 'C1': 'C1.mp3', 'A1': 'A1.mp3', 'C2': 'C2.mp3',
            'A2': 'A2.mp3', 'C3': 'C3.mp3', 'A3': 'A3.mp3', 'C4': 'C4.mp3',
            'A4': 'A4.mp3', 'C5': 'C5.mp3', 'A5': 'A5.mp3', 'C6': 'C6.mp3',
            'A6': 'A6.mp3', 'C7': 'C7.mp3', 'A7': 'A7.mp3', 'C8': 'C8.mp3'
          },
          baseUrl: 'https://tonejs.github.io/audio/salamander/',
          release: 1
        });
        sampler.toDestination();
        await Tone.loaded();
        chunkNotes.forEach(function (note) {
          try {
            var relTime = Math.max(0, note.time - startT);
            var relDur = Math.min(note.dur, endT - Math.max(note.time, startT));
            sampler.triggerAttackRelease(note.name, Math.max(0.08, relDur), relTime, note.vel);
          } catch (e) {}
        });
      }, chunkDur + 0.8, 2, SR);
      var audioBuf = buf && buf.get ? buf.get() : buf;
      renderedChunks.push(audioBuf);
      try { if (window.gc) window.gc(); } catch (e) {}
    }

    p('Merging ' + renderedChunks.length + ' chunks...');
    var totalLen = 0;
    renderedChunks.forEach(function (b) { if (b) totalLen += b.length; });
    if (!totalLen) throw new Error('Rendered empty buffer');
    var Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var off = new Ctx(2, totalLen, SR);
    var merged = off.createBuffer(2, totalLen, SR);
    var offset = 0;
    renderedChunks.forEach(function (b) {
      if (!b) return;
      for (var ch = 0; ch < 2; ch++) {
        var srcCh = ch < b.numberOfChannels ? b.getChannelData(ch) : b.getChannelData(0);
        merged.getChannelData(ch).set(srcCh, offset);
      }
      offset += b.length;
    });
    renderedChunks = null;

    var maxAmp = 0;
    for (var c = 0; c < merged.numberOfChannels; c++) {
      var d = merged.getChannelData(c);
      for (var i = 0; i < d.length; i++) { var v = Math.abs(d[i]); if (v > maxAmp) maxAmp = v; }
    }
    if (maxAmp < 0.001) throw new Error('Rendered SILENT buffer (maxAmp=' + maxAmp.toFixed(4) + ') — soundfont failed to load.');

    p('Render OK (maxAmp=' + maxAmp.toFixed(3) + ', ' + Math.round(merged.length / SR) + 's). Encoding MP3 128kbps...');
    var mp3 = audioBufferToMp3(merged, 128);
    merged = null;
    if (!mp3 || !mp3.size) throw new Error('MP3 encode produced empty blob');
    return mp3;
  }

  /* ============================================================
   * STATE
   * ============================================================ */
  var state = {
    calls: [],
    blobs: {},
    midiBlobs: {},
    lastCopied: null,
    restored: 0,
    _sinceSave: 0,
    converting: false
  };

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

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
      if (Array.isArray(arr) && arr.length) { state.calls = arr.concat(state.calls); state.restored = arr.length; }
    } catch (e) {}
  }

  /* ============================================================
   * RECORD
   * ============================================================ */
  function record(kind, method, url, status, info) {
    try {
      info = info || {};
      if (/^(blob:|data:)/i.test(url)) return null;
      var cl = classify(url, info.ct);
      if (cl.noise) return null;
      var ent = {
        t: nowStr(), k: kind, m: String(method || 'GET').toUpperCase(),
        u: trimUrl(url, 160), s: status, sz: info.sz || 0, ct: info.ct || '',
        api: !!cl.api, media: !!cl.media,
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
        if (b.size > 80 * 1024 * 1024) return;
        state.blobs[key] = { blob: b, type: b.type, size: b.size, t: nowStr() };
        logBox('Captured audio: ' + trimUrl(key, 60) + ' (' + Math.round(b.size / 1024) + 'KB)', '#eab308');
      }).catch(function () {});
    } catch (e) {}
  }

  /* ============================================================
   * HOOKS fetch/XHR
   * ============================================================ */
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
            var ct = '', sz = 0;
            try { ct = res.headers.get('content-type') || ''; } catch (e) {}
            try { sz = Number(res.headers.get('content-length')) || 0; } catch (e) {}
            var cl = classify(url, ct);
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
      ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'].forEach(function (k) { try { window.fetch[k] = of[k]; } catch (e) {} });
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
      x.open = function (m, u) { try { _m = String(m || 'GET'); _u = absUrl(u); } catch (e) {} return oOpen.apply(x, arguments); };
      x.addEventListener('load', function () {
        try {
          if (!_u || /^(blob:|data:)/i.test(_u)) return;
          var ct = '', sz = 0;
          try { ct = x.getResponseHeader('content-type') || ''; } catch (e) {}
          try { sz = Number(x.getResponseHeader('content-length')) || 0; } catch (e) {}
          if (!sz) { try { sz = x.response ? (x.response.byteLength !== undefined ? x.response.byteLength : String(x.response).length) : 0; } catch (e) { sz = 0; } }
          var prev = null;
          if (/\bjson\b|\btext\b/i.test(ct) && sz < 300000 && (x.responseType === '' || x.responseType === 'text')) {
            try { prev = String(x.responseText || '').slice(0, 600); } catch (e) {}
          }
          record('xhr', _m, _u, x.status, { ct: ct, sz: sz, prev: prev });
        } catch (e) {}
      });
      x.addEventListener('error', function () { try { if (_u) record('xhr', _m, _u, 'ERR', { ct: '', sz: 0 }); } catch (e) {} });
      return x;
    }
    try {
      PX.prototype = OX.prototype;
      ['UNSENT', 'OPENED', 'HEADERS_RECEIVED', 'LOADING', 'DONE'].forEach(function (k, i) { try { PX[k] = OX[k]; } catch (e) {} });
      window.XMLHttpRequest = PX;
    } catch (e) {}
  }

  /* ============================================================
   * DOWNLOAD
   * ============================================================ */
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function dlBlob(name, blob) {
    try {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.style.display = 'none';
      (document.body || document.documentElement).appendChild(a);
      a.click();
      setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) {} }, 8000);
      return true;
    } catch (e) {
      console.warn(TAG + ' Cannot download ' + name + ': ' + (e && e.message || e), CSS);
      return false;
    }
  }

  /* ============================================================
   * SHEET CAPTURE (PNG)
   * ============================================================ */
  function isSheetCanvas(cv) { try { return cv && cv.width >= 250 && cv.height >= 80; } catch (e) { return false; } }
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
      for (i = 0; i < cl.length; i++) if (isSheetCanvas(cl[i])) canvases.push(cl[i]);
      var sl = document.querySelectorAll('svg');
      for (i = 0; i < sl.length; i++) {
        el = sl[i]; sz = svgSize(el);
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
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(cv, 0, 0, out.width, out.height);
        out.toBlob(function (b) { resolve(b && b.size ? { blob: b, src: cv, w: out.width, h: out.height } : null); }, 'image/png');
      } catch (e) { resolve({ err: e }); }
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
        clone.setAttribute('width', sz.w); clone.setAttribute('height', sz.h);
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
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(img, 0, 0, c.width, c.height);
            c.toBlob(function (b) { resolve(b && b.size ? { blob: b, src: img, w: c.width, h: c.height } : null); }, 'image/png');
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
    for (var i = 0; i < c.canvases.length; i++) jobs.push({ type: 'canvas', idx: i + 1, el: c.canvases[i] });
    for (var j = 0; j < c.svgs.length; j++) jobs.push({ type: 'svg', idx: j + 1, el: c.svgs[j] });
    return jobs;
  }

  async function ssSheet(stitch) {
    var jobs = collectImages();
    if (!jobs.length) { logBox('No sheet-like canvas/SVG found.', '#f87171'); return { ok: false, files: [], skipped: [], reason: 'no-sheet' }; }
    var imgs = [], skipped = [], files = [], r, i, j;
    var nCv = 0, nSvg = 0;
    for (i = 0; i < jobs.length; i++) {
      j = jobs[i];
      r = j.type === 'canvas' ? await canvasToPng(j.el, 2) : await svgToPng(j.el, 2);
      if (r && r.blob) { r.ktype = j.type; r.kidx = j.idx; imgs.push(r); if (j.type === 'canvas') nCv++; else nSvg++; }
      else if (r && r.err) skipped.push({ type: j.type, idx: j.idx, err: String(r.err && r.err.message || r.err).slice(0, 120) });
      else skipped.push({ type: j.type, idx: j.idx, err: 'render null' });
    }
    if (!imgs.length) { logBox('Found ' + jobs.length + ' items but all failed.', '#f87171'); return { ok: false, files: [], skipped: skipped }; }
    var baseName = getScoreName();
    if (stitch) {
      var dims = imgs.map(function (m) { return { w: m.w, h: m.h }; });
      var layout = stitchLayout(dims, 12000);
      for (i = 0; i < layout.parts.length; i++) {
        var part = layout.parts[i];
        var f = Math.min(1, 12000 / part.height);
        var w2 = Math.round(layout.width * f), h2 = Math.round(part.height * f);
        var c = document.createElement('canvas');
        c.width = w2; c.height = h2;
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w2, h2);
        var y = 0;
        for (var q = 0; q < part.items.length; q++) {
          var it = imgs[part.items[q]], sc = layout.scaled[part.items[q]];
          var ih = Math.max(1, Math.round(sc.h * f)), iw = Math.max(1, Math.round(sc.w * f));
          try { ctx.drawImage(it.src, 0, y, iw, ih); } catch (e) {}
          y += ih;
        }
        await new Promise(function (resolve) {
          c.toBlob(function (b) {
            if (b) { var nm = baseName + (layout.parts.length > 1 ? '-full-' + (i + 1) : '-full') + '.png'; dlBlob(nm, b); files.push(nm); }
            resolve();
          }, 'image/png');
        });
        await sleep(400);
      }
      logBox('Stitched ' + imgs.length + ' items → ' + files.length + ' tall PNG', '#34d399');
    } else {
      nCv = 0; nSvg = 0;
      for (i = 0; i < imgs.length; i++) {
        var isCv = imgs[i].ktype === 'canvas';
        var idx = isCv ? ++nCv : ++nSvg;
        var nm = baseName + '-' + (isCv ? 'cv' : 'svg') + '-' + idx + '.png';
        dlBlob(nm, imgs[i].blob);
        files.push(nm);
        await sleep(400);
      }
      logBox('Downloaded ' + files.length + ' PNG', '#34d399');
    }
    return { ok: true, files: files, skipped: skipped, canvas: nCv, svg: nSvg, baseName: baseName };
  }

  /* ============================================================
   * SHEET → PDF (no external libs; each sheet is one JPEG page)
   * ============================================================ */
  function toJpeg(src, w, h) {
    return new Promise(function (resolve) {
      try {
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        var ctx = c.getContext('2d');
        if (!ctx) { resolve(null); return; }
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
        ctx.drawImage(src, 0, 0, w, h);
        c.toBlob(function (b) { resolve(b && b.size ? b : null); }, 'image/jpeg', 0.92);
      } catch (e) { resolve(null); }
    });
  }
  // pages: [{ jpg: Uint8Array, pxW, pxH, w, h }] — w/h in PDF points
  function buildPdf(pages) {
    var enc = new TextEncoder();
    var chunks = [], offsets = [], pos = 0, i;
    function push(data) {
      var u = typeof data === 'string' ? enc.encode(data) : data;
      chunks.push(u); pos += u.length;
    }
    function obj(num, parts) {
      offsets[num] = pos;
      push(num + ' 0 obj\n');
      parts.forEach(push);
      push('\nendobj\n');
    }
    var n = pages.length;
    var total = 2 + n * 3; // 1 catalog, 2 pages tree, then page/content/image per sheet
    var kids = [];
    for (i = 0; i < n; i++) kids.push((3 + i * 3) + ' 0 R');
    push('%PDF-1.4\n');
    obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
    obj(2, ['<< /Type /Pages /Count ' + n + ' /Kids [' + kids.join(' ') + '] >>']);
    for (i = 0; i < n; i++) {
      var pg = pages[i];
      var pN = 3 + i * 3, cN = pN + 1, iN = pN + 2;
      var content = 'q ' + pg.w + ' 0 0 ' + pg.h + ' 0 0 cm /Im' + i + ' Do Q';
      obj(pN, ['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pg.w + ' ' + pg.h + '] /Resources << /XObject << /Im' + i + ' ' + iN + ' 0 R >> >> /Contents ' + cN + ' 0 R >>']);
      obj(cN, ['<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream']);
      obj(iN, ['<< /Type /XObject /Subtype /Image /Width ' + pg.pxW + ' /Height ' + pg.pxH + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + pg.jpg.length + ' >>\nstream\n', pg.jpg, '\nendstream']);
    }
    var xrefPos = pos;
    var x = 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
    for (i = 1; i <= total; i++) x += ('0000000000' + offsets[i]).slice(-10) + ' 00000 n \n';
    push(x);
    push('trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF\n');
    return new Blob(chunks, { type: 'application/pdf' });
  }
  async function ssPdf() {
    var jobs = collectImages();
    if (!jobs.length) { logBox('No sheet-like canvas/SVG found.', '#f87171'); return { ok: false, files: [], skipped: [], reason: 'no-sheet' }; }
    logBox('Building PDF from ' + jobs.length + ' sheet(s)...', '#60a5fa');
    var pages = [], skipped = [], i, j, r, jb;
    for (i = 0; i < jobs.length; i++) {
      j = jobs[i];
      r = j.type === 'canvas' ? await canvasToPng(j.el, 2) : await svgToPng(j.el, 2);
      if (!r || !r.src) {
        skipped.push({ type: j.type, idx: j.idx, err: (r && r.err) ? String(r.err.message || r.err).slice(0, 120) : 'render null' });
        continue;
      }
      jb = await toJpeg(r.src, r.w, r.h);
      if (!jb) { skipped.push({ type: j.type, idx: j.idx, err: 'jpeg encode failed' }); continue; }
      pages.push({
        jpg: new Uint8Array(await jb.arrayBuffer()),
        pxW: r.w, pxH: r.h,
        w: Math.max(1, Math.round(r.w * 0.375)), h: Math.max(1, Math.round(r.h * 0.375))
      });
      await sleep(50);
    }
    if (!pages.length) { logBox('PDF failed: no sheet could be rendered.', '#f87171'); return { ok: false, files: [], skipped: skipped }; }
    var nm = getScoreName() + '.pdf';
    dlBlob(nm, buildPdf(pages));
    logBox('Saved ' + nm + ' (' + pages.length + ' page' + (pages.length > 1 ? 's' : '') + ')', '#34d399');
    if (skipped.length) console.log(TAG + ' PDF skipped:', CSS, skipped);
    return { ok: true, files: [nm], pages: pages.length, skipped: skipped };
  }

  /* ============================================================
   * SHEET SCAN — record by scrolling (no screen-capture permission,
   * so it also works on iPhone Safari).
   *   1. Press "Record Sheet", then scroll the sheet top → bottom.
   *   2. Each sheet piece is captured once, while it is on screen.
   *   3. Press "Stop & PDF": pieces are sorted by page position and
   *      saved as one PDF (one page per piece).
   * ============================================================ */
  var scan = { active: false, timer: null, items: [], seen: null, busy: false, scale: 1.5 };

  // Vertical scroll offset of the element's scroll container (or the window)
  function scrollOffsetOf(el) {
    var n = el.parentNode;
    while (n && n !== document.body && n !== document.documentElement) {
      try {
        var cs = window.getComputedStyle(n);
        if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 4) return n.scrollTop;
      } catch (e) {}
      n = n.parentNode;
    }
    return window.scrollY || (document.documentElement && document.documentElement.scrollTop) || 0;
  }

  function scanCanvasSource(cv, scale) {
    var w = Math.min(Math.round(cv.width * scale), 8192);
    var h = Math.min(Math.round(cv.height * scale), 8192);
    return (w && h) ? { src: cv, w: w, h: h } : null;
  }

  function scanSvgSource(svgEl, scale) {
    return new Promise(function (resolve) {
      try {
        var sz = svgSize(svgEl);
        if (!sz.w || !sz.h) { resolve(null); return; }
        var clone = svgEl.cloneNode(true);
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', sz.w);
        clone.setAttribute('height', sz.h);
        var img = new Image();
        img.onload = function () {
          resolve({ src: img, w: Math.min(Math.round(sz.w * scale), 8192), h: Math.min(Math.round(sz.h * scale), 8192) });
        };
        img.onerror = function () { resolve(null); };
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
      } catch (e) { resolve(null); }
    });
  }

  async function scanCaptureVisible() {
    if (scan.busy) return;
    scan.busy = true;
    try {
      var jobs = collectImages(), vh = window.innerHeight;
      for (var i = 0; i < jobs.length; i++) {
        var el = jobs[i].el;
        if (scan.seen.has(el)) continue;
        var rect = el.getBoundingClientRect();
        if (rect.height < 2 || rect.bottom < 0 || rect.top > vh) continue; // not on screen yet
        var y = rect.top + scrollOffsetOf(el);
        var s = jobs[i].type === 'canvas' ? scanCanvasSource(el, scan.scale) : await scanSvgSource(el, scan.scale);
        if (!s || !s.src) continue;
        var jb = await toJpeg(s.src, s.w, s.h);
        if (!jb) continue;
        scan.items.push({ y: y, w: s.w, h: s.h, jpg: new Uint8Array(await jb.arrayBuffer()) });
        scan.seen.add(el);
        logBox('Recording... ' + scan.items.length + ' piece(s) captured. Keep scrolling, then press Stop.', '#fbbf24');
      }
    } catch (e) {
      logBox('Scan error: ' + String((e && e.message) || e).slice(0, 80), '#f87171');
    } finally {
      scan.busy = false;
    }
  }

  function scanStart() {
    if (scan.active) return { ok: true };
    scan.active = true;
    scan.items = [];
    scan.seen = new WeakSet();
    scan.timer = setInterval(scanCaptureVisible, 350);
    scanCaptureVisible();
    logBox('Recording. Scroll the sheet from top to bottom, then press Stop.', '#fbbf24');
    return { ok: true };
  }

  async function scanStop() {
    scan.active = false; // set synchronously so the button label flips at once
    if (scan.timer) { clearInterval(scan.timer); scan.timer = null; }
    while (scan.busy) await sleep(50);
    var items = scan.items.slice().sort(function (a, b) { return a.y - b.y; });
    var pages = [], lastKey = null;
    items.forEach(function (it) {
      var key = Math.round(it.y / 4) + 'x' + it.w + 'x' + it.h; // same piece captured twice
      if (key === lastKey) return;
      lastKey = key;
      pages.push({
        jpg: it.jpg, pxW: it.w, pxH: it.h,
        w: Math.max(1, Math.round(it.w * 0.375)), h: Math.max(1, Math.round(it.h * 0.375))
      });
    });
    scan.items = [];
    if (!pages.length) {
      logBox('Nothing captured. Scroll the sheet while recording.', '#f87171');
      return { ok: false, files: [] };
    }
    var nm = getScoreName() + '-sheet.pdf';
    dlBlob(nm, buildPdf(pages));
    logBox('Saved ' + nm + ' (' + pages.length + ' piece' + (pages.length > 1 ? 's' : '') + ')', '#34d399');
    return { ok: true, files: [nm], pages: pages.length };
  }

  var scanBtn = null;
  function scanRefreshButton() {
    if (!scanBtn) return;
    scanBtn.innerHTML = bunnyIcon(scan.active ? 'stop' : 'rec') +
      '<span>' + (scan.active ? 'Stop & PDF' : 'Record Sheet') + '</span>';
  }

  function scanToggle() {
    var p = scan.active ? scanStop() : scanStart();
    scanRefreshButton();
    return p;
  }

  /* ============================================================
   * AUDIO
   * ============================================================ */
  function perfMedia() {
    var out = [];
    try {
      var es = performance.getEntriesByType('resource') || [];
      for (var i = 0; i < es.length; i++) if (MEDIA_EXT.test(es[i].name)) out.push(es[i].name);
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
    if (!list.length) { logBox('No audio/video found.', '#f87171'); return { ok: false, files: [], failed: [], reason: 'no-media' }; }
    var files = [], failed = [], i;
    var baseName = getScoreName();
    for (i = 0; i < list.length; i++) {
      var url = list[i];
      try {
        var blob = null, type = '';
        if (state.blobs[url]) { blob = state.blobs[url].blob; type = blob.type || state.blobs[url].type || ''; }
        else {
          var r = await fetch(url, { credentials: 'include' });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          blob = await r.blob();
          if (!blob.size) throw new Error('empty file');
          type = blob.type || '';
        }
        var nm = baseName + '-audio-' + (files.length + 1) + guessExt(type, url);
        dlBlob(nm, blob); files.push(nm);
        await sleep(400);
      } catch (e) { failed.push({ url: trimUrl(url, 100), err: String(e && e.message || e).slice(0, 120) }); }
    }
    if (files.length) logBox('Downloaded ' + files.length + ' audio' + (failed.length ? ' (' + failed.length + ' failed)' : ''), '#34d399');
    else logBox('Media found but download failed.', '#f87171');
    return { ok: files.length > 0, files: files, failed: failed };
  }

  /* ============================================================
   * MIDI
   * ============================================================ */
  function midiCandidateUrls() {
    var urls = [];
    Object.keys(state.blobs).forEach(function (k) { if (isMidiUrl(k)) urls.push(k); });
    try { perfMedia().forEach(function (u) { if (isMidiUrl(u)) urls.push(absUrl(u)); }); } catch (e) {}
    return urls.filter(function (u, i, a) { return a.indexOf(u) === i; });
  }
  async function ssMidi() {
    var urls = midiCandidateUrls();
    if (!urls.length) { logBox('No MIDI URL found yet.', '#f87171'); return { ok: false, files: [], skipped: [], reason: 'no-midi-url' }; }
    var files = [], skipped = [], i;
    var baseName = getScoreName();
    for (i = 0; i < urls.length; i++) {
      var url = urls[i];
      var blob = null;
      try {
        if (state.blobs[url]) blob = state.blobs[url].blob;
        else {
          var r = await fetch(url, { credentials: 'include' });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          blob = await r.blob();
        }
      } catch (e) { skipped.push({ url: trimUrl(url, 100), err: 'fetch: ' + String(e && e.message || e).slice(0, 80) }); continue; }
      var valid = await isRealMidi(blob);
      if (!valid) { skipped.push({ url: trimUrl(url, 100), err: (blob.size < 32) ? ('too small ' + blob.size + 'B') : 'header not MIDI' }); continue; }
      var nm = baseName + (files.length ? '-' + (files.length + 1) : '') + '.mid';
      dlBlob(nm, blob); files.push(nm);
      state.midiBlobs[nm] = blob;
      await sleep(300);
    }
    if (files.length) logBox('Downloaded ' + files.length + ' valid MIDI' + (skipped.length ? ' (skipped ' + skipped.length + ' junk)' : ''), '#34d399');
    else logBox(urls.length + ' MIDI URLs but all junk/failed.', '#f87171');
    if (skipped.length) console.log(TAG + ' MIDI skipped:', CSS, skipped);
    return { ok: files.length > 0, files: files, skipped: skipped };
  }

  async function ssMidiMp3() {
    if (state.converting) { logBox('Already converting!', '#fbbf24'); return { ok: false, reason: 'busy' }; }
    var midis = [];
    Object.keys(state.midiBlobs).forEach(function (k) { midis.push({ name: k.replace(/\.mid$/i, ''), blob: state.midiBlobs[k] }); });
    if (!midis.length) {
      logBox('No MIDI cached. Scanning...', '#60a5fa');
      var res = await ssMidi();
      if (!res.ok) return res;
      Object.keys(state.midiBlobs).forEach(function (k) { midis.push({ name: k.replace(/\.mid$/i, ''), blob: state.midiBlobs[k] }); });
    }
    state.converting = true;
    startConvertGuard();
    var files = [], failed = [], i;
    try {
      for (i = 0; i < midis.length; i++) {
        var base = midis[i].name;
        try {
          var mp3 = await midiToMp3(midis[i].blob, function (m) { logBox('[' + base + '] ' + m, '#60a5fa'); });
          var nm = base + '.mp3';
          dlBlob(nm, mp3); files.push(nm);
          await sleep(300);
        } catch (e) {
          var msg = String(e && e.message || e).slice(0, 140);
          failed.push({ name: base, err: msg });
          logBox('[' + base + '] ERROR: ' + msg, '#f87171');
        }
      }
    } finally {
      state.converting = false;
      endConvertGuard(files.length > 0);
    }
    if (files.length) logBox('✅ Converted ' + files.length + ' MIDI → MP3' + (failed.length ? ' (' + failed.length + ' failed)' : ''), '#34d399');
    else logBox('❌ MIDI→MP3 failed for all.', '#f87171');
    if (failed.length) console.log(TAG + ' Errors:', CSS, failed);
    return { ok: files.length > 0, files: files, failed: failed };
  }

  /* ============================================================
   * LOG / COPY
   * ============================================================ */
  function ssLog(n) {
    n = n || 30;
    var list = state.calls.slice(-n);
    console.log(TAG + ' ' + state.calls.length + ' requests (last ' + list.length + ').', CSS);
    try {
      console.table(list.map(function (c) {
        return { t: c.t, k: c.k, m: c.m, s: c.s, sz: c.sz, api: c.api ? 'Y' : '', media: c.media ? 'Y' : '', u: c.u };
      }));
    } catch (e) {}
    return list.length;
  }
  function ssCopy() {
    var payload = {
      tool: 'SS HELPER v' + V, page: (typeof location !== 'undefined' ? location.href : ''), time: nowStr(),
      calls: state.calls.map(function (c) { return { t: c.t, k: c.k, m: c.m, s: c.s, sz: c.sz, ct: c.ct, api: c.api, media: c.media, u: c.u, p: c.p ? String(c.p).slice(0, 400) : null }; }),
      mediaBlobs: Object.keys(state.blobs)
    };
    var text = JSON.stringify(payload);
    state.lastCopied = text;
    var done = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(function () { logBox('Copied ' + text.length + ' chars', '#34d399'); }).catch(function () {});
      done = true;
    }
    if (!done) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        (document.body || document.documentElement).appendChild(ta);
        ta.select(); done = document.execCommand('copy'); ta.remove();
        if (done) logBox('Copied ' + text.length + ' chars', '#34d399');
      } catch (e) { done = false; }
    }
    if (!done) console.log(TAG + ' Copy failed — data in __SS_HELPER__.lastCopied', CSS);
    return done;
  }
  function ssClear() {
    var n = state.calls.length;
    state.calls = []; state.blobs = {}; state.midiBlobs = {}; state._sinceSave = 0;
    lsDel(LS_LOG);
    logBox('Cleared ' + n + ' log + blob', '#fbbf24');
    return n;
  }

  /* ============================================================
   * SCAN
   * ============================================================ */
  function ssScan() {
    var c = collectSheet();
    var auds = [];
    try {
      var els = document.querySelectorAll('audio,video');
      for (var i = 0; i < els.length; i++) auds.push({ tag: els[i].tagName.toLowerCase(), src: trimUrl(absUrl(els[i].currentSrc || els[i].src || ''), 110) });
    } catch (e) {}
    var perf = perfMedia();
    var out = {
      sheetCanvas: c.canvases.length, sheetSvg: c.svgs.length, audioVideo: auds.length,
      mediaUrls: perf.length, midiBlobs: Object.keys(state.midiBlobs).length,
      apiLog: state.calls.length, scoreName: getScoreName()
    };
    console.log(TAG + ' Scanned page → ' + JSON.stringify(out), CSS);
    if (auds.length) console.log(TAG + ' audio/video:', CSS, auds);
    logBox('Scanned: ' + c.canvases.length + ' canvas, ' + c.svgs.length + ' svg, ' + out.midiBlobs + ' midi', '#60a5fa');
    return out;
  }

  /* ============================================================
   * UI v2.0 — BUNNY CONSOLE
   *   Floating bunny bubble. Click it to open the panel; drag it anywhere.
   *   "—" folds the panel back into the bubble, "✕" removes the UI
   *   (run ssPanel() again to bring it back).
   *   Icons and logo are hand-drawn inline SVG (no emoji).
   *   Bubble and panel positions persist in localStorage.
   * ============================================================ */
  var BUNNY_LOGO =
    '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="#2b2b2b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M22 30C18 12 22 4 27 6C32 8 30 24 30 30" fill="#d9d9d9"/>' +
      '<path d="M42 30C46 12 42 4 37 6C32 8 34 24 34 30" fill="#d9d9d9"/>' +
      '<path d="M16 38C16 28 24 26 32 26C40 26 48 28 48 38C48 48 42 54 32 54C22 54 16 48 16 38Z" fill="#ffffff"/>' +
      '<circle cx="26" cy="40" r="2.4" fill="#2b2b2b" stroke="none"/>' +
      '<circle cx="38" cy="40" r="2.4" fill="#2b2b2b" stroke="none"/>' +
      '<path d="M29 46Q32 48 35 46" stroke-width="2"/>' +
    '</svg>';

  var BUNNY_ICONS = {
    scan:  '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/>',
    png:   '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M2.5 11.5L6 8l3 2.5L11 9l2.5 2.5"/>',
    tall:  '<rect x="4.5" y="1.5" width="7" height="13" rx="1.5"/><path d="M7 5h2M7 8h2M7 11h2"/>',
    pdf:   '<path d="M3.5 1.5h6l3 3v10h-9z"/><path d="M9.5 1.5v3h3"/><path d="M5.5 10.5h5"/>',
    midi:  '<path d="M6 12V3.5l7-1.5v9"/><circle cx="4.5" cy="12" r="1.5"/><circle cx="11.5" cy="10.5" r="1.5"/>',
    mp3:   '<path d="M2.5 7v2M5 5.5v5M8 3v10M11 5.5v5M13.5 7v2"/>',
    audio: '<path d="M2.5 6h2.5L8.5 3v10L5 10H2.5z"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5"/>',
    log:   '<path d="M4 4h9M4 8h9M4 12h6"/>',
    copy:  '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M3.5 10.5v-7A1.5 1.5 0 0 1 5 2h6"/>',
    clear: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.5h5.6l.7-8.5"/>',
    close: '<path d="M4 4l8 8M12 4l-8 8"/>',
    hide:  '<path d="M3 8h10"/>',
    rec:   '<circle cx="8" cy="8" r="4.5" fill="currentColor"/>',
    stop:  '<rect x="4.5" y="4.5" width="7" height="7" rx="1" fill="currentColor"/>'
  };
  function bunnyIcon(name) {
    return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + BUNNY_ICONS[name] + '</svg>';
  }

  var BUNNY_ACTIONS = [
    { label: 'Scan',        icon: 'scan',  run: function () { return ssScan(); } },
    { label: 'PNG',         icon: 'png',   run: function () { return ssSheet(false); } },
    { label: 'Tall PNG',    icon: 'tall',  run: function () { return ssSheet(true); } },
    { label: 'PDF',         icon: 'pdf',   run: function () { return ssPdf(); } },
    { label: 'Record Sheet', icon: 'rec',  run: function () { return scanToggle(); }, toggle: true },
    { label: 'MIDI',        icon: 'midi',  run: function () { return ssMidi(); } },
    { label: 'MIDI to MP3', icon: 'mp3',   run: function () { return ssMidiMp3(); } },
    { label: 'Audio',       icon: 'audio', run: function () { return ssAudio(); } },
    { label: 'Log',         icon: 'log',   run: function () { return ssLog(30); } },
    { label: 'Copy',        icon: 'copy',  run: function () { return ssCopy(); } },
    { label: 'Clear',       icon: 'clear', run: function () { return ssClear(); } }
  ];

  var LS_BUNNY_BUBBLE = '__BUNNY_BUBBLE__';
  var LS_BUNNY_PANEL = '__BUNNY_PANEL__';
  var BUNNY_PANEL_W = 264;
  var BUNNY_BUBBLE_SIZE = 52;
  var BUNNY_CSS = `
#bc-bubble{position:fixed;left:0;top:0;width:${BUNNY_BUBBLE_SIZE}px;height:${BUNNY_BUBBLE_SIZE}px;border-radius:50%;background:#f5f5f5;border:2px solid #2b2b2b;box-shadow:0 6px 16px rgba(0,0,0,.35);display:none;align-items:center;justify-content:center;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;z-index:2147483646}
#bc-bubble svg{width:40px;height:40px;pointer-events:none}
#bc-panel{position:fixed;left:0;top:0;display:none;width:${BUNNY_PANEL_W}px;background:#161618;color:#e8e8ea;border:1px solid #2e2e32;border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.5);font:12px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;user-select:none;-webkit-user-select:none;overflow:hidden;z-index:2147483646}
#bc-head{display:flex;align-items:center;gap:8px;padding:9px 8px 9px 12px;border-bottom:1px solid #2e2e32;cursor:move;touch-action:none}
#bc-head .bc-logo{width:24px;height:24px;flex:none;pointer-events:none}
#bc-title{flex:1;font-weight:600;font-size:13px;letter-spacing:.2px}
#bc-title small{display:block;font-weight:400;font-size:10px;color:#8a8a90}
.bc-ibtn{width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:#8a8a90;cursor:pointer;display:flex;align-items:center;justify-content:center}
.bc-ibtn:hover{background:#26262a;color:#e8e8ea}
.bc-ibtn svg{width:14px;height:14px}
#bc-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:10px}
.bc-btn{display:flex;align-items:center;gap:7px;padding:8px 9px;border:1px solid #2e2e32;border-radius:8px;background:#1f1f23;color:#e8e8ea;font:inherit;text-align:left;cursor:pointer;white-space:nowrap}
.bc-btn:hover{background:#26262b;border-color:#5a5a62}
.bc-btn:active{transform:translateY(1px)}
.bc-btn svg{width:15px;height:15px;flex:none}
#ss-panel-status{padding:8px 12px;border-top:1px solid #2e2e32;min-height:18px;font-size:11px;color:#9a9aa2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`;

  var bunny = { bubble: null, panel: null, style: null, busy: false };

  function logBox(msg, color) {
    console.log(TAG + ' ' + msg, CSS);
    try {
      var st = document.getElementById('ss-panel-status');
      if (st) { st.textContent = msg.length > 90 ? msg.slice(0, 90) + '…' : msg; st.style.color = color || '#9a9aa2'; }
    } catch (e) {}
  }

  function bunnyRun(fn) {
    if (bunny.busy) return;
    bunny.busy = true;
    logBox('Working...');
    Promise.resolve().then(fn).then(function (r) {
      bunny.busy = false;
      if (r && r.ok === false) logBox('Nothing to export here. Open the sheet or song first.', '#f87171');
    }, function (e) {
      bunny.busy = false;
      logBox('Error: ' + String((e && e.message) || e).slice(0, 90), '#f87171');
    });
  }

  function bunnyLoadPos(key) {
    try { var raw = lsGet(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function bunnySavePos(key, el) {
    lsSet(key, JSON.stringify({ x: el.offsetLeft, y: el.offsetTop }));
  }
  function bunnyPlace(el, x, y) {
    var mx = Math.max(0, window.innerWidth - el.offsetWidth);
    var my = Math.max(0, window.innerHeight - el.offsetHeight);
    el.style.left = Math.min(mx, Math.max(0, x)) + 'px';
    el.style.top = Math.min(my, Math.max(0, y)) + 'px';
  }
  // Drag with pointer events (mouse, pen and touch). A press that never moves counts as a click.
  function bunnyDrag(el, handle, onClick, onDrop) {
    var down = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
    handle.addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('button')) return;
      down = true; moved = false;
      sx = e.clientX; sy = e.clientY;
      ox = el.offsetLeft; oy = el.offsetTop;
      try { handle.setPointerCapture(e.pointerId); } catch (_) {}
    });
    handle.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      moved = true;
      bunnyPlace(el, ox + dx, oy + dy);
    });
    handle.addEventListener('pointerup', function (e) {
      if (!down) return;
      down = false;
      try { handle.releasePointerCapture(e.pointerId); } catch (_) {}
      if (moved) { if (onDrop) onDrop(); }
      else if (onClick) onClick();
    });
  }

  function buildBunny() {
    if (bunny.bubble) return;
    var root = document.body || document.documentElement;

    bunny.style = document.createElement('style');
    bunny.style.id = 'bunny-console-style';
    bunny.style.textContent = BUNNY_CSS;
    (document.head || document.documentElement).appendChild(bunny.style);

    var bubble = document.createElement('div');
    bubble.id = 'bc-bubble';
    bubble.title = 'Bunny Console';
    bubble.innerHTML = BUNNY_LOGO;

    var P = document.createElement('div');
    P.id = 'bc-panel';
    P.innerHTML =
      '<div id="bc-head">' +
        BUNNY_LOGO.replace('<svg ', '<svg class="bc-logo" ') +
        '<div id="bc-title">Bunny Console<small>SS Helper v' + V + '</small></div>' +
        '<button class="bc-ibtn" data-act="hide" title="Hide to bubble">' + bunnyIcon('hide') + '</button>' +
        '<button class="bc-ibtn" data-act="close" title="Close">' + bunnyIcon('close') + '</button>' +
      '</div>' +
      '<div id="bc-grid"></div>' +
      '<div id="ss-panel-status">Ready.</div>';

    root.appendChild(bubble);
    root.appendChild(P);
    bunny.bubble = bubble;
    bunny.panel = P;

    var grid = P.querySelector('#bc-grid');
    BUNNY_ACTIONS.forEach(function (a) {
      var b = document.createElement('button');
      b.className = 'bc-btn';
      b.innerHTML = bunnyIcon(a.icon) + '<span>' + a.label + '</span>';
      b.addEventListener('click', function () { bunnyRun(a.run); });
      grid.appendChild(b);
      if (a.toggle) scanBtn = b;
    });
    P.querySelector('[data-act="hide"]').addEventListener('click', hideBunnyPanel);
    P.querySelector('[data-act="close"]').addEventListener('click', destroyBunny);

    var bp = bunnyLoadPos(LS_BUNNY_BUBBLE);
    bubble.style.display = 'flex';
    bunnyPlace(bubble,
      bp ? bp.x : window.innerWidth - BUNNY_BUBBLE_SIZE - 20,
      bp ? bp.y : window.innerHeight - BUNNY_BUBBLE_SIZE - 20);

    bunnyDrag(bubble, bubble, openBunnyPanel, function () { bunnySavePos(LS_BUNNY_BUBBLE, bubble); });
    bunnyDrag(P, P.querySelector('#bc-head'), null, function () { bunnySavePos(LS_BUNNY_PANEL, P); });
  }

  function openBunnyPanel() {
    buildBunny();
    bunny.bubble.style.display = 'none';
    bunny.panel.style.display = 'block';
    var p = bunnyLoadPos(LS_BUNNY_PANEL);
    bunnyPlace(bunny.panel,
      p ? p.x : window.innerWidth - BUNNY_PANEL_W - 20,
      p ? p.y : 20);
  }

  function hideBunnyPanel() {
    if (!bunny.panel) return;
    if (bunny.panel.style.display === 'block') bunnySavePos(LS_BUNNY_PANEL, bunny.panel);
    bunny.panel.style.display = 'none';
    bunny.bubble.style.display = 'flex';
  }

  function destroyBunny() {
    [bunny.bubble, bunny.panel, bunny.style].forEach(function (el) {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    bunny.bubble = bunny.panel = bunny.style = null;
  }

  // ssPanel(): toggle the panel (builds the UI first if needed)
  function ssPanel() {
    buildBunny();
    if (bunny.panel.style.display === 'block') hideBunnyPanel();
    else openBunnyPanel();
    return null;
  }

  /* ============================================================
   * HELP
   * ============================================================ */
  function ssHelp() {
    try {
      console.groupCollapsed(TAG + ' SS HELPER v' + V + ' — HELP', CSS);
      console.log('v2.0: bunny bubble on load • click it to open • drag anywhere • — folds, ✕ removes • ssPanel() toggles.');
      console.log('1. Paste this tool BEFORE uploading/clicking transcribe.');
      console.log('2. Upload song, wait for transcription.');
      console.log('3. Commands:');
      console.log('   ssScan()      → scan page.');
      console.log('   ssSheet()     → capture sheet → PNG (one per canvas/svg).');
      console.log('   ssSheet(true) → stitch all → one tall PNG.');
      console.log('   ssPdf()       → sheet(s) → one PDF (one page per sheet).');
      console.log('   ssRecordSheet() → scroll-record the sheet; press again → one PDF.');
      console.log('   ssMidi()      → download real MIDI (junk filtered).');
      console.log('   ssMidiMp3()   → MIDI → MP3 (15s chunks @ 22050Hz, anti-reload).');
      console.log('   ssAudio()     → download page audio/video.');
      console.log('   ssLog() / ssCopy() / ssClear() / ssPanel() / ssHelp().');
      console.log('4. UI: bunny bubble appears on load. Click it to open the panel; drag bubble or panel header to move.');
      console.log('   Position persists in localStorage. — folds the panel into the bubble, ✕ removes the UI (ssPanel() brings it back).');
      console.log('5. ANTI-RELOAD: during MIDI→MP3, location.reload/assign/replace blocked, beforeunload warns.');
      console.log('6. OPTIMIZED: 15s chunks, 22050Hz, free buffers after each chunk → low RAM, no lag.');
      console.log('7. AUTO-CLEAR: localStorage, sessionStorage, blob URLs, performance, Cache Storage, SW unregister, gc().');
      console.groupEnd();
    } catch (e) {}
    return V;
  }

  /* ============================================================
   * BOOT
   * ============================================================ */
  function banner() {
    console.log(TAG + ' ═══ SS HELPER v' + V + ' ═══', CSS);
    console.log(TAG + ' Auto-clear + fetch/XHR hooks + anti-reload ready. Paste BEFORE uploading.', CSS);
    console.log(TAG + ' Commands: ssHelp() | ssScan() | ssSheet() | ssMidi() | ssMidiMp3() | ssAudio() | ssLog()', CSS);
    if (state.restored) console.log(TAG + ' Restored ' + state.restored + ' log entries from localStorage.', CSS);
  }

  autoClear();
  detectPreviousReload();
  patchReloadGuard();
  loadLog();
  hookFetch();
  hookXHR();

  var api = {
    version: V,
    scan: ssScan,
    sheet: ssSheet,
    pdf: ssPdf,
    recordSheet: scanToggle,
    audio: ssAudio,
    midi: ssMidi,
    midiToMp3: ssMidiMp3,
    all: function () { return Promise.resolve(ssScan()).then(function () { return ssSheet(true); }).then(function () { return ssAudio(); }); },
    log: ssLog,
    copy: ssCopy,
    clear: ssClear,
    panel: openBunnyPanel,
    help: ssHelp,
    scoreName: getScoreName,
    lastCopied: null,
    _test: {
      state: state, NOISE: NOISE, API_HINT: API_HINT, MEDIA_EXT: MEDIA_EXT, MEDIA_CT: MEDIA_CT,
      record: record, classify: classify, guessExt: guessExt, sanitize: sanitize, trimUrl: trimUrl,
      absUrl: absUrl, looksApiUrl: looksApiUrl, stitchLayout: stitchLayout, isSheetCanvas: isSheetCanvas,
      svgSize: svgSize, persistLog: persistLog, loadLog: loadLog, isMidiUrl: isMidiUrl,
      isRealMidi: isRealMidi, midiCandidateUrls: midiCandidateUrls, midiToMp3: midiToMp3,
      audioBufferToMp3: audioBufferToMp3, loadLib: loadLib, getScoreName: getScoreName,
      autoClear: autoClear, convertLock: convertLock
    }
  };

  window.__SS_HELPER__ = api;
  try {
    Object.defineProperty(api, 'lastCopied', { get: function () { return state.lastCopied; } });
  } catch (e) { api.lastCopied = null; }

  window.ssScan = ssScan;
  window.ssSheet = ssSheet;
  window.ssPdf = ssPdf;
  window.ssRecordSheet = scanToggle;
  window.ssAudio = ssAudio;
  window.ssMidi = ssMidi;
  window.ssMidiMp3 = ssMidiMp3;
  window.ssAll = api.all;
  window.ssLog = ssLog;
  window.ssCopy = ssCopy;
  window.ssClear = ssClear;
  window.ssPanel = ssPanel;
  window.ssHelp = ssHelp;
  window.ssScoreName = getScoreName;

  banner();
  buildBunny(); // bong bóng hiện ngay, bấm vào để mở panel
})();