/*
 * zoope extension: runs in the meeting tab (extension world).
 *
 * Only acts in a tab that zoope opened. It gets the avatar through the
 * pre-join screen with the user's name, turns on captions, reads them and
 * sends each finished line (with the speaker's name) to zoope, posts in the
 * chat when asked, leaves when asked, and reports when the meeting ends.
 * It also renders the live avatar for the page's camera, moving its mouth in
 * time with the voice zoope sends.
 */
(() => {
  if (window.__zoopeMeeting) return;
  window.__zoopeMeeting = true;
  const P = window.ZoopePlatforms && window.ZoopePlatforms.detect(location);
  if (!P) return;
  const U = window.ZoopePlatforms.util;
  const top = window === window.top;

  const hello = chrome.runtime.sendMessage({ type: 'hello' }).then((r) => (r && r.session) || null).catch(() => null);
  const send = (msg) => chrome.runtime.sendMessage({ type: 'toZoope', msg }).catch(() => {});
  const toPage = (type, data, id) => window.postMessage({ __zoope: 'to-page', type, data, id }, '*');

  // ---- requests from the page script in this frame
  window.addEventListener('message', async (e) => {
    const d = e.data;
    if (e.source !== window || !d || d.__zoope !== 'to-ext') return;
    if (d.type === 'active') { const s = await hello; toPage('reply', { active: !!s }, d.id); }
    else if (d.type === 'canvas') toPage('reply', await avatarCanvas(), d.id);
    else if (d.type === 'signal') send({ type: 'signal', data: d.data });
    else if (d.type === 'log') send({ type: 'log', text: String(d.data) });
    else if (d.type === 'tick') ticks.forEach((fn) => fn()); // draw the avatar (also in a background tab)
    else if (d.type === 'lag') LAG += (Math.max(0, Math.min(1000, Number(d.data) || 0)) - LAG) * 0.6; // smoothed, so the lips never jump
  });

  // ---- the avatar, drawn into a canvas the page turns into its camera
  // ms the voice reaches this tab after zoope's tab plays it (the WebRTC link), minus the lips'
  // natural lead; page.js measures the link and keeps this up to date
  let LAG = 40;
  const ticks = [];
  let envelopes = [];
  const REST = { open: 0, wide: 0, round: 0, teeth: 0 };
  // the face beyond the mouth: { think } while zoope's AI writes a reply; listening while others talk
  let face = { think: false }, heardAt = 0;
  function mouthLevel() {
    const now = Date.now() - LAG;
    envelopes = envelopes.filter((e) => e.at + (e.shapes || e.levels).length * e.step > now - 1000);
    const extra = { think: face.think ? 1 : 0, listen: Date.now() - heardAt < 1500 ? 1 : 0 };
    let soon = Infinity;
    for (const e of envelopes) {
      const i = Math.floor((now - e.at) / e.step), list = e.shapes || e.levels;
      if (i < 0) { soon = Math.min(soon, e.at - now); continue; }
      if (i >= list.length) continue;
      const v = list[i], smile = e.smile || 0;
      return Object.assign(Array.isArray(v) ? { open: v[0], wide: v[1], round: v[2], teeth: v[3], smile } : { open: v, wide: 0, round: 0, teeth: 0, smile }, extra, { listen: 0 });
    }
    // about to speak: the lips part a little first, as people's do when they take a breath to talk
    if (soon < 220) return Object.assign({}, REST, { open: 0.07 * (1 - soon / 220), wide: 0.1 }, extra, { listen: 0 });
    // silent: mouth closed (a short tail keeps the expression from snapping off between sentences)
    const last = envelopes[envelopes.length - 1];
    return Object.assign({}, REST, last && now - (last.at + (last.shapes || last.levels).length * last.step) < 600 ? { smile: last.smile || 0 } : {}, extra);
  }
  let canvasP = null;
  function avatarCanvas() {
    if (canvasP) return canvasP;
    canvasP = (async () => {
      const s = await hello;
      const c = document.createElement('canvas');
      c.id = 'zoope-avatar-' + Math.random().toString(36).slice(2, 8);
      c.width = 1280; c.height = 720;
      c.setAttribute('aria-hidden', 'true');
      c.style.cssText = 'position:fixed;left:-20000px;top:0;width:640px;height:360px;pointer-events:none;';
      (document.body || document.documentElement).appendChild(c);
      let rendered = false;
      if (s && s.portrait) {
        try {
          const m = await import(chrome.runtime.getURL('lib/portrait.js'));
          if (m.supported()) {
            await new Promise((resolve, reject) => {
              m.attach(c, { portrait: s.portrait }, mouthLevel, { direct: true, preserve: true, size: [1280, 720], frame: 'bust', onReady: resolve, onError: reject });
            });
            rendered = true;
          }
        } catch (err) { send({ type: 'log', text: 'avatar: ' + err.message }); }
      }
      if (!rendered) placeholder(c, s ? s.name : 'zoope');
      return { id: labelled(c).id, label: (s && s.name) || 'zoope' };
    })();
    return canvasP;
  }
  // Disclosure, always: the camera people see is the avatar with a small "AI avatar" label in the corner.
  function labelled(src) {
    const out = document.createElement('canvas');
    out.id = src.id + '-out';
    out.width = src.width; out.height = src.height;
    out.setAttribute('aria-hidden', 'true');
    out.style.cssText = src.style.cssText;
    (document.body || document.documentElement).appendChild(out);
    const ctx = out.getContext('2d');
    const draw = () => {
      ctx.drawImage(src, 0, 0);
      const text = 'AI avatar \u00b7 zoope', pad = 14;
      ctx.font = '600 22px Arial, sans-serif';
      const w = ctx.measureText(text).width + pad * 2;
      ctx.fillStyle = 'rgba(9,9,11,.55)';
      ctx.beginPath(); ctx.roundRect(24, out.height - 24 - 40, w, 40, 20); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
      ctx.fillText(text, 24 + pad, out.height - 24 - 20);
    };
    // a timer, not animation frames: this tab may be in the background, and the stream must keep flowing;
    // there the timer is slowed, so the voice's clock (ticks) draws too: first the avatar, then this copy
    let drawnAt = 0;
    const paint = () => { drawnAt = performance.now(); draw(); };
    setInterval(() => { if (performance.now() - drawnAt > 28) paint(); }, 1000 / 30);
    ticks.push(() => { if (src.__zoopeTick) src.__zoopeTick(); if (performance.now() - drawnAt > 28) paint(); });
    paint();
    return out;
  }
  // no scanned face: the user's initial, still producing frames so the stream stays alive
  function placeholder(c, name) {
    const ctx = c.getContext('2d');
    const draw = () => {
      ctx.fillStyle = '#18181b'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#0b5cff'; ctx.beginPath(); ctx.arc(640, 330, 120 + mouthLevel().open * 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 120px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(name || '?').charAt(0).toUpperCase(), 640, 336);
      setTimeout(draw, 1000 / 15);
    };
    draw();
  }

  // ---- captions: a line is finished when its text stops changing.
  // While someone is still talking, the words so far go to zoope as a 'partial' line, so its AI can
  // start writing the answer before they finish; the finished line then confirms (or replaces) it.
  const lines = new Map();
  let selfNames = [];
  function readCaptions() {
    const now = Date.now();
    let items = [];
    try { items = P.captions(); } catch (e) { items = []; }
    items.forEach((it) => {
      if (!it.text) return;
      let r = lines.get(it.el);
      if (!r) { r = { text: '', said: '', partial: '', speaker: it.speaker, changed: now }; lines.set(it.el, r); }
      if (it.text !== r.text) {
        r.text = it.text; r.speaker = it.speaker || r.speaker; r.changed = now;
        if (!/^you\b/i.test(r.speaker)) heardAt = now; // someone else is talking: the avatar listens
        // someone is talking right now: zoope stops if it is speaking (words added since the line was last
        // sent, so caption corrections don't count), sent at most 4 times a second
        const grew = wc(r.text) - wc(r.said);
        if (grew >= 2 && now - (r.talkAt || 0) > 250 && !isSelf(r)) { r.talkAt = now; send({ type: 'talking', speaker: r.speaker || 'Someone', words: grew }); }
      }
    });
    lines.forEach((r, el) => {
      const gone = !el.isConnected, quiet = now - r.changed;
      // a question mark ends a line at once; other punctuation quickly; no punctuation after a short pause
      const wait = /\?$/.test(r.text) ? 70 : /[.!]$/.test(r.text) ? 160 : 420;
      if (gone || quiet > wait) flush(r);
      else if (quiet > 120) preview(r);
      if (gone) lines.delete(el);
    });
  }
  const wc = (t) => (String(t).match(/[A-Za-z0-9']+/g) || []).length;
  // the words of a caption line not sent yet (captions grow as people keep talking, and get corrected)
  function freshOf(r) {
    if (r.text.length <= r.said.length && r.text.startsWith(r.said)) return '';
    let fresh = r.text;
    if (r.said && r.text.startsWith(r.said)) fresh = r.text.slice(r.said.length);
    else if (r.said) {
      let k = 0;
      const a = r.said.split(' '), b = r.text.split(' ');
      while (k < a.length && k < b.length && a[k] === b[k]) k++;
      fresh = b.slice(Math.max(k, a.length)).join(' ');
    }
    fresh = U.norm(fresh);
    return fresh.replace(/[^a-z0-9]/gi, '').length < 2 ? '' : fresh;
  }
  // Meet and Teams label this tab's own captions "You". A caption under the user's name is someone
  // else (often the user joining from another device) unless zoope is speaking right now (an echo).
  function isSelf(r) {
    const now2 = Date.now();
    const speaking = envelopes.some((e) => now2 > e.at - 300 && now2 < e.at + (e.shapes || e.levels).length * e.step + 2500);
    return /^you\b/i.test(r.speaker) || (speaking && selfNames.indexOf(String(r.speaker).toLowerCase()) >= 0);
  }
  function preview(r) {
    const fresh = freshOf(r);
    if (!fresh || fresh === r.partial || fresh.split(/\s+/).length < 3 || isSelf(r)) return;
    r.partial = fresh;
    send({ type: 'partial', speaker: r.speaker || 'Someone', text: fresh });
  }
  function flush(r) {
    const fresh = freshOf(r);
    r.said = r.text; r.partial = '';
    if (!fresh) return;
    send({ type: 'caption', speaker: r.speaker || 'Someone', text: fresh, self: isSelf(r) });
  }

  // ---- other people's cameras and shared screens. zoope only ever looks at one when that person has said
  // yes (asked in the chat by the zoope tab); then it takes a single still picture when a reply needs it.
  // Nothing is recorded or kept: the picture goes to the AI on this computer and is dropped.
  function tiles() {
    const out = [];
    document.querySelectorAll('video').forEach((v) => {
      if (!v.videoWidth || v.readyState < 2) return;
      const box = v.getBoundingClientRect();
      if (box.width < 80 || box.height < 60) return;
      // the tile's label: the nearest surrounding text (the person's name, "is presenting", …)
      let el = v, label = '';
      for (let i = 0; i < 7 && el && !label; i++) {
        el = el.parentElement;
        if (!el) break;
        const lines = String(el.innerText || '').split('\n').map((x) => x.trim()).filter((x) => x && x.length < 60);
        if (lines.length) label = lines.slice(0, 3).join(' · ');
      }
      if (/^you\b|\(you\)/i.test(label) || selfNames.some((n) => n && label.toLowerCase().indexOf(n) >= 0)) return; // zoope's own tile
      const screen = /present|screen|sharing|presentation/i.test(label) || v.videoWidth / v.videoHeight > 1.95 || v.videoHeight >= 1000;
      out.push({ v, label, kind: screen ? 'screen' : 'camera' });
    });
    return out;
  }
  let tileSig = '';
  function reportTiles() {
    const list = tiles().map((t) => ({ label: t.label, kind: t.kind }));
    const sig = JSON.stringify(list);
    if (sig !== tileSig) { tileSig = sig; send({ type: 'videos', list }); }
  }
  function look(msg) {
    const who = String(msg.who || '').toLowerCase(), first = who.split(' ')[0];
    if (!first) return;
    const t = tiles().filter((x) => x.kind === msg.kind && x.label.toLowerCase().indexOf(first) >= 0)[0];
    if (!t) return; // another frame may have it; the zoope tab gives up after a moment
    const k = Math.min(1, 768 / t.v.videoWidth), c = document.createElement('canvas');
    c.width = Math.round(t.v.videoWidth * k); c.height = Math.round(t.v.videoHeight * k);
    try {
      c.getContext('2d').drawImage(t.v, 0, 0, c.width, c.height);
      send({ type: 'frame', id: msg.id, ok: true, image: c.toDataURL('image/jpeg', 0.75), label: t.label });
    } catch (e) { send({ type: 'frame', id: msg.id, ok: false }); }
  }

  // ---- chat messages from people in the meeting: forwarded to zoope's AI like spoken lines
  const seenChat = new WeakSet();
  let chatPrimed = false, chatOpened = false;
  function readChat() {
    if (!P.chatMessages) return;
    let msgs = [];
    try { msgs = P.chatMessages(); } catch (e) { return; }
    msgs.forEach((m) => {
      if (seenChat.has(m.el)) return;
      seenChat.add(m.el);
      if (!chatPrimed) return; // messages from before zoope joined aren't answered
      const self = /^you\b/i.test(m.speaker);
      if (!self) send({ type: 'caption', speaker: m.speaker, text: m.text, self: false, chat: true });
    });
    chatPrimed = true;
  }

  // ---- chat
  async function chat(text) {
    let input = P.chat.input();
    if (!input) {
      U.click(U.find(P.chat.open));
      for (let i = 0; i < 10 && !input; i++) { await wait(300); input = P.chat.input(); }
    }
    if (!input) { send({ type: 'log', text: 'chat box not found' }); return false; }
    U.typeInto(input, text);
    await wait(150);
    const btn = U.find(P.chat.send);
    if (btn) U.click(btn); else U.pressEnter(input);
    return true;
  }

  // ---- leaving
  let leaving = false;
  async function leave() {
    leaving = true;
    const btn = (P.id === 'teams' && U.first('#hangup-button, [data-tid="hangup-main-btn"], [data-tid="call-hangup"]')) || U.find(P.leave);
    U.click(btn);
    await wait(700);
    const confirm = U.find(P.leaveConfirm);
    if (confirm) U.click(confirm);
    await wait(800);
    setState('left', 'zoope left the meeting.');
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---- the join flow
  let joinedAt = 0, captionTimer = null;
  let state = 'opening', named = new WeakSet(), lastJoin = 0, captionTries = 0, captionsState = null, tick = null;
  function setState(s, detail) {
    if (state === s) return;
    state = s;
    send({ type: 'status', state: s, detail: detail || '', platform: P.id, url: location.href });
    if (s === 'left' || s === 'error') { clearInterval(tick); clearInterval(captionTimer); }
  }

  function step(session) {
    if (state === 'left') return;
    const text = U.bodyText();
    if (P.ended.test(text) && state !== 'opening') { setState('left', 'The meeting ended or zoope was removed.'); return; }

    if (P.inCall()) {
      if (state !== 'joined') { setState('joined'); joinedAt = Date.now(); }
      // some apps (Zoom) only offer audio and video after joining: turn them on in the first half minute
      if (Date.now() - joinedAt < 30000) { const on = U.find(P.turnOn); if (on) U.click(on); }
      if (captionsState !== 'on' && captionTries < 12) {
        captionTries++;
        captionsState = P.captionsOn();
        if (captionTries === 12 && captionsState !== 'on') send({ type: 'log', text: 'captions: could not turn them on; turn on captions in the meeting so zoope can follow it' });
      }
      if (!captionTimer) {
        captionTimer = setInterval(() => { try { readCaptions(); readChat(); } catch (e) { /* page changing */ } }, 60);
        setInterval(() => { try { reportTiles(); } catch (e) { /* page changing */ } }, 2000);
      }
      // open the chat panel once, so its messages are on the page to be read
      if (!chatOpened && Date.now() - joinedAt > 4000) { chatOpened = true; if (!P.chat.input()) U.click(U.find(P.chat.open)); }
      return;
    }
    if (P.lobby.test(text)) { setState('lobby', 'Waiting to be let in.'); return; }

    // pre-join
    if (P.launcher) U.click(U.find(P.launcher));
    U.click(U.find(P.dismiss));
    const input = P.nameInput();
    if (input && !named.has(input) && !input.value) { U.setValue(input, session.name); named.add(input); }
    if (P.switches) P.switches().forEach((sw) => U.click(sw));
    const on = U.find(P.turnOn);
    if (on) U.click(on);
    const join = U.find(P.join);
    if (join && Date.now() - lastJoin > 2500) {
      lastJoin = Date.now();
      U.click(join);
      setState('joining');
    } else if (state === 'opening') setState('prejoin');
  }

  hello.then((session) => {
    if (!session) return;
    selfNames = [String(session.name || '').toLowerCase()];
    // every frame serves camera requests; the join flow runs in the top page
    chrome.runtime.onMessage.addListener((msg) => {
      if (!msg) return;
      if (msg.type === 'signal') toPage('signal', msg.data);
      else if (msg.type === 'mouth') envelopes.push(msg.env);
      else if (msg.type === 'mouthCut') envelopes = []; // talked over: the mouth stops with the voice
      else if (msg.type === 'look') look(msg);
      else if (msg.type === 'face') face = Object.assign(face, msg.face || {});
      else if (msg.type === 'chat' && top) chat(msg.text).then((ok) => send({ type: 'chatSent', ok, text: msg.text }));
      else if (msg.type === 'leave' && top) leave();
    });
    if (!top) return;
    if (P.route) {
      const to = P.route(location);
      if (to && to !== location.href) { location.replace(to); return; }
    }
    const start = () => { tick = setInterval(() => { try { step(session); } catch (e) { send({ type: 'log', text: 'step: ' + e.message }); } }, 700); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  });
})();
