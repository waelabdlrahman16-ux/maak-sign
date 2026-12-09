/* Maak sign reader sheet for /app (v2, 9 Dec 2026; Figma 4.02 "Counter · you sign · Maak watches").
   Reads ONE signed phrase on the phone with the counter model (deep/live.js): hands up ... hands down = one phrase.
   The camera picture is turned into hand points on the phone. The screen shows only those dots, never the video,
   and nothing (video, frames or points) leaves the phone. Finish ends the phrase now (same as lowering the hands).
   The sheet never decides for the person: it hands the reader's result {sure, top[3], oneHand} to the app, which
   shows "You signed" only for a sure read and picture choices otherwise. Nothing is sent to anyone from here.
   Test seam: window.__maakReaderStub = {result} (set only by the offline walk-through) skips the camera and models. */
(function(){
'use strict';
const ROOT = new URL('../', document.currentScript ? document.currentScript.src : location.href).href;
let booting = null, holistic = null, stream = null, running = false, el = null, opts = null, TS = 0, handsSeen = 0, lastHandAt = 0, done = false;
const TOTAL = 39e6; let got = 0, ready = false;
function countFetch(){ const f0 = window.fetch; if (f0.__maakCount) return () => {};
  const w = async (u, i) => { const r = await f0(u, i);
    try { if (r && r.body && /\/(models|vendor|deep)\//.test(String(u && u.url || u))){ const rd = r.clone().body.getReader();
      (async () => { for (;;){ const {done: d, value} = await rd.read(); if (d) break; got += value.byteLength; prog(); } })().catch(() => {}); } } catch (e) {}
    return r; };
  w.__maakCount = true; window.fetch = w;
  return () => { if (window.fetch === w) window.fetch = f0; }; }
function prog(){ if (!el || ready) return; const v = Math.min(99, Math.round(got / TOTAL * 100)), b = el.querySelector('.sg-bar i');
  if (b){ b.style.transform = `scaleX(${v / 100})`; b.parentNode.setAttribute('aria-valuenow', v); } }
const ic = (n, z) => window.MaakUI ? window.MaakUI.ico(n, z) : '';
const mas = (s, z) => window.MaakUI ? window.MaakUI.mascot(s, z) : '';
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

function shell(){
  el = document.createElement('div'); el.className = 'sg'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Sign to Maak');
  el.innerHTML = `<div class="sg-cam"><video playsinline muted autoplay aria-hidden="true"></video><canvas aria-hidden="true"></canvas>
    <div class="sg-status"><span class="sg-m">${mas('watching', 40)}</span><span class="sg-t" aria-live="polite">Getting ready…</span></div>
    <div class="sg-low">
      <div class="sg-bar" role="progressbar" aria-label="Loading the sign reader" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" ${ready ? 'hidden' : ''}><i></i></div>
      <div class="sg-priv">${ic('video-off', 24)}<span>Only dots, no video</span></div>
      <div class="sg-hint">${ic('hand', 24)}${ic('arrow-down', 24)}<span>Lower your hands to finish</span></div>
    </div></div>
    <div class="bar"><button class="iconbtn" data-sg="close" aria-label="Close, choose a picture instead">${ic('x')}</button>
    <button class="btn s grow" data-sg="finish">${ic('square', 18)}<span>Finish</span></button></div>`;
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  document.body.appendChild(el);
  el.querySelector('[data-sg=finish]').focus({preventScroll:true});
  prog();
}
function status(text, mascotState, cls){
  if (!el) return; el.querySelector('.sg-t').textContent = text;
  if (mascotState) el.querySelector('.sg-m').innerHTML = mas(mascotState, 40);
  el.classList.toggle('sg-err', cls === 'err');
}

/* Hand points only (21 per hand) on the dark card: the person sees what the phone reads, not their video. */
const CONN = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
function draw(hands){
  const c = el && el.querySelector('canvas'); if (!c) return;
  const r = c.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
  c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height);
  hands.forEach(h => {
    if (!h) return;
    const P = h.map(p => [(1 - p.x) * r.width, p.y * r.height]);   // mirrored, like a mirror
    g.strokeStyle = 'rgba(253,230,208,.45)'; g.lineWidth = 2;
    CONN.forEach(([a, b]) => { g.beginPath(); g.moveTo(P[a][0], P[a][1]); g.lineTo(P[b][0], P[b][1]); g.stroke(); });
    g.fillStyle = '#F4C096'; P.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); });
  });
}
/* A still open hand for the offline walk-through (no camera there). */
const STILL = [[.5,.66],[.4,.62],[.34,.57],[.29,.53],[.25,.5],[.43,.5],[.42,.43],[.42,.39],[.42,.35],[.5,.49],[.5,.42],[.5,.38],[.5,.34],[.57,.5],[.58,.44],[.59,.4],[.6,.36],[.63,.52],[.65,.47],[.66,.44],[.67,.41]].map(([x, y]) => ({x: 1 - x, y}));

