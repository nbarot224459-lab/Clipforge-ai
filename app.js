(function () {
  'use strict';

  // Never fail silently: show the reason on screen, even on odd browsers.
  function fatal(message) {
    try {
      let box = document.getElementById('fatal');
      if (!box) {
        box = document.createElement('div');
        box.id = 'fatal';
        box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:200;background:#2a1519;color:#ffcdd5;border-top:1px solid #5d2b33;padding:14px 16px;font:13px/1.5 Arial,sans-serif;white-space:pre-wrap';
        document.body.appendChild(box);
      }
      box.textContent = 'Clipforge could not run in this browser:\n' + message;
    } catch (err) { /* nothing else we can do */ }
  }

  window.addEventListener('error', function (event) {
    const file = event.filename ? ' (' + String(event.filename).split('/').pop() + ':' + event.lineno + ')' : '';
    fatal((event.message || 'script error') + file);
  });

  /* ------------------------------------------------------------------ *
   *  Small helpers
   * ------------------------------------------------------------------ */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const pad = n => String(n).padStart(2, '0');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const nowIso = () => new Date().toISOString();
  const pct = x => Math.round(x * 100) + '%';
  const titleCase = s => String(s).replace(/\b[a-z]/g, c => c.toUpperCase());
  const truncate = (s, n) => (String(s).length <= n ? String(s) : String(s).slice(0, n - 1).trimEnd() + '…');
  const uniq = arr => Array.from(new Set(arr));
  const wordCount = s => String(s).split(/\s+/).filter(Boolean).length;
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return Math.abs(h); };

  const fmtStamp = sec => {
    sec = Math.max(0, Math.round(sec || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  };
  const fmtDay = iso => new Date(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const fmtClock = iso => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const fmtLen = sec => fmtStamp(sec);
  const isoDateLocal = iso => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  };
  const isoTimeLocal = iso => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : pad(d.getHours()) + ':' + pad(d.getMinutes());
  };

  const humanGap = ms => {
    const s = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(s / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
    if (d) return `${d}d ${h % 24}h`;
    if (h) return `${h}h ${m % 60}m`;
    if (m) return `${m}m ${s % 60}s`;
    return `${s}s`;
  };

  function toast(text) {
    const wrap = $('#toasts');
    if (!wrap) return;
    const node = document.createElement('div');
    node.className = 'toast';
    node.textContent = text;
    wrap.appendChild(node);
    setTimeout(() => node.remove(), 4600);
  }

  /* ------------------------------------------------------------------ *
   *  Content profiles
   * ------------------------------------------------------------------ */
  const STYLES = {
    best: {
      label: 'Best moments',
      ideal: [28, 70],
      words: { insane: 4, crazy: 3, unbelievable: 4, 'no way': 4, wait: 2, best: 3, never: 2, first: 2, huge: 2, actually: 1, watch: 1, moment: 2, insane: 4, finally: 3, impossible: 3 },
      tags: ['highlights', 'bestmoments'],
    },
    funny: {
      label: 'Funny moments',
      ideal: [20, 55],
      words: { lol: 5, laugh: 5, laughing: 4, joke: 4, funny: 4, bro: 2, meme: 3, dying: 3, 'i can t': 2, wait: 2, seriously: 2, awkward: 3, 'what is happening': 4 },
      tags: ['funny', 'comedy'],
    },
    gaming: {
      label: 'Gaming highlights',
      ideal: [20, 50],
      words: { clutch: 4, kill: 3, ace: 3, gg: 2, boss: 3, 'one shot': 4, comeback: 3, win: 2, fail: 2, glitch: 3, insane: 3, 'no way': 3, again: 1 },
      tags: ['gaming', 'gameplay'],
    },
    education: {
      label: 'Educational moments',
      ideal: [35, 90],
      words: { because: 2, reason: 2, means: 2, example: 2, step: 2, learn: 3, how: 2, why: 2, mistake: 3, principle: 3, remember: 2, important: 2, understand: 2 },
      tags: ['learn', 'explained'],
    },
    energy: {
      label: 'High-energy moments',
      ideal: [15, 40],
      words: { go: 2, fast: 2, hype: 3, 'let s': 2, now: 1, push: 2, insane: 3, loud: 2, energy: 3, move: 2, harder: 2, again: 1 },
      tags: ['energy', 'hype'],
    },
  };

  const FORMATS = { '9:16': 'Vertical 9:16', '1:1': 'Square 1:1', '16:9': 'Landscape 16:9' };
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const TITLE_TEMPLATES = {
    best: ['The moment everything changed: {kw}', 'You cannot skip this part — {kw}', 'This is the {kw} moment'],
    funny: ['I cannot believe {kw} happened', 'This {kw} moment broke me', 'Wait for the {kw} part'],
    gaming: ['{kw} — the clutch of the run', 'This {kw} play changed the game', 'Nobody expected this {kw}'],
    education: ['{kw}, explained in {len} seconds', 'The {kw} mistake almost everyone makes', 'How {kw} actually works'],
    energy: ['{kw} — all gas, no brakes', 'Turn this up: {kw}', 'This is the {kw} moment'],
  };

  const HOOK_TEMPLATES = {
    best: ['Nobody saw this coming.', 'Wait for it…', 'This is the part everyone replays.'],
    funny: ['I was not ready for this.', 'This should not be this funny.', 'Watch what happens next.'],
    gaming: ['That was not supposed to work.', 'One chance. One play.', 'This is why you never quit.'],
    education: ['Most people get this wrong.', 'Here is the part that actually matters.', 'This is simpler than it looks.'],
    energy: ['Do not blink.', 'This is the moment it flips.', 'All gas from here.'],
  };

  const STOP = new Set((`a an the and or but if then than that this these those i you he she it we they me him her them my your our their is are was were be been being am do does did doing have has had having of to in on at by for with about as from into over after before so just very really too also not no yes what when where which who whom why how can could should would will shall may might must there here thing things like actually basically literally okay ok yeah right now get got going go well everyone everybody somebody someone whole part parts way ways today tonight video videos channel channels stream streams quick recap watch watching look looks make makes made take takes took give gives gave change changed changes work works worked build builds built copy copied honestly anyway almost perhaps maybe still even every each much many more most less least only own same different first last next few lot lots entire entirely back gonna wanna stuff kind sort little big`).split(/\s+/));

  /* ------------------------------------------------------------------ *
   *  State + persistence
   * ------------------------------------------------------------------ */
  const KEY = 'clipforge.ai.v2';

  function fresh() {
    return {
      version: 2,
      channel: {
        name: 'My Clip Channel',
        handle: '@clipforge',
        style: 'best',
        format: '9:16',
        quality: '1080',
        length: 45,
        batch: 3,
        autonomy: 'auto',
        minScore: 55,
        confidenceFloor: 0.62,
        days: [0, 1, 2, 3, 4, 5, 6],
        hours: ['09:00', '18:00'],
        leadMinutes: 30,
        lookup: 'https://solitary-butterfly-7f69.nbarot224459.workers.dev/',
        publish: '',
        yt: ytDefaults(),
        live: liveDefaults(),
        auto: autoDefaults(),
        running: true,
      },
      items: [],
      log: [],
    };
  }

  function migrate(raw) {
    const base = fresh();
    if (!raw || typeof raw !== 'object') return base;
    const ch = Object.assign(base.channel, raw.channel && typeof raw.channel === 'object' ? raw.channel : {});
    ch.days = Array.isArray(ch.days) && ch.days.length ? ch.days.filter(d => d >= 0 && d <= 6) : base.channel.days;
    ch.hours = Array.isArray(ch.hours) && ch.hours.length ? ch.hours : base.channel.hours;
    ch.length = clamp(Number(ch.length) || 45, 10, 180);
    ch.batch = clamp(Number(ch.batch) || 3, 1, 6);
    ch.minScore = clamp(Number(ch.minScore) || 0, 0, 95);
    ch.confidenceFloor = clamp(Number(ch.confidenceFloor) || 0.62, 0.3, 0.98);
    ch.leadMinutes = clamp(Number(ch.leadMinutes) || 0, 0, 1440);
    if (!STYLES[ch.style]) ch.style = 'best';
    if (!FORMATS[ch.format]) ch.format = '9:16';
    if (!QUALITY[ch.quality]) ch.quality = '1080';
    ch.yt = Object.assign(ytDefaults(), ch.yt && typeof ch.yt === 'object' ? ch.yt : {});
    ch.live = Object.assign(liveDefaults(), ch.live && typeof ch.live === 'object' ? ch.live : {});
    ch.live.reactionSec = clamp(Number(ch.live.reactionSec) || 0, 0, 60);
    ch.live.autoEverySec = [0, 60, 120, 300, 600].includes(Number(ch.live.autoEverySec)) ? Number(ch.live.autoEverySec) : 0;
    ch.live.offsetSec = clamp(Number(ch.live.offsetSec) || 0, 0, 86400);
    ch.live.watch = ch.live.watch !== false;
    ch.live.original = ch.live.original !== false;
    ch.live.pollSec = clamp(Number(ch.live.pollSec) || 10, 5, 60);
    if (typeof ch.live.voiceId !== 'string' || !ch.live.voiceId) ch.live.voiceId = 'en_US-hfc_female-medium';
    ch.live.samples = Array.isArray(ch.live.samples) ? ch.live.samples.filter(s => s && isFinite(Number(s.v))).slice(-40) : [];
    ch.live.chatLines = Array.isArray(ch.live.chatLines) ? ch.live.chatLines.filter(Boolean).slice(-12) : [];
    ch.live.viewers = Math.max(0, Number(ch.live.viewers) || 0);
    ch.live.peakViewers = Math.max(0, Number(ch.live.peakViewers) || 0);
    ch.live.moments = Math.max(0, Number(ch.live.moments) || 0);
    if (typeof ch.live.startedAt !== 'string') ch.live.startedAt = '';
    if (!['auto', 'review', 'draft'].includes(ch.autonomy)) ch.autonomy = 'auto';
    ch.auto = Object.assign(autoDefaults(), ch.auto && typeof ch.auto === 'object' ? ch.auto : {});
    ch.auto.on = Boolean(ch.auto.on);
    if (typeof ch.auto.topic !== 'string') ch.auto.topic = '';
    ch.auto.everyHours = clamp(Number(ch.auto.everyHours) || 6, 1, 72);
    ch.auto.lastAt = Number(ch.auto.lastAt) || 0;
    ch.auto.used = Array.isArray(ch.auto.used) ? ch.auto.used.filter(Boolean).slice(-40) : [];
    ch.auto.busy = false;
    if (typeof ch.auto.status !== 'string') ch.auto.status = '';
    if (!ch.auto.pick || typeof ch.auto.pick !== 'object' || !ch.auto.pick.videoId) ch.auto.pick = null;

    const items = Array.isArray(raw.items) ? raw.items.filter(i => i && i.id && i.source) : [];
    items.forEach(i => {
      i.status = i.status || 'review';
      i.live = Boolean(i.live || (i.source && i.source.live));
      i.tags = Array.isArray(i.tags) ? i.tags : [];
      i.segments = Array.isArray(i.segments) ? i.segments : [];
      i.decision = i.decision || { verdict: 'review', reasons: [], at: i.createdAt || nowIso() };
    });

    return {
      version: 2,
      channel: ch,
      items,
      log: Array.isArray(raw.log) ? raw.log.filter(l => l && l.text).slice(0, 200) : [],
    };
  }

  /* ---- private vault: optional PIN-encrypted storage ---- */
  const subtle = (window.crypto && window.crypto.subtle) || null;

  function b64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function unb64(text) {
    const bin = atob(String(text));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deriveKey(pin, saltB64) {
    const base = await subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey(
      { name: 'PBKDF2', salt: unb64(saltB64), iterations: 150000, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptWith(key, value) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value)));
    return { iv: b64(iv), ct: b64(ct) };
  }

  async function decryptWith(key, ivB64, ctB64) {
    const pt = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(ivB64) }, key, unb64(ctB64));
    return JSON.parse(new TextDecoder().decode(pt));
  }

  let state = fresh();
  let sessionKey = null;
  let sessionSalt = '';
  let saveTimer = null;

  // Some Android file managers open .html on an opaque origin where storage throws.
  let storageOk = true;
  try {
    localStorage.setItem('__cf_probe', '1');
    localStorage.removeItem('__cf_probe');
  } catch (err) {
    storageOk = false;
  }

  function storageBlocked() {
    const el = $('#storageWarn');
    if (el) el.hidden = false;
  }

  function readVault() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return { kind: 'empty' };
      const parsed = JSON.parse(raw);
      if (parsed && parsed.enc) return { kind: 'encrypted', blob: parsed };
      if (parsed && parsed.state) return { kind: 'plain', data: parsed.state };
      return { kind: 'plain', data: parsed };
    } catch (err) {
      return { kind: 'empty' };
    }
  }

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        if (sessionKey) {
          const sealed = await encryptWith(sessionKey, state);
          localStorage.setItem(KEY, JSON.stringify({ enc: true, v: 2, salt: sessionSalt, iv: sealed.iv, ct: sealed.ct }));
        } else {
          localStorage.setItem(KEY, JSON.stringify({ enc: false, v: 2, state }));
        }
      } catch (err) {
        storageOk = false;
        storageBlocked();
        toast('This browser is not letting Clipforge save — see the bar at the top.');
      }
    }, 120);
  }

  function log(kind, itemId, text) {
    state.log.unshift({ id: uid(), at: nowIso(), kind, itemId: itemId || '', text });
    state.log = state.log.slice(0, 200);
  }

  const byId = id => state.items.find(i => i.id === id) || null;

  /* ------------------------------------------------------------------ *
   *  Time + duration parsing
   * ------------------------------------------------------------------ */
  function parseDuration(value) {
    if (value == null) return 0;
    if (typeof value === 'number') return value > 100000 ? Math.round(value / 1000) : Math.round(value);
    const raw = String(value).trim();
    if (!raw) return 0;
    const iso = raw.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
    if (iso) return (+iso[1] || 0) * 3600 + (+iso[2] || 0) * 60 + Math.round(+iso[3] || 0);
    if (/^\d+(\.\d+)?$/.test(raw)) return Math.round(+raw);
    const parts = raw.split(':').map(Number);
    if (!parts.length || parts.some(isNaN)) return 0;
    return parts.reduce((acc, n) => acc * 60 + n, 0);
  }

  function videoIdFromUrl(url) {
    try {
      const u = new URL(url);
      if (u.hostname.includes('youtu.be')) return (u.pathname.split('/')[1] || '').slice(0, 20);
      const v = u.searchParams.get('v');
      if (v) return v;
      const m = u.pathname.match(/\/(?:shorts|embed|live|v)\/([\w-]{6,})/);
      if (m) return m[1];
    } catch (err) { /* not a URL — fall through */ }
    const m = String(url).match(/([\w-]{11})(?:[?&/#]|$)/);
    return m ? m[1] : '';
  }

  async function lookupVideo(url) {
    const endpoint = state.channel.lookup.trim();
    if (!endpoint) throw new Error('no lookup endpoint is set');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error('lookup responded ' + res.status);
      const data = await res.json();
      return normalizeVideo(data, url);
    } catch (err) {
      if (err.name === 'AbortError') throw new Error('lookup timed out');
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function lookupOembed(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    try {
      const res = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(url), { signal: ctrl.signal });
      if (!res.ok) throw new Error('oEmbed responded ' + res.status);
      const d = await res.json();
      return {
        videoId: videoIdFromUrl(url),
        title: String(d.title || 'YouTube video'),
        channel: String(d.author_name || 'Source channel'),
        thumbnail: String(d.thumbnail_url || ''),
        durationSec: 0,
        views: 0,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  function normalizeVideo(data, url) {
    const v = (data && (data.video || data)) || {};
    const id = v.id || v.videoId || videoIdFromUrl(url);
    return {
      videoId: id,
      title: String(v.title || v.name || 'Untitled video').trim(),
      channel: String(v.channel || v.channelTitle || v.author || 'Source channel').trim(),
      thumbnail: String(v.thumbnail || v.thumbnailUrl || (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '')),
      durationSec: parseDuration(v.duration || v.length || v.durationSec || v.durationSeconds),
      views: Number(v.views || v.viewCount || 0) || 0,
    };
  }

  /* ------------------------------------------------------------------ *
   *  Transcript parsing
   * ------------------------------------------------------------------ */
  function parseTranscript(raw, duration) {
    const lines = String(raw).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (!lines.length) return [];
    const entries = lines.map(line => {
      const m = line.match(/^\[?(\d{1,2}):(\d{2})(?::(\d{2}))?\]?\s*(?:[-–—]\s*)?(.*)$/);
      if (m) {
        const t = m[3] !== undefined ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : (+m[1]) * 60 + (+m[2]);
        return { t, text: (m[4] || '').trim() };
      }
      return { t: null, text: line };
    }).filter(e => e.text);

    const known = entries.some(e => e.t != null);
    if (!known) {
      const step = (duration || 60) / Math.max(1, entries.length);
      entries.forEach((e, i) => { e.t = Math.round(i * step); });
    } else {
      let last = 0;
      let i = 0;
      while (i < entries.length) {
        if (entries[i].t == null) {
          let j = i;
          while (j < entries.length && entries[j].t == null) j++;
          const next = j < entries.length ? entries[j].t : Math.max(duration || 0, last + 4);
          const span = Math.max(1, next - last);
          const count = j - i + 1;
          for (let k = 0; k < j - i; k++) entries[i + k].t = last + (span * (k + 1)) / count;
          i = j;
          last = entries[Math.min(j, entries.length) - 1].t;
        } else {
          last = entries[i].t;
          i++;
        }
      }
    }

    const segs = entries
      .map(e => ({ t: Math.max(0, Number(e.t) || 0), text: e.text.trim() }))
      .filter(e => e.text)
      .sort((a, b) => a.t - b.t);
    // keep timestamps strictly increasing
    for (let i = 1; i < segs.length; i++) if (segs[i].t <= segs[i - 1].t) segs[i].t = segs[i - 1].t + 0.5;
    return segs;
  }

  /* ------------------------------------------------------------------ *
   *  AI planner: scoring, window picking, copy, confidence
   * ------------------------------------------------------------------ */
  function scoreSegments(segs, profile) {
    return segs.map(seg => {
      const text = seg.text.toLowerCase();
      let weight = 0, hits = 0;
      Object.keys(profile.words).forEach(key => {
        if (text.includes(key)) { hits++; weight += profile.words[key]; }
      });
      const wc = wordCount(seg.text);
      let score = 30 + Math.min(40, weight * 4.5) + Math.min(12, hits * 2.5);
      if (/[!?]/.test(seg.text)) score += 4;
      if (wc >= 6 && wc <= 45) score += 6;
      if (wc < 4) score -= 8;
      if (/\b(you|your|how|why|because|never|always|everyone)\b/i.test(seg.text)) score += 3;
      score += (hash(seg.text) % 5) * 0.6;
      return { t: seg.t, text: seg.text, score: clamp(score, 3, 99) };
    });
  }

  function pickWindows(segs, duration, targetLen, count, style) {
    const profile = STYLES[style] || STYLES.best;
    const scored = scoreSegments(segs, profile);
    const targetWords = Math.max(10, Math.round(targetLen * 2.4));
    const candidates = [];

    for (let i = 0; i < scored.length; i++) {
      let words = 0, j = i, windowSegs = [];
      while (j < scored.length && (j === i || words < targetWords)) {
        windowSegs.push(scored[j]);
        words += wordCount(scored[j].text);
        j++;
      }
      const start = scored[i].t;
      let end = j < scored.length ? scored[j].t : Math.min(duration, start + targetLen);
      if (end - start > targetLen * 1.5) end = start + targetLen;
      const inside = windowSegs.filter(s => s.t < end);
      if (!inside.length || end - start < Math.min(8, targetLen * 0.45)) continue;

      const best = Math.max.apply(null, inside.map(s => s.score));
      const avg = inside.reduce((a, s) => a + s.score, 0) / inside.length;
      const score = clamp(avg * 0.55 + best * 0.45 + (inside.length > 1 ? 2 : 0), 5, 99);

      candidates.push({
        start: Math.round(start),
        end: Math.round(end),
        segments: inside.map(s => ({ t: s.t, text: s.text, score: s.score })),
        score: Math.round(score),
      });
    }

    candidates.sort((a, b) => b.score - a.score || a.start - b.start);
    const gap = clamp(duration * 0.04, 6, 25);
    const chosen = [];
    candidates.forEach(c => {
      if (chosen.length >= count) return;
      const clear = chosen.every(o => c.start >= o.end + gap || c.end <= o.start - gap);
      if (clear) chosen.push(c);
    });
    chosen.sort((a, b) => a.start - b.start);
    return chosen;
  }

  function heuristicWindows(duration, count, len) {
    const n = clamp(count, 1, 6);
    const span = duration / n;
    const out = [];
    for (let i = 0; i < n; i++) {
      const room = Math.min(len, Math.max(8, span * 0.65));
      const start = Math.round(span * i + Math.max(0, (span - room) / 2));
      const end = Math.round(Math.min(duration, start + room));
      if (end - start < 6) continue;
      out.push({ start, end, segments: [], score: clamp(62 - i * 5, 30, 75) });
    }
    return out;
  }

  function confidenceOf(win, hasTranscript, style) {
    const profile = STYLES[style] || STYLES.best;
    const len = win.end - win.start;
    let c = (hasTranscript ? 0.52 : 0.34) + (win.score / 100) * 0.42;
    if (len >= profile.ideal[0] && len <= profile.ideal[1]) c += 0.06; else c -= 0.04;
    if (hasTranscript && win.segments.length >= 3) c += 0.04;
    return clamp(c, 0.05, 0.98);
  }

  function firstSentence(text) {
    const m = String(text).match(/^[^.!?]{5,240}[.!?]?/);
    return (m ? m[0] : String(text).slice(0, 160)).trim();
  }

  const FILLER = /^(okay|ok|so|and|but|well|honestly|basically|yeah|right|now|welcome back|here is|here s|i mean|look)[\s,:—-]+/i;

  function cleanLine(text) {
    let s = String(text).replace(/\s+/g, ' ').trim();
    s = s.replace(FILLER, '');
    s = s.replace(/^[-–—,:;.\s]+/, '').replace(/[\s,;:–—-]+$/, '');
    if (!s) return '';
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function openingLine(win) {
    if (!win.segments.length) return '';
    return cleanLine(firstSentence(win.segments[0].text));
  }

  function bestLine(win, exclude) {
    if (!win.segments.length) return '';
    const ranked = win.segments.slice().sort((a, b) => (b.score || 0) - (a.score || 0));
    for (const seg of ranked) {
      const line = cleanLine(firstSentence(seg.text));
      if (line && line !== exclude) return line;
    }
    return '';
  }

  function topKeywords(texts, limit) {
    const uni = new Map();
    texts.forEach(t => {
      const toks = String(t).toLowerCase().replace(/[^a-z0-9'\s]/g, ' ').split(/\s+/).filter(Boolean);
      for (let i = 0; i < toks.length; i++) {
        const w = toks[i];
        if (w.length < 4 || STOP.has(w)) continue;
        uni.set(w, (uni.get(w) || 0) + 1);
        const nx = toks[i + 1];
        if (nx && nx.length >= 4 && !STOP.has(nx)) {
          const bg = w + ' ' + nx;
          uni.set(bg, (uni.get(bg) || 0) + 1.6);
        }
      }
    });
    return Array.from(uni.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(e => e[0])
      .slice(0, limit);
  }

  function buildHook(win, style, title) {
    const line = openingLine(win);
    const clause = line.split(/\s*[,—–]\s*/)[0];
    if (clause && clause.length >= 4 && clause.length <= 60 && clause !== title) {
      return /[.!?]$/.test(clause) ? clause : clause + '.';
    }
    const list = HOOK_TEMPLATES[style] || HOOK_TEMPLATES.best;
    return list[hash(String(win.start)) % list.length];
  }

  function buildTitle(win, style, len, source) {
    const line = bestLine(win);
    if (line.length >= 22 && line.length <= 88) return truncate(line, 88);

    const kws = topKeywords(win.segments.map(s => s.text), 8);
    const list = TITLE_TEMPLATES[style] || TITLE_TEMPLATES.best;
    const tpl = list[hash(win.segments.map(s => s.text).join(' ')) % list.length];
    const fixed = tpl.replace('{kw}', '').toLowerCase();
    const kw = kws.find(k => k.length > 3 && !fixed.includes(k));
    if (kw) {
      const raw = tpl.replace('{kw}', titleCase(kw)).replace('{len}', String(Math.round(len)));
      return truncate(raw.replace(/\b([a-z]+)\s+\1\b/gi, '$1').replace(/\s+/g, ' ').trim(), 92);
    }

    const profile = STYLES[style] || STYLES.best;
    const fallback = source ? `${profile.label} from ${truncate(source.title, 60)}` : profile.label + ' clip';
    return truncate(fallback, 92);
  }

  function buildTags(win, style) {
    const kws = topKeywords(win.segments.map(s => s.text), 30).filter(t => !t.includes(' ')).slice(0, 10);
    return uniq([].concat(kws, (STYLES[style] || STYLES.best).tags, ['shorts', 'clips', 'highlights'])).slice(0, 12);
  }

  function buildSummary(win, exclude) {
    if (!win.segments.length) return 'Auto-selected window from the strongest stretch of the video.';
    const pool = win.segments.filter(s => cleanLine(firstSentence(s.text)) !== exclude);
    if (!pool.length) return '';
    const ranked = pool.slice().sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 2);
    const ordered = pool.filter(s => ranked.indexOf(s) !== -1);
    const text = ordered.map(s => s.text).join(' ').replace(/\s+/g, ' ').trim();
    return truncate(cleanLine(text) || text, 220);
  }

  function buildDescription(item) {
    const source = item.source;
    const lines = [item.hook];
    if (item.segments.length) {
      const summary = buildSummary({ segments: item.segments }, item.hook);
      const norm = s => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, '').slice(0, 32);
      if (summary && norm(summary) !== norm(item.hook)) lines.push('', summary);
    }
    if (source.url && source.videoId) {
      lines.push('');
      if (item.live || source.live) {
        lines.push(`Cut live at ${fmtStamp(item.start)}–${fmtStamp(item.end)} from “${source.title}” by ${source.channel}.`);
        lines.push(`Full stream: ${source.url}${source.url.includes('?') ? '&' : '?'}t=${Math.floor(item.start)}s`);
      } else {
        lines.push(`Clip ${fmtStamp(item.start)}–${fmtStamp(item.end)} of “${source.title}” by ${source.channel}.`);
        lines.push(`Full video: ${source.url}${source.url.includes('?') ? '&' : '?'}t=${Math.floor(item.start)}s`);
      }
    }
    if (item.kind === 'script') lines.push('', 'Original video script — needs a render before it can post.');
    lines.push('', item.tags.map(t => '#' + t.replace(/[^a-z0-9]/gi, '')).join(' '));
    return lines.join('\n').trim();
  }

  /* ------------------------------------------------------------------ *
   *  Scheduling
   * ------------------------------------------------------------------ */
  function startOfDay(ts) {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function nextSlots(ch, count, fromTs) {
    const taken = new Set(state.items.filter(i => (i.status === 'scheduled' || i.status === 'ready') && i.scheduledAt).map(i => i.scheduledAt));
    const slots = [];
    const base = startOfDay(fromTs);
    for (let d = 0; d < 120 && slots.length < count; d++) {
      const date = new Date(base);
      date.setDate(date.getDate() + d);
      if (!ch.days.includes(date.getDay())) continue;
      for (let h = 0; h < ch.hours.length; h++) {
        const parts = ch.hours[h].split(':').map(Number);
        const slot = new Date(date);
        slot.setHours(parts[0] || 0, parts[1] || 0, 0, 0);
        if (slot.getTime() < fromTs + ch.leadMinutes * 60000) continue;
        const iso = slot.toISOString();
        if (taken.has(iso)) continue;
        taken.add(iso);
        slots.push(iso);
        if (slots.length >= count) break;
      }
    }
    return slots;
  }

  function setStatus(item, status, reason) {
    item.status = status;
    if (reason) item.decision.reasons.push(reason);
  }

  function decideItem(item) {
    const ch = state.channel;
    const profile = STYLES[item.style] || STYLES.best;
    const reasons = [];
    reasons.push(`Match score ${Math.round(item.score)}/100 on the ${profile.label.toLowerCase()} profile.`);
    reasons.push(item.hasTranscript
      ? `Confidence ${pct(item.confidence)} from transcript analysis.`
      : `Timing-only confidence ${pct(item.confidence)} — add a transcript for real highlight picking.`);

    let verdict = 'review';

    if (ch.autonomy === 'draft') {
      verdict = 'review';
      reasons.push('Draft mode: nothing is scheduled, the final call is yours.');
    } else if (item.score < ch.minScore) {
      verdict = 'held';
      reasons.push(`Held: score ${Math.round(item.score)} is under your ${ch.minScore} floor.`);
    } else if (item.confidence < ch.confidenceFloor) {
      verdict = 'held';
      reasons.push(`Held: confidence ${pct(item.confidence)} is under your ${pct(ch.confidenceFloor)} floor.`);
    } else if (ch.autonomy === 'auto') {
      verdict = 'scheduled';
      reasons.push('Full autopilot: the AI made the final call and put it on the calendar.');
    } else {
      verdict = 'review';
      reasons.push('Review mode: it clears your floors and waits for your tap.');
    }

    if (verdict === 'scheduled') {
      const slots = nextSlots(ch, 1, Date.now());
      if (!slots.length) {
        verdict = 'held';
        reasons.push('Held: no free slot in the next 120 days — widen your posting days.');
      } else {
        item.scheduledAt = slots[0];
        reasons.push(`Slotted ${fmtDay(slots[0])} at ${fmtClock(slots[0])}.`);
      }
    }

    item.status = verdict;
    item.decision = { verdict, reasons, at: nowIso() };
    log(verdict, item.id, `“${truncate(item.title, 56)}” → ${verdict.toUpperCase()}`);
    return item.decision;
  }

  /* ------------------------------------------------------------------ *
   *  Publisher
   * ------------------------------------------------------------------ */
  function publishPayload(item) {
    return {
      action: 'publish_clip',
      channel: { name: state.channel.name, handle: state.channel.handle },
      clip: {
        sourceUrl: item.source.url,
        videoId: item.source.videoId,
        start: Math.floor(item.start),
        end: Math.ceil(item.end),
        format: item.format,
        hook: item.hook,
        title: item.title,
        description: item.description,
        tags: item.tags,
        kind: item.kind,
      },
      scheduledAt: item.scheduledAt,
      requestedBy: 'clipforge-autopilot',
    };
  }

  async function dispatch(item) {
    if (item.dispatching) return;
    if (item.status !== 'scheduled') return;
    if (new Date(item.scheduledAt).getTime() > Date.now()) return;
    item.dispatching = true;
    const endpoint = state.channel.publish.trim();

    if (!endpoint) {
      // No publisher endpoint: post it here when the app made this video itself.
      const stored = ytConnected() ? await clipLoad(item.id) : null;
      if (stored) {
        item.dispatching = false;
        log('publish', item.id, `“${truncate(item.title, 50)}” is posting itself — the app made this video on this device.`);
        save();
        await uploadClip(new File([stored], 'clipforge-' + item.id + '.webm', { type: 'video/webm' }), item);
        if (item.status === 'published') clipDrop(item.id);
        return;
      }
      item.status = 'ready';
      item.dispatching = false;
      log('ready', item.id, ytConnected()
        ? `“${truncate(item.title, 50)}” hit its slot — press Publish now and pick the clip file to upload it to YouTube.`
        : `“${truncate(item.title, 50)}” hit its slot with no publisher connected.`);
      save();
      render();
      return;
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(publishPayload(item)),
      });
      const text = await res.text();
      let data = {};
      try { data = JSON.parse(text); } catch (err) { /* keep raw */ }
      if (!res.ok) throw new Error((data && data.error) || `publisher responded ${res.status}`);
      item.status = 'published';
      item.publishedAt = nowIso();
      item.publishRef = data.url || data.id || '';
      item.lastError = '';
      log('published', item.id, `“${truncate(item.title, 50)}” published by the publisher endpoint.`);
      toast('Published: ' + truncate(item.title, 44));
    } catch (err) {
      item.attempts = (item.attempts || 0) + 1;
      item.lastError = err.message;
      if (item.attempts >= 3) {
        item.status = 'failed';
        log('failed', item.id, `Publisher failed 3×: ${err.message}`);
        toast('Publisher failed: ' + err.message);
      } else {
        item.scheduledAt = new Date(Date.now() + 5 * 60000).toISOString();
        log('retry', item.id, `Retry ${item.attempts}/3 in 5 min: ${err.message}`);
      }
    } finally {
      item.dispatching = false;
      save();
      render();
    }
  }

  /* ------------------------------------------------------------------ *
   *  AI producer — looks at YouTube, picks one, makes its own take
   * ------------------------------------------------------------------ */

  // Rendered videos live on this device, so a scheduled post can still upload
  // them after the page was closed and opened again.
  const CLIP_STORE = 'clipforge.clips';
  let autoPreview = null;

  function clipStore() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('This browser cannot keep a rendered video.')); return; }
      const req = indexedDB.open(CLIP_STORE, 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('videos')) req.result.createObjectStore('videos'); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('This browser cannot keep a rendered video.'));
    });
  }

  async function clipSave(id, blob) {
    try {
      const db = await clipStore();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('videos', 'readwrite');
        tx.objectStore('videos').put(blob, id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return true;
    } catch (err) {
      return false;
    }
  }

  async function clipLoad(id) {
    try {
      const db = await clipStore();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('videos', 'readonly');
        const req = tx.objectStore('videos').get(id);
        req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      return null;
    }
  }

  async function clipDrop(id) {
    try {
      const db = await clipStore();
      const tx = db.transaction('videos', 'readwrite');
      tx.objectStore('videos').delete(id);
    } catch (err) { /* nothing was stored */ }
  }

  async function ytApi(path, params) {
    const token = await ytToken();
    if (!token) return null;
    const url = new URL('https://www.googleapis.com/youtube/v3/' + path);
    Object.keys(params || {}).forEach(key => {
      if (params[key] !== '' && params[key] != null) url.searchParams.set(key, params[key]);
    });
    const res = await fetch(url.toString(), { headers: { Authorization: 'Bearer ' + token } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data.error && data.error.message) || ('YouTube responded ' + res.status));
    return data;
  }

  function fmtCount(n) {
    const v = Number(n) || 0;
    if (v >= 1000000) return (v / 1000000).toFixed(1) + 'M';
    if (v >= 10000) return Math.round(v / 1000) + 'K';
    if (v >= 1000) return (v / 1000).toFixed(1) + 'K';
    return String(v);
  }

  function autoTopic() {
    const ch = state.channel;
    const typed = (ch.auto.topic || '').trim();
    if (typed) return typed;
    return (ch.handle || '').replace(/^@/, '') || ch.name || 'youtube';
  }

  async function autoFindVideo() {
    const ch = state.channel;
    const topic = autoTopic();
    const since = new Date(Date.now() - 45 * 86400000).toISOString();
    const candidates = [];
    const seen = [];
    const add = c => { if (!c.videoId || seen.includes(c.videoId)) return; seen.push(c.videoId); candidates.push(c); };

    // Look across YouTube for what the topic is doing right now.
    const found = await ytApi('search', {
      part: 'snippet', type: 'video', maxResults: 15, order: 'viewCount', videoDuration: 'medium',
      publishedAfter: since, q: topic,
    });
    ((found && found.items) || []).forEach(it => {
      const id = it.id && it.id.videoId ? it.id.videoId : '';
      const snip = it.snippet || {};
      const thumbs = snip.thumbnails || {};
      add({ videoId: id, title: snip.title || '', channel: snip.channelTitle || '', thumbnail: (thumbs.high || thumbs.medium || {}).url || '' });
    });

    // Nothing on that topic: use the channel's own latest uploads instead.
    if (!candidates.length) {
      const mine = await ytApi('channels', { part: 'snippet,contentDetails', mine: 'true' });
      const own = (mine && mine.items && mine.items[0]) || null;
      const uploads = own && own.contentDetails && own.contentDetails.relatedPlaylists ? own.contentDetails.relatedPlaylists.uploads : '';
      if (uploads) {
        const list = await ytApi('playlistItems', { part: 'snippet,contentDetails', playlistId: uploads, maxResults: 12 });
        ((list && list.items) || []).forEach(it => {
          const snip = it.snippet || {};
          const thumbs = snip.thumbnails || {};
          add({ videoId: (it.contentDetails && it.contentDetails.videoId) || '', title: snip.title || '', channel: snip.channelTitle || '', thumbnail: (thumbs.high || thumbs.medium || {}).url || '' });
        });
      }
    }
    if (!candidates.length) throw new Error('YouTube returned no videos for “' + topic + '”.');

    // One request for the real durations, views and dates.
    const details = await ytApi('videos', { part: 'snippet,contentDetails,statistics', id: candidates.map(c => c.videoId).join(',') });
    const byKey = {};
    ((details && details.items) || []).forEach(v => {
      const snip = v.snippet || {};
      byKey[v.id] = {
        durationSec: parseDuration(v.contentDetails && v.contentDetails.duration),
        views: Number(v.statistics && v.statistics.viewCount) || 0,
        publishedAt: snip.publishedAt || '',
        title: snip.title || '',
        channel: snip.channelTitle || '',
      };
    });

    const used = (ch.auto.used || []).slice(-40);
    const now = Date.now();
    const ranked = candidates.map(c => {
      const d = byKey[c.videoId] || {};
      const days = d.publishedAt ? Math.max(1, (now - new Date(d.publishedAt).getTime()) / 86400000) : 30;
      const perDay = (d.views || 0) / days;
      const lengthBonus = d.durationSec >= 60 && d.durationSec <= 3600 ? 1.35 : 1;
      return Object.assign({}, c, d, {
        viewsPerDay: Math.round(perDay),
        wasUsed: used.includes(c.videoId),
        rank: perDay * lengthBonus * (used.includes(c.videoId) ? 0.15 : 1),
      });
    });
    ranked.sort((a, b) => b.rank - a.rank);
    const useful = ranked.filter(c => !c.durationSec || c.durationSec >= 45);
    const best = useful[0] || ranked[0];
    if (!best) throw new Error('YouTube returned no videos to work with.');
    const views = best.views ? fmtCount(best.views) : '0';
    best.reason = 'The AI looked at ' + useful.length + ' videos on YouTube for “' + topic + '” and picked the one with the most views per day — ' + views + ' views' + (best.wasUsed ? ', which it had skipped before' : '') + '.';
    return { topic, best, all: useful.slice(0, 8) };
  }

  // The script writer: a real short script for the clip. Two people, a hook,
  // the setup, the turn, the twist and a punchline — every line carries who
  // says it, how they feel and what they do, so the renderer can stage it.
  function storyLesson(thing, topic) {
    const ideas = [
      'The fix was smaller than the problem: I changed one thing, not all of them.',
      'I stopped trying to do it perfectly and just did it once, slowly.',
      'I did the boring part first — that turned out to be the whole trick.',
      'I asked someone instead of guessing, and that saved me an hour.',
      'I kept the one step that worked and dropped everything else.',
      'I gave it one more go instead of a new plan.',
    ];
    let h = 7;
    for (const c of (thing + ' ' + topic)) h = (h * 31 + c.charCodeAt(0)) % 100003;
    return ideas[h % ideas.length];
  }

  // The story remembers: a series keeps its name, its two characters, the
  // parts already made and what each one said, so the next part continues it.
  function storySeries(ch) {
    const auto = ch.auto;
    if (!auto.series || typeof auto.series !== 'object') auto.series = { name: '', next: 1, cast: null, parts: [] };
    const series = auto.series;
    if (!Array.isArray(series.parts)) series.parts = [];
    if (!Number.isFinite(series.next) || series.next < 1) series.next = series.parts.length + 1;
    if (!series.name) series.name = auto.topic || ch.name || 'Your story';
    return series;
  }

  function autoScript(pick, ch) {
    const series = storySeries(ch);
    const part = series.next;
    const previous = series.parts[series.parts.length - 1] || null;
    const cast = series.cast || { you: 'NOOB', them: 'GUEST' };
    const clean = String((pick && pick.title) || '').replace(/\s*[|–—].*$/, '').replace(/[“”"]/g, '').replace(/#\w+/g, '').trim();
    const topic = String(ch.auto.topic || '').trim();
    const thing = truncate(clean || topic || 'this', 58);
    const who = String(cast.them || '').trim();
    const lesson = storyLesson(thing, topic);
    const said = thing.replace(/[.!?]+$/, '');
    if (part > 1 && previous) {
      const recapRaw = truncate(String(previous.summary || 'it all went wrong'), 70);
      const recap = recapRaw.charAt(0).toLowerCase() + recapRaw.slice(1);
      return {
        title: truncate('Part ' + part + ' — “' + thing + '”', 95),
        part,
        cast,
        lines: [
          { who: 'you', text: 'Last time, ' + recap, emotion: 'neutral', action: 'enter' },
          { who: 'them', text: 'And you thought part ' + part + ' would fix it?', emotion: 'surprised' },
          { who: 'you', text: 'I had to. Something else broke right after that.', emotion: 'worried' },
          { who: 'them', text: 'What broke this time?', emotion: 'neutral' },
          { who: 'you', text: 'The plan worked — until it did not.', emotion: 'worried', action: 'step' },
          { who: 'them', text: 'So what now?', emotion: 'surprised' },
          { who: 'you', text: lesson, emotion: 'happy', action: 'gesture' },
          { who: 'you', text: 'Part ' + (part + 1) + '? You are going to want to see it.', emotion: 'happy', action: 'point' },
        ],
      };
    }
    const lines = [
      { who: 'you', text: 'Okay — everyone keeps telling me “' + said + '” is impossible.', emotion: 'surprised', action: 'enter' },
      { who: 'them', text: who ? who + ' made this look easy. It is not.' : 'Because it is. We tried it and it fell apart.', emotion: 'worried' },
      { who: 'you', text: 'So I tried it a different way.', emotion: 'happy' },
      { who: 'them', text: 'Wait — that actually worked?', emotion: 'surprised', action: 'step' },
      { who: 'you', text: 'Not at first. Everything broke on the second try.', emotion: 'worried' },
      { who: 'them', text: 'Then what changed?', emotion: 'neutral' },
      { who: 'you', text: lesson, emotion: 'happy', action: 'gesture' },
      { who: 'you', text: 'Try it once today — then tell me what happened.', emotion: 'happy', action: 'point' },
    ];
    return {
      title: truncate('Part 1 — “' + thing + '”', 95),
      part: 1,
      cast,
      lines,
    };
  }

  function autoSay(text) {
    state.channel.auto.status = text || '';
    const status = $('#autoStatus');
    if (status) {
      status.classList.add('show');
      status.textContent = text || '';
    }
  }

  // The media: our own renderer — the AI voice over animated frames, recorded
  // here in the browser. Nothing is bought and no engine is called.
  async function autoMakeMedia(item, best, lines, ch) {
    autoSay('Rendering the story with a beat — the text tells it, no robot voice…');
    const made = await aiRecord(item, []);
    item.aiClip = { voiceId: '', bytes: made.blob.size, madeAt: nowIso(), stored: await clipSave(item.id, made.blob) };
    return { url: made.url, blob: made.blob };
  }

  async function autoRun() {
    const ch = state.channel;
    const auto = ch.auto;
    if (auto.busy) { autoSay('The AI is already making one — wait for it to finish.'); return; }
    if (!ytConnected()) {
      autoSay('Connect your YouTube channel in Settings first — the AI looks at YouTube with it.');
      return;
    }
    auto.busy = true;
    auto.lastAt = Date.now();
    save();
    render();
    try {
      autoSay('The AI is looking at YouTube for “' + autoTopic() + '”…');
      const found = await autoFindVideo();
      const best = found.best;
      auto.pick = {
        at: nowIso(), topic: found.topic, videoId: best.videoId, title: best.title || 'A video on YouTube',
        channel: best.channel || '', views: best.views || 0, durationSec: best.durationSec || 0,
        thumbnail: best.thumbnail || '', reason: best.reason || '',
      };
      save();
      render();
      autoSay('It picked “' + truncate(best.title || 'a video', 46) + '”. Writing the take…');

      const script = autoScript(best, ch);
      const lines = script.lines.map(beat => beat.text);
      const clean = String(best.title || '').replace(/\s*[|–—].*$/, '').trim();
      const item = {
        id: uid(), kind: 'clip', idea: true, ideaText: best.title || found.topic, original: true, autoPicked: true,
        createdAt: nowIso(),
        source: {
          url: 'https://www.youtube.com/watch?v=' + best.videoId, videoId: best.videoId,
          title: best.title || 'YouTube video', channel: best.channel || 'YouTube',
          thumbnail: best.thumbnail || ('https://i.ytimg.com/vi/' + best.videoId + '/hqdefault.jpg'),
          views: best.views || 0, durationSec: best.durationSec || 0,
        },
        start: 0, end: 0, style: ch.style, format: ch.format, targetLen: ch.length,
        hasTranscript: false, segments: [], score: 86, confidence: 0.84,
        hook: lines[0], title: '', description: '', tags: [],
        status: 'review', scheduledAt: '', publishedAt: '', attempts: 0, lastError: '',
        story: script.lines,
        part: script.part,
        cast: script.cast,
        commentary: { spoken: lines, captions: [] },
        decision: { verdict: 'review', reasons: [], at: nowIso() },
      };
      // Named after the pick, not after its first sentence, and built in one step
      // so it can never slip onto the calendar before the approval.
      item.title = truncate(clean ? 'The trick behind “' + clean + '”' : lines[0], 95);
      item.tags = uniq(topKeywords([best.title || '', found.topic, lines[1] || ''], 8)
        .map(t => t.replace(/\s+/g, ''))
        .concat((STYLES[ch.style] || STYLES.best).tags, ['shorts', 'youtube', 'aivoice'])).slice(0, 10);
      item.description = ideaDescription(item);
      item.commentary.captions = [
        truncate(item.title, 42).toUpperCase(),
        truncate(String(lines[1] || '').replace(/[.?!]+$/, ''), 48).toUpperCase(),
        'AI VOICE · ' + String(ch.name || 'CLIPFORGE').toUpperCase(),
      ];
      item.decision.reasons.push(best.reason || 'The AI picked this on YouTube.');
      item.decision.reasons.push('The AI wrote the script, the voiceover, the captions, the title, the description and the tags, then rendered the video.');
      item.decision.reasons.push('Nothing posts until you press APPROVE — then it posts by itself at its slot.');
      state.items.unshift(item);
      auto.used = auto.used.concat([best.videoId]).slice(-40);
      // Remember this part, so the next run continues the same story.
      const series = storySeries(ch);
      series.cast = series.cast || { you: 'NOOB', them: 'GUEST' };
      series.parts.push({
        n: script.part,
        title: item.title,
        summary: script.part > 1 ? (lines[6] || lines[4] || lines[0]) : (lines[4] || lines[0]),
        videoId: best.videoId,
        at: nowIso(),
      });
      series.next = script.part + 1;
      save();
      render();

      const media = await autoMakeMedia(item, best, lines, ch);
      if (autoPreview && autoPreview.url && autoPreview.url.indexOf('blob:') === 0) URL.revokeObjectURL(autoPreview.url);
      autoPreview = { id: item.id, url: media.url };
      save();
      render();
      autoSay('Ready — “' + truncate(item.title, 44) + '” is waiting for your OK above. Nothing posts until you approve it.');
      toast('The AI made a video — approve it to post.');
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      autoSay('The AI could not finish: ' + msg);
      log('failed', '', 'AI producer: ' + msg);
      auto.lastAt = Date.now() - auto.everyHours * 3600000 + 10 * 60000;
    } finally {
      auto.busy = false;
      save();
      render();
    }
  }

  function autoTick() {
    const ch = state.channel;
    const auto = ch.auto;
    if (!auto || !auto.on || auto.busy) return;
    if (!ch.running || !ytConnected()) return;
    const due = !auto.lastAt || Date.now() - auto.lastAt >= auto.everyHours * 3600000;
    if (!due) return;
    autoRun();
  }

  function renderAuto() {
    const auto = state.channel.auto;
    if (!auto) return;
    const toggle = $('#autoToggle');
    if (toggle) toggle.textContent = auto.on ? 'AI PRODUCER ON — TURN IT OFF' : 'TURN THE AI PRODUCER ON';
    const topicField = $('#autoTopic');
    if (topicField && document.activeElement !== topicField) topicField.value = auto.topic || '';
    const every = $('#autoEvery');
    if (every && document.activeElement !== every) every.value = String(auto.everyHours);
    const status = $('#autoStatus');
    if (status) {
      const text = auto.busy ? (auto.status || 'The AI is working…') : (auto.status || '');
      status.classList.toggle('show', Boolean(text));
      status.textContent = text;
    }
    const box = $('#autoPick');
    if (!box) return;
    const parts = [];
    if (autoPreview && autoPreview.url) {
      const item = byId(autoPreview.id);
      const approved = item && item.status !== 'review' && item.status !== 'held';
      parts.push(`<div style="margin-top:12px"><div class="tag">BEFORE IT POSTS</div><h2>${esc(item ? item.title : 'The AI video')}</h2><p class="sub">${esc(!item ? 'The AI made this video.' : item.status === 'published' ? 'Posted — open it on your channel.' : approved ? 'Approved — it posts by itself at its slot.' : 'Watch it, then press APPROVE — that is the only tap.')}</p>${item && item.video && item.video.stored === false ? '<p class="note">The engine gave a link but not a downloadable file, so this one will wait for you to add it before it posts.</p>' : ''}<video controls playsinline preload="metadata" src="${esc(autoPreview.url)}" style="width:100%;border-radius:10px;background:#0b0e13"></video><div class="actions">${item && item.status === 'review' ? `<button class="go" type="button" data-act="approve" data-id="${esc(autoPreview.id)}">APPROVE — POST IT AT ITS SLOT</button>` : ''}<a class="chip" href="${esc(autoPreview.url)}" download="clipforge-${esc(autoPreview.id)}.webm">SAVE THE VIDEO</a></div></div>`);
    }
    const pick = auto.pick;
    if (!pick) {
      parts.push('<p class="note">No pick yet — press MAKE ONE NOW, or turn the AI producer on and let it make one by itself.</p>');
    } else {
      parts.push(`<article class="item">
        <div class="thumb"><img src="${esc(pick.thumbnail || '')}" alt="" loading="lazy" onerror="this.remove()"><span class="len">${esc(fmtLen(pick.durationSec || 0))}</span></div>
        <div>
          <div class="item-top"><span class="status-chip s-review">AI PICK</span><span class="muted">${esc(fmtDay(pick.at))} · ${esc(fmtClock(pick.at))}</span></div>
          <h3>${esc(pick.title || 'A video on YouTube')}</h3>
          <p class="muted">${esc(pick.channel || '')} · ${esc(fmtCount(pick.views || 0))} views · “${esc(pick.topic || '')}”</p>
          <ul class="reasons"><li>${esc(pick.reason || '')}</li></ul>
          <div class="actions"><a class="chip" href="${esc('https://www.youtube.com/watch?v=' + pick.videoId)}" target="_blank" rel="noopener">OPEN IT ON YOUTUBE ↗</a></div>
        </div>
      </article>`);
    }
    const series = storySeries(state.channel);
    parts.push('<div class="note" style="margin-top:14px">Story so far: <b>' + esc(series.name) + '</b> — '
      + (series.parts.length
        ? series.parts.length + ' part' + (series.parts.length === 1 ? '' : 's') + ' made, part ' + series.next + ' is next.'
        : 'part 1 is next.') + '</div>');
    if (series.parts.length) {
      parts.push('<div class="stack">' + series.parts.slice(-4).map(part => '<div class="step"><b>' + esc(String(part.n)) + '</b><span>'
        + esc(truncate(part.summary || part.title || '', 92)) + '</span></div>').join('') + '</div>'
        + '<div class="actions"><button class="chip" type="button" data-act="story-reset">START A NEW STORY</button></div>');
    }
    box.innerHTML = parts.join('');
  }

  let ticking = false;
  function tick() {
    updateCountdowns();
    liveTick();
    autoTick();
    if (ticking || !state.channel.running) return;
    const due = state.items.filter(i => i.status === 'scheduled' && i.scheduledAt && new Date(i.scheduledAt).getTime() <= Date.now());
    if (!due.length) return;
    ticking = true;
    Promise.all(due.map(dispatch)).finally(() => { ticking = false; });
  }

  /* ------------------------------------------------------------------ *
   *  Live pilot — watch a live stream and cut the moment as it happens
   * ------------------------------------------------------------------ */
  let ytApiState = 'idle';
  let ytApiQueue = [];
  let ytPlayer = null;
  let liveMounting = false;
  let liveCutting = false;

  function onYtApi(fn) {
    if (window.YT && window.YT.Player) { fn(); return; }
    ytApiQueue.push(fn);
    if (ytApiState !== 'idle') return;
    ytApiState = 'loading';
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function () {
      if (typeof previous === 'function') { try { previous(); } catch (err) { /* ignore */ } }
      ytApiState = 'ready';
      ytApiQueue.splice(0).forEach(cb => { try { cb(); } catch (err) { /* ignore */ } });
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => { ytApiState = 'failed'; };
    document.head.appendChild(script);
  }

  function liveHint(text) {
    const el = $('#liveHint');
    if (!el) return;
    el.textContent = text || '';
    el.hidden = !text;
  }

  function liveFail(message) {
    state.channel.live.lastError = message;
    save();
    renderLive();
  }

  function destroyLivePlayer() {
    if (ytPlayer && typeof ytPlayer.destroy === 'function') {
      try { ytPlayer.destroy(); } catch (err) { /* ignore */ }
    }
    ytPlayer = null;
    liveMounting = false;
    const frame = $('#liveFrame');
    if (frame) { frame.hidden = true; frame.innerHTML = ''; }
    liveHint('');
  }

  function mountLive(videoId) {
    const frame = $('#liveFrame');
    if (!frame) return;
    destroyLivePlayer();
    frame.hidden = false;
    frame.innerHTML = '<div id="livePlayerHost"></div>';
    liveMounting = true;
    onYtApi(() => {
      liveMounting = false;
      if (!$('#livePlayerHost')) return;
      if (ytApiState === 'failed') { liveFail('The live player could not load. Open the hosted link and try again.'); return; }
      try {
        ytPlayer = new window.YT.Player($('#livePlayerHost'), {
          videoId,
          playerVars: { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1, iv_load_policy: 3 },
          events: {
            onReady: ev => {
              try { ev.target.playVideo(); } catch (err) { /* ignore */ }
              liveHint('Press play in the player if the stream does not start on its own.');
            },
            onStateChange: ev => {
              const st = ev && ev.data;
              if (st === 1) liveHint('');
              else if (st === 3) liveHint('Buffering…');
              else if (st === 0) liveHint('The stream ended. The player shows the recording now — you can still cut from it.');
              else liveHint('Press play in the player to keep the clock in step with the picture.');
            },
            onError: ev => liveFail('YouTube cannot play this stream here (player error ' + (ev && ev.data) + '). If it is private or age-restricted, open it on YouTube first.'),
          },
        });
      } catch (err) {
        liveFail('The live player could not start in this browser.');
      }
    });
  }

  function liveNowSec() {
    const live = state.channel.live;
    if (ytPlayer && typeof ytPlayer.getCurrentTime === 'function') {
      let t = 0;
      try { t = Number(ytPlayer.getCurrentTime()) || 0; } catch (err) { t = 0; }
      if (t > 0) return Math.round(t);
    }
    if (live.actualStartAt) {
      const edge = (Date.now() - new Date(live.actualStartAt).getTime()) / 1000;
      if (edge > 0) return Math.round(edge);
    }
    const watched = live.startedAt ? (Date.now() - new Date(live.startedAt).getTime()) / 1000 : 0;
    return Math.max(0, Math.round(watched + (Number(live.offsetSec) || 0)));
  }

  // The pilot never records the stream, so it reads what the audience does — the live
  // viewer count and the live chat — and cuts when they suddenly react.
  const CHAT_FUNNY = /(lol|lmao|lmfao|haha|hehe|😂|🤣|funny|joke|meme|bwah)/i;
  const CHAT_HYPE = /(no way|wtf|omg|oh my god|insane|crazy|unreal|clip this|clip that|chills|goosebumps|wow|🔥|💀|😭)/i;
  let livePolling = false;

  async function liveToken() {
    const yt = ytState();
    if (!yt.accessToken) return '';
    if (Date.now() < (Number(yt.expiresAt) || 0) - 30000) return yt.accessToken;
    if (!yt.refreshToken) return '';
    return ytToken();
  }

  function liveSpike(samples) {
    if (!Array.isArray(samples) || samples.length < 4) return null;
    const latest = Number(samples[samples.length - 1].v) || 0;
    const older = samples.slice(0, -2).slice(-10).map(s => Number(s.v) || 0).filter(v => v > 0);
    if (!older.length) return null;
    const base = older.reduce((a, b) => a + b, 0) / older.length;
    if (!base || latest < 6) return null;
    const jump = latest / base;
    if (latest - base < 8 || jump < 1.3) return null;
    return {
      why: `live viewers jumped from about ${Math.round(base)} to ${latest}`,
      score: clamp(58 + Math.round((jump - 1.3) * 70) + Math.min(10, Math.round((latest - base) / 80)), 55, 96),
    };
  }

  async function livePoll() {
    const live = state.channel.live;
    if (!live.startedAt || !live.videoId) return;
    if (livePolling) return;
    if (Date.now() - (Number(live.lastPollAt) || 0) < Math.max(5, Number(live.pollSec) || 10) * 1000) return;
    const token = await liveToken();
    if (!token) {
      live.lastPollError = 'Connect YouTube in Settings so it can watch the stream’s viewers and live chat.';
      save();
      renderLive();
      return;
    }
    live.lastPollAt = Date.now();
    livePolling = true;
    try {
      const res = await fetch('https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,liveStreamingDetails&id=' + encodeURIComponent(live.videoId), {
        headers: { Authorization: 'Bearer ' + token },
      });
      const data = await res.json();
      if (!res.ok) throw new Error((data && data.error && data.error.message) || ('YouTube responded ' + res.status));
      const v = (data.items || [])[0];
      if (!v) throw new Error('YouTube does not know that stream.');
      const det = v.liveStreamingDetails || {};
      const snip = v.snippet || {};
      live.broadcast = snip.liveBroadcastContent || '';
      live.title = snip.title || live.title;
      live.channel = snip.channelTitle || live.channel;
      if (det.actualStartTime) live.actualStartAt = det.actualStartTime;
      if (det.activeLiveChatId) live.chatId = det.activeLiveChatId;
      live.viewers = Number(det.concurrentViewers) || 0;
      live.peakViewers = Math.max(Number(live.peakViewers) || 0, live.viewers);
      live.lastPollError = '';

      const samples = (Array.isArray(live.samples) ? live.samples : []).concat([{ at: Date.now(), v: live.viewers }]).slice(-40);
      live.samples = samples;
      const spike = liveSpike(samples);
      save();
      renderLive();
      if (live.chatId) await liveChatPoll(token);
      if (spike) liveMoment(spike);
    } catch (err) {
      live.lastPollError = err && err.message ? err.message : String(err);
      save();
      renderLive();
    } finally {
      livePolling = false;
    }
  }

  async function liveChatPoll(token) {
    const live = state.channel.live;
    if (!live.chatId) return;
    if (Date.now() < (Number(live.chatNextAt) || 0)) return;
    const params = new URLSearchParams({ liveChatId: live.chatId, part: 'snippet,authorDetails', maxResults: '2000' });
    if (live.chatToken) params.set('pageToken', live.chatToken);
    let data = null;
    try {
      const res = await fetch('https://www.googleapis.com/youtube/v3/liveChat/messages?' + params.toString(), {
        headers: { Authorization: 'Bearer ' + token },
      });
      data = await res.json();
      if (!res.ok) throw new Error((data && data.error && data.error.message) || ('live chat responded ' + res.status));
    } catch (err) {
      live.chatNextAt = Date.now() + 600000;
      live.chatId = '';
      log('live', '', 'Live chat is not readable for that stream (' + (err && err.message ? err.message : 'error') + ') — watching viewers only.');
      return;
    }
    live.chatToken = data.nextPageToken || '';
    live.chatNextAt = Date.now() + Math.max(15000, Number(data.pollingIntervalMillis) || 5000);
    const lines = (data.items || []).map(m => String((m.snippet || {}).displayMessage || '').trim()).filter(Boolean);
    live.chatCount = lines.length;
    if (!lines.length) return;
    live.chatLines = lines.slice(-8).map(t => truncate(t, 90));
    const funny = lines.filter(t => CHAT_FUNNY.test(t)).length;
    const hype = lines.filter(t => CHAT_HYPE.test(t)).length;
    const need = clamp(Math.round((Number(live.viewers) || 0) * 0.02), 6, 30);
    if (lines.length >= need && funny + hype >= 2) {
      liveMoment({
        why: `${lines.length} chat messages at once, ${funny + hype} reacting${live.chatLines[0] ? ' — “' + truncate(live.chatLines[0], 46) + '”' : ''}`,
        score: clamp(58 + Math.min(18, Math.round((funny + hype) * 2.5)) + Math.min(12, Math.round((lines.length / need) * 4)), 55, 96),
      });
    }
  }

  function liveMoment(m) {
    const live = state.channel.live;
    if (!m) return;
    if (Date.now() - (Number(live.lastMomentMs) || 0) < 90000) return;
    live.lastMomentMs = Date.now();
    live.moments = (Number(live.moments) || 0) + 1;
    live.lastMoment = m.why + ' · score ' + Math.round(m.score);
    log('live', '', 'Moment spotted while watching: ' + m.why + '.');
    liveCut(true, m);
  }

  function buildCommentary(item, moment) {
    const live = state.channel.live;
    const source = item.source;
    const when = fmtStamp(item.end);
    const why = moment ? moment.why : 'I called it while watching';
    const chat = (Array.isArray(live.chatLines) ? live.chatLines : []).filter(Boolean).slice(-3);
    const spoken = [
      `This is ${source.channel}'s live stream — I am cutting at ${when}, where the moment happens.`,
      `Why this bit: ${why}.`,
      chat.length ? `The chat was saying ${chat.map(t => '“' + t + '”').join(', ')}.` : 'Watch it for yourself — the full stream is linked below.',
      `The take: that is the part of a live stream worth keeping, and ${source.channel} still owns the moment.`,
      `Full stream: ${source.url} at ${when}. Go give ${source.channel} the view.`,
    ];
    return {
      spoken,
      captions: [
        source.channel + ' WAS LIVE',
        truncate(String(moment ? moment.why : 'THE MOMENT AT ' + when).toUpperCase(), 62),
        'AI TAKE · FULL STREAM LINKED',
      ],
    };
  }

  function buildLiveDescription(item, moment) {
    const source = item.source;
    const lines = [item.hook, ''];
    if (item.original) {
      lines.push(`AI voiceover and on-screen text over a moment from ${source.channel}'s live stream — not a re-upload of their stream.`);
      lines.push(`Source, credited: “${source.title}” by ${source.channel}.`);
      lines.push(`The moment: ${fmtStamp(item.start)}–${fmtStamp(item.end)}${moment ? ' — spotted because ' + moment.why : ''}.`);
      lines.push(`Full stream: ${source.url}${source.url.includes('?') ? '&' : '?'}t=${Math.floor(item.start)}s`);
      if (item.commentary) {
        lines.push('', 'What I say over it:');
        item.commentary.spoken.forEach((line, i) => lines.push(`${i + 1}. ${line}`));
      }
    } else {
      lines.push(`Cut live at ${fmtStamp(item.start)}–${fmtStamp(item.end)} from “${source.title}” by ${source.channel}.`);
      lines.push(`Full stream: ${source.url}${source.url.includes('?') ? '&' : '?'}t=${Math.floor(item.start)}s`);
    }
    lines.push('', item.tags.map(t => '#' + String(t).replace(/[^a-z0-9]/gi, '')).join(' '));
    return lines.join('\n').trim();
  }

  /* ------------------------------------------------------------------ *
   *  AI voiceover — a neural voice in this browser, no key, no account
   * ------------------------------------------------------------------ */
  const QUALITY = {
    '720': { label: '720p', note: 'small file, fast', edge: 720, mbps: 6 },
    '1080': { label: '1080p', note: 'Shorts quality, 60fps', edge: 1080, mbps: 16 },
    '1440': { label: '1440p', note: 'sharpest, slowest', edge: 1440, mbps: 30 },
  };

  function clipQuality() {
    return QUALITY[state.channel.quality] ? state.channel.quality : '1080';
  }

  function renderSize(format, quality) {
    const q = QUALITY[quality] || QUALITY['1080'];
    if (format === '16:9') return { w: Math.round(q.edge * 16 / 9), h: q.edge };
    if (format === '1:1') return { w: q.edge, h: q.edge };
    return { w: q.edge, h: Math.round(q.edge * 16 / 9) };
  }

  function renderQuality() {
    const boxes = [$('#aiQuality'), $('#ideaQuality')].filter(Boolean);
    if (!boxes.length) return;
    const format = state.channel.format;
    const cur = clipQuality();
    const size = renderSize(format, cur);
    const html = Object.keys(QUALITY).map(key => {
      const s = renderSize(format, key);
      return `<button type="button" class="q${key === cur ? ' on' : ''}" data-act="quality" data-quality="${key}">${esc(QUALITY[key].label)}<span>${s.w}×${s.h}</span></button>`;
    }).join('') + `<p class="voice-note">${size.w} × ${size.h} · about ${(QUALITY[cur].mbps * 10 / 8).toFixed(0)} MB per 10 seconds — ${esc(QUALITY[cur].note)}. Higher quality takes longer to render.</p>`;
    boxes.forEach(box => { box.innerHTML = html; });
  }

  const AI_VOICE = 'en_US-hfc_female-medium';
  // Only the voices worth hearing: the clearest English ones, best first.
  // Anything else the voice engine offers is left out of the picker.
  const AI_VOICE_BEST = [
    'en_US-hfc_female-medium',
    'en_US-hfc_male-medium',
    'en_US-amy-medium',
    'en_US-lessac-high',
    'en_US-ryan-high',
    'en_GB-jenny_dioco-medium',
    'en_GB-alan-medium',
  ];
  const AI_MODULE = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/vits-web@1/+esm';
  let aiLib = null;
  let aiLibTried = false;
  let aiVoices = [];
  let aiPicked = null;
  let aiPlaying = null;
  let voiceSaved = [];
  let voiceSavedBytes = 0;
  let voiceSaving = false;
  let voiceSaveStopped = false;
  let voiceSaveText = '';
  const aiSamples = new Map();
  const AI_SAMPLE = 'Hi, this is how I sound. Pick me if you like it.';
  let aiRendering = false;
  let aiPreview = null;
  let ideaMade = null;

  function aiVoiceId() {
    return state.channel.live.voiceId || AI_VOICE;
  }

  async function loadAi() {
    if (aiLib) return aiLib;
    if (aiLibTried) return null;
    aiLibTried = true;
    try {
      aiLib = await import(AI_MODULE);
      return aiLib;
    } catch (err) {
      aiLib = null;
      log('failed', '', 'The AI voice could not load: ' + (err && err.message ? err.message : String(err)));
      return null;
    }
  }

  function aiVoiceLabel(v) {
    const lang = v.language || {};
    const place = lang.country_english || (lang.code || '').split('_')[1] || lang.name_english || '';
    return String(v.name || v.key) + (place ? ' · ' + place : '') + (v.quality ? ' · ' + v.quality : '');
  }

  function voiceByKey(key) {
    return aiVoices.find(v => v.key === key) || null;
  }

  function voiceBoxes() {
    return [$('#aiVoices'), $('#ideaVoices')].filter(Boolean);
  }

  function voiceBytes(v) {
    if (!v || !v.files) return 0;
    return Object.values(v.files).reduce((sum, f) => sum + (Number(f && f.size_bytes) || 0), 0);
  }

  function fmtMb(bytes) {
    return bytes >= 1073741824 ? (bytes / 1073741824).toFixed(1) + ' GB' : Math.max(1, Math.round(bytes / 1048576)) + ' MB';
  }

  function setVoiceStatus(text) {
    voiceSaveText = text;
    $$('[data-voice-save]').forEach(el => { el.textContent = text; });
  }

  function voiceSaveLine() {
    if (voiceSaving) return voiceSaveText || 'Saving the voices…';
    const total = aiVoices.reduce((sum, v) => sum + voiceBytes(v), 0);
    if (!voiceSaved.length) return aiVoices.length + ' voices · ' + fmtMb(total) + ' to keep all of them on this device.';
    if (voiceSaved.length >= aiVoices.length) return 'All ' + aiVoices.length + ' voices are stored here — ' + fmtMb(voiceSavedBytes) + ' on this device, none will download again.';
    return voiceSaved.length + ' of ' + aiVoices.length + ' saved · ' + fmtMb(voiceSavedBytes) + ' used here · ' + fmtMb(total) + ' for all.';
  }

  function renderVoices() {
    const boxes = voiceBoxes();
    if (!boxes.length) return;
    const inUse = aiVoiceId();
    const picked = aiPicked || inUse;
    const pickedLabel = picked === inUse ? 'THIS VOICE' : (aiVoiceLabel(voiceByKey(picked) || {}) || 'THIS VOICE');
    const rows = aiVoices.map(v => {
      const label = aiVoiceLabel(v);
      const playing = aiPlaying === v.key;
      return `<div class="voice-row${v.key === picked ? ' pick' : ''}${v.key === inUse ? ' sel' : ''}">
        <button type="button" class="voice-pick" data-act="voice-pick" data-voice="${esc(v.key)}">${esc(label)}${v.key === inUse ? '<span class="voice-tag">IN USE</span>' : ''}${voiceSaved.includes(v.key) ? '<span class="voice-tag saved">SAVED</span>' : ''}</button>
        <button type="button" class="voice-hear" data-act="voice-hear" data-voice="${esc(v.key)}">${playing ? 'PLAYING…' : 'HEAR'}</button>
      </div>`;
    }).join('') + `<div class="voice-confirm"><button type="button" class="go" data-act="voice-use" ${picked === inUse ? 'disabled' : ''}>USE ${esc(pickedLabel)}</button>
      <span class="voice-note">${picked === inUse ? 'This voice narrates everything — hear another, then use it.' : 'Hear it first, then use it — the Editor and the idea tool switch together.'}</span></div>`;
    const removeLabel = !voiceSaved.length ? 'REMOVE SAVED VOICES'
      : voiceSaved.length === 1 ? 'REMOVE THE SAVED VOICE (' + fmtMb(voiceSavedBytes) + ')'
      : 'REMOVE ' + voiceSaved.length + ' SAVED VOICES (' + fmtMb(voiceSavedBytes) + ')';
    const saveRow = `<div class="voice-save"><button type="button" class="chip" data-act="voice-save-all" ${voiceSaving ? 'disabled' : ''}>${voiceSaving ? 'SAVING…' : 'SAVE ALL VOICES ON THIS DEVICE'}</button>
      <button type="button" class="chip" data-act="voice-save-stop" ${voiceSaving ? '' : 'disabled'}>STOP</button>
      <button type="button" class="chip danger" data-act="voice-save-remove" ${voiceSaving || !voiceSaved.length ? 'disabled' : ''}>${esc(removeLabel)}</button>
      <span class="voice-note" data-voice-save>${esc(voiceSaveLine())}</span></div>`;
    const html = rows + saveRow;
    boxes.forEach(box => { box.innerHTML = html; });
  }

  async function savedVoiceInfo() {
    const root = await navigator.storage.getDirectory();
    const keys = [];
    let bytes = 0;
    const walk = async (dir, depth) => {
      if (depth > 5) return;
      for await (const [name, handle] of dir.entries()) {
        if (handle.kind === 'directory') { await walk(handle, depth + 1); continue; }
        try { const file = await handle.getFile(); bytes += file.size || 0; } catch (err) { /* ignore */ }
        if (name.endsWith('.onnx')) keys.push(name.slice(0, -5));
      }
    };
    await walk(await root.getDirectoryHandle('piper', { create: true }), 0);
    return { keys, bytes };
  }

  async function loadVoiceSaved() {
    try {
      const info = await savedVoiceInfo();
      voiceSaved = info.keys;
      voiceSavedBytes = info.bytes;
      renderVoices();
    } catch (err) { voiceSaved = []; voiceSavedBytes = 0; }
  }

  async function removeSavedVoices() {
    if (voiceSaving || !voiceSaved.length) return;
    const before = voiceSavedBytes;
    const keys = voiceSaved.slice();
    const ok = window.confirm('Delete ' + keys.length + ' saved voices (' + fmtMb(before) + ') from this device? Your clips, schedule and settings stay.');
    if (!ok) return;
    const lib = await loadAi();
    if (lib && lib.remove) {
      for (const key of keys) {
        try { await lib.remove(key); } catch (err) { /* try the next one */ }
      }
    }
    await loadVoiceSaved();
    renderVoices();
    toast(voiceSaved.length
      ? 'Removed ' + (keys.length - voiceSaved.length) + ' of ' + keys.length + ' voices — the rest stayed.'
      : 'Freed ' + fmtMb(before) + ' — your clips, schedule and settings stayed.');
  }

  async function saveAllVoices() {
    const lib = await loadAi();
    if (!lib) { toast('The voices need the hosted link and a network once.'); return; }
    if (voiceSaving) return;
    const pending = aiVoices.filter(v => !voiceSaved.includes(v.key));
    if (!pending.length) { toast('Every voice is already on this device.'); return; }
    const bytes = pending.reduce((sum, v) => sum + voiceBytes(v), 0);
    const ok = window.confirm('Save ' + pending.length + ' voices (about ' + fmtMb(bytes) + ') on this device? They are then stored here and never downloaded again.');
    if (!ok) return;
    voiceSaving = true;
    voiceSaveStopped = false;
    setVoiceStatus('Starting…');
    renderVoices();
    let done = 0;
    let failed = 0;
    for (let i = 0; i < pending.length; i++) {
      if (voiceSaveStopped) break;
      const v = pending[i];
      setVoiceStatus('Saving ' + v.name + ' — ' + (i + 1) + ' of ' + pending.length + '…');
      try {
        await lib.download(v.key, p => {
          if (p && p.total) setVoiceStatus('Saving ' + v.name + ' — ' + (i + 1) + ' of ' + pending.length + ' · ' + Math.round(p.loaded / p.total * 100) + '%');
        });
        voiceSaved = voiceSaved.concat([v.key]);
        done++;
        renderVoices();
      } catch (err) {
        failed++;
      }
    }
    voiceSaving = false;
    voiceSaveText = '';
    await loadVoiceSaved();
    renderVoices();
    toast(voiceSaveStopped ? 'Stopped — ' + voiceSaved.length + ' saved.' : failed ? 'Saved ' + done + ' voices, ' + failed + ' failed.' : 'All voices saved on this device ✓');
  }

  async function loadAiVoices() {
    const boxes = voiceBoxes();
    if (!boxes.length) return;
    const lib = await loadAi();
    if (!lib) {
      boxes.forEach(box => { box.innerHTML = '<p class="voice-note">The voice list needs the hosted link and a network once.</p>'; });
      return;
    }
    try {
      const list = await lib.voices();
      const all = (Array.isArray(list) ? list : Object.values(list)).filter(v => v && v.key);
      const english = all.filter(v => /^en_/.test(v.key));
      const good = english.filter(v => /(medium|high)/.test(v.key));
      const best = AI_VOICE_BEST.map(key => all.find(v => v.key === key)).filter(Boolean);
      aiVoices = best.length ? best : (good.length ? good : english.length ? english : all).slice(0, 40);
      const current = aiVoiceId();
      if (aiVoices.length && !aiVoices.some(v => v.key === current)) {
        state.channel.live.voiceId = aiVoices[0].key;
        save();
      }
      renderVoices();
      loadVoiceSaved();
    } catch (err) {
      boxes.forEach(box => { box.innerHTML = '<p class="voice-note">Could not list the voices — open the hosted link with a network, then reload.</p>'; });
    }
  }

  async function voiceHear(key) {
    const voice = key || aiVoiceId();
    if (aiPlaying === voice) return;
    const lib = await loadAi();
    if (!lib) { toast('The AI voice could not load — open the hosted link with a network.'); return; }
    let url = aiSamples.get(voice);
    if (!url) {
      aiPlaying = voice;
      renderVoices();
      try {
        const wav = await lib.predict({ text: AI_SAMPLE, voiceId: voice });
        url = URL.createObjectURL(wav);
        aiSamples.set(voice, url);
      } catch (err) {
        aiPlaying = null;
        renderVoices();
        toast('That voice would not play: ' + (err && err.message ? err.message : String(err)));
        return;
      }
    }
    const audio = new Audio(url);
    aiPlaying = voice;
    renderVoices();
    const stop = () => { if (aiPlaying === voice) { aiPlaying = null; renderVoices(); } };
    audio.onended = stop;
    audio.onerror = stop;
    audio.play().catch(stop);
  }

  function voiceUse() {
    if (!aiPicked || aiPicked === aiVoiceId()) return;
    const label = aiVoiceLabel(voiceByKey(aiPicked) || {});
    state.channel.live.voiceId = aiPicked;
    aiPicked = null;
    save();
    renderVoices();
    toast('Voice set' + (label ? ' — ' + label : '') + '. Every clip will use it.');
  }

  async function aiHear() {
    const item = byId(editorId);
    const text = item && item.commentary ? item.commentary.spoken.join(' ') : '';
    if (!text) { toast('Pick an original clip in the Editor first.'); return; }
    const box = $('#aiStatus');
    if (box) { box.classList.add('show'); box.textContent = 'Loading the AI voice…'; }
    const lib = await loadAi();
    if (!lib) { if (box) box.textContent = 'The AI voice could not load. Open the hosted link with a network, then try again.'; return; }
    try {
      const wav = await lib.predict({ text, voiceId: aiPicked || aiVoiceId() }, p => {
        if (box && p && p.total) box.textContent = 'Downloading the voice model once — ' + Math.round((p.loaded / p.total) * 100) + '%.';
      });
      const url = URL.createObjectURL(wav);
      const audio = new Audio(url);
      if (box) box.textContent = 'Playing the AI voice…';
      audio.onended = () => { if (box) box.textContent = 'That is the AI voice — press MAKE THE AI CLIP to render the whole thing.'; URL.revokeObjectURL(url); };
      audio.play().catch(() => { if (box) box.textContent = 'The browser blocked the sound — press play in the player bar.'; });
    } catch (err) {
      if (box) box.textContent = 'The AI voice failed: ' + (err && err.message ? err.message : String(err));
    }
  }

  function wrapDraw(g, text, x, y, maxW, lineH, maxLines) {
    const words = String(text).split(/\s+/).filter(Boolean);
    let line = '';
    let used = 0;
    for (let i = 0; i < words.length; i++) {
      const next = line ? line + ' ' + words[i] : words[i];
      if (g.measureText(next).width > maxW && line) {
        g.fillText(line, x, y + used * lineH);
        used++;
        if (used >= maxLines) return used;
        line = words[i];
      } else {
        line = next;
      }
    }
    if (line && used < maxLines) { g.fillText(line, x, y + used * lineH); used++; }
    return used;
  }

  // Lays words out inside a width, so a frame can show them one by one.
  function wrapWords(g, text, maxW, lineH) {
    const words = String(text).split(/\s+/).filter(Boolean);
    const rows = [];
    let row = { words: [], width: 0 };
    for (const word of words) {
      const wide = g.measureText(word + ' ').width;
      if (row.width + wide > maxW && row.words.length) {
        rows.push(row);
        row = { words: [], width: 0 };
      }
      row.words.push({ word, x: row.width });
      row.width += wide;
    }
    if (row.words.length) rows.push(row);
    const out = [];
    rows.forEach((r, ri) => {
      r.words.forEach(word => out.push({ word: word.word, x: word.x, y: ri * lineH }));
    });
    return out;
  }

  function frameRoundBox(g, x, y, wid, hei, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + wid, y, x + wid, y + hei, r);
    g.arcTo(x + wid, y + hei, x, y + hei, r);
    g.arcTo(x, y + hei, x, y, r);
    g.arcTo(x, y, x + wid, y, r);
    g.closePath();
  }

  // ---- A small 3D engine, written here so the app needs nothing installed ----
  function p3(x, y, z) { return { x, y, z }; }
  function pAdd(a, b) { return p3(a.x + b.x, a.y + b.y, a.z + b.z); }
  function pSub(a, b) { return p3(a.x - b.x, a.y - b.y, a.z - b.z); }
  function pMul(a, k) { return p3(a.x * k, a.y * k, a.z * k); }
  function pDot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  function pCross(a, b) { return p3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
  function pNorm(a) { const l = Math.hypot(a.x, a.y, a.z) || 1; return p3(a.x / l, a.y / l, a.z / l); }
  function rotXv(v, a) { const c = Math.cos(a), s = Math.sin(a); return p3(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
  function rotYv(v, a) { const c = Math.cos(a), s = Math.sin(a); return p3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
  function rotZv(v, a) { const c = Math.cos(a), s = Math.sin(a); return p3(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }

  function shotCamera(eye, look, w, h, fov) {
    const forward = pNorm(pSub(look, eye));
    const right = pNorm(pCross(forward, p3(0, 1, 0)));
    const up = pCross(right, forward);
    return { eye, forward, right, up, focal: (h / 2) / Math.tan((fov * Math.PI) / 360), cx: w / 2, cy: h / 2 };
  }

  function shotPoint(cam, p) {
    const d = pSub(p, cam.eye);
    const z = pDot(d, cam.forward);
    if (z < 0.06) return null;
    return { x: cam.cx + (pDot(d, cam.right) / z) * cam.focal, y: cam.cy - (pDot(d, cam.up) / z) * cam.focal, z };
  }

  const shadeCache = new Map();
  function shadeHex(hex, k) {
    const key = String(hex) + '|' + Math.round(k * 64);
    const hit = shadeCache.get(key);
    if (hit) return hit;
    const n = parseInt(String(hex).replace('#', ''), 16);
    const r = Math.min(255, Math.round(((n >> 16) & 255) * k));
    const g = Math.min(255, Math.round(((n >> 8) & 255) * k));
    const b = Math.min(255, Math.round((n & 255) * k));
    const out = 'rgb(' + r + ',' + g + ',' + b + ')';
    if (shadeCache.size > 6000) shadeCache.clear();
    shadeCache.set(key, out);
    return out;
  }

  const SHOT_LIGHT = pNorm(p3(-0.42, 0.86, 0.52));
  function shotFace(scene, cam, points, color, k, alpha, normal) {
    const flat = [];
    let depth = 0;
    for (const p of points) {
      const q = shotPoint(cam, p);
      if (!q) return;
      flat.push(q);
      depth += q.z;
    }
    const middle = depth / points.length;
    let light = k == null ? 1 : k;
    if (normal) {
      const n = pNorm(normal);
      let at = p3(0, 0, 0);
      for (const p of points) at = pAdd(at, p);
      at = pMul(at, 1 / points.length);
      const diff = Math.max(0, pDot(n, SHOT_LIGHT));
      const view = pNorm(pSub(cam.eye, at));
      const rim = Math.pow(1 - Math.abs(pDot(n, view)), 2) * 0.24;
      light = 0.56 + diff * 0.52 + rim;
    }
    const level = Math.min(1.32, light);
    scene.push({
      points: flat,
      depth: middle,
      color: shadeHex(color, level),
      edge: shadeHex(color, level * 0.58),
      alpha: alpha == null ? 1 : alpha,
    });
  }

  // One box: centre, size, and a turn round each axis (x first, then y, then z).
  function shotBox(scene, cam, center, size, turn, color) {
    const hx = size.x / 2, hy = size.y / 2, hz = size.z / 2;
    const spots = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
    const corners = spots.map(s => {
      let v = p3(hx * s[0], hy * s[1], hz * s[2]);
      v = rotXv(v, turn.x || 0);
      v = rotYv(v, turn.y || 0);
      v = rotZv(v, turn.z || 0);
      return pAdd(center, v);
    });
    const axis = (x, y, z) => {
      let v = p3(x, y, z);
      v = rotXv(v, turn.x || 0);
      v = rotYv(v, turn.y || 0);
      v = rotZv(v, turn.z || 0);
      return v;
    };
    shotFace(scene, cam, [corners[3], corners[2], corners[6], corners[7]], color, 1, 1, axis(0, 1, 0));
    shotFace(scene, cam, [corners[4], corners[5], corners[6], corners[7]], color, 1, 1, axis(0, 0, 1));
    shotFace(scene, cam, [corners[0], corners[1], corners[2], corners[3]], color, 1, 1, axis(0, -1, 0));
    shotFace(scene, cam, [corners[0], corners[3], corners[7], corners[4]], color, 1, 1, axis(-1, 0, 0));
    shotFace(scene, cam, [corners[1], corners[5], corners[6], corners[2]], color, 1, 1, axis(1, 0, 0));
    shotFace(scene, cam, [corners[0], corners[4], corners[5], corners[1]], color, 1, 1, axis(0, 0, -1));
  }

  function shotEncode(scene, g, alpha) {
    scene.sort((a, b) => b.depth - a.depth);
    for (const face of scene) {
      g.beginPath();
      g.moveTo(face.points[0].x, face.points[0].y);
      for (let i = 1; i < face.points.length; i++) g.lineTo(face.points[i].x, face.points[i].y);
      g.closePath();
      g.globalAlpha = (face.alpha == null ? 1 : face.alpha) * (alpha == null ? 1 : alpha);
      g.fillStyle = face.color;
      g.fill();
      g.strokeStyle = face.edge || face.color;
      g.lineWidth = 1.25;
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  function storyEmotion(text) {
    const line = String(text || '').toLowerCase();
    if (/(haha|lol|laugh|fun|love|great|best|yay|happy|nice|yes)/.test(line)) return 'happy';
    if (/(stop|no!|angry|mad|hate|never|don't)/.test(line)) return 'angry';
    if (/(what|whoa|wow|really|!!|\?\?)/.test(line)) return 'surprised';
    if (/(sad|sorry|cry|miss|alone|broke)/.test(line)) return 'sad';
    if (/(teleport|fail|wrong|lost|crash|died|oops|why|help)/.test(line)) return 'worried';
    return 'neutral';
  }

  // A blocky character with joints: it walks, turns, looks and feels.
  // A blocky person, not a stack of boxes: neck, shoulders, hands, shoes,
  // ears, hair, eyes with a catch-light, brows and a mouth that talks.
  function storyFigure(scene, cam, who) {
    const face = who.turn || 0;
    const swing = who.swing || 0;
    const base = p3(who.x, who.bob || 0, who.z || 0);
    const part = (pivot, offset, rot, size, color) => {
      let off = rotXv(offset, rot.x || 0);
      off = rotYv(off, rot.y || 0);
      off = rotZv(off, rot.z || 0);
      off = rotYv(off, face);
      const root = rotYv(pivot, face);
      const center = pAdd(pAdd(base, root), off);
      shotBox(scene, cam, center, size, { x: rot.x || 0, y: (rot.y || 0) + face, z: rot.z || 0 }, color);
      return center;
    };
    const shirt = who.shirt, skin = who.skin;
    const hair = who.hair || '#1a222d';
    const stride = swing * (0.45 + 0.5 * (who.walk || 0));
    const legs = -stride;
    const kneeL = Math.max(0, stride) * 0.2;
    const kneeR = Math.max(0, -stride) * 0.2;
    const breath = Math.sin((who.time || 0) * 1.7 + (who.phase || 0)) * 0.012;
    const moodNow = who.emotion || 'neutral';
    const hunch = moodNow === 'sad' ? 0.06 : moodNow === 'worried' || moodNow === 'angry' ? 0.035 : 0;
    part(p3(-0.18, 0.95, 0), p3(0, -0.42, 0), { x: legs, y: 0, z: 0 }, p3(0.22, 0.82, 0.24), '#26313f');
    part(p3(0.18, 0.95, 0), p3(0, -0.42, 0), { x: -legs, y: 0, z: 0 }, p3(0.22, 0.82, 0.24), '#26313f');
    part(p3(-0.18, 0.16 + kneeL, 0.06 + stride * 0.2), p3(0, 0, 0), { x: legs * 0.6, y: 0, z: 0 }, p3(0.28, 0.17, 0.46), '#131b24');
    part(p3(0.18, 0.16 + kneeR, 0.06 - stride * 0.2), p3(0, 0, 0), { x: -legs * 0.6, y: 0, z: 0 }, p3(0.28, 0.17, 0.46), '#131b24');
    part(p3(0, 0.98, 0), p3(0, -0.02, 0), { x: (who.lean || 0) + hunch, y: 0, z: 0 }, p3(0.7, 0.98 * (1 + breath), 0.4), shirt);
    part(p3(0, 1.06, 0.01), p3(0, 0, 0), { x: 0, y: 0, z: 0 }, p3(0.72, 0.26, 0.42), '#2c3949');
    part(p3(0, 1.46, 0), p3(0, 0, 0), { x: 0, y: 0, z: 0 }, p3(0.22, 0.16, 0.24), skin);
    part(p3(-0.44, 1.4, 0), p3(0, -0.32, 0), { x: swing * 0.8 - (who.arm || 0), y: 0, z: 0 }, p3(0.18, 0.64, 0.2), shirt);
    part(p3(0.44, 1.4, 0), p3(0, -0.32, 0), { x: -swing * 0.8 + (who.arm || 0), y: 0, z: 0 }, p3(0.18, 0.64, 0.2), shirt);
    part(p3(-0.44, 1.08, 0), p3(0, 0, 0), { x: swing * 0.8 - (who.arm || 0), y: 0, z: 0 }, p3(0.17, 0.17, 0.19), skin);
    part(p3(0.44, 1.08, 0), p3(0, 0, 0), { x: -swing * 0.8 + (who.arm || 0), y: 0, z: 0 }, p3(0.17, 0.17, 0.19), skin);
    const nod = who.talking ? Math.sin((who.time || 0) * 7) * 0.045 : 0;
    const headRot = {
      x: (who.pitch || 0) + hunch * 0.8 + nod + (moodNow === 'surprised' ? -0.1 : 0),
      y: who.yaw || 0,
      z: moodNow === 'sad' ? 0.12 : moodNow === 'angry' ? -0.07 : Math.sin((who.time || 0) * 0.9) * 0.015,
    };
    const head = part(p3(0, 1.6, 0), p3(0, 0.3, 0), headRot, p3(0.58, 0.58, 0.54), skin);
    const fA = face + (who.yaw || 0);
    const put = (fx, fy, fz, size, color) => {
      const off = rotYv(rotXv(p3(fx, fy, fz), headRot.x), fA);
      shotBox(scene, cam, pAdd(head, off), size, { x: headRot.x, y: fA, z: 0 }, color);
    };
    put(0, 0.3, -0.02, p3(0.62, 0.2, 0.58), hair);
    put(0, 0.12, -0.32, p3(0.56, 0.42, 0.1), hair);
    put(-0.3, 0.04, 0, p3(0.06, 0.14, 0.12), skin);
    put(0.3, 0.04, 0, p3(0.06, 0.14, 0.12), skin);
    const blink = who.blink ? 0.22 : 1;
    put(-0.13, 0.06, 0.28, p3(0.11, 0.1 * blink, 0.03), '#10161e');
    put(0.13, 0.06, 0.28, p3(0.11, 0.1 * blink, 0.03), '#10161e');
    put(-0.125, 0.075, 0.3, p3(0.045, 0.04, 0.02), '#eef7ff');
    put(0.125, 0.075, 0.3, p3(0.045, 0.04, 0.02), '#eef7ff');
    const mood = who.emotion || 'neutral';
    const browUp = mood === 'surprised' ? 0.045 : mood === 'sad' ? -0.015 : 0;
    put(-0.13, 0.18 + browUp, 0.27, p3(0.14, 0.035, 0.03), '#0d131b');
    put(0.13, 0.18 + browUp, 0.27, p3(0.14, 0.035, 0.03), '#0d131b');
    put(0, -0.02, 0.29, p3(0.1, 0.1, 0.08), skin);
    const talk = who.talking ? 0.55 + 0.45 * Math.abs(Math.sin((who.time || 0) * 11)) : 0;
    const open = mood === 'surprised' ? 0.18 : Math.max(0.035, talk * 0.14);
    const wide = mood === 'angry' ? 0.22 : mood === 'sad' ? 0.12 : mood === 'happy' ? 0.2 : 0.16;
    put(0, -0.13, 0.28, p3(wide, open, 0.03), '#0d131b');
  }

  // The room the story happens in: floor with planks, a window with light,
  // a bed, a desk with a screen, a rug, a shelf, a plant, posters and lights.
  function storyRoom(scene, cam) {
    const P = (x, y, z) => p3(x, y, z);
    shotBox(scene, cam, P(0, -0.12, 0), P(9.6, 0.24, 9.6), {}, '#151c25');
    for (let i = -4; i <= 4; i++) shotBox(scene, cam, P(i * 1.05, -0.045, 0), P(0.06, 0.03, 9.6), {}, '#12181f');
    shotBox(scene, cam, P(0, 2.2, -3.1), P(9.6, 4.6, 0.24), {}, '#101720');
    shotBox(scene, cam, P(-4.7, 2.2, 0), P(0.24, 4.6, 9.6), {}, '#121a24');
    shotBox(scene, cam, P(0, 4.5, 0), P(9.6, 0.2, 9.6), {}, '#0d131b');
    shotBox(scene, cam, P(0, 4.4, 0), P(2.6, 0.06, 2.6), {}, '#e8ffc4');
    shotBox(scene, cam, P(-1.6, 2.5, -2.94), P(2.2, 1.5, 0.06), {}, '#ddffae');
    shotBox(scene, cam, P(-1.6, 2.5, -2.99), P(0.08, 1.5, 0.02), {}, '#0b1118');
    shotBox(scene, cam, P(-1.6, 2.5, -2.98), P(2.2, 0.08, 0.02), {}, '#1b2531');
    shotBox(scene, cam, P(-1.6, 3.26, -2.99), P(2.32, 0.1, 0.08), {}, '#1d2733');
    shotBox(scene, cam, P(-1.6, 1.74, -2.99), P(2.32, 0.1, 0.08), {}, '#1d2733');
    shotBox(scene, cam, P(2.4, 0.42, -1.6), P(2.2, 0.85, 2.6), {}, '#2b3644');
    shotBox(scene, cam, P(2.4, 0.88, -1.6), P(2.05, 0.1, 2.4), {}, '#c7ff62');
    shotBox(scene, cam, P(2.4, 0.98, -2.55), P(1.3, 0.3, 0.55), {}, '#eaf7ff');
    shotBox(scene, cam, P(-2.9, 0.62, -2.2), P(1.9, 0.1, 0.9), {}, '#3b4a5e');
    shotBox(scene, cam, P(-2.9, 0.36, -2.2), P(0.12, 0.5, 0.12), {}, '#1d2733');
    shotBox(scene, cam, P(-2.9, 1.18, -2.5), P(1.1, 0.7, 0.07), {}, '#0a111a');
    shotBox(scene, cam, P(-2.9, 1.18, -2.49), P(0.9, 0.5, 0.02), {}, '#68d9ff');
    shotBox(scene, cam, P(-2.9, 0.72, -1.9), P(0.9, 0.04, 0.3), {}, '#202a36');
    shotBox(scene, cam, P(-1.85, 0.4, -1.4), P(0.6, 0.8, 0.6), {}, '#243040');
    shotBox(scene, cam, P(0, 0.005, 0.8), P(3.4, 0.02, 2.4), {}, '#1b2a33');
    shotBox(scene, cam, P(3.9, 2.3, -2.2), P(1.6, 0.12, 0.7), {}, '#39485c');
    shotBox(scene, cam, P(3.9, 1.62, -2.2), P(0.5, 0.4, 0.5), {}, '#2c6e49');
    shotBox(scene, cam, P(3.9, 2.0, -2.2), P(0.72, 0.5, 0.72), {}, '#49a35f');
    shotBox(scene, cam, P(0.6, 2.9, -2.98), P(1.3, 0.9, 0.04), {}, '#c7ff62');
    shotBox(scene, cam, P(-3.5, 0.45, 1.2), P(1.2, 0.9, 2.6), {}, '#2f3a4a');
    shotBox(scene, cam, P(-4.0, 1.0, 1.2), P(0.2, 1.1, 2.6), {}, '#36445a');
    for (let i = 0; i < 7; i++) {
      const glow = P(-3.6 + i * 1.2, 3.62 - Math.sin(i * 1.4) * 0.12, -2.7);
      shotBox(scene, cam, glow, P(0.16, 0.16, 0.16), {}, i % 2 ? '#ffd36b' : '#c7ff62');
    }
    shotBox(scene, cam, P(0, 0.12, -2.97), P(9.6, 0.24, 0.06), {}, '#202a36');
    shotBox(scene, cam, P(-4.66, 0.12, 0), P(0.06, 0.24, 9.6), {}, '#202a36');
    shotFace(scene, cam, [P(-3.6, 0.004, -0.8), P(-1.2, 0.004, -0.8), P(-0.4, 0.004, 1.8), P(-3.2, 0.004, 1.8)], '#d9ffa0', 1, 0.2);
    shotFace(scene, cam, [P(-2.8, 0.004, -0.2), P(-1.2, 0.004, -0.2), P(-0.8, 0.004, 1.2), P(-2.5, 0.004, 1.2)], '#e8ffc6', 1, 0.12);
  }

  // The effects, drawn over the shot: light through the window, dust in it,
  // a lens flare on the close shots, a flash on every cut, a hit on the last
  // line, and grain so the frame reads as footage rather than shapes.
  // The look over the shot: light through the window, dust in it, bloom, a
  // streak on the close shots, a flash on every cut and grain on the frame.
  function storyFx(g, o) {
    const w = o.w, h = o.h, t = o.t;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const x = w * (0.16 + 0.04 * i) + Math.sin(t * 0.31 + i) * w * 0.012;
      const beam = g.createLinearGradient(x, h * 0.1, x + w * 0.3, h * 0.8);
      beam.addColorStop(0, 'rgba(206,255,140,0.12)');
      beam.addColorStop(0.5, 'rgba(206,255,140,0.05)');
      beam.addColorStop(1, 'rgba(206,255,140,0)');
      g.fillStyle = beam;
      g.beginPath();
      g.moveTo(x, h * 0.1);
      g.lineTo(x + w * 0.17, h * 0.1);
      g.lineTo(x + w * 0.4, h * 0.8);
      g.lineTo(x + w * 0.15, h * 0.8);
      g.closePath();
      g.fill();
    }
    for (let i = 0; i < 30; i++) {
      const seed = i * 127.1;
      const dx = (Math.sin(seed) * 0.5 + 0.5) * w + t * (8 + (i % 5) * 4);
      const dy = (Math.cos(seed * 1.7) * 0.5 + 0.5) * h * 0.7 + Math.sin(t * 0.6 + i) * h * 0.015;
      const size = w * (0.0012 + (i % 3) * 0.0006);
      g.fillStyle = 'rgba(232,255,190,' + (0.1 + 0.08 * Math.sin(t * 2 + i)).toFixed(3) + ')';
      g.fillRect(dx % w, dy % (h * 0.7), size, size);
    }
    const bloom = g.createRadialGradient(w * 0.3, h * 0.28, 0, w * 0.3, h * 0.28, w * 0.6);
    bloom.addColorStop(0, 'rgba(206,255,150,0.16)');
    bloom.addColorStop(1, 'rgba(206,255,150,0)');
    g.fillStyle = bloom;
    g.fillRect(0, 0, w, h);
    if (o.kind === 'close' || o.kind === 'over') {
      const streak = g.createLinearGradient(0, h * 0.26, w, h * 0.2);
      streak.addColorStop(0, 'rgba(180,255,140,0)');
      streak.addColorStop(0.5, 'rgba(205,255,175,0.12)');
      streak.addColorStop(1, 'rgba(180,255,140,0)');
      g.fillStyle = streak;
      g.fillRect(0, h * 0.18, w, h * 0.12);
    }
    g.restore();
    const pool = g.createRadialGradient(w * 0.3, h * 0.74, 0, w * 0.3, h * 0.74, w * 0.5);
    pool.addColorStop(0, 'rgba(224,255,180,0.12)');
    pool.addColorStop(1, 'rgba(224,255,180,0)');
    g.fillStyle = pool;
    g.fillRect(0, 0, w, h);
    g.save();
    g.globalCompositeOperation = 'overlay';
    g.globalAlpha = 0.1;
    const pop = g.createLinearGradient(0, 0, w, h);
    pop.addColorStop(0, 'rgba(40,90,120,1)');
    pop.addColorStop(1, 'rgba(150,110,60,1)');
    g.fillStyle = pop;
    g.fillRect(0, 0, w, h);
    g.restore();
    const flash = Math.max((o.cutFlash || 0) * 0.4, (o.hit || 0) * 0.22);
    if (flash > 0.01) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = 'rgba(214,255,180,' + flash.toFixed(3) + ')';
      g.fillRect(0, 0, w, h);
      g.restore();
    }
    if (o.cutFlash > 0.02) {
      g.save();
      g.globalAlpha = Math.min(0.5, o.cutFlash * 0.5);
      g.fillStyle = '#c7ff62';
      g.fillRect(0, 0, w, h * 0.05);
      g.fillRect(0, h * 0.95, w, h * 0.05);
      g.restore();
    }
    for (let i = 0; i < 110; i++) {
      const gx = ((Math.sin(i * 12.99 + t * 6.7) * 43758.5453) % 1 + 1) % 1;
      const gy = ((Math.sin(i * 78.23 + t * 5.1) * 12543.123) % 1 + 1) % 1;
      g.fillStyle = 'rgba(255,255,255,0.045)';
      g.fillRect(gx * w, gy * h, 2, 2);
    }
  }

  function drawAiFrame(g, o) {
    const w = o.w, h = o.h, t = o.t, pad = Math.round(Math.min(w, h) * 0.06);
    let idx = -1;
    for (let i = 0; i < o.starts.length; i++) if (t >= o.starts[i]) idx = i;
    const line = idx >= 0 ? String(o.spoken[idx] || '') : '';
    const since = idx >= 0 ? Math.max(0, t - o.starts[idx]) : 0;
    const story = Array.isArray(o.story) && o.story.length ? o.story : null;
    const beat = story && idx >= 0 ? story[idx] : null;
    const speaker = beat ? (beat.who === 'them' ? 'right' : 'left') : (idx % 2 === 0 ? 'left' : 'right');
    const last = idx >= o.starts.length - 1;
    const walking = Math.max(0, 1 - t / 2.2);
    const step = Math.sin(t * 7.5) * 0.42 * walking;
    const idle = Math.sin(t * 1.6) * 0.07;
    const emotion = beat && beat.emotion ? beat.emotion : storyEmotion(line);
    const action = beat && beat.action ? beat.action : '';
    const lift = action === 'gesture' ? -1.5 : action === 'point' ? -1.25 : -0.9;
    const talking = idx >= 0;
    const blink = Math.sin(t * 1.9) > 0.995;
    const cutFlash = idx >= 0 ? Math.max(0, 1 - since / 0.24) : 0;
    const hit = last && idx >= 0 ? Math.max(0, 1 - since / 0.32) : 0;

    g.fillStyle = '#05080d';
    g.fillRect(0, 0, w, h);
    g.textBaseline = 'top';
    g.textAlign = 'left';

    const leftX = -1.15 - 2.3 * walking;
    const rightX = 1.15 + 2.3 * walking;
    const figures = [
      {
        x: leftX, z: 0, turn: 0.34, shirt: '#c7ff62', skin: '#e8b98f', hair: '#202a36',
        bob: Math.abs(step) * 0.035, swing: speaker === 'left' ? step : idle,
        walk: walking, step, phase: 0.4,
        lean: speaker === 'left' ? 0.06 : 0,
        arm: speaker === 'left' && talking ? lift + Math.sin(t * 6) * 0.2 : 0,
        yaw: speaker === 'left' ? 0.34 : 0.16,
        pitch: speaker === 'left' && talking ? Math.sin(t * 6) * 0.06 : 0,
        time: t, talking: talking && speaker === 'left',
        emotion: speaker === 'left' ? emotion : 'neutral', blink,
      },
      {
        x: rightX, z: 0, turn: -0.34, shirt: '#ff9a62', skin: '#c9926a', hair: '#2c211c',
        bob: Math.abs(step) * 0.035, swing: speaker === 'right' ? -step : -idle,
        walk: walking, step, phase: 2.1,
        lean: speaker === 'right' ? 0.06 : 0,
        arm: speaker === 'right' && talking ? lift + Math.sin(t * 6) * 0.2 : 0,
        yaw: speaker === 'right' ? -0.34 : -0.16,
        pitch: speaker === 'right' && talking ? Math.sin(t * 6) * 0.06 : 0,
        time: t, talking: talking && speaker === 'right',
        emotion: speaker === 'right' ? emotion : 'neutral', blink,
      },
    ];

    const kinds = ['wide', 'medium', 'over', 'low', 'close', 'medium', 'wide'];
    let kind = kinds[idx % kinds.length];
    if (idx >= 0 && last) kind = 'close';
    const sx = speaker === 'left' ? figures[0].x : figures[1].x;
    const lx = speaker === 'left' ? figures[1].x : figures[0].x;
    const fovOf = k => k === 'medium' ? 34 : k === 'close' ? 30 : k === 'over' ? 33 : k === 'low' ? 46 : 42;
    let eye, look, fov;
    if (kind === 'medium') { eye = p3(sx * 0.5 + 0.2, 1.5, 2.6); look = p3(sx, 1.4, 0); }
    else if (kind === 'close') { eye = p3(sx + 0.6, 1.72, 1.5); look = p3(sx, 1.55, 0); }
    else if (kind === 'over') { eye = p3(lx + 0.62, 1.58, 1.0); look = p3(sx, 1.42, 0); }
    else if (kind === 'low') { eye = p3(sx * 0.15 + 0.1, 0.4, 3.3); look = p3(sx * 0.4, 1.5, 0); }
    else { eye = p3(0, 1.58, 4.9); look = p3(0, 1.2, 0); }
    fov = fovOf(kind) + Math.sin(t * 0.55) * 0.3;
    const progress = idx >= 0 ? Math.min(1, since / 3) : Math.min(1, t / 3);
    const ease = p => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
    eye = pAdd(eye, pMul(pSub(look, eye), ease(progress) * 0.14));
    const swayX = Math.sin(t * 0.9) * h * 0.00005 + Math.sin(t * 2.3) * h * 0.00002;
    const swayY = Math.cos(t * 0.8) * h * 0.00003;
    eye = pAdd(eye, p3(swayX, swayY, 0));
    const roll = Math.sin(t * 0.7) * 0.008;
    const cam = shotCamera(eye, look, w, h, fov);

    g.save();
    g.translate(w / 2, h / 2);
    g.rotate(roll);
    g.translate(-w / 2, -h / 2);
    if (hit) g.translate(Math.sin(t * 70) * w * 0.008 * hit, Math.cos(t * 61) * w * 0.005 * hit);
    const scene = [];
    storyRoom(scene, cam);
    storyFigure(scene, cam, figures[0]);
    storyFigure(scene, cam, figures[1]);
    shotEncode(scene, g);
    if (cutFlash > 0.02) {
      g.save();
      g.globalAlpha = 0.3 * cutFlash;
      g.translate(w * 0.045 * cutFlash, 0);
      shotEncode(scene, g);
      g.restore();
    }
    for (const fig of figures) {
      const foot = shotPoint(cam, p3(fig.x, 0.02, fig.z));
      if (!foot) continue;
      const radius = Math.min(w, h) * 0.2 * (3 / Math.max(2, foot.z));
      const shade = g.createRadialGradient(foot.x, foot.y, 0, foot.x, foot.y, radius);
      shade.addColorStop(0, 'rgba(4,7,11,0.5)');
      shade.addColorStop(1, 'rgba(4,7,11,0)');
      g.fillStyle = shade;
      g.save();
      g.translate(foot.x, foot.y);
      g.scale(1, 0.36);
      g.beginPath();
      g.arc(0, 0, radius, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    g.restore();

    const grade = g.createLinearGradient(0, 0, 0, h);
    grade.addColorStop(0, 'rgba(12,24,18,0.18)');
    grade.addColorStop(0.6, 'rgba(6,10,14,0)');
    grade.addColorStop(1, 'rgba(2,4,8,0.46)');
    g.fillStyle = grade;
    g.fillRect(0, 0, w, h);
    storyFx(g, { w, h, t, kind, cutFlash, hit });
    const veil = g.createRadialGradient(w / 2, h * 0.46, w * 0.26, w / 2, h * 0.46, w * 1.05);
    veil.addColorStop(0, 'rgba(0,0,0,0)');
    veil.addColorStop(1, 'rgba(0,0,0,0.6)');
    g.fillStyle = veil;
    g.fillRect(0, 0, w, h);

    if (t < 1.7) {
      const out = Math.min(1, Math.max(0, (t - 0.95) / 0.5));
      g.save();
      g.globalAlpha = 1 - out;
      g.fillStyle = '#05080d';
      g.fillRect(0, 0, w, h);
      const ring = w * (0.14 + 0.015 * Math.sin(t * 7));
      g.strokeStyle = 'rgba(199,255,98,0.7)';
      g.lineWidth = Math.max(2, w * 0.003);
      g.beginPath();
      g.arc(w / 2, h * 0.42, ring, 0, Math.PI * 2);
      g.stroke();
      g.textAlign = 'center';
      g.fillStyle = '#c7ff62';
      g.font = '800 ' + Math.round(w * 0.032) + 'px Inter, Arial, sans-serif';
      g.fillText('CLIPFORGE · STORY', w / 2, h * 0.36);
      g.fillStyle = '#f5f7fa';
      g.font = '900 ' + Math.round(w * 0.07) + 'px Inter, Arial, sans-serif';
      const cardRows = new Map();
      const card = wrapWords(g, o.title, w - pad * 2, Math.round(w * 0.082));
      card.forEach(word => {
        if (!cardRows.has(word.y)) cardRows.set(word.y, []);
        cardRows.get(word.y).push(word);
      });
      cardRows.forEach(row => {
        const lastWord = row[row.length - 1];
        const rowW = lastWord.x + g.measureText(lastWord.word).width;
        const left = (w - rowW) / 2;
        row.forEach(word => g.fillText(word.word, left + word.x, h * 0.53 + word.y));
      });
      g.fillStyle = '#9aa3b0';
      g.font = '600 ' + Math.round(w * 0.026) + 'px Inter, Arial, sans-serif';
      g.fillText('MADE IN THE BROWSER · ' + (o.item.part ? 'PART ' + o.item.part : 'ONE STORY'), w / 2, h * 0.72);
      g.textAlign = 'left';
      g.restore();
    }

    const otherName = o.item && o.item.cast && o.item.cast.them
      ? truncate(String(o.item.cast.them).toUpperCase(), 11)
      : 'GUEST';
    const tags = [[figures[0], 'NOOB'], [figures[1], otherName]];
    g.textAlign = 'center';
    g.font = '800 ' + Math.round(w * 0.028) + 'px Inter, Arial, sans-serif';
    for (const pair of tags) {
      const head = shotPoint(cam, p3(pair[0].x, 2.12 + (pair[0].bob || 0), pair[0].z));
      if (!head) continue;
      const wide = g.measureText(pair[1]).width + w * 0.05;
      const pillX = head.x - wide / 2;
      const pillY = head.y - w * 0.058;
      g.fillStyle = 'rgba(8,12,17,0.9)';
      frameRoundBox(g, pillX, pillY, wide, w * 0.048, w * 0.014);
      g.fill();
      g.strokeStyle = 'rgba(199,255,98,0.45)';
      g.lineWidth = Math.max(1, w * 0.0016);
      frameRoundBox(g, pillX, pillY, wide, w * 0.048, w * 0.014);
      g.stroke();
      g.fillStyle = '#c7ff62';
      g.fillText(pair[1], head.x, pillY + w * 0.009);
    }
    g.textAlign = 'left';

    if (line && o.music) {
      const size = Math.round(w * 0.088);
      g.font = '900 ' + size + 'px Impact, Anton, Arial, sans-serif';
      const words = wrapWords(g, line, w - pad * 1.6, Math.round(w * 0.104));
      const rows = new Map();
      words.forEach((word, i) => {
        if (!rows.has(word.y)) rows.set(word.y, []);
        rows.get(word.y).push({ word, i });
      });
      g.lineJoin = 'round';
      g.lineWidth = Math.max(7, w * 0.015);
      g.shadowColor = 'rgba(0,0,0,0.55)';
      g.shadowBlur = w * 0.02;
      const shown = Math.floor(since * 8);
      rows.forEach(row => {
        const tail = row[row.length - 1];
        const rowW = tail.word.x + g.measureText(tail.word.word).width;
        const left = (w - rowW) / 2;
        row.forEach(item => {
          if (item.i > shown) return;
          const pop = Math.max(0, 1 - (since * 8 - item.i));
          const tilt = Math.sin(item.word.x * 0.01 + item.word.y) * 0.03 * pop;
          const now = item.i === shown;
          g.save();
          g.translate(left + item.word.x, h * 0.075 + item.word.y);
          g.rotate(tilt);
          g.scale(1 + pop * 0.28, 1 + pop * 0.28);
          g.strokeStyle = 'rgba(6,9,14,0.96)';
          g.strokeText(item.word.word, 0, 0);
          g.fillStyle = now ? '#c7ff62' : '#ffffff';
          g.fillText(item.word.word, 0, 0);
          if (now) {
            const wordW = g.measureText(item.word.word).width;
            const part = Math.min(1, Math.max(0, since * 8 - item.i));
            g.fillStyle = '#c7ff62';
            g.fillRect(0, size * 0.98, wordW * part, Math.max(3, w * 0.006));
          }
          g.restore();
        });
      });
      g.shadowBlur = 0;
      g.shadowColor = 'transparent';
    } else if (line) {
      g.font = '700 ' + Math.round(w * 0.036) + 'px Inter, Arial, sans-serif';
      const typed = line.slice(0, Math.max(0, Math.floor(since * 26)));
      const words = wrapWords(g, typed || ' ', w * 0.64, Math.round(w * 0.048));
      const widest = words.reduce((m, word) => Math.max(m, word.x), 0);
      const boxW = Math.min(w - pad * 1.4, Math.max(w * 0.42, widest + w * 0.1));
      const boxH = (words.length ? words[words.length - 1].y : 0) + w * 0.105;
      const boxX = speaker === 'left' ? w * 0.07 : w - boxW - w * 0.07;
      const boxY = h * 0.16;
      g.globalAlpha = Math.min(1, since / 0.25);
      g.fillStyle = '#f6f8fb';
      frameRoundBox(g, boxX, boxY, boxW, boxH, w * 0.03);
      g.fill();
      g.fillStyle = '#0c1017';
      words.forEach(word => g.fillText(word.word, boxX + w * 0.04 + word.x, boxY + w * 0.042 + word.y));
      g.globalAlpha = 1;
    }

    g.fillStyle = '#c7ff62';
    g.font = '800 ' + Math.round(w * 0.024) + 'px Inter, Arial, sans-serif';
    g.fillText('CLIPFORGE STORY' + (o.item.part ? ' · PART ' + o.item.part : '') + ' · ' + (kind === 'wide' ? 'WIDE SHOT' : kind === 'close' ? 'CLOSE UP' : kind === 'over' ? 'OVER THE SHOULDER' : kind === 'low' ? 'LOW ANGLE' : 'MEDIUM SHOT'), pad, pad);

    g.fillStyle = '#f5f7fa';
    g.font = '800 ' + Math.round(w * 0.052) + 'px Inter, Arial, sans-serif';
    const title = wrapWords(g, o.title, w - pad * 2, Math.round(w * 0.06));
    const show = Math.min(1, t) * title.length;
    title.forEach((word, i) => {
      if (i >= show) return;
      const rise = Math.max(0, 1 - (show - i));
      g.globalAlpha = Math.min(1, 1 - rise);
      g.fillText(word.word, pad + word.x, h - h * 0.205 + word.y + rise * h * 0.015);
    });
    g.globalAlpha = 1;

    g.fillStyle = '#7c8390';
    g.font = '600 ' + Math.round(w * 0.022) + 'px Inter, Arial, sans-serif';
    g.fillText(o.item.idea ? 'MADE WITH CLIPFORGE · ' + (o.music ? 'OWN BEAT' : 'AI VOICE') : 'SOURCE · ' + truncate(o.item.source.channel + ' — ' + o.item.source.title, 64), pad, h - h * 0.105);
    g.fillStyle = '#c7ff62';
    g.fillText(o.item.idea ? 'YOUR OWN STORY · NO FOOTAGE USED' : 'FULL STREAM LINKED IN THE POST', pad, h - h * 0.078);

    const barY = h - h * 0.045;
    const barH = Math.max(4, Math.round(h * 0.0035));
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.fillRect(pad, barY, w - pad * 2, barH);
    g.shadowColor = 'rgba(199,255,98,0.7)';
    g.shadowBlur = w * 0.016;
    g.fillStyle = '#c7ff62';
    g.fillRect(pad, barY, (w - pad * 2) * Math.min(1, t / Math.max(1, o.total)), barH);
    g.shadowBlur = 0;
    g.shadowColor = 'transparent';
  }

  // The beat for the story: a kick, a hat and a bass line, made in the browser.
  // The beat for the story: a kick, a snare, hats, a bass line and a pad,
  // all made in the browser at the length the clip needs.
  function musicTrack(ctx, seconds, bpm) {
    const rate = ctx.sampleRate || 44100;
    const len = Math.max(1, Math.ceil(rate * Math.max(1, seconds)));
    const buf = ctx.createBuffer(1, len, rate);
    const data = buf.getChannelData(0);
    const beat = 60 / (bpm || 96);
    const step = beat / 2;
    const bass = [0, 0, 3, 5, 0, -2, 3, 7];
    for (let i = 0; i < len; i++) {
      const t = i / rate;
      let v = 0;
      const kickAt = t % beat;
      if (kickAt < 0.2) {
        const x = kickAt / 0.2;
        v += Math.sin(2 * Math.PI * (118 - 88 * x) * t) * Math.exp(-12 * x) * 0.5;
      }
      const snareAt = (t + beat / 2) % beat;
      if (snareAt < 0.16) {
        const x = snareAt / 0.16;
        const noise = Math.random() * 2 - 1;
        v += (noise * 0.15 + Math.sin(2 * Math.PI * 190 * t) * 0.05) * Math.exp(-20 * x);
      }
      const hatAt = (t + step) % step;
      if (hatAt < 0.045) {
        const x = hatAt / 0.045;
        v += (Math.random() * 2 - 1) * Math.exp(-70 * x) * ((Math.floor(t / step) % 2) ? 0.05 : 0.11);
      }
      const note = bass[Math.floor(t / step) % bass.length];
      const freq = 55 * Math.pow(2, note / 12);
      const gate = 0.6 + 0.4 * Math.sin(t * 2.1);
      v += Math.sin(2 * Math.PI * freq * t) * 0.12 * gate;
      v += Math.sin(2 * Math.PI * freq * 2 * t) * 0.035 * gate;
      v += Math.sin(2 * Math.PI * freq * 3 * t) * 0.012;
      const stabAt = t % (beat * 2);
      if (stabAt < 0.45) {
        const x = stabAt / 0.45;
        v += (Math.sin(2 * Math.PI * 220 * t) + 0.6 * Math.sin(2 * Math.PI * 330 * t)) * Math.exp(-6 * x) * 0.035;
      }
      v *= 1 - 0.16 * Math.exp(-7 * kickAt);
      data[i] = Math.max(-0.9, Math.min(0.9, v));
    }
    return buf;
  }

  async function aiRecord(item, wavs) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) throw new Error('This browser cannot mix the sound.');
    const ctx = new Ctx();
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (err) { /* ignore */ } }
    const music = !wavs || !wavs.length;
    const buffers = [];
    if (!music) {
      for (let i = 0; i < wavs.length; i++) {
        const data = await wavs[i].arrayBuffer();
        buffers.push(await ctx.decodeAudioData(data));
      }
    }
    let starts = [];
    let total = 0;
    if (music) {
      const beats = (item.story && item.story.length) ? item.story : item.commentary.spoken.map(text => ({ text }));
      const spacing = item.beatSec && item.beatSec > 1 ? item.beatSec : 2.6;
      starts = beats.map((_, i) => 1 + i * spacing);
      total = 1.2 + beats.length * spacing + 0.8;
    } else {
      let at = ctx.currentTime + 0.5;
      buffers.forEach(buf => { starts.push(at); at += buf.duration + 0.35; });
      total = Math.max(4, at - ctx.currentTime + 0.4);
    }

    const format = item.format === '16:9' ? '16:9' : item.format === '1:1' ? '1:1' : '9:16';
    const size = renderSize(format, clipQuality());
    const w = size.w;
    const h = size.h;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d');
    // Shoot larger than delivery and scale down, so every edge is smooth.
    const ss = Math.min(1.6, Math.max(1, Math.sqrt(3800000 / (w * h))));
    const sharp = document.createElement('canvas');
    sharp.width = Math.round(w * ss);
    sharp.height = Math.round(h * ss);
    const sg = sharp.getContext('2d');

    const dest = ctx.createMediaStreamDestination();
    const master = ctx.createGain();
    master.gain.value = 0.86;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 8;
    limiter.ratio.value = 3.5;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.22;
    master.connect(limiter);
    limiter.connect(dest);

    if (music) {
      const track = ctx.createBufferSource();
      track.buffer = musicTrack(ctx, total + 1, 96);
      track.connect(master);
      track.start(ctx.currentTime + 0.15);
    } else {
      buffers.forEach((buf, i) => {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(master);
        src.start(starts[i]);
      });
    }
    const sfx = (kind) => {
      const rate = ctx.sampleRate;
      const len = Math.max(1, Math.floor(rate * (kind === 'boom' ? 0.8 : kind === 'riser' ? 1.1 : 0.3)));
      const buf = ctx.createBuffer(1, len, rate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const x = i / len;
        const noise = Math.random() * 2 - 1;
        if (kind === 'boom') {
          data[i] = Math.sin(2 * Math.PI * (74 - 44 * x) * (i / rate)) * Math.exp(-4.4 * x) * 0.7;
        } else if (kind === 'riser') {
          last = last * 0.8 + noise * 0.2;
          data[i] = last * x * x * 0.32 + Math.sin(2 * Math.PI * (220 + 900 * x * x) * (i / rate)) * x * 0.05;
        } else {
          last = last * 0.84 + noise * 0.16;
          data[i] = last * Math.sin(Math.PI * x) * 0.5;
        }
      }
      return buf;
    };
    const whoosh = sfx('whoosh');
    const boom = sfx('boom');
    const riser = sfx('riser');
    starts.forEach((at, i) => {
      const src = ctx.createBufferSource();
      src.buffer = whoosh;
      src.connect(master);
      src.start(Math.max(ctx.currentTime, at - 0.14));
      if (i === starts.length - 1) {
        const rise = ctx.createBufferSource();
        rise.buffer = riser;
        rise.connect(master);
        rise.start(Math.max(ctx.currentTime, at - 1.1));
        const hit = ctx.createBufferSource();
        hit.buffer = boom;
        hit.connect(master);
        hit.start(Math.max(ctx.currentTime, at));
      }
    });

    const stream = canvas.captureStream(60);
    dest.stream.getAudioTracks().forEach(track => stream.addTrack(track));
    if (!window.MediaRecorder) throw new Error('This browser cannot record a video.');
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'video/webm;codecs=vp9,opus' : 'video/webm';
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round((QUALITY[clipQuality()] || QUALITY['1080']).mbps * 1000000) });
    const chunks = [];
    rec.ondataavailable = ev => { if (ev.data && ev.data.size) chunks.push(ev.data); };
    const done = new Promise(resolve => { rec.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' })); });

    const began = Date.now();
    rec.start(200);
    await new Promise(resolve => {
      const frame = () => {
        const t = Math.min(total, (Date.now() - began) / 1000);
        drawAiFrame(sg, {
          w: sharp.width, h: sharp.height, t, total, title: item.title, item,
          starts, spoken: item.commentary.spoken, story: item.story || null, music,
        });
        g.imageSmoothingEnabled = true;
        g.imageSmoothingQuality = 'high';
        g.drawImage(sharp, 0, 0, w, h);
        if (t >= total) { resolve(); return; }
        requestAnimationFrame(frame);
      };
      frame();
    });
    rec.stop();
    const blob = await done;
    try { ctx.close(); } catch (err) { /* ignore */ }
    return { blob, url: URL.createObjectURL(blob), w, h };
  }

  async function aiRender() {
    const item = byId(editorId);
    if (!item) { toast('Pick a clip in the Editor first.'); return; }
    if (!item.commentary) { toast('Pick an original commentary clip.'); return; }
    if (aiRendering) return;
    aiRendering = true;
    renderAiPanel();
    const box = $('#aiStatus');
    if (box) { box.classList.add('show'); box.textContent = 'Preparing the AI voice…'; }
    try {
      const lib = await loadAi();
      if (!lib) throw new Error('the AI voice could not load — open the hosted link with a network');
      const voiceId = aiVoiceId();
      const lines = item.commentary.spoken.slice(0, 8);
      const wavs = [];
      for (let i = 0; i < lines.length; i++) {
        if (box) box.textContent = 'Making the AI voice ' + (i + 1) + ' of ' + lines.length + '…';
        wavs.push(await lib.predict({ text: lines[i], voiceId }, p => {
          if (box && p && p.total) box.textContent = 'Downloading the voice model once — ' + Math.round((p.loaded / p.total) * 100) + '%.';
        }));
      }
      if (box) box.textContent = 'Rendering the clip with the AI voice — keep this screen open…';
      const made = await aiRecord(item, wavs);
      if (aiPreview && aiPreview.url) URL.revokeObjectURL(aiPreview.url);
      aiPreview = { id: item.id, url: made.url, blob: made.blob };
      item.aiClip = { voiceId, bytes: made.blob.size, madeAt: nowIso() };
      save();
      renderAiPanel();
      if (box) box.textContent = 'AI clip ready — ' + made.w + '×' + made.h + ' · ' + (made.blob.size / 1048576).toFixed(1) + ' MB. Save it or publish it.';
      toast('AI clip rendered ✓');
    } catch (err) {
      if (box) box.textContent = 'Could not render the AI clip: ' + (err && err.message ? err.message : String(err));
    } finally {
      aiRendering = false;
    }
  }

  function splitScript(text) {
    const out = [];
    String(text).split(/\n+/).forEach(line => {
      const parts = line.match(/[^.!?]+[.!?]*/g) || [];
      parts.forEach(part => { const s = part.trim(); if (s.length > 1) out.push(s); });
    });
    return out.slice(0, 8);
  }

  // A whole story from your own idea: sixteen beats, two characters, written
  // here so the clip runs about 55 seconds on its own.
  // A whole story from your own idea: sixteen beats, two characters, chosen by
  // the idea itself so two ideas do not read the same.
  function ideaScript(idea, ch) {
    const premise = truncate(String(idea || '').replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, ''), 96) || 'a normal round';
    const lesson = storyLesson(premise, String(ch.auto.topic || ''));
    const seed = String(idea || '').split('').reduce((n, c) => (n + c.charCodeAt(0)) % 9971, 0);
    const openings = [
      'It started like a normal day in the game.',
      'It started on the last round of the night.',
      'It started with one small thing going wrong.',
    ];
    const middles = [
      ['Then everything went wrong at once.', 'What did you do?', 'I panicked, and I did the first thing I could.', 'And it made it worse.', 'It made it so much worse.', 'So what saved you?'],
      ['Then the map started to break apart.', 'What did you do?', 'I tried the thing they say never works.', 'And it made it worse.', 'It made it so much worse.', 'So what saved you?'],
      ['Then the thing I feared most happened.', 'What did you do?', 'I froze, and I lost the round.', 'And it made it worse.', 'It made it so much worse.', 'So what saved you?'],
    ];
    const open = openings[seed % openings.length];
    const middle = middles[seed % middles.length];
    const lines = [
      { who: 'you', text: 'This is a Roblox story: ' + premise + '.', emotion: 'surprised', action: 'enter' },
      { who: 'them', text: 'That is not how it happened.', emotion: 'neutral' },
      { who: 'you', text: 'It is exactly how it happened.', emotion: 'happy' },
      { who: 'them', text: 'Then show me. Start at the beginning.', emotion: 'surprised' },
      { who: 'you', text: open, emotion: 'neutral' },
      { who: 'them', text: 'Nothing stays quiet for long.', emotion: 'worried' },
      { who: 'you', text: middle[0], emotion: 'worried', action: 'step' },
      { who: 'them', text: middle[1], emotion: 'surprised' },
      { who: 'you', text: middle[2], emotion: 'worried' },
      { who: 'them', text: middle[3], emotion: 'neutral' },
      { who: 'you', text: middle[4], emotion: 'sad' },
      { who: 'them', text: middle[5], emotion: 'neutral' },
      { who: 'you', text: lesson, emotion: 'happy', action: 'gesture' },
      { who: 'them', text: 'That actually works?', emotion: 'surprised' },
      { who: 'you', text: 'Every time. I tested it twice.', emotion: 'happy' },
      { who: 'you', text: 'Try it in your next round — then tell me what happened.', emotion: 'happy', action: 'point' },
    ];
    return { title: truncate(idea ? String(idea).trim() : 'A Roblox story', 92), lines, cast: { you: 'NOOB', them: 'GUEST' } };
  }

  function ideaLines(idea, ch) {
    const sentences = splitScript(idea);
    if (sentences.length >= 3) return sentences.slice(0, 8);
    const first = sentences[0] || ('Here is the idea: ' + String(idea).trim());
    return [
      first,
      'Here is the part almost everyone misses.',
      'It is not a bigger effort — it is a smaller step you repeat.',
      'Start with one thing you can do today, then do it again tomorrow.',
      `That is the whole idea — ${ch.length} seconds, no filler.`,
    ];
  }

  function ideaTitle(text) {
    const seed = firstSentence(text) || 'My idea';
    const cased = seed.charAt(0).toUpperCase() + seed.slice(1);
    return truncate(cased.replace(/[.\s]+$/, ''), 92) || 'My idea';
  }

  function editIdeaItem(item) {
    const ch = state.channel;
    const script = item.commentary.spoken;
    item.title = ideaTitle(script[0]);
    item.hook = script[0];
    item.commentary.captions = [
      truncate(item.title, 42).toUpperCase(),
      truncate(String(script[1] || '').replace(/[.?!]+$/, ''), 48).toUpperCase(),
      'AI VOICE · ' + String(ch.name || 'CLIPFORGE').toUpperCase(),
    ];
    item.story = item.commentary.spoken.map((text, i) => ({
      who: i % 2 ? 'them' : 'you',
      text,
      emotion: storyEmotion(text),
    }));
    item.tags = uniq(topKeywords([item.ideaText || script[0]], 8).map(t => t.replace(/\s+/g, ''))
      .concat((STYLES[ch.style] || STYLES.best).tags, ['shorts', 'idea', 'aivoice'])).slice(0, 10);
    item.description = ideaDescription(item);
    item.score = 90;
    item.confidence = 0.9;
    decideItem(item);
    item.decision.reasons.unshift('The bot wrote the script, the AI voiceover, the captions, the title, the description and the tags, then rendered the video.');
    item.edited = true;
    item.editedAt = nowIso();
    log('edited', item.id, 'The bot edited “' + truncate(item.title, 45) + '” and made the video.');
    return item;
  }

  function ideaDescription(item) {
    const lines = [item.hook, '', 'Made with Clipforge from an idea — AI voice and captions over my own title cards, no footage from anyone else.'];
    lines.push('', 'What the video says:');
    item.commentary.spoken.forEach((line, i) => lines.push((i + 1) + '. ' + line));
    lines.push('', item.tags.map(t => '#' + String(t).replace(/[^a-z0-9]/gi, '')).join(' '));
    return lines.join('\n').trim();
  }

  async function makeIdeaVideo() {
    const input = $('#ideaInput');
    const scriptBox = $('#ideaScript');
    const status = $('#ideaStatus');
    const idea = ((input && input.value) || '').trim();
    const written = ((scriptBox && scriptBox.value) || '').trim();
    if (status) status.classList.add('show');
    if (aiRendering) { if (status) status.textContent = 'A video is already rendering — wait for it to finish.'; return; }
    if (idea.length < 8 && written.length < 8) {
      if (status) status.textContent = 'Type your idea first — one sentence is enough.';
      return;
    }
    const ch = state.channel;
    const auto = written ? null : ideaScript(idea, ch);
    const lines = written ? splitScript(written) : auto.lines.map(beat => beat.text);
    if (!lines.length) { if (status) status.textContent = 'Could not turn that into a script — add a sentence or two.'; return; }
    if (scriptBox && !written) scriptBox.value = lines.map((text, i) => (i % 2 ? 'GUEST: ' : 'NOOB: ') + text).join('\n');

    const kws = topKeywords([idea || written], 6);
    const item = {
      id: uid(), kind: 'clip', idea: true, ideaText: idea || written, original: true, createdAt: nowIso(),
      source: { url: '', videoId: '', title: 'Your idea', channel: ch.name, thumbnail: '', views: 0, durationSec: 0 },
      start: 0, end: 0, style: ch.style, format: ch.format, targetLen: ch.length,
      hasTranscript: false, segments: [], score: 88, confidence: 0.85,
      hook: lines[0], title: ideaTitle(idea || written), description: '',
      tags: uniq(kws.concat((STYLES[ch.style] || STYLES.best).tags, ['shorts', 'idea', 'aivoice'])).slice(0, 12),
      status: 'review', scheduledAt: '', publishedAt: '', attempts: 0, lastError: '',
      story: auto ? auto.lines : lines.map((text, i) => ({ who: i % 2 ? 'them' : 'you', text, emotion: storyEmotion(text) })),
      beatSec: Math.max(2.2, (55 - 2) / Math.max(1, lines.length)),
      cast: auto ? auto.cast : { you: 'NOOB', them: 'GUEST' },
      commentary: {
        spoken: lines,
        captions: [truncate(ideaTitle(idea || written), 42).toUpperCase(), 'A STORY IN 55 SECONDS', 'MADE WITH CLIPFORGE'],
      },
      decision: { verdict: 'review', reasons: ['Made from your idea — say OK before it posts.'], at: nowIso() },
    };
    editIdeaItem(item);
    state.items.unshift(item);
    save();
    render();

    aiRendering = true;
    try {
      if (status) status.textContent = 'Rendering your 55-second story — the beat, the room and the captions are made here…';
      const made = await aiRecord(item, []);
      if (ideaMade && ideaMade.url) URL.revokeObjectURL(ideaMade.url);
      ideaMade = { itemId: item.id, url: made.url, blob: made.blob };
      item.aiClip = { voiceId: '', bytes: made.blob.size, madeAt: nowIso() };
      save();
      renderIdeaPanel();
      if (status) {
        const where = item.status === 'scheduled' && item.scheduledAt
          ? ' It is on your calendar for ' + fmtDay(item.scheduledAt) + ' ' + fmtClock(item.scheduledAt) + '.'
          : ' It waits for your OK in the Editor.';
        status.textContent = 'The app wrote the 16-beat script, made the beat and rendered it — ' + made.w + '×' + made.h + ' · ' + (made.blob.size / 1048576).toFixed(1) + ' MB, about 55 seconds.' + where;
      }
      toast('Your idea is a video ✓');
    } catch (err) {
      if (status) status.textContent = 'Could not make the video: ' + (err && err.message ? err.message : String(err));
    } finally {
      aiRendering = false;
    }
  }

  function publishIdea(itemId) {
    const item = byId(itemId);
    if (!item) return;
    if (!ideaMade || ideaMade.itemId !== itemId || !ideaMade.blob) { toast('Press MAKE THE VIDEO first.'); return; }
    if (!ytConnected()) { toast('Connect your YouTube channel in Settings first.'); setView('settings'); return; }
    const file = new File([ideaMade.blob], 'clipforge-idea.webm', { type: 'video/webm' });
    uploadClip(file, item);
  }

  function renderIdeaPanel() {
    const preview = $('#ideaPreview');
    if (!preview) return;
    if (ideaMade && ideaMade.url) {
      if (preview.dataset.url !== ideaMade.url) {
        preview.innerHTML = `<video controls playsinline preload="metadata" src="${esc(ideaMade.url)}"></video><div class="actions"><a class="chip" href="${esc(ideaMade.url)}" download="clipforge-idea-${esc(ideaMade.itemId)}.webm">SAVE THE VIDEO</a><button type="button" class="go" data-act="idea-publish" data-id="${esc(ideaMade.itemId)}">PUBLISH IT →</button></div>`;
        preview.dataset.url = ideaMade.url;
      }
    } else if (preview.dataset.url) {
      preview.innerHTML = '';
      preview.dataset.url = '';
    }
  }

  function publishAi(itemId) {
    const item = byId(itemId);
    if (!item) return;
    if (!aiPreview || aiPreview.id !== itemId || !aiPreview.blob) { toast('Press MAKE THE AI CLIP first.'); return; }
    if (!ytConnected()) { toast('Connect your YouTube channel in Settings first.'); setView('settings'); return; }
    const file = new File([aiPreview.blob], 'clipforge-ai.webm', { type: 'video/webm' });
    uploadClip(file, item);
  }

  function renderAiPanel() {
    const panel = $('#aiPanel');
    if (!panel) return;
    const item = byId(editorId);
    const show = Boolean(item && item.original && item.commentary);
    panel.hidden = !show;
    if (!show) return;
    if (voiceBoxes().length && !aiVoices.length) loadAiVoices();
    const status = $('#aiStatus');
    if (status && !aiRendering && (!aiPreview || aiPreview.id !== item.id)) {
      status.classList.add('show');
      status.textContent = item.commentary.spoken.length + ' lines · the AI reads them over the moment. Nothing of yours is recorded.';
    }
    const preview = $('#aiPreview');
    if (!preview) return;
    if (aiPreview && aiPreview.id === item.id) {
      if (preview.dataset.url !== aiPreview.url) {
        preview.innerHTML = `<video controls playsinline preload="metadata" src="${esc(aiPreview.url)}"></video><div class="actions"><a class="chip" href="${esc(aiPreview.url)}" download="clipforge-ai-${esc(item.id)}.webm">SAVE THE AI CLIP</a><button type="button" class="go" data-act="ai-publish" data-id="${esc(item.id)}">PUBLISH THE AI CLIP →</button></div>`;
        preview.dataset.url = aiPreview.url;
      }
    } else if (preview.dataset.url) {
      preview.innerHTML = '';
      preview.dataset.url = '';
    }
  }

  async function watchLive() {
    const input = $('#liveUrl');
    const live = state.channel.live;
    const url = ((input && input.value) || '').trim() || live.url || '';
    const videoId = videoIdFromUrl(url);
    if (!videoId) { toast('Paste the live stream link first.'); return; }
    const same = live.videoId === videoId;
    live.url = url;
    live.videoId = videoId;
    live.startedAt = nowIso();
    live.lastAutoAt = Date.now();
    live.lastError = '';
    live.offsetSec = Math.max(0, (Number(($('#liveOffset') || {}).value) || 0) * 60);
    live.samples = [];
    live.chatToken = '';
    live.chatNextAt = 0;
    live.chatLines = [];
    live.chatId = '';
    live.viewers = 0;
    live.peakViewers = 0;
    live.lastPollError = '';
    live.lastMoment = '';
    live.lastMomentMs = 0;
    live.broadcast = '';
    if (!same) { live.title = ''; live.channel = ''; live.thumbnail = ''; live.actualStartAt = ''; }
    if (!live.title) live.title = 'Live stream';
    if (!live.thumbnail) live.thumbnail = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    const reaction = $('#liveReaction');
    if (reaction) live.reactionSec = clamp(Number(reaction.value) || 0, 0, 60);
    const auto = $('#liveAuto');
    if (auto) {
      live.watch = auto.value === 'watch';
      live.autoEverySec = live.watch ? 0 : Number(auto.value) || 0;
    }
    save();
    render();
    toast('Watching the stream — it cuts when viewers and chat react.');
    if (live.watch && ytState().accessToken) livePoll();
    try {
      const meta = await lookupVideo(url).catch(() => lookupOembed(url));
      if (meta && meta.videoId === live.videoId) {
        live.title = meta.title || live.title;
        live.channel = meta.channel || live.channel;
        live.thumbnail = meta.thumbnail || live.thumbnail;
        save();
        renderLive();
      }
    } catch (err) { /* the stream plays without a title */ }
  }

  function stopLive() {
    const live = state.channel.live;
    if (!live.startedAt) return;
    destroyLivePlayer();
    live.startedAt = '';
    live.lastAutoAt = 0;
    live.lastError = '';
    save();
    renderLive();
    toast('Live pilot stopped.');
  }

  function liveCut(auto, moment) {
    const live = state.channel.live;
    const ch = state.channel;
    if (!live.startedAt || !live.videoId) return;
    if (liveCutting) return;
    if (Date.now() - (Number(live.lastCutMs) || 0) < 1500) return;

    const clock = liveNowSec();
    const reaction = clamp(Number(live.reactionSec) || 0, 0, 60);
    const lag = auto ? Math.round((Number(live.pollSec) || 10) / 2) + 2 : 0;
    const end = Math.max(0, clock - reaction - lag);
    const start = Math.max(0, end - ch.length);
    if (end - start < 6) { toast('Wait a few more seconds, then cut.'); return; }

    liveCutting = true;
    const original = live.original !== false;
    const source = {
      url: live.url,
      videoId: live.videoId,
      title: live.title || 'Live stream',
      channel: live.channel || 'Live creator',
      thumbnail: live.thumbnail,
      views: 0,
      durationSec: 0,
      live: true,
    };
    const item = {
      id: uid(),
      kind: 'clip',
      live: true,
      original,
      createdAt: nowIso(),
      source,
      start: Math.round(start),
      end: Math.round(end),
      style: ch.style,
      format: ch.format,
      targetLen: ch.length,
      hasTranscript: false,
      segments: [],
      score: moment ? Math.round(moment.score) : 96,
      confidence: moment ? 0.9 : 0.95,
      hook: '',
      title: '',
      description: '',
      tags: [],
      status: 'review',
      scheduledAt: '',
      publishedAt: '',
      attempts: 0,
      lastError: '',
    };
    const base = source.title && source.title !== 'Live stream' ? source.title : source.channel + ' live';
    if (original) {
      item.commentary = buildCommentary(item, moment);
      item.title = truncate(base + ' — AI take', 92);
      item.hook = moment ? 'I clipped this because ' + moment.why + '.' : 'The moment at ' + fmtStamp(item.end) + ', with an AI take.';
    } else {
      item.title = truncate(base + ' — the moment at ' + fmtStamp(item.end), 92);
      item.hook = 'The moment at ' + fmtStamp(item.end) + ', cut live.';
    }
    item.tags = uniq(buildTags({ segments: [] }, ch.style).concat(original ? ['commentary', 'react', 'live'] : ['live', 'stream'])).slice(0, 12);
    item.description = buildLiveDescription(item, moment);

    state.items.unshift(item);
    live.lastCutMs = Date.now();
    live.lastCutAt = nowIso();
    live.cuts = (Number(live.cuts) || 0) + 1;
    live.lastError = '';
    decideItem(item);
    if (moment && item.decision && Array.isArray(item.decision.reasons)) {
      item.decision.reasons.unshift('Spotted while watching: ' + moment.why + '.');
    }
    log('live', item.id, `${auto ? 'Auto-cut' : 'Cut'} the moment at ${fmtStamp(item.end)} from “${truncate(source.title, 40)}”${moment ? ' — spotted: ' + moment.why : ''}.`);
    save();
    liveCutting = false;
    render();
    toast((auto ? 'Moment cut' : 'Cut') + ' at ' + fmtStamp(item.end) + ' ✓');
  }

  function liveTick() {
    const live = state.channel.live;
    if (!live || !live.startedAt) return;
    const clock = $('#liveClock');
    if (clock) clock.textContent = fmtStamp(liveNowSec());
    if (live.watch && ytState().accessToken) livePoll();
    const every = Number(live.autoEverySec) || 0;
    if (!every) return;
    const anchor = Number(live.lastAutoAt) || new Date(live.startedAt).getTime();
    if (Date.now() - anchor < every * 1000) return;
    live.lastAutoAt = Date.now();
    liveCut(true);
  }

  function renderLive() {
    const idle = $('#liveIdle');
    const active = $('#liveActive');
    if (!idle || !active) return;
    const live = state.channel.live;
    const watching = Boolean(live.startedAt && live.videoId);
    idle.hidden = watching;
    active.hidden = !watching;
    const frame = $('#liveFrame');
    if (frame) frame.hidden = !watching;
    if (!watching && ytPlayer) destroyLivePlayer();

    const reaction = clamp(Number(live.reactionSec) || 0, 0, 60);
    const slider = $('#liveReaction');
    if (slider && document.activeElement !== slider) slider.value = reaction;
    const out = $('#liveReactionOut');
    if (out) out.textContent = reaction + 's';
    const auto = $('#liveAuto');
    if (auto && document.activeElement !== auto) auto.value = live.watch ? 'watch' : String(live.autoEverySec || 0);
    const original = $('#liveOriginal');
    if (original) original.checked = live.original !== false;
    const offset = $('#liveOffset');
    if (offset && document.activeElement !== offset) offset.value = live.offsetSec ? String(Math.round(live.offsetSec / 60)) : '';

    const cut = $('#liveCut');
    if (cut) cut.textContent = 'CUT THE LAST ' + state.channel.length + 's →';
    const clock = $('#liveClock');
    if (clock) clock.textContent = fmtStamp(liveNowSec());
    const meta = $('#liveMeta');
    if (meta) meta.textContent = truncate(live.title || 'Live stream', 54) + (live.channel ? ' · ' + live.channel : '');

    const watchText = $('#liveWatchText');
    if (watchText) {
      const connected = Boolean(ytState().accessToken);
      if (!live.watch) watchText.textContent = 'Watching for moments is off — it cuts when you press.';
      else if (!connected) watchText.textContent = 'Connect YouTube in Settings and it watches the stream’s viewers and live chat for you.';
      else if (live.lastPollError) watchText.textContent = 'Could not check the stream: ' + live.lastPollError;
      else if (live.broadcast === 'none') watchText.textContent = 'That stream has ended — the recording still works for cuts.';
      else watchText.textContent = 'Watching the stream — ' + (live.viewers ? Number(live.viewers).toLocaleString() + ' viewers' : 'viewers hidden') + (live.lastPollAt ? ', checked ' + humanGap(Date.now() - live.lastPollAt) + ' ago' : '') + '.';
    }
    const moments = $('#liveMoments');
    if (moments) {
      moments.hidden = !live.lastMoment;
      moments.textContent = live.lastMoment ? 'Last moment: ' + live.lastMoment : '';
    }

    const err = $('#liveErr');
    if (err) {
      err.hidden = !live.lastError;
      err.textContent = live.lastError || '';
    }

    if (watching && !ytPlayer && !liveMounting && frame) mountLive(live.videoId);

    const cuts = $('#liveCuts');
    if (cuts) {
      const made = state.items.filter(i => i.live).slice(0, 4);
      cuts.innerHTML = made.length
        ? '<div class="group-title">Cut from the stream</div>' + made.map(i => `<div class="live-cut-row"><b>${esc(fmtStamp(i.start))}–${esc(fmtStamp(i.end))}</b><span>${esc(truncate(i.title, 58))}</span><button type="button" data-act="open-editor" data-id="${i.id}">EDIT</button></div>`).join('')
        : `<p class="muted" style="margin-top:12px">No cut yet — the second the moment appears, press <b>CUT</b>. It keeps the last ${state.channel.length}s and takes your reaction time off the end.</p>`;
    }
  }

  /* ------------------------------------------------------------------ *
   *  Autopilot run
   * ------------------------------------------------------------------ */
  let lastRun = [];

  async function planFromUrl(url, transcript, override) {
    const ch = state.channel;
    const base = { videoId: videoIdFromUrl(url), title: 'YouTube video', channel: 'Source channel', thumbnail: '', durationSec: 0, views: 0 };
    let meta = base;
    try {
      meta = Object.assign({}, base, await lookupVideo(url));
    } catch (err) {
      // The lookup endpoint may be origin-locked or offline: fall back to YouTube's public oEmbed.
      try {
        meta = Object.assign({}, base, await lookupOembed(url));
      } catch (err2) {
        meta = base;
      }
      if (!parseDuration(override) && !base.videoId) throw new Error('That does not look like a YouTube video link.');
    }
    const duration = meta.durationSec || parseDuration(override);
    if (!meta.videoId) throw new Error('That link does not contain a YouTube video id.');
    if (!meta.thumbnail) meta.thumbnail = `https://i.ytimg.com/vi/${meta.videoId}/hqdefault.jpg`;
    if (duration < 10) {
      throw new Error('Duration unknown, so the cut times cannot be placed. Add it in “Duration override” (e.g. 12:30) or connect a lookup endpoint that returns one.');
    }

    const segs = transcript ? parseTranscript(transcript, duration) : [];
    const hasTranscript = segs.length >= 4;
    const windows = hasTranscript
      ? pickWindows(segs, duration, ch.length, ch.batch, ch.style)
      : heuristicWindows(duration, ch.batch, ch.length);
    if (!windows.length) throw new Error('Could not find a usable moment window in that video.');

    const source = {
      url,
      videoId: meta.videoId,
      title: meta.title,
      channel: meta.channel,
      thumbnail: meta.thumbnail,
      views: meta.views,
      durationSec: duration,
    };

    const made = [];
    windows.forEach(win => {
      const item = {
        id: uid(),
        kind: 'clip',
        createdAt: nowIso(),
        source,
        start: win.start,
        end: win.end,
        style: ch.style,
        format: ch.format,
        targetLen: ch.length,
        hasTranscript,
        segments: win.segments,
        score: Math.round(win.score),
        confidence: Number(confidenceOf(win, hasTranscript, ch.style).toFixed(3)),
        hook: '',
        title: '',
        description: '',
        tags: [],
        status: 'review',
        scheduledAt: '',
        publishedAt: '',
        attempts: 0,
        lastError: '',
      };
      item.title = buildTitle(win, ch.style, ch.length, source);
      item.hook = buildHook(win, ch.style, item.title);
      item.tags = buildTags(win, ch.style);
      item.description = buildDescription(item);
      state.items.unshift(item);
      decideItem(item);
      made.push(item);
    });

    if (!hasTranscript) {
      log('plan', made[0].id, `Planned ${made.length} timing-only window(s) for “${truncate(source.title, 50)}”.`);
    } else {
      log('plan', made[0].id, `Picked ${made.length} highlight(s) from the transcript of “${truncate(source.title, 50)}”.`);
    }
    return made;
  }

  async function runAutopilot() {
    const urls = $('#sourceInput').value.split(/\s*\n\s*/).map(s => s.trim()).filter(Boolean);
    const box = $('#runStatus');
    const btn = $('#runAutopilot');
    box.classList.add('show');
    if (!urls.length) { box.textContent = 'Paste a YouTube link in the box on the left, then press this button again.'; return; }
    if (!$('#rightsCheck').checked) { box.textContent = 'Tick the permission box on the left first — it is just above the green button.'; return; }

    const transcript = $('#transcriptInput').value.trim();
    const override = $('#durationInput').value.trim();
    const created = [];
    const problems = [];

    btn.disabled = true;
    btn.textContent = 'PLANNING…';
    try {
      for (let i = 0; i < urls.length; i++) {
        box.textContent = `Planning ${i + 1} of ${urls.length}: ${truncate(urls[i], 44)}`;
        try {
          const items = await planFromUrl(urls[i], i === 0 ? transcript : '', override);
          created.push.apply(created, items);
        } catch (err) {
          problems.push(`${urls[i]} — ${err.message}`);
        }
      }
      lastRun = created.map(i => i.id);
      save();
      render();
      const parts = [];
      if (created.length) {
        const scheduled = created.filter(i => i.status === 'scheduled').length;
        const review = created.filter(i => i.status === 'review').length;
        const held = created.filter(i => i.status === 'held').length;
        parts.push(`Made ${created.length} clip${created.length > 1 ? 's' : ''} from ${urls.length > 1 ? 'these videos' : 'this video'}.`);
        if (scheduled) parts.push(`${scheduled} scheduled — see the Schedule tab.`);
        if (review) parts.push(`${review} waiting for your OK below.`);
        if (held) parts.push(`${held} held: ${held > 1 ? 'they scored' : 'it scored'} under your bar.`);
        parts.push('Open the Editor tab to change the cut or the post text.');
      }
      if (problems.length) parts.push('Could not use: ' + problems.join(' · '));
      box.innerHTML = parts.map(esc).join('<br>');
    } finally {
      btn.disabled = false;
      btn.textContent = 'MAKE CLIPS FROM IT →';
    }
  }

  function planIdea() {
    const idea = $('#ideaInput').value.trim();
    const box = $('#ideaStatus');
    box.classList.add('show');
    if (idea.length < 12) {
      box.textContent = 'Describe the video in a little more detail (at least 12 characters).';
      return;
    }
    const ch = state.channel;
    const kws = topKeywords([idea], 5);
    const kw = kws[0] || 'the idea';
    const L = ch.length;
    const at = f => fmtStamp(Math.round(L * f));
    const headline = truncate(titleCase(kw) + ' — ' + firstSentence(idea), 92);
    const beats = [
      `${at(0)} · Hook — ${firstSentence(idea) || 'open on the strongest claim, no intro.'}`,
      `${at(0.12)} · Problem — name who this is for and what they get wrong.`,
      `${at(0.3)} · Payoff — ${kw.toLowerCase()}, shown instead of described.`,
      `${at(0.62)} · Proof — one number, clip or example that makes it real.`,
      `${at(0.85)} · Close — the one line viewers repeat, then the ask.`,
    ];
    const item = {
      id: uid(),
      kind: 'script',
      createdAt: nowIso(),
      source: { url: '', videoId: '', title: 'Original video', channel: ch.name, thumbnail: '', views: 0, durationSec: L },
      start: 0,
      end: L,
      style: ch.style,
      format: ch.format,
      targetLen: L,
      hasTranscript: true,
      segments: [{ t: 0, text: idea }],
      score: clamp(45 + kws.length * 4, 40, 80),
      confidence: 0.7,
      hook: firstSentence(idea),
      title: headline,
      tags: uniq([].concat(kws, (STYLES[ch.style] || STYLES.best).tags, ['shorts', 'script'])).slice(0, 12).map(t => t.replace(/\s+/g, '')),
      description: '',
      beats,
      status: 'review',
      scheduledAt: '',
      publishedAt: '',
      attempts: 0,
      lastError: '',
    };
    item.description = buildDescription(item);
    state.items.unshift(item);
    decideItem(item);
    save();
    render();
    box.innerHTML = `Planned: <b>${esc(item.title)}</b><br>${esc(item.beats[0])}<br>${esc(statusLabel(item.status))}${item.scheduledAt ? ' — ' + esc(fmtDay(item.scheduledAt) + ' at ' + fmtClock(item.scheduledAt)) : ''}`;
    toast('Script plan added to the queue.');
  }

  /* ------------------------------------------------------------------ *
   *  Editor actions
   * ------------------------------------------------------------------ */
  function scheduleAtTime(item, iso) {
    const when = new Date(iso);
    if (isNaN(when.getTime())) { toast('That date and time did not parse.'); return; }
    if (when.getTime() < Date.now() + 60000) { toast('Pick a time at least a minute from now.'); return; }
    const clash = state.items.find(i => i.id !== item.id && (i.status === 'scheduled' || i.status === 'ready') && i.scheduledAt && new Date(i.scheduledAt).getTime() === when.getTime());
    if (clash) { toast('Another post is already set for that exact time.'); return; }
    item.scheduledAt = when.toISOString();
    item.status = 'scheduled';
    item.decision = item.decision || { verdict: 'scheduled', reasons: [], at: nowIso() };
    item.decision.verdict = 'scheduled';
    item.decision.at = nowIso();
    item.decision.reasons.push(`You set the post time to ${fmtDay(item.scheduledAt)} at ${fmtClock(item.scheduledAt)}.`);
    log('scheduled', item.id, `“${truncate(item.title, 55)}” set to ${fmtDay(item.scheduledAt)} ${fmtClock(item.scheduledAt)} by you.`);
    save();
    render();
    toast('Scheduled for ' + fmtDay(item.scheduledAt) + ' ' + fmtClock(item.scheduledAt) + '.');
  }

  function scheduleItem(item) {
    const ch = state.channel;
    const existing = state.items.filter(i => i.id !== item.id && (i.status === 'scheduled' || i.status === 'ready')).map(i => i.scheduledAt);
    const slots = nextSlots(ch, 1, Date.now());
    if (!slots.length) { toast('No free slot in the next 120 days.'); return false; }
    item.scheduledAt = slots[0];
    item.status = 'scheduled';
    item.decision = item.decision || { verdict: 'scheduled', reasons: [], at: nowIso() };
    item.decision.verdict = 'scheduled';
    item.decision.at = nowIso();
    item.decision.reasons.push(`You approved it and it is slotted ${fmtDay(slots[0])} at ${fmtClock(slots[0])}.`);
    log('scheduled', item.id, `“${truncate(item.title, 55)}” approved → ${fmtDay(slots[0])} ${fmtClock(slots[0])}.`);
    void existing;
    save();
    return true;
  }

  function holdItem(item) {
    item.status = 'held';
    item.scheduledAt = '';
    item.decision.verdict = 'held';
    item.decision.at = nowIso();
    item.decision.reasons.push('You held it — it will not be scheduled.');
    log('held', item.id, `“${truncate(item.title, 55)}” held by you.`);
    save();
  }

  function rejectItem(item) {
    item.status = 'rejected';
    item.scheduledAt = '';
    item.decision.verdict = 'rejected';
    item.decision.at = nowIso();
    item.decision.reasons.push('You rejected it — it will not be posted.');
    log('rejected', item.id, `“${truncate(item.title, 55)}” rejected by you.`);
    save();
  }

  function approveItem(item) {
    if (item.kind === 'script') { toast('This is a script plan — it needs a render before it can post.'); return; }
    if (scheduleItem(item)) {
      render();
      toast('Approved and scheduled for ' + fmtDay(item.scheduledAt) + ' ' + fmtClock(item.scheduledAt) + '.');
    }
  }

  function publishNow(item) {
    if (item.kind === 'script') { toast('This is a script plan — it needs a render before it can post.'); return; }
    item.status = 'scheduled';
    item.scheduledAt = new Date(Date.now() - 1000).toISOString();
    item.decision.verdict = 'scheduled';
    item.decision.at = nowIso();
    item.decision.reasons.push('You published it immediately.');
    log('publish', item.id, `“${truncate(item.title, 55)}” published immediately by you.`);
    save();
    tick();
    render();
    toast('Publishing now…');
  }

  function rescheduleItem(item) {
    const ch = state.channel;
    item.status = 'scheduled';
    const slots = nextSlots(ch, 1, Date.now() + 60000);
    if (!slots.length) { toast('No free slot in the next 120 days.'); return; }
    item.scheduledAt = slots[0];
    item.decision.verdict = 'scheduled';
    item.decision.at = nowIso();
    item.decision.reasons.push(`You moved it to ${fmtDay(slots[0])} at ${fmtClock(slots[0])}.`);
    log('reschedule', item.id, `Moved to ${fmtDay(slots[0])} ${fmtClock(slots[0])}.`);
    save();
    render();
  }

  /* ------------------------------------------------------------------ *
   *  Views
   * ------------------------------------------------------------------ */
  let view = (location.hash || '#autopilot').replace('#', '');
  let editorId = '';
  const VIEWS = ['autopilot', 'producer', 'editor', 'schedule', 'library', 'settings'];

  function setView(next) {
    view = VIEWS.includes(next) ? next : 'autopilot';
    if (location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
    $$('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    $$('.view').forEach(sec => { sec.hidden = sec.id !== 'view-' + view; });
    renderActive();
  }

  function renderActive() {
    if (view === 'autopilot') { renderBrain(); renderLive(); renderIdeaPanel(); renderQuality(); renderRunResults(); }
    else if (view === 'producer') renderAuto();
    else if (view === 'editor') { renderEditor(); renderAiPanel(); renderQuality(); }
    else if (view === 'schedule') renderSchedule();
    else if (view === 'library') renderLibrary();
    else if (view === 'settings') renderSettings();
  }

  const statusLabel = status => ({
    review: 'NEEDS YOUR OK',
    held: 'HELD — BELOW YOUR BAR',
    scheduled: 'SCHEDULED',
    ready: 'READY — WAITING FOR YOU',
    published: 'PUBLISHED',
    failed: 'PUBLISH FAILED',
    rejected: 'REJECTED',
  }[status] || status);

  function renderHeader() {
    const ch = state.channel;
    const pill = $('#autopilotPill');
    pill.classList.toggle('on', !!ch.running);
    pill.classList.toggle('off', !ch.running);
    $('#autopilotPillText').textContent = ch.running ? 'AUTOPILOT ON' : 'AUTOPILOT PAUSED';
    pill.title = ch.running ? 'Clips post on your schedule. Press to pause everything.' : 'Nothing will post. Press to turn autopilot on.';
    updateCountdowns();
    renderBanner();
  }

  function renderBanner() {
    const el = $('#banner');
    if (!el) return;
    const ready = state.items.filter(i => i.status === 'ready').length;
    const failed = state.items.filter(i => i.status === 'failed').length;
    if (!ready && !failed) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = `<div>${ready ? `<b>${ready}</b> clip${ready > 1 ? 's' : ''} hit their slot but no publisher is connected.` : ''}${ready && failed ? ' ' : ''}${failed ? `<b>${failed}</b> publish attempt${failed > 1 ? 's' : ''} failed.` : ''}</div><button class="ghost small" type="button" data-act="goto" data-view-target="settings">CONNECT PUBLISHER →</button>`;
  }

  function renderStats() {
    const ch = state.channel;
    const scheduled = state.items.filter(i => i.status === 'scheduled').length;
    const waiting = state.items.filter(i => i.status === 'review' || i.status === 'held').length;
    const published = state.items.filter(i => i.status === 'published').length;
    const ready = state.items.filter(i => i.status === 'ready').length;
    $('#stats').innerHTML = [
      stat(scheduled, 'Scheduled'),
      stat(waiting, 'Need your OK'),
      stat(ready, 'Ready to upload'),
      stat(published, 'Posted'),
      stat(ch.days.length * ch.hours.length, 'Post slots / week'),
    ].join('');
  }

  const stat = (n, label) => `<div class="stat"><b>${n}</b><span>${esc(label)}</span></div>`;

  function renderBrain() {
    const ch = state.channel;
    const profile = STYLES[ch.style] || STYLES.best;
    const rows = [
      ['Content type', profile.label],
      ['Format', FORMATS[ch.format] || ch.format],
      ['Clip length', ch.length + ' seconds'],
      ['Clips per video', ch.batch],
      ['Final call', ch.autonomy === 'auto' ? 'The AI decides' : ch.autonomy === 'review' ? 'You approve each clip' : 'Drafts only'],
      ['It must clear', ch.minScore + ' score + ' + pct(ch.confidenceFloor) + ' confidence'],
      ['Posts', ch.days.length + '×/week at ' + ch.hours.join(' and ')],
      ['YouTube', ch.yt && ch.yt.accessToken ? (ch.yt.title || 'Connected') : 'Not connected'],
      ['Live pilot', ch.live && ch.live.startedAt ? 'Watching ' + (ch.live.title || 'a stream') : 'Not watching'],
      ['Watching for moments', ch.live && ch.live.watch ? (ytState().accessToken ? 'On' : 'Needs YouTube') : 'Off'],
      ['Live clips', ch.live && ch.live.original !== false ? 'Original commentary' : 'Raw cuts'],
      ['AI producer', ch.auto && ch.auto.on ? 'On — one every ' + ch.auto.everyHours + ' h' : 'Off'],
      ['Upload endpoint', ch.publish ? 'Set' : 'Not set'],
    ];
    $('#brainSummary').innerHTML = rows.map(r => `<div class="kv"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('');
  }

  function renderRunResults() {
    const wrap = $('#runResults');
    const items = lastRun.map(byId).filter(Boolean).sort((a, b) => a.start - b.start);
    if (!items.length) { wrap.innerHTML = ''; return; }
    wrap.innerHTML = `<div class="panel"><div class="tag">JUST MADE</div><h2>${items.length} clip${items.length > 1 ? 's' : ''} from this video</h2><p class="sub">Each one is already cut and written. Approve it, hold it, or open it in the Editor to change the cut.</p><div class="stack">${items.map(itemCard).join('')}</div></div>`;
  }

  function statusChip(status) {
    return `<span class="status-chip s-${status}">${esc(statusLabel(status))}</span>`;
  }

  function itemCard(item) {
    const when = item.scheduledAt && item.status === 'scheduled'
      ? `${esc(fmtDay(item.scheduledAt))} · ${esc(fmtClock(item.scheduledAt))} <span class="cd" data-until="${esc(item.scheduledAt)}"></span>`
      : item.publishedAt ? 'Published ' + esc(fmtDay(item.publishedAt)) : esc(statusLabel(item.status));

    const img = item.source.thumbnail
      ? `<img src="${esc(item.source.thumbnail)}" alt="" loading="lazy" onerror="this.remove()">`
      : '<span>NO THUMBNAIL</span>';

    const tags = item.tags.slice(0, 6).map(t => `<span class="chip">#${esc(t)}</span>`).join('');
    const reasons = (item.decision.reasons || []).slice(0, 4).map(r => `<li>${esc(r)}</li>`).join('');

    let actions = `<button type="button" data-act="open-editor" data-id="${item.id}">EDIT</button>`;
    if (item.status === 'review') {
      actions += `<button type="button" class="go" data-act="approve" data-id="${item.id}">APPROVE &amp; SCHEDULE</button><button type="button" data-act="hold" data-id="${item.id}">HOLD</button>`;
    } else if (item.status === 'scheduled') {
      actions += `<button type="button" class="go" data-act="publish-now" data-id="${item.id}">PUBLISH NOW</button><button type="button" data-act="reschedule" data-id="${item.id}">RESCHEDULE</button><button type="button" data-act="hold" data-id="${item.id}">HOLD</button>`;
    } else if (item.status === 'held') {
      actions += `<button type="button" class="go" data-act="approve" data-id="${item.id}">APPROVE &amp; SCHEDULE</button>`;
    } else if (item.status === 'ready') {
      actions += `<button type="button" class="go" data-act="retry-publish" data-id="${item.id}">TRY PUBLISHING AGAIN</button>`;
    } else if (item.status === 'failed') {
      actions += `<button type="button" class="go" data-act="retry-publish" data-id="${item.id}">RETRY PUBLISH</button>`;
    }

    return `<article class="item">
      <div class="thumb">${img}<span class="len">${fmtLen(item.end - item.start)}</span></div>
      <div>
        <div class="item-top">${statusChip(item.status)}<span class="muted">${when}</span>${item.live ? '<span class="chip live-chip">LIVE CUT</span>' : ''}${item.original ? '<span class="chip solid">AI TAKE</span>' : ''}${item.autoPicked ? '<span class="chip solid">AI PICKED</span>' : ''}${item.kind === 'script' ? '<span class="chip solid">SCRIPT</span>' : ''}</div>
        <h3>${esc(item.title)}</h3>
        <p class="muted">${esc(truncate(item.hook, 120))}</p>
        <div class="score"><span style="width:${Math.round(item.score)}%"></span></div>
        <div class="score-meta"><span>SCORE ${Math.round(item.score)}/100</span><span>CONFIDENCE ${pct(item.confidence)}</span></div>
        <div class="chips">${tags}</div>
        <ul class="reasons">${reasons}</ul>
        <div class="actions">${actions}</div>
      </div>
    </article>`;
  }

  /* ------------------------------------------------------------------ *
   *  Editor view
   * ------------------------------------------------------------------ */
  function renderEditor() {
    const pick = $('#editorPick');
    const body = $('#editorBody');
    const editable = state.items.filter(i => ['review', 'held', 'scheduled', 'ready', 'failed'].includes(i.status));
    if (!editable.length) {
      pick.innerHTML = '';
      pick.disabled = true;
      body.innerHTML = `<div class="empty">No clips to edit yet. Paste a video link on the Autopilot tab and press the green button — the moments it picks land here, ready to change.</div>`;
      return;
    }
    pick.disabled = false;
    if (!editable.some(i => i.id === editorId)) {
      editorId = (editable.find(i => i.status === 'review') || editable[0]).id;
    }
    pick.innerHTML = editable.map(i => `<option value="${i.id}" ${i.id === editorId ? 'selected' : ''}>${esc(statusLabel(i.status))} · ${esc(truncate(i.title, 62))}</option>`).join('');

    const item = byId(editorId);
    if (!item) { body.innerHTML = ''; return; }

    const proposed = item.status === 'scheduled' && item.scheduledAt ? item.scheduledAt : (nextSlots(state.channel, 1, Date.now())[0] || '');
    const whenDate = proposed ? isoDateLocal(proposed) : '';
    const whenTime = proposed ? isoTimeLocal(proposed) : '';
    const whenNow = item.status === 'scheduled' && item.scheduledAt
      ? `Currently set for ${fmtDay(item.scheduledAt)} at ${fmtClock(item.scheduledAt)}.`
      : 'Leave it empty and the AI picks the next free slot, or set your own time.';
    const dur = Math.max(10, Math.round(item.source.durationSec || item.end + 30));
    const start = Math.round(item.start);
    const end = Math.round(item.end);
    const frameClass = item.format === '9:16' ? 'frame v916' : 'frame';

    let preview;
    if (item.source.videoId) {
      const src = `https://www.youtube.com/embed/${encodeURIComponent(item.source.videoId)}?start=${start}&end=${end}&rel=0&modestbranding=1`;
      preview = `<div class="${frameClass}" id="previewFrame"><iframe id="previewFrameSrc" src="${esc(src)}" title="Clip preview" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>`;
    } else {
      preview = `<div class="frame placeholder">${item.kind === 'script' ? 'Original video script plan — beats are below. There is no video to preview yet.' : 'No video id on this source, so there is nothing to preview.'}</div>`;
    }

    const segs = item.segments.slice(0, 60).map(s => `<p class="seg"><b>${esc(fmtStamp(s.t))}</b>${esc(s.text)}</p>`).join('');

    const reasons = (item.decision.reasons || []).map(r => `<li>${esc(r)}</li>`).join('');

    body.innerHTML = `<div class="editor-grid">
      <div>
        ${preview}
        <div class="trims">
          <div class="marks"><label class="plain">IN <b id="inLabel">${esc(fmtStamp(start))}</b></label><label class="plain">OUT <b id="outLabel">${esc(fmtStamp(end))}</b></label></div>
          <input type="range" data-field="start" min="0" max="${Math.max(1, dur - 5)}" step="1" value="${start}">
          <input type="range" data-field="end" min="5" max="${dur}" step="1" value="${end}" style="margin-top:10px">
          <p class="muted" style="margin-top:10px">Clip length <b>${fmtLen(item.end - item.start)}</b> · score ${Math.round(item.score)}/100 · confidence ${pct(item.confidence)}</p>
        </div>
        ${segs ? `<details><summary>Transcript used (${item.segments.length} lines)</summary>${segs}</details>` : ''}
        ${item.kind === 'script' ? `<details open><summary>Script beats</summary>${(item.beats || []).map(b => `<p class="seg">${esc(b)}</p>`).join('')}</details>` : ''}
        ${item.commentary ? `<details open><summary>The AI voiceover (${item.commentary.spoken.length} lines)</summary>${item.commentary.spoken.map((l, i) => `<p class="seg"><b>${i + 1}</b>${esc(l)}</p>`).join('')}<p class="muted" style="margin-top:10px">On-screen text: ${item.commentary.captions.map(c => esc(c)).join(' · ')}</p><p class="note">The AI reads these over the moment in the AI voiceover panel below — or press MAKE THE AI CLIP and it renders the whole video.</p></details>` : ''}
      </div>
      <div>
        <label for="edHook">Hook (first line viewers read)</label>
        <input id="edHook" data-field="hook" value="${esc(item.hook)}" autocomplete="off">
        <label for="edTitle">Title</label>
        <input id="edTitle" data-field="title" value="${esc(item.title)}" autocomplete="off">
        <label for="edDesc">Description</label>
        <textarea id="edDesc" data-field="description" rows="9">${esc(item.description)}</textarea>
        <label for="edTags">Tags (comma separated)</label>
        <input id="edTags" data-field="tags" value="${esc(item.tags.join(', '))}" autocomplete="off">
        <label for="edWhenDate">Date and time to post</label>
        <div class="when-row">
          <input id="edWhenDate" type="date" value="${esc(whenDate)}" aria-label="Post date">
          <input id="edWhenTime" type="time" value="${esc(whenTime)}" aria-label="Post time">
        </div>
        <p class="muted" style="margin-top:8px">${esc(whenNow)}</p>
        <p class="note" style="margin-top:14px">Change anything, then pick one: approve it for the next free slot, set the date and time above, or publish it now.</p>
        <div class="actions">
          <button type="button" class="go" data-act="schedule-at" data-id="${item.id}">SCHEDULE AT THIS TIME</button>
        </div>
        <div class="actions">
          <button type="button" class="go" data-act="approve" data-id="${item.id}">APPROVE &amp; SCHEDULE</button>
          <button type="button" data-act="publish-now" data-id="${item.id}">PUBLISH NOW</button>
          ${item.status === 'scheduled' ? `<button type="button" data-act="reschedule" data-id="${item.id}">RESCHEDULE</button>` : ''}
          <button type="button" data-act="hold" data-id="${item.id}">HOLD</button>
          <button type="button" class="danger" data-act="reject" data-id="${item.id}">REJECT</button>
        </div>
        <div class="decision"><b>AI DECISION · ${esc(statusLabel(item.status))}</b><ul class="reasons">${reasons}</ul></div>
      </div>
    </div>`;
  }

  function onEditorInput(e) {
    const field = e.target.dataset && e.target.dataset.field;
    if (!field) return;
    const item = byId(editorId);
    if (!item) return;

    if (field === 'start' || field === 'end') {
      let value = Math.round(Number(e.target.value) || 0);
      const duration = Math.max(10, Math.round(item.source.durationSec || item.end + 30));
      if (field === 'start') {
        value = clamp(value, 0, Math.max(0, Math.round(item.end) - 5));
        item.start = value;
        $('#inLabel').textContent = fmtStamp(value);
      } else {
        value = clamp(value, Math.round(item.start) + 5, duration);
        item.end = value;
        $('#outLabel').textContent = fmtStamp(value);
      }
      const label = $('#editorBody p.muted b');
      if (label) label.textContent = fmtLen(item.end - item.start);
      save();
      return;
    }

    if (field === 'tags') {
      item.tags = e.target.value.split(',').map(s => s.trim().replace(/\s+/g, '')).filter(Boolean).slice(0, 12);
    } else {
      item[field] = e.target.value;
    }
    save();
  }

  function onEditorChange(e) {
    const field = e.target.dataset && e.target.dataset.field;
    if (field !== 'start' && field !== 'end') return;
    const item = byId(editorId);
    if (!item || !item.source.videoId) return;
    const src = `https://www.youtube.com/embed/${encodeURIComponent(item.source.videoId)}?start=${Math.round(item.start)}&end=${Math.round(item.end)}&rel=0&modestbranding=1`;
    const frame = $('#previewFrameSrc');
    if (frame) frame.src = src;
  }

  /* ------------------------------------------------------------------ *
   *  Schedule view
   * ------------------------------------------------------------------ */
  function renderSchedule() {
    const ch = state.channel;
    const cadence = ch.days.length === 7 ? 'Every day' : ch.days.length + ' day' + (ch.days.length === 1 ? '' : 's') + ' a week';
    const mode = ch.autonomy === 'auto' ? 'The AI makes the final call.' : ch.autonomy === 'review' ? 'It proposes and waits for your OK.' : 'It only makes drafts.';
    $('#scheduleSub').textContent = `${cadence}, at ${ch.hours.join(' and ')}. ${mode} A clip needs a score of ${ch.minScore}+ and ${pct(ch.confidenceFloor)}+ confidence to be scheduled — or set any exact time in a clip’s editor.`;

    const scheduled = state.items.filter(i => i.status === 'scheduled').sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
    const ready = state.items.filter(i => i.status === 'ready').sort((a, b) => new Date(b.scheduledAt) - new Date(a.scheduledAt));
    const failed = state.items.filter(i => i.status === 'failed');
    const waiting = state.items.filter(i => i.status === 'review' || i.status === 'held');

    const body = $('#scheduleBody');
    if (!scheduled.length && !ready.length && !failed.length && !waiting.length) {
      body.innerHTML = `<div class="empty">Nothing scheduled yet. Paste a video on the Autopilot tab — the clips it makes appear here with the day and time they post.</div>`;
      renderLog();
      return;
    }

    let html = '';
    if (scheduled.length) {
      html += `<div class="group-title">Going out next</div>`;
      let lastDay = '';
      scheduled.forEach(item => {
        const day = fmtDay(item.scheduledAt);
        if (day !== lastDay) { lastDay = day; }
        html += scheduleRow(item, false);
      });
    }
    if (ready.length) {
      html += `<div class="group-title">Ready — waiting for you</div>`;
      ready.forEach(item => { html += scheduleRow(item, false); });
    }
    if (failed.length) {
      html += `<div class="group-title">Failed publish attempts</div>`;
      failed.forEach(item => { html += scheduleRow(item, false); });
    }
    if (waiting.length) {
      html += `<div class="group-title">Need your OK</div>`;
      waiting.forEach(item => { html += scheduleRow(item, true); });
    }
    body.innerHTML = html;
    renderLog();
    updateCountdowns();
  }

  function scheduleRow(item, waiting) {
    const when = item.scheduledAt ? `${esc(fmtDay(item.scheduledAt))}<br><span>${esc(fmtClock(item.scheduledAt))}${item.status === 'scheduled' ? ` · <span class="cd" data-until="${esc(item.scheduledAt)}"></span>` : ''}</span>` : '—';
    const meta = item.kind === 'script'
      ? 'Script plan · needs a render'
      : `${esc(item.source.channel)} · ${esc(fmtStamp(item.start))}–${esc(fmtStamp(item.end))}${item.live ? ' · live' : ''}${item.original ? ' · AI take' : ''}`;
    const actions = waiting
      ? `<button type="button" class="go" data-act="approve" data-id="${item.id}">APPROVE</button><button type="button" data-act="open-editor" data-id="${item.id}">EDIT</button>`
      : item.status === 'scheduled'
        ? `<button type="button" class="go" data-act="publish-now" data-id="${item.id}">PUBLISH NOW</button><button type="button" data-act="open-editor" data-id="${item.id}">EDIT TIME</button><button type="button" data-act="reschedule" data-id="${item.id}">MOVE</button><button type="button" data-act="hold" data-id="${item.id}">HOLD</button>`
        : item.status === 'ready' || item.status === 'failed'
          ? `<button type="button" class="go" data-act="retry-publish" data-id="${item.id}">RETRY</button><button type="button" data-act="open-editor" data-id="${item.id}">EDIT</button>`
          : `<button type="button" data-act="open-editor" data-id="${item.id}">EDIT</button>`;

    const why = item.lastError ? `<div class="muted" style="margin-top:4px;color:#ff9aa6">${esc(truncate(item.lastError, 120))}</div>` : '';

    return `<div class="row">
      <div class="row-time">${when}</div>
      <div class="row-main"><b>${esc(truncate(item.title, 92))}</b><span class="muted">${meta}</span>${why}</div>
      <div class="row-side">${statusChip(item.status)}${actions}</div>
    </div>`;
  }

  function renderLog() {
    const el = $('#logBody');
    if (!state.log.length) {
      el.innerHTML = `<div class="empty">No decisions yet. Every clip it schedules, holds or asks you about is written here in plain words.</div>`;
      return;
    }
    el.innerHTML = `<div class="log">${state.log.slice(0, 40).map(entry => `<div class="log-entry"><div><b>${esc(fmtDay(entry.at))}</b><br><span>${esc(fmtClock(entry.at))}</span></div><div>${esc(entry.text)}<br><span class="log-kind">${esc(entry.kind.toUpperCase())}</span></div></div>`).join('')}</div>`;
  }

  /* ------------------------------------------------------------------ *
   *  Library view
   * ------------------------------------------------------------------ */
  function renderLibrary() {
    const published = state.items.filter(i => i.status === 'published').sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
    const el = $('#libraryBody');
    if (!published.length) {
      el.innerHTML = `<div class="empty">Nothing posted yet. A clip appears here after it goes to YouTube, with the text it posted.</div>`;
      return;
    }
    el.innerHTML = `<div class="stack">${published.map(item => `<article class="item">
      <div class="thumb">${item.source.thumbnail ? `<img src="${esc(item.source.thumbnail)}" alt="" loading="lazy" onerror="this.remove()">` : '<span>NO THUMBNAIL</span>'}<span class="len">${fmtLen(item.end - item.start)}</span></div>
      <div>
        <div class="item-top">${statusChip('published')}<span class="muted">${item.publishedAt ? esc(fmtDay(item.publishedAt) + ' ' + fmtClock(item.publishedAt)) : ''}</span>${item.publishRef ? `<a class="chip solid" href="${esc(item.publishRef)}" target="_blank" rel="noopener">OPEN POST ↗</a>` : ''}</div>
        <h3>${esc(item.title)}</h3>
        <p class="muted">${esc(truncate(item.hook, 120))}</p>
        <div class="chips">${item.tags.slice(0, 6).map(t => `<span class="chip">#${esc(t)}</span>`).join('')}</div>
        <div class="actions"><button type="button" data-act="copy-desc" data-id="${item.id}">COPY POST TEXT</button>${item.source.url ? `<a class="chip" href="${esc(item.source.url)}" target="_blank" rel="noopener">SOURCE VIDEO ↗</a>` : ''}</div>
      </div>
    </article>`).join('')}</div>`;
  }

  /* ------------------------------------------------------------------ *
   *  YouTube channel connection — browser OAuth (PKCE) + CORS upload
   * ------------------------------------------------------------------ */
  const YT_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.upload';
  const YT_MEMO = 'clipforge.oauth';
  let ytPickOpen = false;

  function ytDefaults() {
    return { clientId: '', clientSecret: '', redirect: '', accessToken: '', refreshToken: '', expiresAt: 0, id: '', title: '', avatar: '', connectedAt: '', lastOkAt: '', lastError: null };
  }

  // The AI producer: it looks at YouTube, picks one video, writes and voices its own
  // take, renders it, and waits for one OK before posting it at its slot.
  function autoDefaults() {
    return { on: false, topic: '', everyHours: 6, lastAt: 0, used: [], busy: false, status: '', pick: null };
  }

  // The live pilot: the one stream being watched, the clock that cuts from it and how
  // patient the cut should be. Everything else (clips, schedule) lives in the normal state.
  function liveDefaults() {
    return {
      url: '',
      videoId: '',
      title: '',
      channel: '',
      thumbnail: '',
      startedAt: '',
      offsetSec: 0,
      reactionSec: 8,
      autoEverySec: 0,
      lastAutoAt: 0,
      lastCutMs: 0,
      lastCutAt: '',
      cuts: 0,
      lastError: '',
      watch: true,
      original: true,
      pollSec: 10,
      lastPollAt: 0,
      voiceId: 'en_US-hfc_female-medium',
      samples: [],
      broadcast: '',
      viewers: 0,
      peakViewers: 0,
      actualStartAt: '',
      chatId: '',
      chatToken: '',
      chatNextAt: 0,
      chatCount: 0,
      chatLines: [],
      lastMomentMs: 0,
      moments: 0,
      lastMoment: '',
      lastPollError: '',
    };
  }

  // Google's OAuth failures, rewritten as what the person can actually do.
  // Steps may contain links, <b> and the {uri} token (this app's redirect URI).
  const YT_FIX = {
    testing: {
      label: 'Access blocked — app is still in Testing',
      title: 'Google is only letting the testers you listed into this app',
      plain: 'Your Google Cloud project is in Testing, so Google turns away every account that is not on the test-user list of the project this client ID belongs to. That is the whole error — the account printed on Google’s page is not on that project’s list.',
      steps: [
        'Open {consent}. Clipforge’s client ID belongs to Google Cloud project <b>{project}</b>; test users added to any other project do nothing for this client ID.',
        'Check the project menu at the top of Google Cloud shows that same project. The consent screen may be called <b>Google Auth Platform → Audience</b> now.',
        'Press <b>+ ADD USERS</b> under <b>Test users</b> and add the address printed on Google’s error page — that exact Gmail, no dots or spaces added — then Save.',
        'Wait 5–10 minutes (Google does not apply new testers instantly), then press <b>CONNECT YOUTUBE CHANNEL</b> here.',
      ],
      note: 'If that account also shows in Test users on this page, it is almost certainly listed in a different Cloud project than the client ID — the number in step 1 is the one that counts. If the link says “Google Auth Platform not configured”, that is the wrong project too. Not sure which project owns the client? Create a fresh <b>Web application</b> OAuth client in the project where your email is already a test user, add the redirect URI, and paste the new client ID here — that always converges. Still blocked after 10 minutes? Google now blocks new YouTube permissions for External projects even for listed testers — switch to <b>Personal mode</b> (the “This app is blocked” fix). Your External project cannot be turned into a Personal one, so the extra project is expected. A Testing app is capped at 100 testers, and Google ends a Testing sign-in after 7 days.',
      link: 'https://console.cloud.google.com/apis/credentials/consent',
    },
    redirect: {
      label: 'redirect_uri_mismatch',
      title: 'Google does not recognise the address it should send you back to',
      plain: 'Your OAuth client must list this app’s address exactly. Google compares character for character — http against https, a missing trailing slash or a different host all count as a different address.',
      steps: [
        'Open <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener">Credentials</a>, click your OAuth client and find <b>Authorised redirect URIs</b>.',
        'Press <b>ADD URI</b> and paste this exact address:',
        '{uri}',
        'Save, wait a minute, then press Connect again. Keep using this same address — if you switch between the GitHub Pages link and the Worker link, add both.',
      ],
      note: 'If you just saved this address in Google Cloud, Google can take from 5 minutes to a few hours to start using it — its own page says so. Wait, reload Clipforge and press CONNECT again; Clipforge keeps asking Google which spelling of this address is live. If it is still refused hours later, then the client ID came from a different client than the one you edited — copy the ID and the secret again from that client’s page. If you opened a downloaded copy of the app, Google has no web address to return to at all — connect from the hosted link.',
      link: 'https://console.cloud.google.com/apis/credentials',
    },
    client: {
      label: 'invalid_client',
      title: 'Google does not recognise that OAuth client ID',
      plain: 'The client ID here does not match a Web OAuth client Google knows: it has a typo, comes from another project, or that client was deleted.',
      steps: [
        'Open <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener">Credentials</a> and copy the client ID again. It ends in <b>.apps.googleusercontent.com</b> and its type must be <b>Web application</b>.',
        'Paste it in the box here (it replaces the old one) and press Connect.',
        'If that client is gone, create a new one: <b>Create credentials → OAuth client ID → Web application</b>, add the redirect URI shown with the other fixes, then paste the new ID.',
      ],
      note: 'A client ID from a different Google Cloud project will never match this consent screen or its test users. Use one project everywhere.',
      link: 'https://console.cloud.google.com/apis/credentials',
    },
    expired: {
      label: 'Google ended the sign-in',
      title: 'Your YouTube permission expired — connect again to keep posting',
      plain: 'Google gives a Testing-mode app a long-lived permission that lasts 7 days, and ends it immediately if you removed Clipforge in your Google Account. Your channel is fine; this browser just has to ask again.',
      steps: [
        'Press <b>CONNECT YOUTUBE CHANNEL</b> below and pick the same channel account.',
        'Approve both YouTube permissions on Google’s screen, then come back here.',
        'Nothing is lost — clips, schedules and post text stay on this device. Only the permission is renewed.',
      ],
      note: 'If it stops every week, that is Google’s Testing-mode limit, not this app. A <b>Personal mode</b> app has no weekly expiry and no review — see the “This app is blocked” fix; that is the way out for a personal app.',
      link: 'https://myaccount.google.com/permissions',
    },
    code: {
      label: 'The sign-in link was already used',
      title: 'That sign-in took too long or was used twice',
      plain: 'Google’s one-time code can only be exchanged once, and only for a few minutes. Reloading or pressing Back on the way back can use it up.',
      steps: [
        'Press <b>CONNECT YOUTUBE CHANNEL</b> again — that creates a fresh code.',
        'Finish on Google’s screen without reloading this page in between.',
      ],
      note: '',
      link: '',
    },
    denied: {
      label: 'Sign-in cancelled',
      title: 'Google sent you back without permission',
      plain: 'You closed the Google screen or pressed Cancel, so nothing was connected. No upload happened and nothing changed on your channel.',
      steps: [
        'Press <b>CONNECT YOUTUBE CHANNEL</b> again.',
        'On Google’s screen choose your channel account and press Allow for both YouTube permissions.',
      ],
      note: '',
      link: '',
    },
    workspace: {
      label: 'Blocked by a Google Workspace admin',
      title: 'Your work Google account is not allowed to use this app',
      plain: 'A Google Workspace administrator has restricted which apps this account may authorise, so Google stops before Clipforge sees a request.',
      steps: [
        'Sign in with a personal Gmail account instead of the work account, or',
        'Ask your Workspace administrator to allow this OAuth client ID.',
      ],
      note: '',
      link: '',
    },
    secret: {
      label: 'Google wants the client secret too',
      title: 'The permission is refused without the OAuth client secret',
      plain: 'Google ends the sign-in with “client_secret is missing”: the client ID alone can open the consent screen, but the permission exchange at the very end needs the client secret that belongs to that same client.',
      steps: [
        'Open <a href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noopener">Clients</a>, click your client and copy the <b>Client secret</b> (starts with <code>GOCSPX-</code>) shown under the client ID.',
        'Paste it in the <b>OAuth client secret</b> box here, under the client ID, then press <b>CONNECT</b> again.',
        'Both values come from the same client — a secret from another client is refused too.',
      ],
      note: 'The secret stays in this browser only and belongs to your own project — never share it or put it on a public page. If you rotate it in Google Cloud, paste the new one here.',
      link: 'https://console.cloud.google.com/auth/clients',
    },
    org: {
      label: 'This app is limited to one organisation',
      title: 'This OAuth app only accepts accounts inside one organisation',
      plain: 'The OAuth client was set up as “Internal”, so only accounts inside that Google Workspace organisation can use it.',
      steps: [
        'Sign in with an account inside that organisation, or',
        'Set the OAuth consent screen to <b>External</b> and add the account as a test user.',
      ],
      note: '',
      link: 'https://console.cloud.google.com/apis/credentials/consent',
    },
    blocked: {
      label: '“This app is blocked”',
      title: 'Google blocks new YouTube permissions for “External” apps',
      plain: 'A Google Cloud app set to External is hard-blocked before the consent screen: “This app is blocked”, no code, no way to continue — even when your account is a test user, the app is published and the YouTube scopes are declared. Google’s own route for an app only you use is Personal mode, which is never blocked and needs no review.',
      steps: [
        'Open the <a href="https://console.cloud.google.com/auth/overview/personal" target="_blank" rel="noopener">Personal mode page</a>. It creates its own project (named personal-mode-app) and the OAuth client in one step — your existing External project cannot be switched, so this new one is expected.',
        'Application type → <b>Web application</b>, and paste this exact redirect URI:',
        '{uri}',
        'In that new project enable <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">YouTube Data API v3</a> — Personal mode does not turn it on for you.',
        'Copy the client ID it shows and paste it in the box here — not your old External one.',
        'Press <b>CONNECT</b> signed in with <b>the same Google Account that created it</b>: a Personal mode app answers only its creator.',
      ],
      note: 'Personal mode has no verification, no “unverified app” screen and no weekly reconnect. If Google says “client_user_mismatch” afterwards, you signed in with another account — that is the “wrong Google Account” fix.',
      link: 'https://console.cloud.google.com/auth/overview/personal',
    },
    personal: {
      label: 'client_user_mismatch — wrong Google Account',
      title: 'A Personal mode app only answers the account that created it',
      plain: 'This client ID belongs to a Personal mode app, and Google only lets the Google Account that created it use it. Any other account gets client_user_mismatch before the consent screen — most often because the app was created with the Gmail that holds the website while the YouTube channel lives on a different Gmail.',
      steps: [
        'The app must be created with the Gmail that owns the YouTube channel — not the Gmail the website was made with. In Chrome, switch to that channel’s Gmail first (profile picture → <b>Switch account</b>).',
        'Open the <a href="https://console.cloud.google.com/auth/overview/personal" target="_blank" rel="noopener">Personal mode page</a> while signed in with that Gmail and create a fresh app there — Personal mode only ever answers its creator, so a client made by the other Gmail can never post to this channel.',
        'In that new project enable <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">YouTube Data API v3</a>, add this exact redirect URI to its Web client, and keep using this same address:',
        '{uri}',
        'Paste that new client ID here and press <b>CONNECT</b> while still signed in with the channel’s Gmail.',
      ],
      note: 'The channel stays the one on that Gmail — Clipforge can only post to a channel owned by the account that created the Google Cloud app.',
      link: 'https://console.cloud.google.com/auth/overview/personal',
    },
    scope: {
      label: 'YouTube permissions are missing',
      title: 'Google is not offering the YouTube permissions this app needs',
      plain: 'The YouTube Data API is off for this project, or the consent screen does not list the read and upload permissions, so Google has nothing to approve.',
      steps: [
        'Enable <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">YouTube Data API v3</a> for this project.',
        'On the OAuth consent screen add the scopes <code>youtube.readonly</code> and <code>youtube.upload</code>.',
        'Save, wait a minute, then press Connect again.',
      ],
      note: '',
      link: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com',
    },
    channel: {
      label: 'That account has no YouTube channel',
      title: 'This Google account has no YouTube channel yet',
      plain: 'Uploading needs a channel, and a Google account only gets one after it creates it on YouTube.',
      steps: [
        'Open <a href="https://www.youtube.com" target="_blank" rel="noopener">YouTube</a> with the same account and create a channel (it takes one tap).',
        'Come back here and press <b>CONNECT YOUTUBE CHANNEL</b> again.',
      ],
      note: '',
      link: 'https://www.youtube.com',
    },
    quota: {
      label: 'YouTube’s daily limit is used up',
      title: 'YouTube is not taking more uploads today',
      plain: 'YouTube caps how many videos one channel can send through its API each day. The upload was refused before it started, so nothing half-uploaded.',
      steps: [
        'Try again tomorrow — the limit resets at midnight Pacific time.',
        'Or upload this one from YouTube Studio by hand; everything else stays scheduled here.',
      ],
      note: '',
      link: 'https://studio.youtube.com',
    },
    upload: {
      label: 'YouTube refused the file',
      title: 'YouTube did not accept that video file',
      plain: 'YouTube checks the file before it lets it in. A format it does not read, a channel that has not been verified for long videos, or a brand-new channel can be refused.',
      steps: [
        'Use a file YouTube already plays — MP4 with H.264 video and AAC audio is the safe choice.',
        'If the clip is over 15 minutes, verify the channel at <a href="https://www.youtube.com/verify" target="_blank" rel="noopener">youtube.com/verify</a>.',
        'On a brand-new channel, upload one video by hand on YouTube once, then retry here.',
        'The log on the Settings page keeps Google’s exact words if you need them.',
      ],
      note: '',
      link: 'https://www.youtube.com/verify',
    },
    network: {
      label: 'The browser stopped the upload',
      title: 'This browser did not let the file leave',
      plain: 'Clipforge can only upload from the hosted page. A downloaded copy of the app, or a private window, cannot send the file.',
      steps: [
        'Open the hosted link (GitHub Pages or your Worker link) and upload from there.',
        'Keep this screen open until the progress bar finishes.',
      ],
      note: '',
      link: '',
    },
    unknown: {
      label: 'Google refused the request',
      title: 'Google refused the request without a clear reason',
      plain: 'Clipforge could not read a cause from Google’s reply. In practice it is almost always one of three things: the account is not on the test-user list, the redirect URI does not match, or the YouTube API is off.',
      steps: [
        'Check the redirect URI for this app:',
        '{uri}',
        'Add the Google account you sign in with under <b>Test users</b> on the OAuth consent screen.',
        'Enable <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">YouTube Data API v3</a> for the same project.',
      ],
      note: 'Google’s own words are under “What Google actually said” below.',
      link: 'https://console.cloud.google.com/apis/credentials',
    },
  };

  function ytFixFor(raw, code, hint) {
    if (hint && YT_FIX[hint]) return hint;
    const text = (String(raw || '') + ' ' + String(code || '')).toLowerCase();
    if (/has not completed the google verification|verification process/.test(text)) return 'testing';
    if (/redirect_uri_mismatch|redirect uri mismatch/.test(text)) return 'redirect';
    if (/invalid_grant|expired or revoked|token has been expired|invalid credentials/.test(text)) return 'expired';
    if (/client_secret is missing|client secret is missing|client_secret|provided client secret/.test(text)) return 'secret';
    if (/deleted_client|invalid_client|oauth client was not found/.test(text)) return 'client';
    if (/unauthorized_client/.test(text)) return 'client';
    if (/admin_policy_enforced|admin policy|admin_policy/.test(text)) return 'workspace';
    if (/org_internal/.test(text)) return 'org';
    if (/client_user_mismatch|client user mismatch/.test(text)) return 'personal';
    if (/this app is blocked|app is blocked|has been blocked/.test(text)) return 'blocked';
    if (/invalid_scope|insufficient_scope|not enabled|accessnotconfigured/.test(text)) return 'scope';
    if (/youtubesignuprequired|no youtube channel/.test(text)) return 'channel';
    if (/quotaexceeded|quota exceeded/.test(text)) return 'quota';
    if (/browser blocked the upload|networkerror|failed to fetch/.test(text)) return 'network';
    if (/refused the upload|upload failed|invalid file|processingfailure|failedprecondition/.test(text)) return 'upload';
    if (/access_denied|denied the request/.test(text)) return 'denied';
    return 'unknown';
  }

  function ytError(kind, raw, stage) {
    const yt = ytState();
    yt.lastError = {
      kind: YT_FIX[kind] ? kind : 'unknown',
      raw: String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 300),
      stage: stage || 'auth',
      at: nowIso(),
    };
    save();
  }

  function clearYtError() {
    const yt = ytState();
    if (!yt.lastError) return;
    yt.lastError = null;
    save();
  }

  const ytState = () => state.channel.yt || (state.channel.yt = ytDefaults());
  const ytConnected = () => Boolean(ytState().accessToken);

  function redirectUri() {
    if (location.protocol === 'file:') return '';
    const path = location.pathname.replace(/index\.html$/, '');
    return location.origin + (path || '/');
  }

  // The address Google asked for, once its token endpoint accepted one that is
  // not this page's own spelling (a missing trailing slash, for example).
  function ytRedirect() {
    const chosen = ytState().redirect || '';
    return chosen && chosen.indexOf(location.origin) === 0 ? chosen : redirectUri();
  }

  // The spellings of this page Google might have on the client instead: with a
  // trailing slash, without one, or with index.html on the end.
  function redirectCandidates() {
    const own = redirectUri();
    if (!own) return [];
    const base = own.replace(/\/+$/, '');
    const out = [own, base, base + '/index.html'];
    return out.filter((u, i) => u && out.indexOf(u) === i);
  }

  function b64url(bytes) {
    let raw = '';
    for (let i = 0; i < bytes.length; i++) raw += String.fromCharCode(bytes[i]);
    return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  // Ask Google about the client and the redirect address before sending anyone to
  // Google's error page: a dummy code that is spelled right only fails with
  // invalid_grant, while a wrong client or unregistered address fails first.
  async function preflightYt(clientId, secret, redirect) {
    try {
      const body = new URLSearchParams({
        client_id: clientId,
        code: 'clipforge-preflight',
        grant_type: 'authorization_code',
        redirect_uri: redirect || redirectUri(),
      });
      if (secret) body.set('client_secret', secret);
      const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      });
      let data = {};
      try { data = await res.json(); } catch (err) { data = {}; }
      const text = String(data.error || '') + ' ' + String(data.error_description || '');
      if (/invalid_grant/i.test(text)) return { verdict: 'ok', raw: '' };
      const kind = ytFixFor(text, data.error || '');
      return { verdict: kind === 'client' || kind === 'redirect' || kind === 'testing' || kind === 'secret' ? kind : 'unknown', raw: text.replace(/\s+/g, ' ').trim() };
    } catch (err) {
      return { verdict: 'unknown', raw: '' };
    }
  }

  async function startYtConnect() {
    const yt = ytState();
    const field = $('#ytClientId');
    const clientId = ((field && field.value) || yt.clientId || '').trim();
    if (!/\.apps\.googleusercontent\.com$/.test(clientId)) {
      toast('That does not look like an OAuth client ID — it ends in .apps.googleusercontent.com');
      return;
    }
    const secretField = $('#ytClientSecret');
    const clientSecret = ((secretField && secretField.value) || yt.clientSecret || '').trim();
    if (!clientSecret) {
      toast('Paste the client secret too — Google asks for it when it hands over the permission.');
      return;
    }
    yt.clientId = clientId;
    yt.clientSecret = clientSecret;
    yt.redirect = '';
    clearYtError();
    ytPickOpen = false;
    save();
    const check = $('#ytCheck');
    const stop = kind => {
      ytError(kind, kind === 'redirect' ? 'redirect_uri_mismatch' : kind, 'auth');
      if (check) check.textContent = '';
      toast(YT_FIX[kind].title);
      setView('settings');
      render();
      renderSettings();
    };
    if (check) check.textContent = 'Checking that client, its secret and this address with Google…';
    let pre = await preflightYt(clientId, clientSecret, redirectUri());
    if (pre.verdict === 'client' || pre.verdict === 'secret' || pre.verdict === 'testing') { stop(pre.verdict); return; }
    if (pre.verdict === 'redirect') {
      // Google knows the client and its secret, but not this spelling of the
      // address. Ask it which spelling of this page the client actually lists,
      // so a missing trailing slash does not dead-end on Google's error page.
      for (const candidate of redirectCandidates()) {
        if (candidate === redirectUri()) continue;
        if (check) check.textContent = 'This address is not on the client — checking ' + candidate + '…';
        const alt = await preflightYt(clientId, clientSecret, candidate);
        if (alt.verdict === 'ok') {
          yt.redirect = candidate;
          save();
          pre = alt;
          break;
        }
      }
    }
    if (pre.verdict === 'redirect') { stop('redirect'); return; }
    if (check) check.textContent = '';
    if (!window.crypto || !window.crypto.subtle) { toast('This browser cannot do the secure sign-in. Open it in Chrome.'); return; }
    if (location.protocol === 'file:') { toast('Open the hosted link to connect — a downloaded file has no address for Google to return to.'); return; }
    try {
      const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
      const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
      sessionStorage.setItem(YT_MEMO, JSON.stringify({ verifier, state, at: Date.now() }));
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.searchParams.set('client_id', clientId);
      url.searchParams.set('redirect_uri', ytRedirect());
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('scope', YT_SCOPE);
      url.searchParams.set('code_challenge', b64url(new Uint8Array(digest)));
      url.searchParams.set('code_challenge_method', 'S256');
      url.searchParams.set('access_type', 'offline');
      url.searchParams.set('prompt', 'consent');
      url.searchParams.set('include_granted_scopes', 'true');
      url.searchParams.set('state', state);
      location.assign(url.toString());
    } catch (err) {
      toast('Could not start the sign-in: ' + (err && err.message ? err.message : err));
    }
  }

  function applyToken(data) {
    const yt = ytState();
    yt.accessToken = data.access_token || yt.accessToken;
    if (data.refresh_token) yt.refreshToken = data.refresh_token;
    yt.expiresAt = Date.now() + Math.max(30, (Number(data.expires_in) || 3600) - 60) * 1000;
    yt.lastOkAt = nowIso();
    save();
  }

  async function loadYtChannel() {
    const yt = ytState();
    const token = await ytToken();
    if (!token) return false;
    const res = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
      headers: { Authorization: 'Bearer ' + token },
    });
    const data = await res.json();
    if (!res.ok) {
      const detail = (data.error && (data.error.message || data.error.status)) || 'HTTP ' + res.status;
      if (res.status === 401) throw new Error('invalid_grant: Token has been expired or revoked (' + detail + ')');
      throw new Error(detail);
    }
    const channel = (data.items || [])[0];
    if (!channel) throw new Error('This Google account has no YouTube channel.');
    yt.id = channel.id || '';
    yt.title = (channel.snippet && channel.snippet.title) || 'Your channel';
    yt.avatar = (channel.snippet && channel.snippet.thumbnails && (channel.snippet.thumbnails.default || {}).url) || '';
    yt.connectedAt = yt.connectedAt || nowIso();
    yt.lastOkAt = nowIso();
    save();
    return true;
  }

  async function ytRenewInBackground() {
    const yt = ytState();
    if (new URLSearchParams(location.search).get('code')) return;
    if (yt.accessToken && Date.now() >= (yt.expiresAt || 0) && !yt.refreshToken) {
      yt.accessToken = '';
      yt.lastError = { kind: 'expired', raw: 'No long-lived permission is stored on this device.', stage: 'auth', at: nowIso() };
      save();
      renderSettings();
      return;
    }
    if (!yt.refreshToken || !yt.clientId) return;
    if (Date.now() < (yt.expiresAt || 0)) return;
    try {
      const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: yt.clientId, client_secret: yt.clientSecret, refresh_token: yt.refreshToken, grant_type: 'refresh_token' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error_description || data.error || 'refresh failed');
      applyToken(data);
      render();
      renderSettings();
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      const kind = ytFixFor(msg, '');
      if (kind === 'expired' || kind === 'client' || kind === 'secret') {
        yt.accessToken = '';
        yt.refreshToken = '';
        yt.lastError = { kind, raw: String(msg).replace(/\s+/g, ' ').trim().slice(0, 300), stage: 'auth', at: nowIso() };
        log('failed', '', 'YouTube sign-in could not be renewed (' + kind + '): ' + msg);
        save();
        renderSettings();
      }
    }
  }

  async function finishYtConnect() {
    const params = new URLSearchParams(location.search);
    const code = params.get('code');
    const error = params.get('error');
    let memo = {};
    try { memo = JSON.parse(sessionStorage.getItem(YT_MEMO) || '{}'); } catch (err) { memo = {}; }
    if (!code && !error) {
      // Back without an answer: the person pressed Back from Google's error page.
      if (memo.verifier) {
        try { sessionStorage.removeItem(YT_MEMO); } catch (err) { /* older browsers */ }
        ytPickOpen = true;
        renderSettings();
        render();
      }
      return false;
    }
    try { history.replaceState({}, '', ytRedirect() || location.pathname); } catch (err) { /* older browsers */ }
    if (error) {
      const description = params.get('error_description') || params.get('error_uri') || '';
      const raw = error + (description ? ': ' + description : '');
      const kind = ytFixFor(raw, error);
      ytError(kind, raw, 'auth');
      log('failed', '', 'Google refused the YouTube connection (' + kind + '): ' + raw);
      toast(YT_FIX[kind].title);
      setView('settings');
      render();
      renderSettings();
      return true;
    }
    if (!memo.verifier || memo.state !== params.get('state')) {
      ytError('code', 'The one-time code did not match this browser (state mismatch).', 'auth');
      toast(YT_FIX.code.title);
      setView('settings');
      render();
      renderSettings();
      return true;
    }
    sessionStorage.removeItem(YT_MEMO);
    toast('Finishing the YouTube connection…');
    try {
      const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: ytState().clientId,
          client_secret: ytState().clientSecret,
          code,
          code_verifier: memo.verifier,
          grant_type: 'authorization_code',
          redirect_uri: ytRedirect(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const raw = [data.error, data.error_description].filter(Boolean).join(': ') || 'token exchange failed';
        let kind = ytFixFor(raw, data.error);
        if (kind === 'expired') kind = 'code';
        ytError(kind, raw, 'auth');
        log('failed', '', 'Google token exchange failed (' + kind + '): ' + raw);
        toast(YT_FIX[kind].title);
        render();
        renderSettings();
        return true;
      }
      clearYtError();
      applyToken(data);
      await loadYtChannel();
      toast('Connected: ' + ytState().title);
      setView('settings');
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      const kind = ytFixFor(msg, '');
      ytError(kind, msg, 'auth');
      log('failed', '', 'YouTube connect failed (' + kind + '): ' + msg);
      toast(YT_FIX[kind].title);
    }
    render();
    renderSettings();
    return true;
  }

  async function ytToken() {
    const yt = ytState();
    if (!yt.accessToken) {
      toast('Connect your YouTube channel first.');
      setView('settings');
      renderSettings();
      return '';
    }
    if (Date.now() < (yt.expiresAt || 0)) return yt.accessToken;
    if (!yt.refreshToken) {
      ytError('expired', 'No long-lived permission is stored on this device.', 'auth');
      toast(YT_FIX.expired.title);
      render();
      renderSettings();
      return '';
    }
    try {
      const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: yt.clientId, client_secret: yt.clientSecret, refresh_token: yt.refreshToken, grant_type: 'refresh_token' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error_description || data.error || 'refresh failed');
      applyToken(data);
      return ytState().accessToken;
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      const kind = ytFixFor(msg, '');
      ytError(kind, msg, 'auth');
      log('failed', '', 'YouTube sign-in could not be renewed (' + kind + '): ' + msg);
      if (kind === 'expired' || kind === 'client' || kind === 'secret') {
        ytState().accessToken = '';
        ytState().refreshToken = '';
        save();
      }
      toast(YT_FIX[kind].title);
      render();
      renderSettings();
      return '';
    }
  }

  function disconnectYt() {
    const yt = ytState();
    if (yt.accessToken) {
      fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(yt.accessToken), { method: 'POST' }).catch(() => {});
    }
    state.channel.yt = Object.assign(ytDefaults(), { clientId: yt.clientId, clientSecret: yt.clientSecret });
    ytPickOpen = false;
    save();
    render();
    renderSettings();
    toast('YouTube disconnected.');
  }

  function showUpload(title, pct, text) {
    let box = $('#ytUploadBox');
    if (!box) {
      box = document.createElement('div');
      box.id = 'ytUploadBox';
      box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:78px;z-index:190;background:#12151d;border:1px solid #2b3140;border-radius:10px;padding:12px 14px;font:12px/1.5 Arial,sans-serif;color:#e8ecf2;box-shadow:0 10px 30px rgba(0,0,0,.45)';
      box.innerHTML = '<b id="ytUploadTitle" style="display:block;margin-bottom:8px"></b><div style="height:6px;background:#222836;border-radius:99px;overflow:hidden"><span id="ytUploadBar" style="display:block;height:100%;width:0;background:#c7ff62;transition:width .2s"></span></div><p id="ytUploadText" style="margin:8px 0 0;color:#9aa2ae"></p>';
      document.body.appendChild(box);
    }
    $('#ytUploadTitle').textContent = title;
    $('#ytUploadBar').style.width = Math.max(0, Math.min(100, pct)) + '%';
    $('#ytUploadText').textContent = text;
  }

  function hideUpload() {
    const box = $('#ytUploadBox');
    if (box) box.remove();
  }

  let ytPendingItem = '';

  function askForVideo(item) {
    ytPendingItem = item.id;
    const input = $('#videoFile');
    if (!input) { toast('This browser cannot pick files.'); return; }
    input.value = '';
    input.click();
  }

  async function uploadClip(file, item) {
    const token = await ytToken();
    if (!token) return;
    const soon = item.scheduledAt && new Date(item.scheduledAt).getTime() > Date.now() + 16 * 60000;
    const meta = {
      snippet: {
        title: truncate(item.title, 95) || 'Clipforge clip',
        description: (item.description || '') + '\n\nClipped with Clipforge AI.',
        tags: (item.tags || []).slice(0, 15),
        categoryId: '22',
      },
      status: { privacyStatus: soon ? 'private' : 'public', selfDeclaredMadeForKids: false },
    };
    if (soon) meta.status.publishAt = new Date(item.scheduledAt).toISOString();

    showUpload(truncate(item.title, 40), 0, 'Asking YouTube for an upload slot…');
    try {
      const startRes = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': String(file.size),
          'X-Upload-Content-Type': file.type || 'video/mp4',
        },
        body: JSON.stringify(meta),
      });
      if (!startRes.ok) {
        const detail = await startRes.text();
        throw new Error('YouTube refused the upload (' + startRes.status + '): ' + detail.slice(0, 180));
      }
      const sessionUrl = startRes.headers.get('location') || startRes.headers.get('Location');
      if (!sessionUrl) throw new Error('YouTube did not return an upload URL.');

      const uploaded = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', sessionUrl, true);
        xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
        xhr.upload.onprogress = ev => {
          if (!ev.lengthComputable) return;
          const pct = (ev.loaded / ev.total) * 100;
          showUpload(truncate(item.title, 40), pct, Math.round(ev.loaded / 1048576) + ' of ' + Math.round(ev.total / 1048576) + ' MB · keep this screen open');
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try { resolve(JSON.parse(xhr.responseText)); } catch (err) { reject(new Error('YouTube sent an unexpected reply.')); }
          } else {
            reject(new Error('Upload failed (' + xhr.status + '): ' + String(xhr.responseText).slice(0, 180)));
          }
        };
        xhr.onerror = () => reject(new Error('The browser blocked the upload. Open the hosted link (https://nbarot224459-lab.github.io/Clipforge-ai/) rather than the downloaded file.'));
        xhr.send(file);
      });

      item.status = 'published';
      item.publishedAt = nowIso();
      item.publishRef = uploaded && uploaded.id ? 'https://youtu.be/' + uploaded.id : '';
      item.lastError = '';
      item.attempts = 0;
      log('published', item.id, `“${truncate(item.title, 50)}” uploaded to YouTube${soon ? ' (publishing ' + fmtDay(item.scheduledAt) + ')' : ' as public'}.`);
      save();
      showUpload(truncate(item.title, 40), 100, 'Uploaded ✓ ' + (item.publishRef || 'processing'));
      setTimeout(hideUpload, 7000);
      toast('Uploaded to YouTube ✓');
      render();
    } catch (err) {
      hideUpload();
      item.lastError = err && err.message ? err.message : String(err);
      const kind = ytFixFor(item.lastError, '');
      ytError(kind, item.lastError, 'upload');
      log('failed', item.id, 'YouTube upload failed (' + kind + '): ' + item.lastError);
      save();
      toast(YT_FIX[kind].title);
      render();
      renderSettings();
    }
  }

  function ytProjectNumber() {
    const m = /^(\d{5,})/.exec(ytState().clientId || '');
    return m ? m[1] : '';
  }

  function ytProjectLink(target) {
    const base = /^https?:/.test(target) ? target : 'https://console.cloud.google.com/' + target;
    const project = ytProjectNumber();
    if (!project) return base;
    return base + (base.includes('?') ? '&' : '?') + 'project=' + encodeURIComponent(project);
  }

  function ytStepHtml(step) {
    return step
      .replace('{uri}', () => {
        const uri = redirectUri();
        return uri
          ? `<code>${esc(uri)}</code> <button type="button" class="ghost small" data-act="yt-copy-uri">COPY</button>`
          : '<code>open this app on its hosted link first</code>';
      })
      .replace('{consent}', () => `<a href="${esc(ytProjectLink('apis/credentials/consent'))}" target="_blank" rel="noopener">the consent screen for this exact project</a>`)
      .replace('{project}', () => {
        const project = ytProjectNumber();
        return project ? `${esc(project)}` : 'the project your client ID belongs to';
      });
  }

  function ytFixText(kind) {
    const fix = YT_FIX[kind] || YT_FIX.unknown;
    const steps = fix.steps.map((s, i) => {
      let plain = s.replace('{uri}', redirectUri() || '(the hosted link)');
      plain = plain.replace('{consent}', ytProjectLink('apis/credentials/consent'));
      plain = plain.replace('{project}', ytProjectNumber() || '(the project of your client ID)');
      plain = plain.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      return (i + 1) + '. ' + plain;
    }).join('\n');
    return fix.title + '\n\n' + fix.plain + '\n\n' + steps + (fix.note ? '\n\n' + fix.note : '');
  }

  function copyYtFix() {
    const yt = ytState();
    const text = ytFixText(yt.lastError ? yt.lastError.kind : 'unknown');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast('Steps copied.')).catch(() => toast('Could not copy — select the steps instead.'));
    } else {
      toast('This browser cannot copy — select the steps instead.');
    }
  }

  function ytErrorCard(err) {
    const kind = err && YT_FIX[err.kind] ? err.kind : 'unknown';
    const fix = YT_FIX[kind];
    const raw = err && err.raw ? err.raw : '';
    const again = !err || err.stage !== 'upload';
    return `<div class="yt-error" id="ytErrorCard">
      <div class="yt-error-head"><b>${esc(fix.title)}</b><button type="button" class="ghost small" data-act="yt-error-close">DISMISS</button></div>
      <p>${esc(fix.plain)}</p>
      <ol class="yt-steps">${fix.steps.map(s => `<li>${ytStepHtml(s)}</li>`).join('')}</ol>
      ${fix.note ? `<p class="note">${esc(fix.note)}</p>` : ''}
      <div class="actions">
        ${again ? '<button type="button" class="primary" data-act="yt-connect">CONNECT AGAIN</button>' : ''}
        <button type="button" class="ghost small" data-act="yt-error-copy">COPY THESE STEPS</button>
        ${fix.link ? `<a class="chip" href="${esc(ytProjectLink(fix.link))}" target="_blank" rel="noopener">OPEN GOOGLE CONSOLE ↗</a>` : ''}
      </div>
      ${raw ? `<details class="yt-raw"><summary>What Google actually said</summary><code>${esc(raw)}</code></details>` : ''}
    </div>`;
  }

  function ytTroubleHtml() {
    const keys = ['blocked', 'personal', 'secret', 'testing', 'redirect', 'client', 'expired'];
    return `<div class="yt-trouble">
      <div class="yt-trouble-head"><b>Google showed you an error page?</b><button type="button" class="ghost small" data-act="yt-trouble">${ytPickOpen ? 'HIDE' : 'FIND THE FIX'}</button></div>
      ${ytPickOpen ? `<p class="note">If Google blocked you, it never sent you back here — Clipforge never saw the error. Pick the page Google showed and the exact fix appears above, in plain words.</p>
        <div class="chips">${keys.map(k => `<button type="button" class="ghost small" data-act="yt-fix" data-fix="${k}">${esc(YT_FIX[k].label)}</button>`).join('')}</div>
        <input id="ytPaste" placeholder="…or paste the words Google showed" autocomplete="off" spellcheck="false">
        <button type="button" class="ghost small" data-act="yt-explain-paste">EXPLAIN IT</button>` : ''}
    </div>`;
  }

  function renderYouTube() {
    const box = $('#ytBody');
    if (!box) return;
    const yt = ytState();
    const savedChannel = Boolean(yt.id || yt.title);
    const errHtml = yt.lastError && !(savedChannel && yt.lastError.kind === 'expired') ? ytErrorCard(yt.lastError) : '';
    if (yt.accessToken) {
      box.innerHTML = errHtml + `<div class="yt-conn">
          ${yt.avatar ? `<img src="${esc(yt.avatar)}" alt="">` : '<span class="yt-dot"></span>'}
          <div><b>${esc(yt.title || 'YouTube channel')}</b><span class="muted">${yt.connectedAt ? 'connected ' + esc(fmtDay(yt.connectedAt)) : 'connected'}</span></div>
        </div>
        <p class="note">This browser is remembered as connected${yt.lastOkAt ? ' (checked ' + esc(fmtDay(yt.lastOkAt)) + ')' : ''} and renews the permission silently next time — no Google screen. If Google ends it, the channel stays saved here and reconnecting is one tap.</p>
        <p class="note">Clipforge can see this channel and upload to it. Press <b>Publish now</b> on any clip (or let a slot come due), pick the video file, and it uploads straight from this browser to YouTube. The file never passes through anyone else's server.</p>
        <div class="actions">
          <button type="button" data-act="yt-refresh">CHECK CONNECTION</button>
          <button type="button" class="danger" data-act="yt-disconnect">DISCONNECT</button>
        </div>`;
      return;
    }
    const uri = redirectUri();
    const saved = savedChannel;
    const memory = saved
      ? `<div class="yt-conn yt-memory">
          ${yt.avatar ? `<img src="${esc(yt.avatar)}" alt="">` : '<span class="yt-dot"></span>'}
          <div><b>${esc(yt.title || 'Saved channel')}</b><span class="muted">${yt.lastOkAt || yt.connectedAt ? 'saved ' + esc(fmtDay(yt.lastOkAt || yt.connectedAt)) : 'saved on this device'}</span></div>
        </div>
        <p class="note">This channel stays saved in this browser — reconnecting is one tap and nothing needs pasting. Google ended the permission${yt.lastError && YT_FIX[yt.lastError.kind] ? ' (' + esc(YT_FIX[yt.lastError.kind].label) + ')' : ''}${yt.lastError && yt.lastError.kind === 'expired' ? '; a Testing app does that after 7 days' : ''}.</p>
        <div class="actions"><button type="button" class="ghost small" data-act="yt-forget">FORGET THIS CHANNEL</button></div>`
      : '';
    box.innerHTML = errHtml + memory + `<p class="sub">${yt.clientId ? 'One tap authorises this browser to upload to your own channel. Nothing goes anywhere except YouTube.' : 'This takes about three minutes, once. A browser can only upload to your channel with its own Google OAuth client — that is the part that replaces a server.'}</p>
      ${yt.clientId ? '' : `<p class="note">Google now blocks new YouTube permissions for “External” Google Cloud apps — even with your Gmail added under <b>Test users</b>. For an app only you use, use <b>Personal mode</b>: one page creates the project and the client, with no review and no “unverified app” screen.</p>
      <ol class="yt-steps">
        <li><b>Sign in first with the Gmail that owns the YouTube channel</b> you want to post to — a Personal mode app only ever answers the account that created it, and that account has to be the channel’s. If your website is on one Gmail and the channel on another, use the channel’s.</li>
        <li>Open the <a href="https://console.cloud.google.com/auth/overview/personal" target="_blank" rel="noopener">Personal mode page</a> and press <b>Continue</b> — it makes a new project named <b>personal-mode-app</b>. (An existing External project cannot be switched to Personal mode, so this new project is expected.)</li>
        <li>In that new project enable <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">YouTube Data API v3</a>.</li>
        <li>Back on the Personal mode page: Application type → <b>Web application</b> → add this exact redirect URI:<br><code>${esc(uri || 'open the hosted link to get one')}</code>${uri ? ' <button type="button" class="ghost small" data-act="yt-copy-uri">COPY</button>' : ''}</li>
        <li>Press <b>Create</b> — it shows the client ID and, under it, the <b>client secret</b>. Copy both.</li>
        <li>Paste both below and press <b>CONNECT</b> while still signed in with that same Gmail, and pick it on Google’s account chooser — any other account is refused by Personal mode.</li>
      </ol>`}
      <label for="ytClientId">OAuth client ID</label>
      <input id="ytClientId" value="${esc(yt.clientId || '')}" placeholder="1234567890-abc123.apps.googleusercontent.com" autocomplete="off" spellcheck="false">
      <label for="ytClientSecret">OAuth client secret</label>
      <input id="ytClientSecret" type="password" value="${esc(yt.clientSecret || '')}" placeholder="GOCSPX-…" autocomplete="off" spellcheck="false">
      <p class="note">Both are on the same client page in Google Cloud: <b>Clients → your client</b> shows the client ID and the <b>Client secret</b> under it. Google ends the sign-in at the last step without the secret, even when the client ID is right. It stays in this browser only.</p>
      ${ytProjectNumber() ? `<p class="note">This client ID belongs to Google Cloud project <b>${esc(ytProjectNumber())}</b> — the Google links in the fixes open that exact project.</p>` : ''}
      <p class="note">Google showing <b>“Access blocked … has not completed the Google verification process”</b>? That means the account you signed in with is not on the test-user list of this client ID’s project. <button type="button" class="ghost small" data-act="yt-fix" data-fix="testing">SHOW THE FIX</button></p>
      <div class="actions"><button type="button" class="primary" data-act="yt-connect">${saved ? 'RECONNECT YOUTUBE CHANNEL' : yt.clientId ? 'CONNECT YOUTUBE CHANNEL' : 'SAVE AND CONNECT'}</button></div>
      <p class="note" id="ytCheck">Connect checks the client and the address with Google first, so a wrong one is caught here instead of on Google’s error page.</p>
      ${uri ? '' : '<p class="note">A downloaded file has no web address, so Google cannot send you back. Open the hosted link to connect.</p>'}
      ${ytTroubleHtml()}`;
  }

  /* ------------------------------------------------------------------ *
   *  Settings view
   * ------------------------------------------------------------------ */
  function renderSettings() {
    const ch = state.channel;
    $('#setName').value = ch.name;
    $('#setHandle').value = ch.handle;
    $('#setStyle').innerHTML = Object.keys(STYLES).map(k => `<option value="${k}" ${k === ch.style ? 'selected' : ''}>${esc(STYLES[k].label)}</option>`).join('');
    $('#setFormat').innerHTML = Object.keys(FORMATS).map(k => `<option value="${k}" ${k === ch.format ? 'selected' : ''}>${esc(FORMATS[k])}</option>`).join('');
    $('#setLength').value = ch.length;
    $('#setBatch').value = ch.batch;
    $('#setAutonomy').value = ch.autonomy;
    $('#setMinScore').value = ch.minScore;
    $('#setConfFloor').value = Math.round(ch.confidenceFloor * 100);
    $('#scoreFloorOut').textContent = ch.minScore;
    $('#confFloorOut').textContent = pct(ch.confidenceFloor);
    $('#setHours').value = ch.hours.join(', ');
    $('#setLead').value = ch.leadMinutes;
    $('#setLookup').value = ch.lookup;
    $('#setPublish').value = ch.publish;
    renderYouTube();
    renderDayChips();
    renderLockControls();
  }

  function renderDayChips() {
    $('#dayChips').innerHTML = DAYS.map((d, i) => `<button type="button" data-day="${i}" class="${state.channel.days.includes(i) ? 'on' : ''}">${d.toUpperCase()}</button>`).join('');
  }

  function saveChannel(patch, message) {
    Object.assign(state.channel, patch);
    save();
    render();
    if (message) toast(message);
  }

  function readSettings() {
    const hours = $('#setHours').value.split(',').map(s => s.trim()).filter(Boolean);
    const valid = hours.every(h => /^([01]?\d|2[0-3]):[0-5]\d$/.test(h));
    if (!valid || !hours.length) {
      toast('Posting times must look like 09:00, 18:30.');
      return false;
    }
    const uniqueHours = uniq(hours.map(h => {
      const p = h.split(':').map(Number);
      return pad(p[0]) + ':' + pad(p[1]);
    })).sort();
    const days = state.channel.days.slice().sort((a, b) => a - b);
    if (!days.length) {
      toast('Choose at least one posting day.');
      return false;
    }
    saveChannel({
      name: $('#setName').value.trim() || 'My Clip Channel',
      handle: $('#setHandle').value.trim() || '@clipforge',
      style: $('#setStyle').value,
      format: $('#setFormat').value,
      length: clamp(Number($('#setLength').value) || 45, 10, 180),
      batch: clamp(Number($('#setBatch').value) || 3, 1, 6),
      autonomy: $('#setAutonomy').value,
      minScore: clamp(Number($('#setMinScore').value) || 0, 0, 95),
      confidenceFloor: clamp((Number($('#setConfFloor').value) || 62) / 100, 0.3, 0.98),
      days,
      hours: uniqueHours,
      leadMinutes: clamp(Number($('#setLead').value) || 0, 0, 1440),
    }, 'Settings saved.');
    return true;
  }

  /* ------------------------------------------------------------------ *
   *  Countdowns
   * ------------------------------------------------------------------ */
  function updateCountdowns() {
    const now = Date.now();
    $$('[data-until]').forEach(node => {
      const t = new Date(node.dataset.until).getTime();
      if (!t) return;
      const diff = t - now;
      node.textContent = diff <= 0 ? 'due now' : 'in ' + humanGap(diff);
    });
    const next = state.items.filter(i => i.status === 'scheduled' && i.scheduledAt).sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))[0];
    const pill = $('#nextPost');
    if (!pill) return;
    if (next) {
      const diff = new Date(next.scheduledAt).getTime() - now;
      pill.textContent = diff <= 0 ? 'DUE' : humanGap(diff);
    } else {
      pill.textContent = 'NONE YET';
    }
  }

  /* ------------------------------------------------------------------ *
   *  Render everything
   * ------------------------------------------------------------------ */
  function render() {
    renderHeader();
    renderStats();
    renderActive();
  }

  /* ------------------------------------------------------------------ *
   *  Actions
   * ------------------------------------------------------------------ */
  function toggleRun() {
    state.channel.running = !state.channel.running;
    save();
    render();
    toast(state.channel.running ? 'Autopilot armed — it will publish on schedule.' : 'Autopilot paused — nothing will post.');
  }

  function downloadFile(name, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function exportBackup() {
    const stamp = new Date().toISOString().slice(0, 10);
    try {
      if (sessionKey) {
        const sealed = await encryptWith(sessionKey, state);
        downloadFile(`clipforge-${stamp}-locked.json`, JSON.stringify({
          app: 'clipforge', v: 2, enc: true, exportedAt: nowIso(), salt: sessionSalt, iv: sealed.iv, ct: sealed.ct,
        }, null, 2));
        toast('Encrypted backup downloaded. It needs your PIN to open.');
      } else {
        downloadFile(`clipforge-${stamp}.json`, JSON.stringify({ app: 'clipforge', v: 2, enc: false, exportedAt: nowIso(), state }, null, 2));
        toast('Backup downloaded. Set a PIN to export it encrypted.');
      }
    } catch (err) {
      toast('Could not build the backup.');
    }
  }

  async function importBackup(file) {
    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch (err) {
      toast('That file is not a Clipforge backup.');
      return;
    }
    if (!parsed || typeof parsed !== 'object') { toast('That file is not a Clipforge backup.'); return; }

    if (parsed.enc) {
      if (!subtle) { toast('Encrypted backups cannot be opened in this browser.'); return; }
      const pin = await askPin('This backup is encrypted. Enter the PIN it was created with.');
      if (pin == null) return;
      try {
        const key = await deriveKey(pin, parsed.salt);
        const opened = await decryptWith(key, parsed.iv, parsed.ct);
        state = migrate(opened);
        sessionKey = key;
        sessionSalt = parsed.salt;
        save();
        boot();
        toast('Encrypted backup opened and imported.');
      } catch (err) {
        toast('That PIN did not open the backup.');
      }
      return;
    }

    const payload = parsed.state || parsed;
    if (!payload || !payload.channel) { toast('That file is not a Clipforge backup.'); return; }
    state = migrate(payload);
    save();
    boot();
    toast(parsed.enc === false ? 'Backup imported.' : 'Backup imported.');
  }

  function resetAll() {
    if (!window.confirm('Delete the channel, every clip, every scheduled post and the decision log? Export a backup first if you want to keep them.')) return;
    state = fresh();
    try { localStorage.removeItem(KEY); } catch (err) { /* ignore */ }
    lastRun = [];
    save();
    render();
    toast('Everything reset.');
  }

  function retryPublish(item) {
    item.status = 'scheduled';
    item.scheduledAt = new Date(Date.now() - 1000).toISOString();
    item.attempts = 0;
    item.decision.verdict = 'scheduled';
    item.decision.at = nowIso();
    item.decision.reasons.push('You asked to try publishing again.');
    log('retry', item.id, 'You requested another publish attempt.');
    save();
    tick();
    render();
    toast('Trying the publisher again…');
  }

  function copyPostText(item) {
    const text = item.title + '\n\n' + item.description;
    const done = () => toast('Post text copied.');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => toast('Could not copy — select the text manually.'));
    } else {
      toast('Clipboard is unavailable in this browser.');
    }
  }

  /* ------------------------------------------------------------------ *
   *  Private vault: PIN lock, unlock, encrypted export
   * ------------------------------------------------------------------ */
  let pinResolver = null;

  function askPin(message) {
    return new Promise(resolve => {
      pinResolver = resolve;
      $('#askPinText').textContent = message;
      $('#askPinInput').value = '';
      $('#askPinError').textContent = '';
      $('#askPin').hidden = false;
      setTimeout(() => $('#askPinInput').focus(), 40);
    });
  }

  function closeAskPin(value) {
    $('#askPin').hidden = true;
    const resolve = pinResolver;
    pinResolver = null;
    if (resolve) resolve(value);
  }

  function lockScreen(message) {
    $('#lock').hidden = false;
    $('#lockError').textContent = message || '';
    $('#lockPin').value = '';
    $('#lockPin').focus();
  }

  async function unlockWithPin() {
    const pin = $('#lockPin').value;
    const vault = readVault();
    if (vault.kind !== 'encrypted') { boot(); return; }
    if (!subtle) {
      lockScreen('This browser cannot decrypt here. Open the file in Chrome, Edge, Firefox or Safari over https or from a local file.');
      return;
    }
    if (!pin) { lockScreen('Enter your PIN.'); return; }
    $('#lockError').textContent = 'Unlocking…';
    try {
      const key = await deriveKey(pin, vault.blob.salt);
      const opened = await decryptWith(key, vault.blob.iv, vault.blob.ct);
      state = migrate(opened);
      sessionKey = key;
      sessionSalt = vault.blob.salt;
      $('#lock').hidden = true;
      boot();
    } catch (err) {
      lockScreen('That PIN did not unlock this device.');
    }
  }

  async function setPin(pin) {
    if (!subtle) { toast('PIN lock needs https or a local file in a modern browser.'); return false; }
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    const key = await deriveKey(pin, salt);
    sessionKey = key;
    sessionSalt = salt;
    save();
    return true;
  }

  function removePin() {
    sessionKey = null;
    sessionSalt = '';
    save();
  }

  async function lockNow() {
    if (!sessionKey) return;
    try {
      const sealed = await encryptWith(sessionKey, state);
      localStorage.setItem(KEY, JSON.stringify({ enc: true, v: 2, salt: sessionSalt, iv: sealed.iv, ct: sealed.ct }));
    } catch (err) {
      toast('This browser is not letting Clipforge save — the lock was not applied.');
      return;
    }
    sessionKey = null;
    sessionSalt = '';
    lockScreen('');
    toast('Locked. Enter your PIN to open Clipforge.');
  }

  function renderLockControls() {
    const stateEl = $('#lockState');
    const controls = $('#lockControls');
    if (!stateEl || !controls) return;
    const locked = !!sessionKey;
    stateEl.textContent = locked
      ? 'This device is locked. Clips, the queue, settings and the decision log are encrypted on disk and only open with your PIN.'
      : 'This device is not locked. Anyone who opens this file on this computer can read and change your channel. Set a PIN to encrypt it.';
    controls.innerHTML = locked
      ? `<div class="actions"><button type="button" data-act="lock-now">LOCK NOW</button><button type="button" data-act="change-pin">CHANGE PIN</button><button type="button" class="danger" data-act="remove-lock">REMOVE LOCK</button></div>
         <p class="note">Clipforge asks for this PIN the next time it opens on this device. Keep it safe: it never leaves this browser and there is no reset. Move to another device with an encrypted backup.</p>`
      : `<label for="pinA">Choose a PIN (at least 4 characters)</label>
         <input id="pinA" type="password" autocomplete="new-password" placeholder="PIN">
         <label for="pinB">Repeat the PIN</label>
         <input id="pinB" type="password" autocomplete="new-password" placeholder="PIN">
         <button class="primary" type="button" data-act="set-lock">LOCK THIS APP →</button>
         <p class="note">After this, Clipforge asks for the PIN every time it opens on this device. Set it on the exact link you use — the PIN is stored per web address, not per device. It encrypts everything Clipforge keeps in this browser. Free, local, no account.</p>`;
  }

  /* ------------------------------------------------------------------ *
   *  Wiring
   * ------------------------------------------------------------------ */
  document.addEventListener('click', async e => {
    const tab = e.target.closest('#tabs button');
    if (tab) { setView(tab.dataset.view); return; }

    const day = e.target.closest('[data-day]');
    if (day) {
      const idx = Number(day.dataset.day);
      const days = state.channel.days.slice();
      const pos = days.indexOf(idx);
      if (pos === -1) days.push(idx); else days.splice(pos, 1);
      state.channel.days = days;
      save();
      renderDayChips();
      return;
    }

    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const id = btn.dataset.id || '';

    if (act === 'toggle-run') { toggleRun(); return; }
    if (act === 'run') { runAutopilot(); return; }
    if (act === 'plan-idea') { planIdea(); return; }
    if (act === 'goto') { setView(btn.dataset.viewTarget); return; }
    if (act === 'save-settings') { readSettings(); return; }
    if (act === 'yt-connect') { startYtConnect(); return; }
    if (act === 'yt-disconnect') { if (window.confirm('Disconnect YouTube? Clips stay here; nothing is deleted on YouTube.')) disconnectYt(); return; }
    if (act === 'yt-forget') {
      if (!window.confirm('Forget the saved YouTube channel and the OAuth client ID on this device? You will have to paste the client ID again to reconnect.')) return;
      state.channel.yt = ytDefaults();
      ytPickOpen = false;
      save();
      render();
      renderSettings();
      toast('Saved channel forgotten.');
      return;
    }
    if (act === 'yt-refresh') {
      toast('Checking the channel…');
      loadYtChannel().then(() => { renderSettings(); toast('Still connected: ' + ytState().title); }).catch(err => {
        const msg = err && err.message ? err.message : String(err);
        const kind = ytFixFor(msg, '');
        ytError(kind, msg, 'auth');
        renderSettings();
        render();
        toast(YT_FIX[kind].title);
      });
      return;
    }
    if (act === 'yt-copy-uri') {
      const uri = redirectUri();
      const done = () => toast('Redirect URI copied.');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(uri).then(done).catch(() => toast(uri));
      else toast(uri);
      return;
    }
    if (act === 'yt-trouble') { ytPickOpen = !ytPickOpen; renderSettings(); return; }
    if (act === 'yt-error-close') { clearYtError(); renderSettings(); render(); return; }
    if (act === 'yt-error-copy') { copyYtFix(); return; }
    if (act === 'yt-fix' || act === 'yt-explain-paste') {
      let kind = btn.dataset.fix || 'unknown';
      let raw = '';
      if (act === 'yt-explain-paste') {
        const field = $('#ytPaste');
        raw = ((field && field.value) || '').trim();
        if (!raw) { toast('Paste what Google said first.'); return; }
        kind = ytFixFor(raw, '');
      }
      ytError(kind, raw.slice(0, 240), 'manual');
      ytPickOpen = false;
      renderSettings();
      render();
      const card = $('#ytErrorCard');
      if (card && card.scrollIntoView) card.scrollIntoView({ block: 'center' });
      toast(YT_FIX[kind].title);
      return;
    }
    if (act === 'save-connections') {
      state.channel.lookup = $('#setLookup').value.trim();
      state.channel.publish = $('#setPublish').value.trim();
      save();
      toast('Connections saved.');
      render();
      return;
    }
    if (act === 'export') { exportBackup(); return; }
    if (act === 'import') { $('#importFile').click(); return; }
    if (act === 'reset') { resetAll(); return; }
    if (act === 'copy-desc') { const item = byId(id); if (item) copyPostText(item); return; }

    if (act === 'lock-now') { lockNow(); return; }
    if (act === 'set-lock') {
      const a = ($('#pinA') || {}).value || '';
      const b = ($('#pinB') || {}).value || '';
      if (a.length < 4) { toast('Use at least 4 characters.'); return; }
      if (a !== b) { toast('The two PINs do not match.'); return; }
      if (await setPin(a)) { toast('Locked. Your channel is encrypted on this device.'); render(); }
      return;
    }
    if (act === 'change-pin') {
      const pin = await askPin('Enter a new PIN for this device (at least 4 characters).');
      if (pin == null) return;
      if (String(pin).length < 4) { toast('Use at least 4 characters.'); return; }
      if (await setPin(String(pin))) { toast('PIN updated.'); render(); }
      return;
    }
    if (act === 'remove-lock') {
      if (!window.confirm('Remove the PIN and keep everything unencrypted on this device?')) return;
      removePin();
      render();
      toast('Lock removed.');
      return;
    }

    if (act === 'ai-hear') { aiHear(); return; }
    if (act === 'ai-render') { aiRender(); return; }
    if (act === 'ai-publish') { publishAi(id); return; }
    if (act === 'idea-video') { makeIdeaVideo(); return; }
    if (act === 'idea-publish') { publishIdea(id); return; }
    if (act === 'voice-pick') { aiPicked = btn.dataset.voice || null; renderVoices(); return; }
    if (act === 'voice-hear') { voiceHear(btn.dataset.voice); return; }
    if (act === 'voice-use') { voiceUse(); return; }
    if (act === 'voice-save-all') { saveAllVoices(); return; }
    if (act === 'voice-save-stop') { voiceSaveStopped = true; setVoiceStatus('Stopping after this voice…'); return; }
    if (act === 'voice-save-remove') { removeSavedVoices(); return; }
    if (act === 'quality') {
      if (QUALITY[btn.dataset.quality]) { state.channel.quality = btn.dataset.quality; save(); renderQuality(); }
      return;
    }
    if (act === 'live-watch') { watchLive(); return; }
    if (act === 'live-stop') { stopLive(); return; }
    if (act === 'live-cut') { liveCut(false); return; }
    if (act === 'live-jump') {
      setView('autopilot');
      const panel = $('#livePanel');
      if (panel && panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    if (act === 'auto-toggle') {
      const auto = state.channel.auto;
      auto.on = !auto.on;
      save();
      render();
      toast(auto.on ? 'The AI producer is on — it makes one and waits for your OK.' : 'The AI producer is off.');
      return;
    }
    if (act === 'auto-now') { autoRun(); return; }
    if (act === 'story-reset') {
      state.channel.auto.series = { name: state.channel.auto.topic || state.channel.name || 'Your story', next: 1, cast: null, parts: [] };
      save();
      renderAuto();
      toast('A new story starts at part 1 — the old parts are left behind.');
      return;
    }

    const item = byId(id);
    if (!item) return;

    if (act === 'open-editor') { editorId = id; setView('editor'); return; }
    if (act === 'approve') { approveItem(item); return; }
    if (act === 'hold') { holdItem(item); render(); toast('Held.'); return; }
    if (act === 'reject') { rejectItem(item); render(); toast('Rejected.'); return; }
    if ((act === 'publish-now' || act === 'retry-publish') && ytConnected()) { askForVideo(item); return; }
    if (act === 'publish-now') { publishNow(item); return; }
    if (act === 'reschedule') { rescheduleItem(item); return; }
    if (act === 'schedule-at') {
      if (item.kind === 'script') { toast('This is a script plan — it needs a render before it can post.'); return; }
      const date = ($('#edWhenDate') || {}).value || '';
      const time = ($('#edWhenTime') || {}).value || '';
      if (!date || !time) { toast('Pick both a date and a time first.'); return; }
      const parts = date.split('-').map(Number);
      const clock = time.split(':').map(Number);
      const when = new Date(parts[0], parts[1] - 1, parts[2], clock[0], clock[1], 0, 0);
      scheduleAtTime(item, when.toISOString());
      return;
    }
    if (act === 'retry-publish') { retryPublish(item); return; }
  });

  document.addEventListener('change', e => {
    if (e.target.id === 'editorPick') {
      editorId = e.target.value;
      renderEditor();
      return;
    }
    if (e.target.id === 'videoFile') {
      const file = e.target.files && e.target.files[0];
      const item = byId(ytPendingItem);
      ytPendingItem = '';
      e.target.value = '';
      if (file && item) uploadClip(file, item);
      return;
    }
    if (e.target.id === 'importFile') {
      const file = e.target.files && e.target.files[0];
      if (file) importBackup(file);
      e.target.value = '';
      return;
    }
    if (e.target.id === 'autoTopic') {
      state.channel.auto.topic = String(e.target.value || '').trim();
      save();
      return;
    }
    if (e.target.id === 'autoEvery') {
      state.channel.auto.everyHours = clamp(Number(e.target.value) || 6, 1, 72);
      save();
      renderAuto();
      return;
    }
    if (e.target.id === 'liveAuto') {
      const value = e.target.value;
      const every = value === 'watch' ? 0 : Number(value) || 0;
      state.channel.live.watch = value === 'watch';
      state.channel.live.autoEverySec = every;
      state.channel.live.lastAutoAt = Date.now();
      state.channel.live.lastPollAt = 0;
      save();
      toast(value === 'watch'
        ? 'Watching the stream — it cuts when viewers and chat react.'
        : every ? 'Auto-cut on — every ' + (every / 60) + ' minute' + (every === 60 ? '' : 's') + ', no Google needed.' : 'Only when you press.');
      if (value === 'watch') livePoll();
      renderLive();
      return;
    }
    if (e.target.id === 'liveOriginal') {
      state.channel.live.original = e.target.checked;
      save();
      toast(e.target.checked ? 'Original clips: an AI voice and captions over the moment.' : 'Raw cuts — only for your own stream or with the creator’s permission.');
      return;
    }
    if (e.target.id === 'liveReaction') {
      state.channel.live.reactionSec = clamp(Number(e.target.value) || 0, 0, 60);
      save();
      renderLive();
      return;
    }
    if (e.target.id === 'liveOffset') {
      state.channel.live.offsetSec = clamp((Number(e.target.value) || 0) * 60, 0, 86400);
      save();
      return;
    }
    if (e.target.closest('#view-settings')) {
      if (e.target.id === 'setMinScore') $('#scoreFloorOut').textContent = e.target.value;
      if (e.target.id === 'setConfFloor') $('#confFloorOut').textContent = e.target.value + '%';
    }
    if (e.target.closest('#view-editor')) onEditorChange(e);
  });

  document.addEventListener('input', e => {
    if (e.target.closest('#view-editor')) { onEditorInput(e); return; }
    if (e.target.id === 'liveReaction') {
      state.channel.live.reactionSec = clamp(Number(e.target.value) || 0, 0, 60);
      const out = $('#liveReactionOut');
      if (out) out.textContent = state.channel.live.reactionSec + 's';
      save();
      return;
    }
    if (e.target.id === 'setMinScore') $('#scoreFloorOut').textContent = e.target.value;
    if (e.target.id === 'setConfFloor') $('#confFloorOut').textContent = e.target.value + '%';
  });

  window.addEventListener('hashchange', () => setView((location.hash || '#autopilot').replace('#', '')));
  window.addEventListener('pageshow', ev => { if (ev.persisted) finishYtConnect(); });

  /* ------------------------------------------------------------------ *
   *  Boot
   * ------------------------------------------------------------------ */
  let tickTimer = null;

  function boot() {
    if (!VIEWS.includes(view)) view = 'autopilot';
    $$('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    $$('.view').forEach(sec => { sec.hidden = sec.id !== 'view-' + view; });

    // Backfill a description for clips restored from older saves.
    state.items.forEach(item => {
      if (item.kind === 'clip' && !item.description) item.description = buildDescription(item);
    });

    $('#lock').hidden = true;
    if (!storageOk) storageBlocked();
    const liveUrl = $('#liveUrl');
    if (liveUrl && !liveUrl.value) liveUrl.value = state.channel.live.url || '';
    render();
    if (!tickTimer) tickTimer = setInterval(tick, 1000);
    finishYtConnect();
    ytRenewInBackground();
    loadAiVoices();
  }

  $('#lockUnlock').addEventListener('click', unlockWithPin);
  $('#lockPin').addEventListener('keydown', e => { if (e.key === 'Enter') unlockWithPin(); });
  $('#lockForget').addEventListener('click', () => {
    if (!window.confirm('Erase everything stored on this device? The Clipforge file stays, and any backup you exported still opens with its PIN.')) return;
    try { localStorage.removeItem(KEY); } catch (err) { /* ignore */ }
    state = fresh();
    sessionKey = null;
    sessionSalt = '';
    lastRun = [];
    $('#lock').hidden = true;
    boot();
    save();
  });
  $('#askPinOk').addEventListener('click', () => closeAskPin($('#askPinInput').value));
  $('#askPinCancel').addEventListener('click', () => closeAskPin(null));
  $('#askPinInput').addEventListener('keydown', e => { if (e.key === 'Enter') closeAskPin($('#askPinInput').value); });

  (function start() {
    try {
      const vault = readVault();
      if (vault.kind === 'encrypted') {
        lockScreen('');
        return;
      }
      state = migrate(vault.kind === 'plain' ? vault.data : null);
      boot();
    } catch (err) {
      fatal(err && err.message ? err.message : String(err));
    }
  })();
})();
