/* ============================================================
 * SS HELPER v1.3 — Songscription Helper (console tool)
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
 *       ssAudio() | ssMidi() | ssRender() | ssMerge() | ssTitle()
 *       ssLog() | ssCopy() | ssClear() | ssPanel() | ssBubble()
 *
 * v1.1: tên file = tên bài hát (giữ chữ có dấu), ssMerge() ghép
 *       các đoạn MP3, giảm lag (không rò interval, không clone stream).
 * v1.2: panel nhỏ gọn (176px), kéo để di chuyển, vuốt ngang / kéo ra mép
 *       màn hình (hoặc nút –) để thu thành bong bóng tròn; chạm bong bóng
 *       để mở lại. Nhớ vị trí + trạng thái giữa các lần dán.
 * v1.3: AUDIO chỉ lấy audio thật (không còn ra .mid); trang chỉ có MIDI thì
 *       tự chuyển MIDI → MP3 (ssRender, synth piano trong trình duyệt, tên =
 *       tên bài). Không nạp được bộ mã hóa MP3 thì xuất WAV.
 * ============================================================ */
(function () {
  'use strict';

  var TAG = '%c[SS]';
  var CSS = 'color:#fff;background:#6d28d9;padding:1px 5px;border-radius:3px;font-weight:bold';
  var V = '1.3';
  var LS_LOG = '__SS_LOG_V1__';
  var LS_TITLE = '__SS_TITLE_V1__';

  if (window.__SS_HELPER__) {
    console.log(TAG + ' Tool da co san (v' + window.__SS_HELPER__.version + '). Go ssHelp() de xem huong dan.', CSS);
    if (window.__SS_HELPER__.version !== V) {
      console.log(TAG + ' Dang chay ban cu v' + window.__SS_HELPER__.version + ' → reload trang (F5) roi dan lai file moi de nap v' + V + '.', CSS);
    }
    try { window.__SS_HELPER__.panel(true); } catch (e) {}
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

  /* ---- tên file theo tên bài hát (giữ nguyên chữ có dấu) ---- */

  var TITLE_EXT = /\.(mp3|m4a|m4b|aac|wav|wave|ogg|oga|opus|flac|weba|webm|mp4|m4v|mov|mkv|mid|midi|rmi|pdf|xml|musicxml|mxl)$/i;
  var TITLE_BAD = /^(songscription|songscription\.ai|home|dashboard|untitled|new song|transcribe|loading\.{0,3})$/i;
  var TITLE_URL = /(song|transcri|score|track|job|sheet|project|upload|file|library)/i;
  var TITLE_SKIP = /(user|account|credit|billing|subscri|plan|pricing|session|auth|login|me$)/i;
  var TITLE_KEYS = ['title', 'songTitle', 'song_title', 'songName', 'song_name', 'trackTitle', 'track_title',
    'fileName', 'file_name', 'filename', 'originalFilename', 'original_filename', 'originalName', 'original_name'];

  function cleanTitle(raw) {
    var s = String(raw == null ? '' : raw);
    try { s = s.normalize('NFC'); } catch (e) {}
    s = s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
    return s.replace(TITLE_EXT, '').trim();
  }

  function isGoodTitle(s) {
    if (!s || s.length > 200) return false;
    if (TITLE_BAD.test(s)) return false;
    if (/^https?:\/\//i.test(s)) return false;
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s) || /^[0-9a-f]{24,}$/i.test(s)) return false;
    return true;
  }

  // Tên an toàn cho file: bỏ ký tự cấm của Windows/macOS, GIỮ chữ có dấu và khoảng trắng
  function fileSafe(name, max) {
    var s = cleanTitle(name)
      .replace(/[\\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[.\s]+|[.\s]+$/g, '');
    var lim = max || 100;
    var cps = Array.from(s);
    if (cps.length > lim) s = cps.slice(0, lim).join('').replace(/[.\s]+$/g, '');
    return s || 'songscription';
  }

  function stripSiteName(t) {
    return String(t || '')
      .replace(/\s*[|–—·-]\s*songscription(\.ai)?\s*$/i, '')
      .replace(/^\s*songscription(\.ai)?\s*[|–—·-]\s*/i, '')
      .trim();
  }

  function uniqName(used, base, ext, multi) {
    var n = multi ? 1 : 0, nm;
    do {
      nm = base + (n ? ' (' + n + ')' : '') + ext;
      n++;
    } while (used[nm.toLowerCase()]);
    used[nm.toLowerCase()] = 1;
    return nm;
  }

  // so sánh "part2" < "part10"
  function naturalCmp(a, b) {
    var ax = String(a).match(/\d+|\D+/g) || [], bx = String(b).match(/\d+|\D+/g) || [];
    var n = Math.min(ax.length, bx.length), i, x, y, d;
    for (i = 0; i < n; i++) {
      x = ax[i]; y = bx[i];
      if (x === y) continue;
      if (/^\d/.test(x) && /^\d/.test(y)) {
        d = Number(x) - Number(y);
        if (d) return d;
      }
      return x < y ? -1 : 1;
    }
    return ax.length - bx.length;
  }

  /* ---- ghép MP3: nối frame, bỏ tag ID3 thừa ở các đoạn sau ---- */

  function id3v2Len(u8) {
    if (u8.length >= 10 && u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) {
      var size = ((u8[6] & 0x7f) << 21) | ((u8[7] & 0x7f) << 14) | ((u8[8] & 0x7f) << 7) | (u8[9] & 0x7f);
      var footer = (u8[5] & 0x10) ? 10 : 0;
      return Math.min(u8.length, 10 + size + footer);
    }
    return 0;
  }

  function hasId3v1(u8) {
    var n = u8.length;
    return n >= 128 && u8[n - 128] === 0x54 && u8[n - 127] === 0x41 && u8[n - 126] === 0x47;
  }

  // bufs: mảng ArrayBuffer theo đúng thứ tự phát → mảng Uint8Array để đưa thẳng vào new Blob()
  function mergeMp3Parts(bufs) {
    var parts = [], i, u8, s, e;
    for (i = 0; i < bufs.length; i++) {
      u8 = new Uint8Array(bufs[i]);
      s = i === 0 ? 0 : id3v2Len(u8);
      e = (i < bufs.length - 1 && hasId3v1(u8)) ? u8.length - 128 : u8.length;
      if (e > s) parts.push(u8.subarray(s, e));
    }
    return parts;
  }

  /* ---- MIDI → nốt nhạc (parser SMF 0/1, có tempo + pedal) ---- */

  function readVlq(u8, p) {
    var v = 0, c, i = 0;
    do {
      if (p >= u8.length) return null;
      c = u8[p++];
      v = v * 128 + (c & 0x7f);
      i++;
    } while ((c & 0x80) && i < 4);
    return { v: v, p: p };
  }

  // buf: ArrayBuffer của file .mid → { ppq, notes:[{t0,t1,n,v,ch}] (giây), dur, tracks }
  function parseMidi(buf) {
    var u8 = new Uint8Array(buf), i, idx = -1;
    for (i = 0; i + 14 <= u8.length && i < 4096; i++) {
      if (u8[i] === 0x4d && u8[i + 1] === 0x54 && u8[i + 2] === 0x68 && u8[i + 3] === 0x64) { idx = i; break; }
    }
    if (idx < 0) throw new Error('không phải file MIDI (thiếu MThd)');
    var u16 = function (q) { return (u8[q] << 8) | u8[q + 1]; };
    var u32 = function (q) { return (u8[q] * 16777216) + (u8[q + 1] << 16) + (u8[q + 2] << 8) + u8[q + 3]; };
    var hdr = u32(idx + 4), ntrk = u16(idx + 10), div = u16(idx + 12);
    var ppq = 0, smpte = 0;
    if (div & 0x8000) smpte = (256 - ((div >> 8) & 0xff)) * (div & 0xff);   // ticks / giây
    else ppq = div || 480;
    if (!smpte && !ppq) ppq = 480;
    var p = idx + 8 + Math.max(6, hdr), evs = [], seq = 0, t;
    for (t = 0; t < ntrk && p + 8 <= u8.length; t++) {
      var tag = String.fromCharCode(u8[p], u8[p + 1], u8[p + 2], u8[p + 3]);
      var len = u32(p + 4), q = p + 8, end = Math.min(u8.length, q + len);
      p = q + len;
      if (tag !== 'MTrk') continue;
      var tick = 0, run = 0;
      while (q < end) {
        var d = readVlq(u8, q);
        if (!d) break;
        tick += d.v; q = d.p;
        if (q >= end) break;
        var st = u8[q];
        if (st & 0x80) { q++; run = st < 0xf0 ? st : 0; }
        else { st = run; if (!st) break; }          // running status
        if (st === 0xff) {                           // meta
          var type = u8[q++], l = readVlq(u8, q);
          if (!l) break;
          q = l.p;
          if (type === 0x51 && l.v === 3) evs.push({ tick: tick, ty: 't', tempo: (u8[q] << 16) | (u8[q + 1] << 8) | u8[q + 2], s: seq++ });
          q += l.v;
          if (type === 0x2f) break;
          continue;
        }
        if (st === 0xf0 || st === 0xf7) {            // sysex
          var l2 = readVlq(u8, q);
          if (!l2) break;
          q = l2.p + l2.v;
          continue;
        }
        var hi = st & 0xf0, ch = st & 0x0f;
        if (hi === 0xc0 || hi === 0xd0) { q += 1; continue; }
        if (q + 2 > end) break;
        var d1 = u8[q++], d2 = u8[q++];
        if (hi === 0x90 && d2 > 0) evs.push({ tick: tick, ty: 'on', ch: ch, n: d1, v: d2, s: seq++ });
        else if (hi === 0x80 || hi === 0x90) evs.push({ tick: tick, ty: 'off', ch: ch, n: d1, s: seq++ });
        else if (hi === 0xb0 && d1 === 64) evs.push({ tick: tick, ty: 'ped', ch: ch, on: d2 >= 64, s: seq++ });
      }
    }
    evs.sort(function (a, b) { return (a.tick - b.tick) || (a.s - b.s); });
    // tick → giây theo bản đồ tempo
    var sec = 0, lastTick = 0, spt = smpte ? 1 / smpte : 500000 / 1e6 / ppq, k;
    for (k = 0; k < evs.length; k++) {
      sec += (evs[k].tick - lastTick) * spt;
      lastTick = evs[k].tick;
      evs[k].time = sec;
      if (evs[k].ty === 't' && !smpte && evs[k].tempo > 0) spt = evs[k].tempo / 1e6 / ppq;
    }
    var notes = [], active = {}, ped = {}, held = {}, e, key, arr, nt, endT = 0;
    for (k = 0; k < evs.length; k++) {
      e = evs[k];
      if (e.time > endT) endT = e.time;
      if (e.ty === 'on') {
        if (e.ch === 9) continue;                    // kênh trống: bỏ
        nt = { t0: e.time, t1: null, n: e.n, v: e.v, ch: e.ch };
        key = e.ch * 128 + e.n;
        (active[key] = active[key] || []).push(nt);
        notes.push(nt);
      } else if (e.ty === 'off') {
        key = e.ch * 128 + e.n;
        arr = active[key];
        if (arr && arr.length) {
          nt = arr.shift();
          if (ped[e.ch]) (held[e.ch] = held[e.ch] || []).push(nt); else nt.t1 = e.time;
        }
      } else if (e.ty === 'ped') {
        if (e.on) ped[e.ch] = true;
        else {
          ped[e.ch] = false;
          (held[e.ch] || []).forEach(function (h) { h.t1 = e.time; });
          held[e.ch] = [];
        }
      }
    }
    var dur = 0;
    notes.forEach(function (n) { if (n.t1 == null) n.t1 = Math.max(endT, n.t0 + 0.25); if (n.t1 > dur) dur = n.t1; });
    return { ppq: ppq, notes: notes, dur: dur, tracks: ntrk };
  }

  // Float32 (-1..1) → Int16, tự chuẩn hóa đỉnh ~0.92 để không vỡ tiếng
  function floatToInt16(f32) {
    var peak = 0, i, a;
    for (i = 0; i < f32.length; i++) { a = f32[i] < 0 ? -f32[i] : f32[i]; if (a > peak) peak = a; }
    var k = peak > 0.0005 ? 0.92 / peak : 1;
    var out = new Int16Array(f32.length), v;
    for (i = 0; i < f32.length; i++) {
      v = f32[i] * k;
      out[i] = v <= -1 ? -32768 : v >= 1 ? 32767 : Math.round(v * 32767);
    }
    return out;
  }

  // Int16 mono → các mảnh byte của file WAV (header 44 byte + dữ liệu)
  function wavParts(int16, sr) {
    var n = int16.length * 2, h = new ArrayBuffer(44), dv = new DataView(h);
    var w = function (o, s) { for (var i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    w(36, 'data'); dv.setUint32(40, n, true);
    return [new Uint8Array(h), new Uint8Array(int16.buffer, int16.byteOffset, n)];
  }

  /* ============ STATE ============ */

  var MAX_ONE = 60 * 1024 * 1024;    // 1 file media tối đa giữ trong RAM
  var MAX_ALL = 200 * 1024 * 1024;   // tổng RAM cho blob; vượt thì bỏ file cũ nhất
  var realFetch = null;
  var panelTimer = null;
  var saveTimer = null;

  var state = {
    calls: [],
    blobs: {},        // absUrl -> {blob, type, size, t, at}
    memBytes: 0,
    hints: { manual: null, api: null, upload: null },   // gợi ý tên bài: {v, t}
    lastCopied: null,
    restored: 0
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

  // Ghi localStorage tối đa ~1 lần / 2.5s (trước đây cứ 8 request ghi 1 lần → giật khi reload/tải nhiều)
  function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(function () { saveTimer = null; persistLog(); }, 2500);
  }

  /* ============ TÊN BÀI HÁT ============ */

  function setHint(kind, v, force) {
    v = cleanTitle(v);
    if (force ? !v : !isGoodTitle(v)) return false;
    state.hints[kind] = { v: v, t: Date.now() };
    return true;
  }

  function domTitle() {
    try {
      var m = document.querySelector('meta[property="og:title"]');
      var t = cleanTitle(stripSiteName(m && m.getAttribute('content')));
      if (isGoodTitle(t)) return t;
      var h = document.querySelector('h1');
      t = h ? cleanTitle(h.textContent) : '';
      if (isGoodTitle(t)) return t;
      t = cleanTitle(stripSiteName(document.title));
      if (isGoodTitle(t)) return t;
    } catch (e) {}
    return '';
  }

  // Thứ tự ưu tiên: gõ tay → (API / file upload, cái nào mới hơn) → tiêu đề trang
  function titleCandidates() {
    var list = [], h = state.hints, rec = [];
    if (h.manual) list.push({ src: 'gõ tay (ssTitle)', v: h.manual.v });
    if (h.api) rec.push({ src: 'API', v: h.api.v, t: h.api.t });
    if (h.upload) rec.push({ src: 'file upload', v: h.upload.v, t: h.upload.t });
    rec.sort(function (a, b) { return b.t - a.t; });
    list = list.concat(rec);
    var d = domTitle();
    if (d) list.push({ src: 'trang web', v: d });
    return list;
  }

  function getTitle() {
    var c = titleCandidates();
    return c.length ? c[0].v : 'songscription';
  }

  function findTitleIn(node, depth, allowName) {
    if (!node || depth > 3) return '';
    var i, v, r;
    if (Array.isArray(node)) return node.length === 1 ? findTitleIn(node[0], depth + 1, allowName) : '';
    if (typeof node !== 'object' || 'email' in node) return '';
    var keys = allowName ? TITLE_KEYS.concat(['name']) : TITLE_KEYS;
    for (i = 0; i < keys.length; i++) {
      v = node[keys[i]];
      if (typeof v === 'string') {
        v = cleanTitle(v);
        if (isGoodTitle(v)) return v;
      }
    }
    var ks = Object.keys(node);
    for (i = 0; i < ks.length && i < 40; i++) {
      v = node[ks[i]];
      if (v && typeof v === 'object') {
        r = findTitleIn(v, depth + 1, allowName);
        if (r) return r;
      }
    }
    return '';
  }

  // Đọc tên bài trong JSON trả về của API (chỉ các endpoint liên quan bài hát, bỏ user/plan/billing…)
  function scanTitleText(url, text) {
    try {
      if (!text || text.length > 200000) return;
      var f = String(text).replace(/^\s+/, '').charAt(0);
      if (f !== '{' && f !== '[') return;
      var path = new URL(url, 'http://x.local').pathname;
      if (!TITLE_URL.test(path) || TITLE_SKIP.test(path)) return;
      var t = findTitleIn(JSON.parse(text), 0, /(song|transcri|score|track|job|sheet)/i.test(path));
      if (t) setHint('api', t);
    } catch (e) {}
  }

  function noteUpload(file) {
    try {
      if (file && typeof file.name === 'string' && file.name && !/^blob$/i.test(file.name)) setHint('upload', file.name);
    } catch (e) {}
  }

  function hookUploads() {
    try {
      document.addEventListener('change', function (e) {
        var t = e && e.target;
        if (t && t.tagName === 'INPUT' && t.type === 'file' && t.files && t.files[0]) noteUpload(t.files[0]);
      }, true);
      document.addEventListener('drop', function (e) {
        var f = e && e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) noteUpload(f);
      }, true);
    } catch (e) {}
    try {
      var oa = FormData.prototype.append;
      FormData.prototype.append = function (k, v, fn) {
        try {
          if (v && typeof v === 'object' && typeof v.size === 'number' && (fn || typeof v.name === 'string')) {
            noteUpload({ name: fn || v.name });
          }
        } catch (e) {}
        return oa.apply(this, arguments);
      };
    } catch (e) {}
  }

  // ssTitle() → xem tên đang dùng + nguồn | ssTitle('Tên bài') → đặt tay | ssTitle('') → bỏ đặt tay
  function ssTitle(name) {
    if (name === '') {
      state.hints.manual = null;
      lsDel(LS_TITLE);
    } else if (name != null) {
      if (!setHint('manual', name, true)) { logBox('Tên không hợp lệ.', '#f87171'); return getTitle(); }
      try { lsSet(LS_TITLE, JSON.stringify({ v: state.hints.manual.v, p: location.pathname })); } catch (e) {}
      logBox('Đã đặt tên bài: ' + state.hints.manual.v, '#34d399');
      return state.hints.manual.v;
    }
    var cands = titleCandidates();
    console.log(TAG + ' Tên file sẽ dùng: "' + fileSafe(getTitle()) + '"', CSS);
    if (cands.length) {
      try { console.table(cands.map(function (c, i) { return { '#': i + 1, nguon: c.src, ten: c.v }; })); } catch (e) {}
    } else {
      console.log(TAG + ' Chưa đoán được tên bài. Đặt tay: ssTitle("Tên bài")', CSS);
    }
    logBox('Tên bài: ' + getTitle(), '#60a5fa');
    return getTitle();
  }

  function loadTitle() {
    try {
      var raw = lsGet(LS_TITLE);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (o && o.v && o.p === location.pathname) setHint('manual', o.v, true);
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
      scheduleSave();
      if (cl.media) captureMedia(url, info.res, info.blob);
      return ent;
    } catch (e) { return null; }
  }

  function holdBlob(key, b) {
    if (!b || !b.size || b.size > MAX_ONE) return;
    if (state.blobs[key]) state.memBytes -= state.blobs[key].size;
    state.blobs[key] = { blob: b, type: b.type, size: b.size, t: nowStr(), at: Date.now() };
    state.memBytes += b.size;
    if (state.memBytes > MAX_ALL) {            // giữ RAM trong giới hạn: bỏ file cũ nhất trước
      var keys = Object.keys(state.blobs).sort(function (x, y) { return state.blobs[x].at - state.blobs[y].at; });
      for (var i = 0; i < keys.length - 1 && state.memBytes > MAX_ALL; i++) {
        state.memBytes -= state.blobs[keys[i]].size;
        delete state.blobs[keys[i]];
      }
    }
    logBox('Đã giữ sẵn media: ' + trimUrl(key, 80) + ' (' + Math.round(b.size / 1024) + ' KB) → bấm AUDIO/MIDI để tải', '#eab308');
  }

  function captureMedia(url, res, blob) {
    var key = absUrl(url);
    if (state.blobs[key]) return;
    try {
      if (blob) { holdBlob(key, blob); return; }
      if (!res || typeof res.clone !== 'function') return;
      if (res.status === 206) return;          // response từng phần (range) → không phải file đủ
      var len = 0;
      try { len = Number(res.headers.get('content-length')) || 0; } catch (e) {}
      if (len > MAX_ONE) return;               // quá lớn: không clone/đọc vào RAM
      res.clone().blob().then(function (b) { holdBlob(key, b); }).catch(function () {});
    } catch (e) {}
  }

  /* ============ HOOKS ============ */

  function hookFetch() {
    if (typeof window.fetch !== 'function') return;
    var of = window.fetch;
    realFetch = of;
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
            // KHÔNG clone stream (SSE/ndjson) và không đọc body không rõ kích thước nếu không phải JSON
            if (!cl.media && /\bjson\b|\btext\b/i.test(ct) && !/event-stream|ndjson/i.test(ct) &&
                (sz > 0 ? sz < 300000 : /\bjson\b/i.test(ct))) {
              try {
                res.clone().text().then(function (tx) {
                  scanTitleText(url, tx);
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

  // Hook bằng prototype (không thay cả class XMLHttpRequest) → nhẹ hơn, không phá instanceof / thư viện của trang
  function onXhrLoad() {
    var x = this;
    try {
      var u = x.__ss_u, m = x.__ss_m || 'GET';
      if (!u || /^(blob:|data:)/i.test(u)) return;
      var ct = '', sz = 0, prev = null, blob = null;
      try { ct = x.getResponseHeader('content-type') || ''; } catch (e) {}
      try { sz = Number(x.getResponseHeader('content-length')) || 0; } catch (e) {}
      var rt = x.responseType || '';
      if (!sz) {
        try {
          if (rt === 'arraybuffer') sz = x.response ? x.response.byteLength : 0;
          else if (rt === 'blob') sz = x.response ? x.response.size : 0;
          else if (rt === '' || rt === 'text') sz = (x.responseText || '').length;
        } catch (e) { sz = 0; }
      }
      if (rt === '' || rt === 'text') {
        if (/\bjson\b|\btext\b/i.test(ct) && sz < 300000) {
          var tx = String(x.responseText || '');
          prev = tx.slice(0, 600);
          scanTitleText(u, tx);
        }
      } else if (classify(u, ct).media && x.status === 200 && x.response) {
        try {
          if (rt === 'blob') blob = x.response;
          else if (rt === 'arraybuffer') blob = new Blob([x.response], { type: ct || '' });
        } catch (e) {}
      }
      record('xhr', m, u, x.status, { ct: ct, sz: sz, prev: prev, blob: blob });
    } catch (e) {}
  }

  function onXhrError() {
    try { if (this.__ss_u) record('xhr', this.__ss_m || 'GET', this.__ss_u, 'ERR', { ct: '', sz: 0 }); } catch (e) {}
  }

  function hookXHR() {
    if (typeof window.XMLHttpRequest !== 'function') return;
    var proto = window.XMLHttpRequest.prototype;
    if (!proto || !proto.open || !proto.send) return;
    var oOpen = proto.open, oSend = proto.send;
    proto.open = function (m, u) {
      try { this.__ss_m = String(m || 'GET'); this.__ss_u = absUrl(u); } catch (e) {}
      return oOpen.apply(this, arguments);
    };
    proto.send = function () {
      try {
        if (!this.__ss_hooked) {
          this.__ss_hooked = true;
          this.addEventListener('load', onXhrLoad);
          this.addEventListener('error', onXhrError);
        }
      } catch (e) {}
      return oSend.apply(this, arguments);
    };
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
    var base = fileSafe(getTitle());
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
              var nm = base + ' - sheet' + (layout.parts.length > 1 ? ' ' + (i + 1) : '') + '.png';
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
        var nm = base + ' - sheet' + (imgs.length > 1 ? ' ' + (files.length + 1) : '') + '.png';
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

  // Lấy blob của 1 URL: ưu tiên bản đã giữ sẵn; không có thì tải bằng fetch GỐC (không qua hook → không log/clone thừa)
  async function loadMedia(url) {
    if (state.blobs[url]) return state.blobs[url].blob;
    var r = await (realFetch || window.fetch).call(window, url, { credentials: 'include' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    var b = await r.blob();
    if (!b.size) throw new Error('file rỗng');
    return b;
  }

  // keep(ext) quyết định có lấy loại file đó không; loại đã biết từ đuôi URL thì bỏ qua luôn, khỏi tải
  async function gatherMedia(keep) {
    var list = pageMediaSources(), items = [], failed = [], i;
    for (i = 0; i < list.length; i++) {
      var url = list[i];
      try {
        var ue = guessExt('', url);
        if (keep && ue !== '.bin' && !keep(ue)) continue;
        var b = await loadMedia(url);
        var ext = guessExt(b.type || (state.blobs[url] && state.blobs[url].type) || '', url);
        if (keep && !keep(ext)) continue;
        items.push({ url: url, blob: b, ext: ext });
      } catch (e) {
        failed.push({ url: trimUrl(url, 100), err: String(e && e.message || e).slice(0, 120) });
      }
    }
    return { items: items, failed: failed, total: list.length };
  }

  async function downloadItems(items, base) {
    var used = {}, counts = {}, files = [], i;
    items.forEach(function (it) { counts[it.ext] = (counts[it.ext] || 0) + 1; });
    for (i = 0; i < items.length; i++) {
      var nm = uniqName(used, base, items[i].ext, counts[items[i].ext] > 1);
      if (dlBlob(nm, items[i].blob)) files.push(nm);
      await sleep(400);
    }
    return files;
  }

  async function downloadMedia(keep, label, quiet) {
    label = label || 'audio';
    var g = await gatherMedia(keep || null);
    if (!g.total) {
      logBox('Không thấy file audio/video nào. Playback của trang nhiều khi sinh âm bằng WebAudio (không có file để tải) → chỉ nghe được trên trang. Vẫn có thể có file ẩn: bấm SCAN hoặc ssLog() xem các request media.', '#f87171');
      return { ok: false, files: [], failed: [], reason: 'no-media' };
    }
    if (!g.items.length) {
      if (!quiet) logBox('Không có file ' + label + ' nào trong số ' + g.total + ' media trang đã tải' + (g.failed.length ? ' (' + g.failed.length + ' lỗi)' : '') + '.', '#f87171');
      return { ok: false, files: [], failed: g.failed, reason: 'none-matched' };
    }
    var base = fileSafe(getTitle());
    var files = await downloadItems(g.items, base);
    if (files.length) {
      logBox('Đã tải ' + files.length + ' file ' + label + ' tên "' + base + '"' + (g.failed.length ? ' (' + g.failed.length + ' lỗi)' : ''), '#34d399');
      if (g.failed.length) console.log(TAG + ' URL lỗi (thử mở tab mới vẫn tải được):', CSS, g.failed);
    } else {
      logBox('Có media nhưng tải không thành công (CORS/auth). Mở URL bằng tab mới vẫn tải được — xem ssLog().', '#f87171');
    }
    return { ok: files.length > 0, files: files, failed: g.failed };
  }

  // Chỉ file .mid mà TRANG ĐÃ TỰ TẢI về trình duyệt. Không gọi API xuất MIDI, không mở khóa gói trả phí.
  function ssMidi() {
    return downloadMedia(function (ext) { return ext === '.mid'; }, 'MIDI');
  }

  /* ---- MIDI → MP3: synth piano trong trình duyệt (OfflineAudioContext) + lamejs ---- */

  var SR = 44100;
  var MAX_SEC = 480;       // tối đa 8 phút / bài để khỏi tốn RAM
  var LAME_URLS = [
    'https://cdn.jsdelivr.net/npm/lamejs@1.2.0/lame.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/lamejs/1.2.0/lame.min.js',
    'https://unpkg.com/lamejs@1.2.0/lame.min.js'
  ];
  var rendering = false;

  async function renderPcm(notes, dur, sr) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) throw new Error('trình duyệt không có OfflineAudioContext');
    var total = Math.min(dur + 1.5, MAX_SEC);
    var ctx = new OAC(1, Math.ceil(total * sr), sr);
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 20; comp.ratio.value = 4;
    comp.attack.value = 0.003; comp.release.value = 0.2;
    comp.connect(ctx.destination);
    var master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(comp);
    var wave = ctx.createPeriodicWave(new Float32Array(8), new Float32Array([0, 1, 0.5, 0.3, 0.18, 0.1, 0.06, 0.03]));
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (n.t0 >= total - 0.05) continue;
      var t0 = n.t0, t1 = Math.min(Math.max(n.t1, t0 + 0.06), total);
      var amp = 0.22 * Math.pow(n.v / 127, 1.3);
      var tau = clampN(1.6 - (n.n - 21) / 88 * 1.3, 0.25, 1.6);   // nốt cao tắt nhanh hơn nốt trầm
      var osc = ctx.createOscillator(), g = ctx.createGain();
      osc.setPeriodicWave(wave);
      osc.frequency.value = 440 * Math.pow(2, (n.n - 69) / 12);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(amp, t0 + 0.006);
      g.gain.setTargetAtTime(0, t0 + 0.006, tau);
      g.gain.setValueAtTime(amp * Math.exp(-(t1 - t0 - 0.006) / tau), t1);   // nhả phím
      g.gain.setTargetAtTime(0, t1, 0.07);
      osc.connect(g); g.connect(master);
      osc.start(t0);
      osc.stop(Math.min(total, t1 + 0.5));
      if (i % 600 === 599) await sleep(0);       // nhường luồng chính, tránh đơ trang
    }
    var p = ctx.startRendering(), buf;
    if (p && typeof p.then === 'function') buf = await p;
    else buf = await new Promise(function (res) { ctx.oncomplete = function (e) { res(e.renderedBuffer); }; });
    return buf.getChannelData(0);
  }

  function loadScriptOnce(url, ms) {
    return new Promise(function (resolve) {
      var done = false, s = document.createElement('script'), tm;
      var fin = function (v) { if (done) return; done = true; try { clearTimeout(tm); } catch (e) {} resolve(v); };
      s.src = url; s.async = true;
      s.onload = function () { fin(true); };
      s.onerror = function () { fin(false); };
      tm = setTimeout(function () { fin(false); }, ms || 5000);
      try { (document.head || document.documentElement).appendChild(s); } catch (e) { fin(false); }
    });
  }

  // Nạp lamejs (bộ mã hóa MP3) từ CDN, thử lần lượt; trang chặn script ngoài thì trả null → dùng WAV
  async function loadLame() {
    if (window.lamejs && window.lamejs.Mp3Encoder) return window.lamejs;
    for (var i = 0; i < LAME_URLS.length; i++) {
      if (await loadScriptOnce(LAME_URLS[i], 5000) && window.lamejs && window.lamejs.Mp3Encoder) return window.lamejs;
    }
    return null;
  }

  async function encodeMp3(lame, pcm16, sr) {
    var enc = new lame.Mp3Encoder(1, sr, 128), parts = [], N = 1152, i, k = 0, b;
    for (i = 0; i < pcm16.length; i += N) {
      b = enc.encodeBuffer(pcm16.subarray(i, i + N));
      if (b && b.length) parts.push(new Uint8Array(b));      // sao chép: lamejs dùng lại buffer nội bộ
      if (++k % 40 === 0) await sleep(0);
    }
    b = enc.flush();
    if (b && b.length) parts.push(new Uint8Array(b));
    return new Blob(parts, { type: 'audio/mpeg' });
  }

  // Chuyển file .mid mà trang đã tải thành MP3 (tên = tên bài). opts.wav=true → xuất WAV, bỏ qua bước nạp lamejs.
  async function ssRender(opts) {
    opts = opts || {};
    if (rendering) { logBox('Đang chuyển MIDI, chờ xong đã…', '#fbbf24'); return { ok: false, files: [], reason: 'busy' }; }
    var g = await gatherMedia(function (ext) { return ext === '.mid'; });
    if (!g.items.length) {
      logBox('Không thấy file MIDI nào trong những gì trang đã tải. Phát thử bài trên trang rồi bấm lại (ssScan() xem trang có media gì).', '#f87171');
      return { ok: false, files: [], failed: g.failed, reason: 'no-midi' };
    }
    rendering = true;
    var files = [], failed = g.failed.slice(), lame = null, triedLame = false, wavUsed = false;
    try {
      var items = g.items.slice().sort(function (a, b) {
        var pa = '', pb = '';
        try { pa = new URL(a.url).pathname; pb = new URL(b.url).pathname; } catch (e) {}
        return naturalCmp(pa, pb);
      });
      var base = fileSafe(getTitle()), used = {};
      for (var i = 0; i < items.length; i++) {
        var it = items[i], tag = items.length > 1 ? ' (' + (i + 1) + '/' + items.length + ')' : '';
        try {
          var song = parseMidi(await it.blob.arrayBuffer());
          if (!song.notes.length) throw new Error('MIDI không có nốt nào');
          logBox('Đang tạo âm thanh' + tag + ': ' + song.notes.length + ' nốt, ' + Math.round(song.dur) + 's…', '#60a5fa');
          await sleep(40);                          // cho trang kịp vẽ trước khi xử lý nặng
          var pcm = floatToInt16(await renderPcm(song.notes, song.dur, SR));
          var blob = null, ext = '.wav';
          if (!opts.wav) {
            if (!triedLame) { logBox('Nạp bộ mã hóa MP3…', '#60a5fa'); lame = await loadLame(); triedLame = true; }
            if (lame) {
              try {
                logBox('Mã hóa MP3' + tag + '…', '#60a5fa');
                blob = await encodeMp3(lame, pcm, SR);
                if (blob && blob.size) ext = '.mp3'; else blob = null;
              } catch (e) { blob = null; }
            }
          }
          if (!blob) { blob = new Blob(wavParts(pcm, SR), { type: 'audio/wav' }); ext = '.wav'; wavUsed = true; }
          var nm = uniqName(used, base, ext, items.length > 1);
          if (dlBlob(nm, blob)) files.push(nm);
          await sleep(400);
        } catch (e) {
          failed.push({ url: trimUrl(it.url, 100), err: String(e && e.message || e).slice(0, 120) });
        }
      }
    } finally { rendering = false; }
    if (!files.length) {
      logBox('Chuyển MIDI thất bại' + (failed.length ? ': ' + failed[failed.length - 1].err : '') + '.', '#f87171');
    } else if (wavUsed) {
      logBox('Đã tạo ' + files.join(', ') + ' (WAV: ' + (opts.wav ? 'bạn chọn WAV' : 'không nạp được bộ mã hóa MP3, trang có thể chặn script ngoài') + '). Đổi WAV → MP3 bằng ffmpeg hoặc web converter nếu cần.', '#fbbf24');
    } else {
      logBox('Đã chuyển MIDI → ' + files.join(', ') + ' (âm piano tổng hợp)', '#34d399');
    }
    return { ok: files.length > 0, files: files, failed: failed };
  }

  // AUDIO: chỉ audio/video THẬT mà trang đã tải (không lấy .mid). Trang không có audio thật mà có MIDI → tự chuyển MIDI → MP3.
  async function ssAudio() {
    var r = await downloadMedia(function (ext) { return ext !== '.mid'; }, 'audio', true);
    if (r.ok || r.reason !== 'none-matched') return r;
    logBox('Trang không có file audio thật → chuyển MIDI của trang sang MP3…', '#60a5fa');
    return ssRender();
  }

  // Ghép các đoạn .mp3 trang đã tải thành 1 file: sắp theo số trong tên (part2 < part10), bỏ tag ID3 ở đoạn sau
  async function ssMerge() {
    var g = await gatherMedia(function (ext) { return ext === '.mp3'; });
    var items = g.items;
    if (items.length < 2) {
      logBox(items.length ? 'Chỉ có 1 file MP3 → không cần ghép, dùng AUDIO để tải.' : 'Không thấy đoạn MP3 nào để ghép (ssScan() xem trang có media gì).', '#f87171');
      return { ok: false, files: [], reason: items.length ? 'single' : 'no-mp3', failed: g.failed };
    }
    var allHttp = items.every(function (it) { return /^https?:/i.test(it.url); });
    if (allHttp) {
      items.sort(function (a, b) {
        var pa = '', pb = '';
        try { pa = new URL(a.url).pathname; pb = new URL(b.url).pathname; } catch (e) {}
        return naturalCmp(pa, pb);
      });
    }
    var bufs = [];
    for (var i = 0; i < items.length; i++) bufs.push(await items[i].blob.arrayBuffer());
    var merged = new Blob(mergeMp3Parts(bufs), { type: 'audio/mpeg' });
    var nm = fileSafe(getTitle()) + '.mp3';
    dlBlob(nm, merged);
    try {
      console.log(TAG + ' Thứ tự ghép (' + items.length + ' đoạn → ' + Math.round(merged.size / 1024) + ' KB):', CSS,
        items.map(function (it, ix) { return (ix + 1) + '. ' + trimUrl(it.url, 90) + ' (' + Math.round(it.blob.size / 1024) + ' KB)'; }));
    } catch (e) {}
    logBox('Đã ghép ' + items.length + ' đoạn MP3 → ' + nm + ' (sai thứ tự? xem log rồi đổi tên đoạn hoặc báo mình)', '#34d399');
    return { ok: true, files: [nm], parts: items.length, size: merged.size, failed: g.failed };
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
    var nb = Object.keys(state.blobs).length;
    state.calls = [];
    state.blobs = {};
    state.memBytes = 0;
    lsDel(LS_LOG);
    logBox('Đã xóa ' + n + ' log + ' + nb + ' blob trong bộ nhớ', '#fbbf24');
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

  var UI_KEY = '__SS_UI_V1__';
  var PW = 176;            // bề rộng panel (px)
  var PH_FALLBACK = 170;   // chiều cao ước lượng khi chưa đo được
  var BUB = 40;            // đường kính bong bóng
  var EDGE = 6;            // chừa mép màn hình
  var panelApi = null;
  var panelCleanup = null;
  var uiState = { bubble: false, px: null, py: null, bx: null, by: null };

  function logBox(msg, color) {
    console.log(TAG + ' ' + msg, CSS);
    try {
      var st = document.getElementById('ss-panel-status');
      if (st) {
        st.textContent = msg.length > 58 ? msg.slice(0, 58) + '…' : msg;
        st.title = msg;
        st.style.color = color || '#e5e5f0';
      }
      if (panelApi) panelApi.flash(color || '#e5e5f0');   // bong bóng đổi màu viền khi có tin mới
    } catch (e) {}
  }

  function stopPanelTimer() {
    if (panelTimer) { try { clearInterval(panelTimer); } catch (e) {} panelTimer = null; }
  }

  function teardownPanel() {
    stopPanelTimer();
    if (panelCleanup) { try { panelCleanup(); } catch (e) {} panelCleanup = null; }
    panelApi = null;
    var old = document.getElementById('ss-panel');
    if (old) { try { old.remove(); } catch (e) {} }
  }

  function vpW() { return window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 1024; }
  function vpH() { return window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 768; }
  function clampN(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function nearestSide(x, w, vw) { return (x + w / 2) < vw / 2 ? 'left' : 'right'; }

  // Thả tay: vuốt ngang nhanh, hoặc kéo panel lòi quá ~1/3 ra ngoài mép → trả 'left' | 'right' (thu nhỏ), ngược lại null
  function swipeSide(dx, dy, vx, left, width, vw) {
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(vx) > 0.5 && Math.abs(dx) > 40) return vx < 0 ? 'left' : 'right';
    if (left < -width * 0.35) return 'left';
    if (left + width > vw + width * 0.35) return 'right';
    return null;
  }

  function loadUi() {
    try {
      var o = JSON.parse(lsGet(UI_KEY) || 'null');
      if (!o || typeof o !== 'object') return;
      ['px', 'py', 'bx', 'by'].forEach(function (k) {
        if (typeof o[k] === 'number' && isFinite(o[k])) uiState[k] = o[k];
      });
      uiState.bubble = !!o.bubble;
    } catch (e) {}
  }

  function saveUi() { lsSet(UI_KEY, JSON.stringify(uiState)); }

  // panel() = bật/tắt hẳn · panel(true) = chỉ đảm bảo đang hiện
  function panel(force) {
    var old = document.getElementById('ss-panel');
    if (old) {
      if (force) return old;
      teardownPanel();
      return null;
    }
    teardownPanel();

    var MONO = '11px/1.35 ui-monospace,Menlo,Consolas,monospace';
    var P = mkEl('div', {
      position: 'fixed', left: '0px', top: '0px', zIndex: 2147483647,
      font: MONO, color: '#e5e5f0', transition: 'none'   // chỉ bật hiệu ứng trượt sau khi người dùng thả tay (tránh trượt từ góc trên-trái lần đầu)
    });
    P.id = 'ss-panel';

    /* --- panel gọn --- */
    var box = mkEl('div', {
      width: PW + 'px', boxSizing: 'border-box', background: 'rgba(13,13,26,.96)',
      border: '1px solid #7c3aed', borderRadius: '10px', padding: '4px 6px 6px',
      boxShadow: '0 3px 12px rgba(0,0,0,.45)'
    });
    box.id = 'ss-box';
    var head = mkEl('div', {
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '3px',
      cursor: 'grab', touchAction: 'none', userSelect: 'none', webkitUserSelect: 'none'
    });
    head.id = 'ss-head';
    head.title = 'Kéo để di chuyển · vuốt ngang / kéo ra mép màn hình để thu thành bong bóng';
    var title = mkEl('b', { color: '#c4b5fd', fontSize: '11px' }, 'SS v' + V);
    var hb = mkEl('span', {});
    var hbStyle = { cursor: 'pointer', color: '#a1a1c0', padding: '0 6px', fontSize: '15px', lineHeight: '16px', display: 'inline-block' };
    var minB = mkEl('span', hbStyle, '–');
    minB.title = 'Thu nhỏ thành bong bóng';
    var closeB = mkEl('span', hbStyle, '✕');
    closeB.title = 'Đóng hẳn (gõ ssPanel() để hiện lại)';
    minB.__ssBtn = true; closeB.__ssBtn = true;
    hb.appendChild(minB);
    hb.appendChild(closeB);
    head.appendChild(title);
    head.appendChild(hb);

    var cnt = mkEl('div', { color: '#9ca3af', fontSize: '10px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }, '...');
    cnt.id = 'ss-panel-cnt';
    var ttl = mkEl('div', { color: '#c4b5fd', margin: '1px 0 4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', cursor: 'pointer' }, '');
    ttl.title = 'Bấm để đổi tên bài hát dùng cho tên file';
    ttl.addEventListener('click', function () {
      try {
        var v = window.prompt('Tên bài hát dùng cho tên file (để trống = tự đoán lại):', getTitle());
        if (v !== null) ssTitle(String(v).trim());
      } catch (e) {}
    });

    var btns = mkEl('div', { display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: '3px' });
    var defs = [
      ['SCAN', ssScan, '#60a5fa', 'Quét trang: canvas/svg, audio, blob'],
      ['SHEET', function () { ssSheet(false); }, '#a78bfa', 'Lưu từng sheet thành PNG'],
      ['ẢNH DÀI', function () { ssSheet(true); }, '#a78bfa', 'Ghép tất cả sheet thành 1 PNG dài'],
      ['AUDIO', function () { ssAudio(); }, '#fbbf24', 'Tải audio thật của trang; không có thì tự chuyển MIDI → MP3'],
      ['MIDI', function () { ssMidi(); }, '#fbbf24', 'Tải file .mid thô trang đã tải (tên = tên bài)'],
      ['MID→MP3', function () { ssRender(); }, '#fbbf24', 'Chuyển file .mid của trang thành MP3 (âm piano tổng hợp)'],
      ['GHÉP MP3', function () { ssMerge(); }, '#fbbf24', 'Ghép các đoạn MP3 thành 1 file'],
      ['TÊN', function () { ssTitle(); }, '#c4b5fd', 'Xem nguồn tên bài hát đang dùng'],
      ['LOG', function () { ssLog(30); }, '#34d399', 'In log request ra console'],
      ['COPY', function () { ssCopy(); }, '#34d399', 'Copy log API + danh sách media'],
      ['HELP', function () { ssHelp(); }, '#e5e5f0', 'Hướng dẫn'],
      ['XÓA', function () { ssClear(); }, '#f87171', 'Xóa log + blob đã giữ']
    ];
    defs.forEach(function (d) {
      var b = mkEl('span', {
        padding: '3px 0', textAlign: 'center', fontSize: '10px', whiteSpace: 'nowrap', overflow: 'hidden',
        background: '#1d1d33', border: '1px solid #39395a', borderRadius: '5px',
        cursor: 'pointer', color: d[2], userSelect: 'none', webkitUserSelect: 'none'
      }, d[0]);
      b.title = d[3];
      b.addEventListener('click', function () { try { d[1](); } catch (e) { logBox('Lỗi: ' + (e && e.message || e), '#f87171'); } });
      btns.appendChild(b);
    });
    var status = mkEl('div', { color: '#9ca3af', fontSize: '10px', lineHeight: '13px', marginTop: '4px', maxHeight: '26px', overflow: 'hidden' }, 'Sẵn sàng.');
    status.id = 'ss-panel-status';

    box.appendChild(head);
    box.appendChild(cnt);
    box.appendChild(ttl);
    box.appendChild(btns);
    box.appendChild(status);

    /* --- bong bóng tròn --- */
    var bub = mkEl('div', {
      width: BUB + 'px', height: BUB + 'px', boxSizing: 'border-box', borderRadius: '50%',
      background: '#6d28d9', color: '#fff', border: '2px solid #c4b5fd', display: 'none',
      alignItems: 'center', justifyContent: 'center', font: 'bold 12px/1 ui-monospace,Menlo,Consolas,monospace',
      cursor: 'pointer', userSelect: 'none', webkitUserSelect: 'none', touchAction: 'none',
      boxShadow: '0 3px 10px rgba(0,0,0,.5)'
    }, 'SS');
    bub.id = 'ss-bub';
    bub.title = 'Chạm để mở · kéo để di chuyển';

    P.appendChild(box);
    P.appendChild(bub);
    (document.body || document.documentElement).appendChild(P);

    /* --- vị trí / chế độ --- */
    var cur = { x: 0, y: 0, w: PW, h: PH_FALLBACK };

    function size() {
      var w = 0, h = 0;
      try { var r = (uiState.bubble ? bub : box).getBoundingClientRect(); w = r.width; h = r.height; } catch (e) {}
      return { w: w || (uiState.bubble ? BUB : PW), h: h || (uiState.bubble ? BUB : PH_FALLBACK) };
    }

    // free=true: đang kéo, cho phép lòi ngang ra ngoài mép (để vuốt thu nhỏ)
    function place(x, y, free) {
      var s = size(), W = vpW(), H = vpH();
      if (!free) x = clampN(x, EDGE, Math.max(EDGE, W - s.w - EDGE));
      y = clampN(y, EDGE, Math.max(EDGE, H - s.h - EDGE));
      cur.x = x; cur.y = y; cur.w = s.w; cur.h = s.h;
      P.style.left = Math.round(x) + 'px';
      P.style.top = Math.round(y) + 'px';
    }

    function showMode() {
      var W = vpW(), H = vpH(), s;
      box.style.display = uiState.bubble ? 'none' : 'block';
      bub.style.display = uiState.bubble ? 'flex' : 'none';
      s = size();
      if (uiState.bubble) {
        if (uiState.bx == null) uiState.bx = W - BUB - EDGE;
        if (uiState.by == null) uiState.by = H - BUB - 70;
        place(uiState.bx, uiState.by);
        uiState.bx = cur.x; uiState.by = cur.y;
      } else {
        if (uiState.px == null) uiState.px = W - s.w - 14;
        if (uiState.py == null) uiState.py = H - s.h - 14;
        place(uiState.px, uiState.py);
        uiState.px = cur.x; uiState.py = cur.y;
      }
    }

    function collapse(side) {
      if (uiState.bubble) return;
      var W = vpW();
      side = side || nearestSide(cur.x, cur.w, W);
      uiState.px = clampN(cur.x, EDGE, Math.max(EDGE, W - cur.w - EDGE));   // nhớ chỗ panel để mở lại
      uiState.py = cur.y;
      uiState.bx = side === 'left' ? EDGE : W - BUB - EDGE;
      uiState.by = cur.y + 6;
      uiState.bubble = true;
      showMode();
      saveUi();
    }

    function expand() {
      if (!uiState.bubble) return;
      var W = vpW(), side = nearestSide(cur.x, BUB, W), by = cur.y;
      uiState.bubble = false;
      bub.style.borderColor = '#c4b5fd';
      uiState.px = EDGE; uiState.py = by;
      showMode();                                  // hiện panel để đo kích thước thật
      place(side === 'left' ? EDGE : W - cur.w - EDGE, by);   // panel mở ra dính cùng mép với bong bóng
      uiState.px = cur.x; uiState.py = cur.y;
      refresh();
      saveUi();
    }

    /* --- kéo / vuốt (pointer events: chuột + cảm ứng) --- */
    function makeDrag(handle, onEnd) {
      handle.addEventListener('pointerdown', function (e) {
        try {
          if (e.button) return;
          if (e.target && e.target.__ssBtn) return;
          var sx = e.clientX, sy = e.clientY, ox = cur.x, oy = cur.y;
          var lx = sx, ly = sy, moved = false, samples = [{ t: Date.now(), x: sx }];
          P.style.transition = 'none';
          var mv = function (ev) {
            lx = ev.clientX; ly = ev.clientY;
            if (!moved && Math.abs(lx - sx) + Math.abs(ly - sy) < 6) return;
            moved = true;
            if (ev.cancelable) ev.preventDefault();
            place(ox + (lx - sx), oy + (ly - sy), true);
            samples.push({ t: Date.now(), x: lx });
            if (samples.length > 5) samples.shift();
          };
          var up = function () {
            document.removeEventListener('pointermove', mv, true);
            document.removeEventListener('pointerup', up, true);
            document.removeEventListener('pointercancel', up, true);
            P.style.transition = 'left .18s ease, top .18s ease';
            var a = samples[0], b = samples[samples.length - 1], vx = 0;
            if (b.t > a.t && Date.now() - b.t < 120) vx = (b.x - a.x) / (b.t - a.t);   // px/ms; dừng tay trước khi thả = 0
            try { onEnd({ moved: moved, dx: lx - sx, dy: ly - sy, vx: vx }); } catch (er) {}
          };
          document.addEventListener('pointermove', mv, true);
          document.addEventListener('pointerup', up, true);
          document.addEventListener('pointercancel', up, true);
        } catch (er) {}
      });
    }

    makeDrag(head, function (m) {
      if (!m.moved) return;
      var side = swipeSide(m.dx, m.dy, m.vx, cur.x, cur.w, vpW());
      if (side) { collapse(side); return; }
      place(cur.x, cur.y);                         // kẹp lại trong màn hình
      uiState.px = cur.x; uiState.py = cur.y;
      saveUi();
    });

    makeDrag(bub, function (m) {
      if (!m.moved) { expand(); return; }          // chạm (không kéo) = mở lại
      var W = vpW();
      place(nearestSide(cur.x, BUB, W) === 'left' ? EDGE : W - BUB - EDGE, cur.y);   // hít vào mép gần nhất
      uiState.bx = cur.x; uiState.by = cur.y;
      saveUi();
    });

    minB.addEventListener('click', function () { collapse(); });
    closeB.addEventListener('click', function () { teardownPanel(); });

    /* --- số liệu (chỉ cập nhật khi đang mở panel + tab hiện) --- */
    function refresh() {
      try {
        var nApi = 0;
        for (var i = 0; i < state.calls.length; i++) if (state.calls[i].api) nApi++;
        cnt.textContent = 'API ' + nApi + ' · req ' + state.calls.length + ' · blob ' + Object.keys(state.blobs).length;
        ttl.textContent = '♪ ' + fileSafe(getTitle());
      } catch (e) {}
    }
    function tick() {
      if (!document.getElementById('ss-panel')) { stopPanelTimer(); return; }
      if (document.hidden || uiState.bubble) return;
      refresh();
    }

    var onResize = function () { try { showMode(); } catch (e) {} };
    try { window.addEventListener('resize', onResize); } catch (e) {}
    panelCleanup = function () { try { window.removeEventListener('resize', onResize); } catch (e) {} };

    panelApi = {
      collapse: collapse,
      expand: expand,
      isBubble: function () { return uiState.bubble; },
      flash: function (c) { if (uiState.bubble) { try { bub.style.borderColor = c; } catch (e) {} } }
    };

    refresh();       // điền chữ trước để đo đúng chiều cao rồi mới đặt vị trí
    showMode();
    try { panelTimer = window.setInterval(tick, 2500); } catch (e) {}
    return P;
  }

  // ssBubble() = thu thành bong bóng · ssBubble(false) = mở lại panel
  function ssBubble(on) {
    panel(true);
    if (!panelApi) return false;
    if (on === false) panelApi.expand(); else panelApi.collapse();
    return true;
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
      console.log('   ssAudio()    → tải audio/preview THẬT mà trang đang có (không lấy .mid), tên file = tên bài. Trang chỉ có MIDI → tự chuyển MIDI → MP3.');
      console.log('   ssRender()   → chuyển file .mid trang đã tải thành MP3 (synth piano tổng hợp, tên = tên bài). ssRender({wav:true}) → xuất WAV. Cần nạp lamejs từ CDN; trang chặn thì ra WAV.');
      console.log('   ssMidi()     → chỉ lấy file .mid mà trang đã tự tải về trình duyệt (không mở khóa gói trả phí).');
      console.log('   ssMerge()    → ghép các đoạn .mp3 đã bắt được thành 1 file (sắp theo số trong tên file).');
      console.log('   ssTitle()    → xem tên bài đang dùng đặt tên file | ssTitle("Tên bài") đặt tay | ssTitle("") đoán lại.');
      console.log('   ssBubble()   → thu panel thành bong bóng tròn | ssBubble(false) mở lại. Trên panel: kéo thanh tiêu đề để di chuyển, vuốt ngang / kéo ra mép màn hình để thu nhỏ, chạm bong bóng để mở.');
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
    console.log(TAG + ' Lệnh: ssHelp() | ssScan() | ssSheet() | ssSheet(true) | ssAudio() | ssMidi() | ssRender() | ssMerge() | ssTitle() | ssLog() | ssCopy() | ssPanel() | ssBubble()', CSS);
    if (state.restored) {
      console.log(TAG + ' Phục hồi ' + state.restored + ' log API từ lần dán trước (localStorage).', CSS);
    }
  }

  loadLog();
  loadTitle();
  loadUi();
  hookFetch();
  hookXHR();
  hookUploads();
  try { window.addEventListener('pagehide', function () { try { persistLog(); } catch (e) {} }); } catch (e) {}

  var api = {
    version: V,
    scan: ssScan,
    sheet: ssSheet,
    audio: ssAudio,
    midi: ssMidi,
    render: ssRender,
    merge: ssMerge,
    title: ssTitle,
    all: ssAll,
    log: ssLog,
    copy: ssCopy,
    clear: ssClear,
    panel: panel,
    bubble: ssBubble,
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
      uiState: uiState,
      parseMidi: parseMidi,
      floatToInt16: floatToInt16,
      wavParts: wavParts,
      renderPcm: renderPcm,
      swipeSide: swipeSide,
      nearestSide: nearestSide,
      cleanTitle: cleanTitle,
      fileSafe: fileSafe,
      stripSiteName: stripSiteName,
      uniqName: uniqName,
      naturalCmp: naturalCmp,
      mergeMp3Parts: mergeMp3Parts,
      findTitleIn: findTitleIn,
      scanTitleText: scanTitleText,
      getTitle: getTitle,
      setHint: setHint,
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
  window.ssMidi = ssMidi;
  window.ssRender = ssRender;
  window.ssMerge = ssMerge;
  window.ssTitle = ssTitle;
  window.ssAll = ssAll;
  window.ssLog = ssLog;
  window.ssCopy = ssCopy;
  window.ssClear = ssClear;
  window.ssPanel = panel;
  window.ssBubble = ssBubble;
  window.ssHelp = ssHelp;

  banner();
  panel();
})();
