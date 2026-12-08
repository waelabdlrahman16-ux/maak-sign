/* Maak sign sheet for /app (7 Dec 2026). Reads ONE signed phrase on the phone with the counter model (deep/live.js):
   hands up ... hands down = one phrase. Video and frames never leave the phone.
   States: loading -> ready ("Raise your hands and sign") -> signing -> result.
   Result: sure -> "You signed" + Send / Sign again. Not sure (rule in deep/live.js) -> "Did you mean?" top 3 + None of these.
   Nothing is sent until the customer taps Send or a choice (she confirms before the staff see it).
   Loaded only when the customer opens the sheet, so the app stays light for everyone else. */
(function(){
'use strict';
const ROOT = new URL('../', document.currentScript ? document.currentScript.src : location.href).href;
let booting = null, holistic = null, stream = null, running = false, el = null, opts = null, TS = 0, handsSeen = 0, lastHandAt = 0;
/* First-time download progress (8 Dec): the reader's files come through fetch; a copy of each response is counted as it
   arrives (the original response is untouched). About 39 MB in all; cached loads finish almost at once. */
const TOTAL = 39e6; let got = 0, ready = false;
function countFetch(){ const f0 = window.fetch; if (f0.__maakCount) return () => {};
  const w = async (u, i) => { const r = await f0(u, i);
    try { if (r && r.body && /\/(models|vendor|deep)\//.test(String(u && u.url || u))){ const rd = r.clone().body.getReader();
      (async () => { for (;;){ const {done, value} = await rd.read(); if (done) break; got += value.byteLength; prog(); } })().catch(() => {}); } } catch (e) {}
    return r; };
  w.__maakCount = true; window.fetch = w;
  return () => { if (window.fetch === w) window.fetch = f0; }; }
const digits = s => (opts && opts.lang === 'ar') ? String(s).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]) : String(s);
function prog(){ if (!el || ready) return; const b = el.querySelector('.bar i'), t = el.querySelector('.pct'); const pc = Math.min(99, Math.round(got / TOTAL * 100));
  if (b) b.style.width = pc + '%'; if (t) t.textContent = digits(pc) + '%'; }
const ic = (n, z = 20) => (opts && opts.ico) ? opts.ico(n, z) : '';

const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load ' + src)); document.head.appendChild(s); });

function boot(){
  if (booting) return booting;
  const stop = countFetch();
  booting = (async () => {
    window.MAAK_DEEP_BASE = ROOT + 'deep/';
    if (!window.MaakDeep) await loadScript(ROOT + 'deep/deep.js');
    if (!window.MaakLive) await loadScript(ROOT + 'deep/live.js');
    const V = await import(ROOT + 'vendor/vision_bundle.mjs');
    const fs = await V.FilesetResolver.forVisionTasks(ROOT + 'vendor/wasm');
    const o = d => ({baseOptions:{modelAssetPath: ROOT + 'models/holistic_model.wasm', delegate:d}, runningMode:'VIDEO'});
    try { holistic = await V.HolisticLandmarker.createFromOptions(fs, o('GPU')); }
    catch (e) { holistic = await V.HolisticLandmarker.createFromOptions(fs, o('CPU')); }
    await window.MaakLive.boot();
    if (!window.MaakLive.ready) throw new Error('reader');
    ready = true;
  })();
  booting.then(stop, stop);
  booting.catch(() => { booting = null; });
  return booting;
}

const T = s => (opts && opts.T) ? opts.T(s) : s;
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const say = p => (opts && opts.lang === 'ar') ? p.ar : p.en;