function loop(){
  if (!running || !el) return;
  const v = el.querySelector('video');
  if (holistic && v && v.readyState >= 2){
    const now = performance.now(); TS = Math.max(TS + 1, Math.floor(now));
    const r = holistic.detectForVideo(v, TS);
    const L = r.leftHandLandmarks && r.leftHandLandmarks[0], R = r.rightHandLandmarks && r.rightHandLandmarks[0];
    draw([L, R]);
    if (L || R){ handsSeen++; lastHandAt = now; if (handsSeen > 3) status('Reading your sign…', 'watching'); }
    else if (handsSeen && now - lastHandAt > 900){ handsSeen = 0; }
    window.MaakLive.push(r, v.videoWidth, v.videoHeight, now);
  }
  requestAnimationFrame(loop);
}

function finish(r){
  if (done) return; done = true;
  const cb = opts && opts.onResult; close(true);
  if (cb) cb(r);
}

function onClick(e){
  const b = e.target.closest('[data-sg]'); if (!b) return;
  const a = b.dataset.sg;
  if (a === 'close') return close();
  if (a === 'finish'){
    const stub = window.__maakReaderStub;
    if (stub) return finish(stub.result);
    if (!running || !window.MaakLive) return close();
    window.MaakLive.flush();   // ends the phrase now, like lowering the hands
    setTimeout(() => { if (el && !done) status('Sign first, then lower your hands.', 'watching'); }, 400);
  }
}

async function open(o){
  if (el) close(true);
  opts = o || {}; done = false; shell();
  const stub = window.__maakReaderStub;
  if (stub){ el.querySelector('.sg-bar').hidden = true; status('Watching your hands', 'watching'); requestAnimationFrame(() => draw([STILL])); return; }
  try {
    await boot();
    if (!el) return;
    el.querySelector('.sg-bar').hidden = true;
    stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'user', width:{ideal:640}, height:{ideal:480}}, audio:false});
    if (!el){ stream.getTracks().forEach(t => t.stop()); stream = null; return; }
    const v = el.querySelector('video'); v.srcObject = stream; await v.play();
    window.MaakLive.reset();
    window.MaakLive.onResult = r => { handsSeen = 0; finish(r); };
    status('Watching your hands', 'watching');
    running = true; requestAnimationFrame(loop);
  } catch (e) {
    console.warn('maak sign', e);
    running = false;
    if (stream){ stream.getTracks().forEach(t => t.stop()); stream = null; }
    if (!el) return;
    const cam = e && (e.name === 'NotAllowedError' || e.name === 'NotFoundError' || e.name === 'NotReadableError' || e.name === 'SecurityError');
    status(cam ? 'Camera is off. Tap a picture instead.' : 'Sign reader did not load. Tap a picture instead.', 'unsure', 'err');
    const f = el.querySelector('[data-sg=finish]'); f.dataset.sg = 'close'; f.className = 'btn p grow'; f.innerHTML = `${ic('list', 18)}<span>Pictures instead</span>`;
  }
}

function close(silent){
  running = false; handsSeen = 0;
  if (window.MaakLive){ window.MaakLive.onResult = null; try { window.MaakLive.reset(); } catch (e) {} }
  if (stream){ stream.getTracks().forEach(t => t.stop()); stream = null; }
  if (el){ el.remove(); el = null; }
  const cb = opts && opts.onClose; opts = null;
  if (silent !== true && cb) cb();
}

window.MaakSign = {open, close, boot};
})();
