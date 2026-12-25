/* Maak sign reader sheet for /app (v2, 9 Dec 2026; Figma 4.02 "Counter · you sign · Maak watches").
   Reads ONE signed phrase on the phone with the counter model (deep/live.js): hands up ... hands down = one phrase.
   v2.3 (14 Dec, Wael's design): she sees her own mirrored camera image with corner brackets that follow her face and
   each hand (no dots). The picture is shown on this phone only; nothing (video, frames or points) is kept or leaves the phone.
   The sheet never decides for the person: it hands the reader's result {sure, top[3], oneHand} to the app, which
   shows "You signed" only for a sure read and picture choices otherwise. Nothing is sent to anyone from here.

   v2.7.12 (20 Dec 2026, after the physical iPhone Safari recording of 20 Dec):
   - Clear states: camera permission · getting ready (percent) · ready to sign · reading · failed (camera off / did not load).
   - Finish is disabled until the reader is ready. Nothing says "sign first" before the reader can read.
   - A labelled "Pictures" button is visible in every state (loading, ready, failure, retry).
   - The recognition files are downloaded only after she chose to sign. Download starts at the same time as the camera
     request, in a fixed order (one file at a time: the link is the limit, so parallel downloads do not help), and each
     engine starts as soon as its own files are in, while the next files are still downloading.
   - Finished files are kept in this browser's Cache Storage (public model files only, never video or results), so a later
     visit does not download them again even after the HTTP cache has expired. If Cache Storage is unavailable, nothing changes.
   - Closing or switching input stops the camera, stops the download and ignores any late result (session check).
   - Timings stay on this phone: window.__maakSignTimes; shown on screen only when the address ends with #signtimes.
   Test seam: window.__maakReaderStub = {result} (set only by the offline walk-through) skips the camera and models. */