const CSS = `.sg{position:fixed;inset:0;background:var(--bg,#fff);z-index:20;display:flex;flex-direction:column;max-width:430px;margin:0 auto;padding:16px 24px 24px;gap:14px}
.sg .top{display:flex;align-items:center;justify-content:space-between}.sg .btn{min-height:48px}.sg .top b{font-size:18px}
.sg .cam{position:relative;border-radius:20px;overflow:hidden;background:#1d1d1d;aspect-ratio:3/4;width:100%;max-height:52vh}
.sg video,.sg canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)}
.sg .pill{position:absolute;left:12px;right:12px;bottom:12px;margin:auto;width:max-content;max-width:calc(100% - 24px);display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.94);color:#171717;border-radius:999px;padding:8px 14px;font-weight:600;font-size:15px}
.sg .pill.err .dot{background:#B45309}.sg .pill .pi{display:none}.sg .pill.err .pi{display:inline-flex;color:#B42318}.sg .pill.err .dot{display:none}
.sg .bar{height:8px;border-radius:4px;background:var(--surface2,#E5E5E5);overflow:hidden}.sg .bar i{display:block;height:100%;width:0;background:var(--primary,#5E4074);transition:width .3s}
.sg .load{display:flex;flex-direction:column;gap:10px}.sg .load .lt{display:flex;justify-content:space-between;color:var(--muted,#707070);font-size:15px}
.sg .pill .dot{width:10px;height:10px;border-radius:50%;background:var(--check,#6A7F3F)}.sg .pill.load .dot{background:#9E9E9E}.sg .pill .pt:empty{display:none}.sg .pill.rec .dot{background:#D33}.sg .pill.busy .dot{animation:sgp 1s infinite}
@keyframes sgp{50%{opacity:.25}}
.sg .res{display:flex;flex-direction:column;gap:10px}.sg .lbl{color:var(--muted,#707070);font-size:15px}
.sg .said{font-size:32px;font-weight:700;line-height:1.2}.sg .said small{display:block;font-size:18px;font-weight:600;color:var(--muted,#707070);margin-top:4px}
.sg .ch{display:flex;flex-direction:column;gap:8px}.sg .ch .btn{height:auto;min-height:48px;justify-content:flex-start;white-space:normal;text-align:start;padding:10px 16px}
.sg .ch .btn span{display:block}.sg .ch .btn small{display:block;font-weight:500;color:var(--muted,#707070)}
.sg .row{display:flex;gap:10px}.sg .row .btn{flex:1}.sg .grow{flex:1}.sg .hint{color:var(--muted,#707070);font-size:15px}`;

function shell(){
  if (!document.getElementById('sg-css')){ const st = document.createElement('style'); st.id = 'sg-css'; st.textContent = CSS; document.head.appendChild(st); }
  el = document.createElement('div'); el.className = 'sg'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', T('Sign it'));
  el.innerHTML = `<div class="top"><b>${esc(T(opts.title || 'Sign it'))}</b><button class="btn s" data-sg="close">${ic('x')}<span>${esc(T('Close'))}</span></button></div>
   <div class="cam"><video playsinline muted autoplay></video><canvas></canvas><div class="pill busy load"><span class="dot"></span><span class="pi"></span><span class="pt">${ready ? esc(T('Getting the sign reader ready…')) : ''}</span></div></div>
   <div class="res">${ready ? '' : `<div class="load"><div class="lt"><span>${esc(T('Getting the sign reader ready…'))}</span><span class="pct">${digits(0)}%</span></div><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div>
     <button class="btn s" data-sg="close">${ic('pickbox')}<span>${esc(T('Tap your answer instead'))}</span></button></div>`}</div><div class="grow"></div><div class="hint">${esc(T('The video stays on this phone.'))}</div>`;
  el.addEventListener('click', onClick);
  document.body.appendChild(el);
  prog();
}

function pill(text, cls, icon){ if (!el) return; const p = el.querySelector('.pill'); p.className = 'pill' + (cls ? ' ' + cls : ''); p.querySelector('.pt').textContent = T(text); p.querySelector('.pi').innerHTML = icon ? ic(icon) : ''; }
function res(html){ if (el) el.querySelector('.res').innerHTML = html; }

function showResult(r){
  if (!el) return;
  el._r = r;
  if (r.sure){
    const p = r.top[0];
    pill('Got it.');
    res(`<div class="lbl">${esc(T('You signed'))}</div><div class="said">${esc(say(p))}<small lang="${opts.lang === 'ar' ? 'en' : 'ar'}">${esc(opts.lang === 'ar' ? p.en : p.ar)}</small></div>
      <div class="row"><button class="btn s" data-sg="again">${ic('hand')}<span>${esc(T('Sign again'))}</span></button><button class="btn p" data-sg="pick" data-i="0">${ic('check')}<span>${esc(T(opts.sendLabel || 'Send'))}</span></button></div>`);
  } else {
    pill('Not sure. Pick one.');
    res(`<div class="lbl">${esc(T('Did you mean?'))}</div><div class="ch">${r.top.map((p, i) => `<button class="btn s" data-sg="pick" data-i="${i}"><span>${esc(say(p))}<small>${esc(opts.lang === 'ar' ? p.en : p.ar)}</small></span></button>`).join('')}
      <button class="btn s" data-sg="again">${ic('hand')}<span>${esc(T('None of these. Sign again'))}</span></button></div>`);
  }
}

