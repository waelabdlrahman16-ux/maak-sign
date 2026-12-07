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

const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load ' + src)); document.head.appendChild(s); });

function boot(){
  if (booting) return booting;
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
  })();
  booting.catch(() => { booting = null; });
  return booting;
}

const T = s => (opts && opts.T) ? opts.T(s) : s;
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const say = p => (opts && opts.lang === 'ar') ? p.ar : p.en;
const HAND = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 11V6a2 2 0 0 0-4 0v5"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>';

const CSS = `.sg{position:fixed;inset:0;background:var(--bg,#fff);z-index:20;display:flex;flex-direction:column;max-width:430px;margin:0 auto;padding:16px 24px 24px;gap:14px}
.sg .top{display:flex;align-items:center;justify-content:space-between}.sg .top b{font-size:17px}
.sg .cam{position:relative;border-radius:20px;overflow:hidden;background:#1d1d1d;aspect-ratio:3/4;width:100%;max-height:52vh}
.sg video,.sg canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)}
.sg .pill{position:absolute;left:12px;right:12px;bottom:12px;margin:auto;width:max-content;max-width:calc(100% - 24px);display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.94);color:#171717;border-radius:999px;padding:8px 14px;font-weight:600;font-size:15px}
.sg .pill .dot{width:10px;height:10px;border-radius:50%;background:var(--check,#6A7F3F)}.sg .pill.rec .dot{background:#D33}.sg .pill.busy .dot{animation:sgp 1s infinite}
@keyframes sgp{50%{opacity:.25}}
.sg .res{display:flex;flex-direction:column;gap:10px}.sg .lbl{color:var(--muted,#707070);font-size:14px}
.sg .said{font-size:26px;font-weight:700;line-height:1.2}.sg .said small{display:block;font-size:20px;font-weight:600;color:var(--muted,#707070);margin-top:4px}
.sg .ch{display:flex;flex-direction:column;gap:8px}.sg .ch .btn{height:auto;min-height:48px;justify-content:flex-start;white-space:normal;text-align:start;padding:10px 16px}
.sg .ch .btn span{display:block}.sg .ch .btn small{display:block;font-weight:500;color:var(--muted,#707070)}
.sg .row{display:flex;gap:10px}.sg .grow{flex:1}.sg .hint{color:var(--muted,#707070);font-size:14px}`;

function shell(){
  if (!document.getElementById('sg-css')){ const st = document.createElement('style'); st.id = 'sg-css'; st.textContent = CSS; document.head.appendChild(st); }
  el = document.createElement('div'); el.className = 'sg'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', T('Sign it'));
  el.innerHTML = `<div class="top"><b>${esc(T(opts.title || 'Sign it'))}</b><button class="btn s" data-sg="close">${esc(T('Close'))}</button></div>
   <div class="cam"><video playsinline muted autoplay></video><canvas></canvas><div class="pill busy"><span class="dot"></span><span class="pt">${esc(T('Getting the sign reader ready…'))}</span></div></div>
   <div class="res"></div><div class="grow"></div><div class="hint">${esc(T('The video stays on this phone.'))}</div>`;
  el.addEventListener('click', onClick);
  document.body.appendChild(el);
}

function pill(text, cls){ if (!el) return; const p = el.querySelector('.pill'); p.className = 'pill' + (cls ? ' ' + cls : ''); p.querySelector('.pt').textContent = T(text); }
function res(html){ if (el) el.querySelector('.res').innerHTML = html; }

function showResult(r){
  if (!el) return;
  el._r = r;
  if (r.sure){
    const p = r.top[0];
    pill('Got it.');
    res(`<div class="lbl">${esc(T('You signed'))}</div><div class="said">${esc(say(p))}<small lang="${opts.lang === 'ar' ? 'en' : 'ar'}">${esc(opts.lang === 'ar' ? p.en : p.ar)}</small></div>
      <div class="row"><button class="btn s" data-sg="again">${esc(T('Sign again'))}</button><button class="btn p" data-sg="pick" data-i="0">${esc(T(opts.sendLabel || 'Send'))}</button></div>`);
  } else {
    pill('Not sure. Pick one.');
    res(`<div class="lbl">${esc(T('Did you mean?'))}</div><div class="ch">${r.top.map((p, i) => `<button class="btn s" data-sg="pick" data-i="${i}"><span>${esc(say(p))}<small>${esc(opts.lang === 'ar' ? p.en : p.ar)}</small></span></button>`).join('')}
      <button class="btn s" data-sg="again">${esc(T('None of these. Sign again'))}</button></div>`);
  }
}

function onClick(e){
  const b = e.target.closest('[data-sg]'); if (!b) return;
  const a = b.dataset.sg;
  if (a === 'close') return close();
  if (a === 'again'){ res(''); if (window.MaakLive) window.MaakLive.reset(); pill('Raise your hands and sign.'); return; }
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
    window.MaakLive.reset();
    window.MaakLive.onResult = r => { handsSeen = 0; showResult(r); };
    pill('Raise your hands and sign.');
    running = true; requestAnimationFrame(loop);
  } catch (e) {
    console.warn('maak sign', e);
    if (!el) return;
    const cam = e && (e.name === 'NotAllowedError' || e.name === 'NotFoundError' || e.name === 'NotReadableError' || e.name === 'SecurityError');
    pill(cam ? 'Camera is off here.' : 'Sign reader did not load.');
    res(`<div class="hint">${esc(T(cam ? 'Allow the camera, or tap your answer instead.' : 'Check the internet, or tap your answer instead.'))}</div><div class="row"><button class="btn s" data-sg="close">${esc(T('Tap instead'))}</button></div>`);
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