(function(){
'use strict';
const ROOT = new URL('../', document.currentScript ? document.currentScript.src : location.href).href;
const CACHE = 'maak-sign-files-adb67b3';   // the public files are pinned at repo commit adb67b3 by the staging site
/* the large files, in download order, with their decoded sizes (bytes) for an honest percentage */
const FILES = [
  {k:'vision_wasm', p:'vendor/wasm/vision_wasm_internal.wasm', n:9574032, for:'mp'},
  {k:'holistic_model', p:'models/holistic_model.wasm', n:13683609, for:'mp'},
  {k:'ort_wasm', p:'deep/ort/ort-wasm-simd-threaded.wasm', n:11905541, for:'ort'},
  {k:'sign_model', p:'deep/model.onnx', n:3692357, for:'ort'}];
const TOTAL = FILES.reduce((s, f) => s + f.n, 0);
let booting = null, ctl = null, holistic = null, stream = null, running = false, el = null, opts = null, TS = 0;
let handsSeen = 0, lastHandAt = 0, done = false, ready = false, session = 0, state = 'idle', got = 0, firstRead = false;
const MEM = new Map();   // url -> {buf, type}: files downloaded in this page, handed to the engines without a second download

/* ---------- timings (this phone only) ---------- */
const TM = window.__maakSignTimes = window.__maakSignTimes || {runs:[]};
let run = null;
function mark(k, extra){ if (!run) return; run[k] = Math.round(performance.now() - run.t0); if (extra) Object.assign(run, extra); showTimes(); }
function showTimes(){
  if (!el || !/signtimes/.test(location.hash)) return;
  let pre = el.querySelector('.sg-times'); if (!pre){ pre = document.createElement('pre'); pre.className = 'sg-times'; el.querySelector('.sg-cam').appendChild(pre); }
  pre.textContent = Object.entries(run || {}).filter(([k]) => k !== 't0').map(([k, v]) => k + ' ' + (typeof v === 'object' ? JSON.stringify(v) : v)).join('\n');
}

/* ---------- files ---------- */
const isBig = u => FILES.some(f => String(u).indexOf(f.p) >= 0);
async function fromCache(url){ try { if (!window.caches) return null; const c = await caches.open(CACHE); return await c.match(url); } catch (e) { return null; } }
async function toCache(url, buf, type){ try { if (!window.caches) return; const c = await caches.open(CACHE); await c.put(url, new Response(buf, {headers:{'content-type':type}})); } catch (e) {} }
async function getFile(f, signal){
  const url = ROOT + f.p, t = performance.now();
  if (MEM.has(url)){ got += f.n; prog(); return; }
  let r = await fromCache(url), cached = !!r;
  if (!r){ r = await fetch(url, {signal}); if (!r.ok) throw new Error('http ' + r.status + ' ' + f.p); }
  const type = r.headers.get('content-type') || (f.p.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream');
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;){ const {done: d, value} = await rd.read(); if (d) break; parts.push(value); n += value.byteLength; got += value.byteLength; prog(); }
  const buf = new Uint8Array(n); let o = 0; for (const p of parts){ buf.set(p, o); o += p.byteLength; }
  MEM.set(url, {buf, type});
  if (!cached) toCache(url, buf, type);
  let wire = null; try { const e = performance.getEntriesByName(url).pop(); if (e) wire = e.encodedBodySize || e.transferSize || null; } catch (e) {}
  mark('dl_' + f.k, {['dl_' + f.k + '_info']:{ms:Math.round(performance.now() - t), bytes:n, wire, cached}});
}
/* the engines fetch their own wasm by address: serve those from memory when this page already has them */
function serveFromMemory(){
  const f0 = window.fetch; if (f0.__maakMem) return () => {};
  const w = (u, i) => { const url = String(u && u.url || u); const m = MEM.get(url);
    if (m) return Promise.resolve(new Response(m.buf, {status:200, headers:{'content-type':m.type}}));
    return f0(u, i); };
  w.__maakMem = true; window.fetch = w;
  return () => { if (window.fetch === w) window.fetch = f0; };
}
const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load ' + src)); document.head.appendChild(s); });

let attempt = 0; const importFailed = {vision:false};
function boot(){
  if (booting) return booting;
  attempt++;
  ctl = new AbortController(); const signal = ctl.signal; got = 0;
  const unwrap = serveFromMemory();
  booting = (async () => {
    mark('boot_start');
    window.MAAK_DEEP_BASE = ROOT + 'deep/';
    const scripts = Promise.all([window.MaakDeep ? 0 : loadScript(ROOT + 'deep/deep.js'), window.MaakLive ? 0 : loadScript(ROOT + 'deep/live.js')]);
    // a module whose import failed is loaded under a new address next time (some browsers keep a failed import)
    const bundle = import(ROOT + 'vendor/vision_bundle.mjs' + (importFailed.vision ? '?try=' + attempt : ''));
    bundle.then(() => { importFailed.vision = false; }, () => { importFailed.vision = true; });
    // downloads: one after another, in order
    const dl = {};
    let chain = Promise.resolve();
    for (const f of FILES){ chain = chain.then(() => { if (signal.aborted) throw new Error('stopped'); return getFile(f, signal); }); dl[f.k] = chain; chain.catch(() => {}); }
    // MediaPipe starts as soon as its two files are in (while the ONNX files download)
    const mp = (async () => {
      const V = await bundle; await dl.holistic_model; mark('mp_files');
      const fs = await V.FilesetResolver.forVisionTasks(ROOT + 'vendor/wasm');
      const m = MEM.get(ROOT + 'models/holistic_model.wasm');
      const o = d => ({baseOptions:{modelAssetBuffer:m.buf.slice(0), delegate:d}, runningMode:'VIDEO'});
      try { holistic = await V.HolisticLandmarker.createFromOptions(fs, o('GPU')); mark('mediapipe_ready', {delegate:'GPU'}); }
      catch (e) { holistic = await V.HolisticLandmarker.createFromOptions(fs, o('CPU')); mark('mediapipe_ready', {delegate:'CPU'}); }
      // the first reading is slow (the graphics engine compiles once): do it now on a blank picture, while the ONNX files
      // are still downloading, so that "Ready" means Maak can really read her hands
      try { const c = document.createElement('canvas'); c.width = 64; c.height = 48; c.getContext('2d').fillRect(0, 0, 64, 48);
        TS = Math.max(TS + 1, Math.floor(performance.now())); holistic.detectForVideo(c, TS); mark('mp_warm'); } catch (e) { mark('mp_warm_failed'); }
    })();
    const ort = (async () => {
      await scripts; await dl.sign_model; mark('ort_files');
      // deep/live.js keeps a failed start for the life of the page (R2). It is frozen and served from the public repo, so it
      // is not edited: after a failure the same reader is built again here (liveReader, identical decisions) and started fresh.
      if (window.MaakLive && (window.MaakLive.failed || attempt > 1 && !window.MaakLive.ready)) window.MaakLive = liveReader(attempt);
      await window.MaakLive.boot();
      if (!window.MaakLive.ready) throw new Error('reader');
      mark('onnx_ready');
    })();
    await Promise.all([mp, ort]);
    ready = true; mark('ready');
    // the engines now hold their own copies
    for (const f of FILES) MEM.delete(ROOT + f.p);
  })();
  booting.then(unwrap, () => { unwrap(); booting = null; });
  return booting;
}
function stopDownload(){ if (!ready && ctl){ ctl.abort(); } }

/* The frozen phrase reader of deep/live.js (1 Dec 2026), rebuilt only when its first start failed: the same code and the same
   decision rule (deep/meta.json rule, one-hand rule, top 3 distinct meanings), with a fresh start. Checked identical on the
   568 development clips and 108 synthetic inputs (tests/local/live_equivalence_v2713.cjs). */
function liveReader(tryNo){
  const L = {ready:false, failed:false, onResult:null, last:null};
  let meta = null, reader = null, starting = null, anyHand = 0, twoHands = 0;
  L.boot = function(){
    if (starting) return starting;
    starting = (async () => {
      const base = window.MAAK_DEEP_BASE || new URL('./deep/', location.href).href;
      const ort = await import(base + 'ort/ort.wasm.bundle.min.mjs' + (tryNo > 1 ? '?try=' + tryNo : ''));   // a retry never reuses a failed import
      ort.env.wasm.wasmPaths = {wasm:base + 'ort/ort-wasm-simd-threaded.wasm'}; ort.env.wasm.numThreads = 1;
      const r = await fetch(base + 'meta.json'); if (!r.ok) throw new Error('meta ' + r.status); meta = await r.json();
      const infer = await MaakDeep.createInfer(ort, base + 'model.onnx');
      reader = new MaakDeep.Reader({infer, meta, thresholds:{_default:2}, every:1e12, endGap:700,
        onUpdate:u => { if (u.final) decide(u.probs, u.T); }, onError:e => { console.warn('maak deep', e); }});
      L.ready = true;
    })().catch(e => { L.failed = true; console.warn('maak deep failed', e); });
    return starting;
  };
  function decide(p, T){
    const R = meta.rule, ph = meta.phrases;
    const sc = ph.map(x => { let s = 0; for (const w of x.w) s += p[w]; return s / x.w.length; });
    const o = sc.map((s, i) => i).sort((a, b) => sc[b] - sc[a]);
    const oneHand = anyHand > 0 && twoHands / anyHand < 0.1; anyHand = twoHands = 0;
    const sure = !oneHand && sc[o[0]] >= R.state_if_top_at_least && sc[o[0]] - sc[o[1]] >= R.and_ahead_of_second_by;
    const top = [], seen = new Set(); for (const i of o){ const k = ph[i].en; if (seen.has(k)) continue; seen.add(k); top.push({ar:ph[i].ar, en:ph[i].en, score:sc[i]}); if (top.length === 3) break; }
    L.last = {sure, top, frames:T, oneHand};
    if (L.onResult) L.onResult(L.last);
  }
  L._decide = decide;   // tests only: the same decision as deep/live.js
  L.push = function(r, W, H, ms){ if (!L.ready || !reader) return; const f = MaakDeep.frameRawFace(r, W, H); if (f && (f.L || f.R)){ anyHand++; if (f.L && f.R) twoHands++; } reader.push(f, ms); };
  L.flush = function(ms){ if (reader) reader.flush(ms); };
  L.reset = function(){ if (reader) reader.reset(); L.last = null; anyHand = twoHands = 0; };
  L._setMeta = m => { meta = m; };   // tests only
  return L;
}

/* ---------- sheet ---------- */
const ic = (n, z) => window.MaakUI ? window.MaakUI.ico(n, z) : '';
function shell(){
  el = document.createElement('div'); el.className = 'sg'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Sign to Maak');
  el.innerHTML = `<div class="sg-cam"><video playsinline muted autoplay aria-hidden="true"></video><canvas aria-hidden="true"></canvas>
    <div class="sg-priv">${ic('lock', 18)}<span>Stays on this phone</span></div>
    <div class="sg-low">
      <div class="sg-hint" hidden></div>
      <div class="sg-pill sg-bar"><span class="sg-i" aria-hidden="true"></span><span class="sg-t"></span></div>
      <div class="sg-track" role="progressbar" aria-label="Sign reader download" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>
      <span class="sr" role="status" aria-live="polite"></span>
    </div></div>
    <div class="bar"><button class="btn s grow" data-sg="pictures">${ic('list', 18)}<span>Pictures</span></button>
    <button class="btn p grow" data-sg="finish" disabled aria-disabled="true">${ic('square', 18)}<span>Finish</span></button></div>`;
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  document.body.appendChild(el);
  el.querySelector('[data-sg=pictures]').focus({preventScroll:true});
}
/* one place sets what she sees: icon, words, the hint under it, the progress line and the buttons */
const STATES = {
  perm:   {i:'camera',  t:() => 'Allow the camera when the phone asks', hint:null},
  prep:   {i:'clock',   t:() => `Getting the sign reader ready • ${pct()}%`, hint:'Takes a while the first time. You can choose a picture now.'},
  ready:  {i:'hand',    t:() => 'Ready. Sign now', hint:'Face and both hands inside the frames'},
  reading:{i:'eye',     t:() => 'Reading… lower your hands to finish', hint:null},
  nosign: {i:'hand',    t:() => 'No sign seen yet. Sign, then lower your hands', hint:'Face and both hands inside the frames'},
  camoff: {i:'video-off', t:() => 'Camera is off. Choose a picture, or try again', hint:null, err:true},
  failed: {i:'alert',   t:() => 'The sign reader did not load. Choose a picture, or try again', hint:null, err:true}};
const pct = () => Math.min(99, Math.round(got / TOTAL * 100));
function setState(s){
  state = s; if (!el) return; const d = STATES[s];
  el.classList.toggle('sg-err', !!d.err); el.dataset.state = s;
  el.querySelector('.sg-i').innerHTML = ic(d.i, 20); el.querySelector('.sg-t').textContent = d.t();
  // screen readers hear each state once (not every percent)
  const live = el.querySelector('.sg-low .sr'); if (live){ live.textContent = ''; setTimeout(() => { if (el) live.textContent = s === 'prep' ? 'Getting the sign reader ready. You can choose a picture now.' : d.t() + (d.hint ? '. ' + d.hint : ''); }, 60); }
  const h = el.querySelector('.sg-hint'); h.hidden = !d.hint; h.textContent = d.hint || '';
  el.querySelector('.sg-track').hidden = s !== 'prep'; prog();
  const fin = el.querySelector('[data-sg=finish]');
  if (d.err){ fin.dataset.sg = 'retry'; fin.disabled = false; fin.removeAttribute('aria-disabled'); fin.className = 'btn s grow'; fin.innerHTML = `${ic('rotate', 18)}<span>Try again</span>`;
    const pic = el.querySelector('[data-sg=pictures]'); pic.className = 'btn p grow'; return; }
  fin.dataset.sg = 'finish'; fin.className = 'btn p grow'; fin.innerHTML = `${ic('square', 18)}<span>Finish</span>`;
  const can = s === 'ready' || s === 'reading' || s === 'nosign';
  fin.disabled = !can; if (can) fin.removeAttribute('aria-disabled'); else fin.setAttribute('aria-disabled', 'true');
  el.querySelector('[data-sg=pictures]').className = 'btn s grow';
}
function prog(){ if (!el) return; const tr = el.querySelector('.sg-track i'); if (tr){ tr.style.width = pct() + '%'; tr.parentNode.setAttribute('aria-valuenow', pct()); }
  if (state === 'prep'){ const t = el.querySelector('.sg-t'); if (t) t.textContent = STATES.prep.t(); } }

/* Corner brackets (Wael's design, 14 Dec): one frame for the face and one per hand, drawn over her own mirrored video.
   Before anything is found, faint guide frames show where to put the face and hands. Frames ease toward the target. */
const GUIDE = {f:[.30, .10, .70, .38], l:[.08, .52, .42, .78], r:[.58, .52, .92, .78]};
const cur = {f:null, l:null, r:null};
function box(pts, pad){ if (!pts || !pts.length) return null; let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
  for (const p of pts){ const x = 1 - p.x; if (x < x0) x0 = x; if (x > x1) x1 = x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
  const w = x1 - x0, h = y1 - y0; return [x0 - w * pad, y0 - h * pad, x1 + w * pad, y1 + h * pad]; }
function draw(found){   // found = {f, l, r} boxes in mirrored video coordinates (0..1), or null each
  const c = el && el.querySelector('canvas'); if (!c) return;
  const r = c.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
  c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, r.width, r.height);
  const v = el.querySelector('video'), vw = (v && v.videoWidth) || r.width, vh = (v && v.videoHeight) || r.height;
  const k = Math.max(r.width / vw, r.height / vh), ox = (r.width - vw * k) / 2, oy = (r.height - vh * k) / 2;   // object-fit: cover
  const X = x => ox + x * vw * k, Y = y => oy + y * vh * k;
  for (const id of ['f', 'l', 'r']){
    const t = found && found[id], live = !!t, G = GUIDE[id];
    const tgt = live ? [X(t[0]), Y(t[1]), X(t[2]), Y(t[3])] : [G[0] * r.width, G[1] * r.height, G[2] * r.width, G[3] * r.height];
    cur[id] = cur[id] ? cur[id].map((q, i) => q + (tgt[i] - q) * .35) : tgt.slice();
    const [x0, y0, x1, y1] = cur[id];
    const L = Math.max(10, Math.min(26, (x1 - x0) * .22, (y1 - y0) * .22)), R = L * .55;
    // while loading the guide frames are dashed (Maak is not reading yet); solid once ready; bright when a hand or face is found
    g.setLineDash(ready ? [] : [6, 8]);
    g.strokeStyle = live ? 'rgba(255,255,255,.95)' : ready ? 'rgba(255,255,255,.6)' : 'rgba(255,255,255,.35)'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x0, y0 + L); g.arcTo(x0, y0, x0 + L, y0, R); g.moveTo(x1 - L, y0); g.arcTo(x1, y0, x1, y0 + L, R);
    g.moveTo(x1, y1 - L); g.arcTo(x1, y1, x1 - L, y1, R); g.moveTo(x0 + L, y1); g.arcTo(x0, y1, x0, y1 - L, R);
    g.stroke();
  }
}
/* A still open hand for the offline walk-through (no camera there). */
const STILL = [[.5,.66],[.4,.62],[.34,.57],[.29,.53],[.25,.5],[.43,.5],[.42,.43],[.42,.39],[.42,.35],[.5,.49],[.5,.42],[.5,.38],[.5,.34],[.57,.5],[.58,.44],[.59,.4],[.6,.36],[.63,.52],[.65,.47],[.66,.44],[.67,.41]].map(([x, y]) => ({x: 1 - x, y}));

function loop(){
  if (!running || !el) return;
  const v = el.querySelector('video');
  if (!(ready && holistic) && v && v.readyState >= 2) draw(null);
  if (ready && holistic && v && v.readyState >= 2 && (state === 'ready' || state === 'reading' || state === 'nosign')){
    const now = performance.now(); TS = Math.max(TS + 1, Math.floor(now));
    const r = holistic.detectForVideo(v, TS);
    if (!firstRead){ firstRead = true; mark('first_inference'); }
    const L = r.leftHandLandmarks && r.leftHandLandmarks[0], R = r.rightHandLandmarks && r.rightHandLandmarks[0];
    const F = r.faceLandmarks && r.faceLandmarks[0];
    draw({f:box(F, .12), l:box(L, .2), r:box(R, .2)});
    if (L || R){ handsSeen++; lastHandAt = now; if (handsSeen > 3 && state !== 'reading') setState('reading'); }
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
  const b = e.target.closest('[data-sg]'); if (!b || b.disabled) return;
  const a = b.dataset.sg;
  if (a === 'pictures' || a === 'close') return close();
  if (a === 'retry'){ const o = opts; close(true); return open(o); }
  if (a === 'finish'){
    const stub = window.__maakReaderStub;
    if (stub) return finish(stub.result);
    if (!ready || !running || !window.MaakLive || !window.MaakLive.ready) return;   // not ready: Finish does nothing (it is disabled)
    const my = session;
    window.MaakLive.flush();   // ends the phrase now, like lowering the hands
    setTimeout(() => { if (el && !done && my === session && ready) setState('nosign'); }, 400);
  }
}

async function open(o){
  if (el) close(true);
  opts = o || {}; done = false; firstRead = false; handsSeen = 0; const my = ++session;
  run = {t0:performance.now(), at:new Date().toISOString().slice(11, 19), repeat:TM.runs.length > 0, cache:!!window.caches}; TM.runs.push(run);
  shell();
  const stub = window.__maakReaderStub;
  if (stub){ ready = true; setState('ready'); requestAnimationFrame(() => draw({f:null, l:null, r:box(STILL, .2)})); return; }
  setState('perm');
  // v2.7.13: nothing large is downloaded until the phone has granted the camera (R3). Each camera stream belongs to its own
  // session: a permission answer that arrives after she closed or reopened the reader stops its own tracks (R1).
  let s = null;
  const stale = () => !el || my !== session;
  const drop = () => { if (s){ s.getTracks().forEach(t => t.stop()); if (stream === s) stream = null; s = null; } };
  try {
    mark('camera_asked');
    try { if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('no camera API'), {name:'NotSupportedError'}); s = await navigator.mediaDevices.getUserMedia({video:{facingMode:'user', width:{ideal:640}, height:{ideal:480}}, audio:false}); }
    catch (ce) { const err = new Error(ce && ce.message || 'camera'); err.camera = (ce && ce.name) || 'Error'; throw err; }   // any camera error (refused, none, busy, not supported)
    if (stale()){ drop(); return; }
    stream = s;
    const reader = boot();   // permission granted: now the files may download
    const v = el.querySelector('video'); v.srcObject = s; await v.play();
    if (stale()){ drop(); return; }
    mark('camera_ready');
    running = true; requestAnimationFrame(loop);   // her own image + dashed guide frames while the reader loads
    if (!ready) setState('prep');
    await reader;
    if (stale()) return;   // close() already stopped this session's stream
    window.MaakLive.reset();
    window.MaakLive.onResult = r => { if (my !== session) return; handsSeen = 0; finish(r); };
    setState('ready');
  } catch (e) {
    console.warn('maak sign', e && e.name, e && e.message);
    if (stale()){ drop(); return; }
    running = false;
    drop(); if (stream){ stream.getTracks().forEach(t => t.stop()); stream = null; }
    const cam = !!(e && e.camera);
    mark('failed', {why:cam ? 'camera ' + e.camera : 'reader ' + (e && e.message)});
    if (cam) stopDownload();
    setState(cam ? 'camoff' : 'failed');
    el.querySelector('[data-sg=pictures]').focus({preventScroll:true});
  }
}

function close(silent){
  session++; running = false; handsSeen = 0;
  stopDownload();
  if (window.MaakLive){ window.MaakLive.onResult = null; try { window.MaakLive.reset(); } catch (e) {} }
  if (stream){ stream.getTracks().forEach(t => t.stop()); stream = null; }
  if (el){ el.remove(); el = null; }
  const cb = opts && opts.onClose; opts = null;
  if (silent !== true && cb) cb();
}

window.MaakSign = {open, close, boot, get state(){ return state; }, get ready(){ return ready; }};
})();