function onClick(e){
  const b = e.target.closest('[data-sg]'); if (!b) return;
  const a = b.dataset.sg;
  if (a === 'close') return close();
  if (a === 'again'){ el._r = null; handsSeen = 0; res(''); if (window.MaakLive) window.MaakLive.reset(); pill('Raise your hands and sign.'); return; }
  if (a === 'pick'){ const r = el && el._r; const p = r && r.top[+b.dataset.i]; if (!p) return; const cb = opts.onPick; close(); if (cb) cb({ar:p.ar, en:p.en, sure:!!r.sure}); }
}

function drawHands(r){
  const c = el && el.querySelector('canvas'), v = el && el.querySelector('video'); if (!c || !v || !v.videoWidth) return;
  c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  [r.leftHandLandmarks && r.leftHandLandmarks[0], r.rightHandLandmarks && r.rightHandLandmarks[0]].forEach((h, k) => {
    if (!h) return; g.fillStyle = k ? '#F0B24A' : '#2FD3A3';
    h.forEach(p => { g.beginPath(); g.arc(p.x * c.width, p.y * c.height, Math.max(3, c.width / 160), 0, 7); g.fill(); });
  });
}

function loop(){
  if (!running || !el) return;
  const v = el.querySelector('video');
  if (holistic && v && v.readyState >= 2){
    const now = performance.now(); TS = Math.max(TS + 1, Math.floor(now));
    const r = holistic.detectForVideo(v, TS);
    drawHands(r);
    const hand = !!((r.leftHandLandmarks && r.leftHandLandmarks[0]) || (r.rightHandLandmarks && r.rightHandLandmarks[0]));
    if (hand){ handsSeen++; lastHandAt = now; if (!el._r && handsSeen > 3) pill('Reading your sign…', 'rec'); }
    else if (!el._r && handsSeen && now - lastHandAt > 900){ handsSeen = 0; }
    window.MaakLive.push(r, v.videoWidth, v.videoHeight, now);
  }
  requestAnimationFrame(loop);
}

async function open(o){
  if (el) close();
  opts = o || {}; shell();
  try {
    await boot();
    if (!el) return;
    stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'user', width:{ideal:640}, height:{ideal:480}}, audio:false});
    if (!el){ stream.getTracks().forEach(t => t.stop()); stream = null; return; }
    const v = el.querySelector('video'); v.srcObject = stream; await v.play();
    window.MaakLive.reset(); res('');
    window.MaakLive.onResult = r => { handsSeen = 0; showResult(r); };
    pill('Raise your hands and sign.');
    running = true; requestAnimationFrame(loop);
  } catch (e) {
    console.warn('maak sign', e);
    running = false;
    if (stream){ stream.getTracks().forEach(t => t.stop()); stream = null; }
    if (!el) return;
    const cam = e && (e.name === 'NotAllowedError' || e.name === 'NotFoundError' || e.name === 'NotReadableError' || e.name === 'SecurityError');
    pill(cam ? 'Camera is off here.' : 'Sign reader did not load.', 'err', cam ? 'camoff' : 'nosig');   // amber, with a picture: never the green "ready" dot
    res(`<div class="hint">${esc(T(cam ? 'Allow the camera, or tap your answer instead.' : 'Check the internet, or tap your answer instead.'))}</div><div class="row"><button class="btn p" data-sg="close">${ic('pickbox')}<span>${esc(T('Tap instead'))}</span></button></div>`);
  }
}

function close(){
  running = false; handsSeen = 0;
  if (window.MaakLive){ window.MaakLive.onResult = null; try { window.MaakLive.reset(); } catch (e) {} }
  if (stream){ stream.getTracks().forEach(t => t.stop()); stream = null; }
  if (el){ el.remove(); el = null; }
  if (opts && opts.onClose) opts.onClose();
}

window.MaakSign = {open, close, boot};
})();
