/* Maak app v2 (9 Dec 2026). The live agent at the counter, built to the approved Figma "Maak 2" page
   "07 · Agent v2 (review)", frames 4.00-4.18. Default errand: open a first savings account at a bank (no bank is named);
   second pack: hospital reception.
   Agent: maak-agent task "errand" (read-only tools, returns log[], tiles[], staff{ar,en,clip_id}, staff_replies[],
   status ok | missing_info | out_of_scope | unsure | handoff, proposed_action with a token) and task "act" (the only
   path that does anything, today a simulated interpreter request). Rules kept here:
   - nothing reaches the staff view before the person taps "Send to staff" on the review card;
   - act is called only after the person confirms the action's review card;
   - Stop aborts the agent call (AbortController) and nothing is sent;
   - a sign video is shown only where a recorded clip exists; Maak never fakes signing;
   - how sure Maak is shows as low / medium / high, never a percentage;
   - the interpreter is a demo and says "Demo · simulated".
   v36 (10 Dec, Figma page 09 frames 4.19-4.23): after EVERY staff answer (a reply tap, step picks, typed or spoken
   words) and after her own picture pick, the app asks maak-agent task "next_step" for ONE next step: show | ask_customer
   (4.20) | missing_paper (4.21) | rephrase (staff view 4.22) | interpreter (4.23, needs her OK, then the existing act
   path) | done. While it works: 4.19 "Checking what the staff asked" with Stop. If Maak can't be reached, the answer is
   shown as before (fixed mapping). Only paper KIND ids are sent (what she picked in this visit / saved on the phone),
   never a number. The reminder and the "I'm deaf" card stay on her phone. */
(function(){
'use strict';
const {ico, mascot} = window.MaakUI;
const AGENT = {url:'https://lkvdivexgzhavuijydsb.supabase.co/functions/v1/maak-agent', key:'sb_publishable_aB8IwodTbdxR_O2l6AWyXg_8QBCM1b0'};
const CLIP_OK = ['kg_shokran','kg_fein','kg_mo7tag','kg_mosa3da','kg_asef','kg_kwayes','kg_3amel_eh'];   // recorded, openly licensed clips in /clips
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const art = (n, alt) => `<img src="art/${esc(n)}.svg" width="60" height="60" alt="${esc(alt || '')}">`;
const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- the two packs (saved on the phone: used when Maak can't check; no fees or numbers) ---------- */
const PACKS = {
  bank: {id:'bank_savings', goal:'open_savings', kind:'bank', art:'bank', title:'Open a savings account', place:'Bank', visit:'Bank visit',
    ready:'Ready for your bank visit', checking:"Checking the bank's rules", start:'Start at the counter', who:'customer',
    pills:[['id-card','Your ID'],['banknote','Fee: Maak asks']], savedLine:'Saved on this phone · bank rules',
    homeLine:'Saved rules · checked 9 Dec 2026', bring:[['id','Your ID'],['phone-burst','Your phone']], bringLine:'Your ID: bank websites',
    staff:{id:'sp_open_savings', ar:'عايز أفتح حساب توفير.', en:'I want to open a savings account.'},
    papers:['national_id','proof_of_address','proof_of_income','medical_report'], bringPapers:['national_id'],
    qs:[{id:'sp_papers_q', ar:'محتاج أجيب ورق إيه؟', en:'What papers do I need?'},{id:'sp_fee_q', ar:'فتح الحساب بكام؟ وأقل رصيد كام؟', en:'How much does opening the account cost, and what is the minimum balance?'}],
    replies:['qr_yes','qr_no','qr_write','qr_repeat','qr_sorry','qr_thanks'],
    steps:[{id:'st_id', ar:'اتفضل البطاقة', en:'Your ID, please', step:'Give your ID', art:'id'},
      {id:'st_form', ar:'املا الاستمارة دي', en:'Fill in this form', step:'Fill the form', art:'form'},
      {id:'st_window', ar:'روح شباك {n}', en:'Go to window {n}', step:'Window {n}', art:'roomsign', num:'Which window?'},
      {id:'st_receipt', ar:'خلي الإيصال معاك', en:'Keep this receipt', step:'Keep receipt', art:'receipt'},
      {id:'st_back', ar:'تعالى تاني بكرة', en:'Come back tomorrow', step:'Come back', art:'calendar'}]},
  hospital: {id:'hospital_reception', goal:'register_visit', kind:'hospital', art:'hospital', title:'Clinic visit', place:'Hospital', visit:'Clinic visit',
    ready:'Ready for your clinic visit', checking:"Checking the hospital's rules", start:'Start at reception', who:'patient',
    pills:[['id-card','Papers: Maak asks'],['banknote','Fee: Maak asks']], savedLine:'Saved on this phone · hospital rules',
    homeLine:'Saved rules · checked 9 Dec 2026', bring:[['id','Your ID'],['phone-burst','Your phone']], bringLine:'Papers not confirmed: ask reception',
    staff:{id:'sp_register', ar:'عايز أسجل عشان أكشف.', en:'I want to register to see a doctor.'},
    papers:['national_id','medical_report'], bringPapers:['national_id'],
    qs:[{id:'sp_papers_q', ar:'محتاج ورق إيه عشان أسجل؟', en:'What papers do I need to register?'},{id:'sp_fee_q', ar:'الكشف بكام؟', en:'How much is the visit?'}],
    replies:['qr_yes','qr_no','qr_write','qr_repeat','qr_thanks'],
    steps:[{id:'st_id', ar:'اتفضل البطاقة', en:'Your ID, please', step:'Show your ID', art:'id'},
      {id:'st_wait', ar:'استنى لما ننده رقمك', en:'Wait for your number', step:'Wait', art:'chair'},
      {id:'st_floor', ar:'العيادة في الدور {n}', en:'The clinic is on floor {n}', step:'Floor {n}', art:'stairs', num:'Which floor?'},
      {id:'st_receipt', ar:'خلي الإيصال معاك', en:'Keep this receipt', step:'Keep receipt', art:'receipt'},
      {id:'st_back', ar:'تعالى تاني بكرة', en:'Come back tomorrow', step:'Come back', art:'calendar'}]}
};
const QR = {
  qr_yes:{ar:'أيوه', en:'Yes', icon:'check'}, qr_no:{ar:'لأ', en:'No', icon:'x'}, qr_write:{ar:'اكتبها لي لو سمحت', en:'Please write it', icon:'message'},
  qr_repeat:{ar:'ممكن تعيد تاني؟', en:'Can you repeat?', icon:'rotate'}, qr_sorry:{ar:'آسف', en:'Sorry', icon:'hand', clip_id:'kg_asef'},
  qr_thanks:{ar:'شكراً', en:'Thank you', icon:'hand', clip_id:'kg_shokran'}
};
const DEAF = {id:'sp_deaf', ar:'أنا أصم. ممكن تكتب لي؟', en:'I am deaf. Can you write to me?'};
const SIGN_Q = {id:'sp_sign_q', ar:'فيه موظف بيعرف لغة الإشارة، أو مكالمة فيديو بلغة الإشارة؟', en:'Is there a staff member who knows sign language, or a sign-language video call?'};
const HELP_GOAL = 'I want a sign-language interpreter';
/* The sign reader's phrases (deep/meta.json, English) that match a pack goal or a pack sentence. */
const READ_MAP = {'I want to open an account':{pack:'bank', goal:'open_savings'}, 'I feel ill, I want to see a doctor':{pack:'hospital', goal:'register_visit'},
  'I am deaf':{id:'sp_deaf'}, 'I need help':{id:'sp_help'}, 'Help':{id:'sp_help'}, 'Where?':{id:'sp_where'}, 'Where is the counter?':{id:'sp_where'},
  'Thank you':{id:'qr_thanks'}, 'Sorry':{id:'qr_sorry'}, 'Yes':{id:'qr_yes'}, 'No':{id:'qr_no'}, 'Can you say it again?':{id:'qr_repeat'},
  "I don't understand, please write it":{id:'qr_write'}, "I don't understand, write it for me":{id:'qr_write'}};
/* Pictures (app/art) for the agent's art keys, goals and sentences. One picture per meaning (9 Dec, approved): no two
   meanings share a picture. bank = a bank account / open one · hospital = a clinic visit · id = your ID card ·
   idzoom = say who you are · book = papers to bring · cardback = a medical or social card · form = a form to fill or
   sign · house = proof of address · briefcase = proof of income · roomsign = where to go (counter, window, clinic,
   "Where?") · stairs = which floor · chair = wait · pay = a fee to pay · receipt = keep the receipt · box = savings ·
   registry = opening hours · calendar = a day (come back, what is next) · video = sign-language help (also Wasel's
   video interpreter) · other = in writing (write to me, written chat) · phone-burst = your phone · phone = a phone
   call (123) · lost = help · more = something else. ("rules" takes the pack's own picture: bank or hospital.) */
const ART = {open_savings:'bank', open_account:'bank', register_visit:'hospital', who_is_patient:'idzoom', national_id:'id',
  hand_over_papers:'book', papers:'book', medical_report:'cardback', registration_paper:'form', sign_form:'form',
  proof_of_address:'house', proof_of_income:'briefcase', counter_customer_service:'roomsign', which_clinic:'roomsign', sp_where:'roomsign',
  wait_or_pay:'chair', fee:'pay', h_er_cost:'pay', hours:'registry', what_next:'calendar', access:'video', cbe_sign_access:'video',
  h_wasel:'video', cbe_chat:'other', sp_deaf:'other', h_123:'phone', sp_help:'lost', none:'none'};
/* v36: art files the agent may name directly for a step (next_step "show"; same list as the server's STEP_ART) */
const FILES = ['id','form','roomsign','receipt','calendar','chair','stairs','pay','book','house','briefcase','cardback','video','other','registry','bank','hospital','none'];
const fileArt = (k, pack) => FILES.includes(k) ? k : artFor(k, pack);
const REPHRASE = {ar:'معاك ما فهمش الرد. اختار رد، أو قوله تاني.', en:'Maak didn\u2019t understand the answer. Tap a reply or say it again.'};
const DEAF_CARD = {ar:'أنا أصم وبتكلم بالإشارة. من فضلك اكتب أو اختار رد.', en:'I am deaf and I sign. Please write or pick a reply.'};
const artFor = (k, pack) => ART[k] || (k === 'rules' ? PACKS[pack].art : 'more');
/* a tile's picture: its own fact first (cbe_chat is "written chat", not the topic's video), then the topic or paper art */
const tileArt = (t, pack) => artFor(ART[t.from] ? t.from : (t.art || t.from), pack);
const SHORT = {open_savings:'Open an account', register_visit:'Clinic visit'};

/* ---------- state ---------- */
const S = {pack: /hospital/.test(location.search) ? 'hospital' : 'bank', screen:'home', ctl:null, busy:false, res:null, signed:[], sure:'high', unsure:0,
  mode:'goal', events:[], review:null, staff:null, answer:null, photo:null, markAt:null, sel:[], lastSteps:null, ticket:null, prev:'home', choices:null, saved:null, action:null, act:null, feedback:null,
  have:[], turns:[], rephrase:0, next:null, asked:[], ask:null, missing:null};
try { const p = localStorage.getItem('maak.v2.pack'); if (p && PACKS[p] && !/pack=/.test(location.search)) S.pack = p; } catch (e) {}
/* papers she saved on this phone (paper KIND ids only, never numbers); this visit's picks are added to S.have */
const savedPapers = () => { try { const a = JSON.parse(localStorage.getItem('maak.v2.papers') || '[]'); return Array.isArray(a) ? a.filter(x => typeof x === 'string') : []; } catch (e) { return []; } };
const P = () => PACKS[S.pack];
/* 10 Dec (Wael): papers on her "bring" list count as with her, so the agent shows the step instead of asking; she can still say "No, I don't" */
const startHave = () => [...new Set(savedPapers().concat(P().bringPapers || []))];
S.have = startHave();
const event = (icon, title, sub) => { S.events.push({icon, title, sub}); };

/* ---------- small pieces ---------- */
function presence(state, status, opt){
  opt = opt || {};
  return `<div class="presence">${mascot(state, opt.size || 104)}${opt.name ? '<div class="name">Maak</div>' : ''}
    <div class="status${opt.busy ? ' busy' : ''}" role="status"><span class="dot"></span><span>${esc(status)}</span></div>${opt.clip ? signChip(opt.clip) : ''}</div>`;
}
function mhead(state, title, sub){ return `<div class="mhead">${mascot(state, 48)}<div><b>${esc(title)}</b><span>${esc(sub)}</span></div></div>`; }
/* "Watch in sign": only where a recorded clip exists. */
function signChip(clip){ return CLIP_OK.includes(clip) ? `<button class="chip" data-a="clip" data-clip="${esc(clip)}"><span class="pl">${ico('play', 18)}</span>Watch in sign</button>` : ''; }
function btn(kind, icon, text, a, extra){ return `<button class="btn ${kind}" data-a="${a}"${extra || ''}>${ico(icon, 18)}<span>${esc(text)}</span></button>`; }
function tile(t){
  const pic = t.icon ? `<span class="big">${ico(t.icon, 44)}</span>` : art(t.art, '');
  const inner = `${pic}<span>${esc(t.text)}</span>`;
  return t.a ? `<button class="tile" data-a="${t.a}" data-v="${esc(t.v || '')}">${inner}</button>` : `<div class="tile">${inner}</div>`;
}
function meter(level, sm){ const n = {low:1, medium:2, high:3}[level] || 1; return `<div class="meter${sm ? ' sm' : ''}" role="img" aria-label="How sure Maak is: ${level}">${[1,2,3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div>`; }
const LEVEL = {low:'Low', medium:'Medium', high:'High'};
function bar(html){ return `<div class="grow"></div><div class="bar">${html}</div>`; }
function toast(t){ document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('aria-hidden', 'true'); d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2800);
  let live = document.getElementById('live'); if (!live){ live = document.createElement('div'); live.id = 'live'; live.className = 'sr'; live.setAttribute('role', 'status'); document.body.appendChild(live); }
  live.textContent = ''; setTimeout(() => { live.textContent = t; }, 50); }
const src = s => s && s.publisher ? String(s.publisher).split(/[:(]/)[0].trim() : '';

/* ---------- screens ---------- */
const V = {};
V.home = () => { const p = P(); return `<div class="top"><button class="iconbtn" data-a="activity" aria-label="What Maak did">${ico('list')}</button>
  <button class="iconbtn p" data-a="cards" aria-label="My cards">${ico('id-card')}</button></div>
  <div style="height:8px"></div>${presence('ready', p.ready, {name:true, size:132})}<div style="height:64px"></div>
  <button class="card tap" data-a="ready" aria-label="${esc(p.title)}: check what to bring"><div class="head">${art(p.art)}<div><b>${esc(p.title)}</b><span>${esc(p.place)} · today</span></div></div>
  <div class="pills">${p.pills.map(([i, t]) => `<span class="pill">${ico(i)}${esc(t)}</span>`).join('')}</div>
  <div class="checked">${ico('check')}<span>${esc(S.lastChecked || p.homeLine)}</span></div></button>
  ${bar(btn('p', 'hand', p.start, 'start'))}`; };

V.check = () => { const p = P(), r = S.res;
  const rows = r && r.log ? r.log.map(stepRow).join('') : '';
  const work = S.busy ? `<div class="step"><span class="st work"><span class="spin" aria-hidden="true"></span></span><span class="tp">${ico(p.kind === 'bank' ? 'landmark' : 'help')}</span><div><b>Checking</b><span>Read only · ${esc(p.kind)} rules</span></div></div>` : '';
  return `<div style="height:12px"></div>${presence('thinking', p.checking, {busy:S.busy})}
  ${S.signed.length ? `<div class="label center">${ico('hand')}<span>You signed</span>${meter(S.sure, true)}</div><div class="tiles">${S.signed.map(tile).join('')}</div>` : ''}
  <div class="steps" aria-live="polite">${rows}${work}</div>${bar(btn('s', 'square', 'Stop', 'stop'))}`; };
const LOGICON = {account_balance:'landmark', local_hospital:'help', payments:'banknote', description:'id-card', schedule:'clock', sign_language:'hand', support_agent:'signing', location_on:'help', help:'help'};
function stepRow(l){
  const st = l.state === 'ok' ? ['', 'check'] : l.state === 'unsure' ? ['unsure', 'help'] : ['failed', 'alert'];
  const sub = l.source ? `Read only · ${src(l.source)}` : l.state === 'failed' ? 'Could not check now' : 'A question for the staff';
  return `<div class="step"><span class="st ${st[0]}">${ico(st[1], 18)}</span><span class="tp">${ico(LOGICON[l.topic_icon] || 'help')}</span><div><b>${esc(l.title_en)}</b><span>${esc(sub)}</span></div></div>`;
}

V.review = () => { const v = S.review;
  return `${mhead('showing', 'Maak', 'Needs your OK')}<div class="card"><h2>Send this to the staff?</h2>
  ${v.clip_id && CLIP_OK.includes(v.clip_id) ? videoBox(v.clip_id) : ''}
  ${v.tiles.length ? `<div class="tiles fill">${v.tiles.map(tile).join('')}</div>` : ''}
  <div class="see"><div class="label">${ico('eye')}<span>What the staff will see</span></div>
  <div class="ar" lang="ar">${esc(v.ar)}</div><div class="en">${esc(v.en)}</div></div>
  ${v.qs && v.qs.length ? `<div class="see also"><div class="label">${ico('help')}<span>Maak will also ask</span></div>${v.qs.map(q => `<div class="ar" lang="ar">${esc(q.ar)}</div><div class="en">${esc(q.en)}</div>`).join('')}</div>` : ''}
  </div>${bar(`<div class="row">${btn('s', 'rotate', 'Change', 'change')}${btn('p', 'phone-turn', 'Send to staff', 'send')}</div>`)}`; };
function videoBox(clip){ return `<div class="video"><span class="vl">${ico('hand')}In sign</span><button class="pbtn" data-a="clip" data-clip="${esc(clip)}" aria-label="Play the sign video">${ico('play', 32)}</button></div>`; }

V.staff = () => { const s = S.staff, p = P();
  /* 4.22: Maak did not understand the staff's answer. Maak's own fixed words to the staff (never the model's). */
  const say = s.rephrase ? `<div class="say" role="status"><div class="ar" lang="ar">${esc(REPHRASE.ar)}</div><div class="en">${esc(REPHRASE.en)}</div></div>`
    : `<div class="say"><div class="ar" lang="ar">${esc(s.ar)}</div>${(s.qs || []).map(q => `<div class="ar q" lang="ar">${esc(q.ar)}</div>`).join('')}
  <div class="en">${esc(s.en)}${(s.qs || []).map(q => ' ' + esc(q.en)).join('')}</div></div>`;
  return `${mhead(s.rephrase ? 'unsure' : 'waiting', 'Maak · for the ' + p.who, (p.who === 'patient' ? 'Patient' : 'Customer') + ' is deaf. Read, then reply.')}
  ${say}<button class="chip deafchip" data-a="deafcard"><span class="pl">${ico('ear-off', 16)}</span>I’m deaf · I sign</button>
  <div class="rlabel"><span>Tap a reply or talk</span><span lang="ar" class="ar">رُد بلمسة أو اتكلم</span></div>
  <div class="replies">${p.steps.map(t => { const i = S.sel.findIndex(x => x.id === t.id); return `<button class="reply${i >= 0 ? ' on' : ''}" data-a="pick" data-v="${t.id}" aria-pressed="${i >= 0}"><span class="en">${i >= 0 ? `<b class="ord">${i + 1}</b>` : ''}${esc(fill(t.en, i >= 0 ? S.sel[i].n : 'N'))}</span><span class="ar" lang="ar">${esc(fill(t.ar, i >= 0 ? arDigits(S.sel[i].n) : '…'))}</span></button>`; }).join('')}</div>
  <div class="replies">${s.replies.map(r => `<button class="reply" data-a="reply" data-v="${esc(r.id)}"><span class="en">${esc(r.en)}</span><span class="ar" lang="ar">${esc(r.ar)}</span></button>`).join('')}</div>
  ${bar(`<div class="row">${btn('s', 'camera', 'Point on a photo', 'photo')}${btn('s', 'smartphone', 'Call a number', 'ticket')}</div>` + (S.sel.length ? btn('p', 'check', `Show the ${p.who} · ${S.sel.length} step${S.sel.length > 1 ? 's' : ''}`, 'showsteps') : btn('p', 'ear', 'Talk · Maak listens', 'talk')))}`; };
const fill = (t, n) => String(t).replace('{n}', n);
const arDigits = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);

V.answer = () => { const a = S.answer, p = P();
  return `<div class="top">${mhead('showing', 'Maak', p.kind === 'hospital' ? 'Reception answered' : 'The staff answered')}<button class="iconbtn" data-a="after" aria-label="Finish the visit">${ico('check')}</button></div>
  <div class="card">${a.clip_id && CLIP_OK.includes(a.clip_id) ? videoBox(a.clip_id) : `<div class="nosign">${ico('video-off')}<span>${a.free ? 'No sign video for typed words' : 'No sign video for this answer yet'}</span></div>`}
  <div class="label">${ico('list')}<span>${a.steps ? 'What to do, in order' : a.free ? 'The staff wrote' : 'The answer'}</span></div>
  <div class="tiles${a.steps ? ' fill' : ''}">${a.steps ? a.steps.map((t, i) => tile({art:t.art, text:`${i + 1} · ${t.text}`})).join('') : tile(a.free ? {icon:'message', text:'Words'} : {icon:a.icon, text:a.en})}</div>
  <div class="arline" lang="ar">${esc(a.ar)}</div>${a.free ? '' : `<div class="en" style="color:var(--muted);font-size:15px">${esc(a.en)}</div>`}</div>
  ${bar(`<div class="row">${btn('s', 'rotate', 'Ask again', 'askagain')}${btn('p', 'hand', 'Reply in sign', 'replysign')}</div>`)}`; };

/* 4.19 Checking what the staff asked (agent next_step at work). The check list is the agent's own log; Stop aborts. */
V.nscheck = () => { const r = S.next, pick = S.lastStaff && S.lastStaff.kind === 'customer_pick';
  const rows = r && r.log ? r.log.map(stepRow).join('') : '';
  const work = S.busy ? `<div class="step"><span class="st work"><span class="spin" aria-hidden="true"></span></span><span class="tp">${ico('id-card')}</span><div><b>Checking the answer</b><span>Read only · your papers and the ${esc(P().kind)} rules</span></div></div>` : '';
  return `<div style="height:12px"></div>${presence('thinking', pick ? 'Checking your answer' : 'Checking what the staff asked', {busy:S.busy})}
  ${S.asked.length ? `<div class="label center">${ico(pick ? 'hand' : 'message')}<span>${pick ? 'You picked' : 'The staff asked for'}</span></div><div class="tiles">${S.asked.slice(0, 3).map(tile).join('')}</div>` : ''}
  <div class="steps" aria-live="polite">${rows}${work}</div>${bar(btn('s', 'square', 'Stop', 'nstop'))}`; };

/* 4.20 The staff asked for a paper: does she have one? Her tap goes back to the agent; nothing goes to the staff. */
V.ask = () => { const a = S.ask, asked = a.asked || a.choices[0];
  return `<div style="height:12px"></div>${presence('waiting', 'The staff asked for ' + String(asked.en).toLowerCase(), {clip:a.clip_id})}
  <div class="card"><b style="font-weight:500;font-size:16px;text-align:center">${esc(a.question && a.question.en || 'Do you have one of these with you?')}</b>
  <div class="tiles fill">${a.choices.slice(0, 3).map((c, i) => tile({art:fileArt(c.art, S.pack), text:c.other === 'none' ? 'No, I don’t' : c.en, a:'paper', v:String(i)})).join('')}</div></div>
  <div class="lockpill">${ico('lock')}<span>Nothing was sent to the staff</span></div>
  ${bar(`<div class="row">${btn('s', 'signing', 'Sign interpreter', 'person')}${btn('p', 'hand', 'Sign my answer', 'replysign')}</div>`)}`; };

/* 4.21 One paper is missing: what is next. The reminder is saved on her phone only after her tap. */
V.missing = () => { const m = S.missing, p = P(), paper = m.missing[0];
  const next = [{art:fileArt(paper.art, S.pack), text:'Bring ' + String(paper.en).toLowerCase()}, {art:'calendar', text:'Come back'}];
  if (m.window) next.push({art:'roomsign', text:'Window ' + m.window});
  return `<div style="height:12px"></div>${presence('unsure', 'One paper is missing')}<div style="height:12px"></div>
  <div class="card"><div class="label">${ico('list')}<span>What is next</span></div><div class="tiles fill">${next.map(tile).join('')}</div></div>
  <div class="lockpill">${ico('lock')}<span>Nothing was sent to the staff</span></div>
  ${bar(btn('s', 'rotate', 'Back to the staff', 'staffback') + btn('p', 'calendar', 'Remind me to come back', 'remindpaper'))}`; };

/* 4.23 Call a sign interpreter? Needs her OK; then the existing act path and the simulated call (4.11). */
V.callask = () => { const a = S.action, p = P();
  return `${mhead('showing', 'Maak', 'Needs your OK')}<div class="card"><h2>Call a sign interpreter?</h2>
  <div class="tiles fill">${[{art:p.art, text:'Your request'}, {art:'other', text:'Staff answer'}, {art:'video', text:'Video call'}].map(tile).join('')}</div>
  <div class="see"><div class="label">${ico('eye')}<span>What the interpreter will see</span></div><div class="en" style="color:var(--text);font-size:16px;line-height:22px">Your request and the staff answer. Nothing else.</div></div>
  <div class="checked">${ico('info')}<span>Demo · simulated</span></div>
  ${a.error ? `<div class="checked" role="alert" style="color:var(--danger)">${ico('alert')}<span>${esc(a.error)}</span></div>` : ''}
  </div>${bar(`<div class="row">${btn('s', 'x', 'Not now', 'notnow')}${a.token ? (S.busy ? `<button class="btn p" disabled aria-busy="true"><span class="spin" aria-hidden="true"></span><span>Call interpreter</span></button>` : btn('p', 'signing', 'Call interpreter', 'confirmact')) : ''}</div>`)}`; };

V.unsure = () => { const c = S.choices || [];
  return `<div style="height:12px"></div>${presence('unsure', S.oos ? 'Maak can’t help with that here' : 'Not sure what you signed')}<div style="height:24px"></div>
  ${S.oos ? `<div class="card"><div class="checked" style="color:var(--text)">${ico('info')}<span>${esc(S.oos)}</span></div></div>` : `<div class="label center" style="color:var(--text)">${ico('help')}<span>Did you mean one of these?</span></div>
  <div style="height:8px"></div><div class="tiles">${c.map((x, i) => tile({art:x.art, icon:x.icon, text:x.text, a:'choose', v:String(i)})).join('')}</div>`}
  <div class="lockpill">${ico('lock')}<span>Nothing was sent to the staff</span></div>
  ${bar(btn('s', 'signing', 'Talk to a person', 'person') + btn('p', 'rotate', 'Sign again', 'start'))}`; };

V.saved = () => { const p = P(), why = S.saved || 'offline';
  const banner = why === 'offline' ? 'No internet · using saved rules' : why === 'limit' ? 'Daily limit reached · using saved rules' : 'Maak could not check now · using saved rules';
  const lvl = S.sure === 'high' ? 'medium' : S.sure;
  return `<div class="banner" role="status">${ico('alert')}<span>${banner}</span></div>${presence('unsure', 'Not fully sure')}
  <div class="card"><div class="label">${ico('info')}<span>How sure Maak is</span></div>${meter(lvl)}<div class="lvl">${LEVEL[lvl]}</div>
  <div class="tiles" style="justify-content:flex-start">${[...S.signed.slice(0, 1), {art:p.kind === 'bank' ? 'box' : 'roomsign', text:p.kind === 'bank' ? 'Savings' : 'Reception'}].map(tile).join('')}</div>
  <div class="checked">${ico('check')}<span>${esc(p.savedLine)}</span></div></div>
  ${bar(`<div class="row">${btn('s', 'rotate', 'Sign again', 'start')}${btn('p', 'check', 'Yes, continue', 'savedgo')}</div>`)}`; };

V.action = () => { const a = S.action;
  return `${mhead('showing', 'Maak', 'Needs your OK')}<div class="card"><h2>Ask for a sign interpreter?</h2>
  <div class="call" style="min-height:150px;margin:0;border-radius:16px"><span class="demo">Demo · simulated</span><span class="face" style="width:72px;height:72px">${ico('signing', 36)}</span></div>
  <div class="see"><div class="en" style="color:var(--text);font-size:16px;line-height:22px">${esc(a.preview_en || 'Ask for a sign-language interpreter.')}</div><div class="ar" lang="ar">${esc(a.preview_ar || '')}</div></div>
  ${a.error ? `<div class="checked" role="alert" style="color:var(--danger)">${ico('alert')}<span>${esc(a.error)}</span></div>` : ''}
  ${(a.options || []).filter(o => o.kind === 'ask_staff').map(o => `<button class="rowbtn" data-a="askstaff" style="background:var(--bg)">${ico('signing')}<div><b>${esc(o.text_en)}</b><span>Show the staff this question</span></div><span class="chev">${ico('chevron-right')}</span></button>`).join('')}
  </div>${bar(`<div class="row">${btn('s', 'x', 'Cancel', 'cancelact')}${a.token ? (S.busy ? `<button class="btn p" disabled aria-busy="true"><span class="spin" aria-hidden="true"></span><span>Yes, ask</span></button>` : btn('p', 'check', 'Yes, ask', 'confirmact')) : ''}</div>`)}`; };

V.interp = () => { const r = S.act || {};
  return `<div class="call"><span class="who">${ico('signing')}Interpreter · a person</span><span class="demo">Demo · simulated</span>
  <span class="face">${ico('signing', 48)}</span><span class="self">${ico('hand', 28)}</span></div>
  <div class="card"><div class="checked">${ico('check')}<span>Asked after your OK</span></div><div style="font-size:16px;line-height:22px">${esc(r.text_en || 'Demo: no real interpreter yet. Nothing was sent.')}</div></div>
  ${bar(btn('red', 'x', 'End call', 'endcall'))}`; };

V.activity = () => { const p = P();
  const evs = [];
  for (const e of S.events){ const o = evs.find(x => x.title === e.title); if (o){ o.sub = e.sub; o.n++; } else evs.push(Object.assign({n:1}, e)); }
  evs.forEach(e => { if (e.n > 1) e.sub += ` · ${e.n} times`; });
  const rows = evs.length ? evs.map(e => `<div class="step"><span class="st">${ico('check', 18)}</span><span class="tp">${ico(e.icon)}</span><div><b>${esc(e.title)}</b><span>${esc(e.sub)}</span></div></div>`).join('')
    : `<div class="step"><span class="st work">${ico('clock', 20)}</span><div><b>Nothing yet today</b><span>Maak has not read or checked anything</span></div></div>`;
  return `<div class="top"><button class="iconbtn" data-a="home" aria-label="Back">${ico('back')}</button><h1>What Maak did<span class="sub">${esc(p.visit)} · today</span></h1></div>
  <div class="steps">${rows}</div>
  <div class="promise"><div>${ico('eye')}<span>Maak only reads. It never pays or signs for you.</span></div><div>${ico('check')}<span>Nothing goes to staff before your OK.</span></div><div>${ico('signing')}<span>A sign interpreter is one tap away.</span></div></div>
  ${bar(`<div class="row">${btn('s', 'square', 'Stop Maak', 'stopall')}${btn('p', 'signing', 'Sign interpreter', 'person')}</div>`)}`; };

V.ready = () => { const p = P();
  return `<div class="card" style="flex-direction:row;align-items:center;gap:10px;padding:10px 16px">${mascot('ready', 40)}<div><span style="display:block;color:var(--muted);font-size:15px">Maak · ready check</span><b style="font-weight:500;font-size:16px">Before your ${p.kind === 'bank' ? 'bank' : 'clinic'} visit</b></div></div>
  ${presence('ready', 'Do you have these?')}
  <div class="card"><div class="tiles fill">${p.bring.map(([a, t]) => tile({art:a, text:t})).join('')}</div><div class="checked">${ico('check')}<span>${esc(p.bringLine)}</span></div></div>
  ${bar(btn('s', 'clock', 'Remind me later', 'remind') + btn('p', 'check', 'I have them', 'havethem'))}`; };

V.point = () => { const m = S.markAt || {x:.5, y:.5};
  return `${mhead('showing', 'Maak', S.markAt ? 'The staff pointed here' : 'Staff: tap the place on the photo')}
  <div class="photo" data-a="${S.markAt ? '' : 'mark'}"><img src="${S.photo}" alt="Photo of the hall">
  ${S.markAt ? `<span class="mark pulse" style="left:${m.x * 100}%;top:${m.y * 100}%"></span><span class="here" style="left:${m.x * 100}%;top:calc(${m.y * 100}% - 44px)">${mascot('showing', 28)}Here</span>` : ''}
  <span class="cap">${ico('camera')}Photo stays on this phone</span></div>
  ${bar(S.markAt ? `<div class="row">${btn('s', 'rotate', 'Show again', 'pulse')}${btn('p', 'check', 'Got it', 'gotit')}</div>` : btn('s', 'x', 'Cancel', 'staffback'))}`; };

V.turn = () => { const t = S.ticket || {}; const vib = 'vibrate' in navigator;
  const ar = String(t.num || '').replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]).replace(/^A\s?/i, 'أ ');
  return `<div class="scr turn flash" role="alert"><div class="halo"><span class="wave" aria-hidden="true"></span><div class="disc">${mascot('showing', 140)}</div></div>
  <div style="font-size:16px;font-weight:500">Your turn</div><div class="num">${esc(t.num)}</div><div class="numar" lang="ar">${esc(ar)}</div>
  ${t.win ? `<div class="tile">${art('roomsign')}<span>Window ${esc(t.win)}</span></div>` : ''}
  <div class="vib">${ico('smartphone')}<span>${vib ? 'Phone vibrates · soft light' : 'Soft light on the screen'}</span></div>
  ${bar(btn('w', 'check', 'I’m going', 'going'))}</div>`; };

V.after = () => { const a = S.answer;
  const next = S.lastSteps ? S.lastSteps.slice(-3).map(t => ({art:t.art, text:t.text})) : [{art:'calendar', text:'Ask what is next'}];
  return `<div style="height:12px"></div>${presence('done', 'Done for today')}<div style="height:24px"></div>
  <div class="card"><div class="label">${ico('list')}<span>What is next</span></div><div class="tiles fill">${next.map(tile).join('')}</div></div>
  <div class="card" style="align-items:center"><b style="font-weight:500">Did it work?</b><div class="yn">
  <button class="yes" data-a="fb" data-v="yes" aria-label="Yes, it worked" aria-pressed="${S.feedback === 'yes'}">${ico('check', 28)}</button>
  <button data-a="fb" data-v="no" aria-label="No, it did not work" aria-pressed="${S.feedback === 'no'}">${ico('x', 28)}</button></div></div>
  ${bar(btn('p', 'calendar', 'Remind me to come back', 'remind'))}`; };

V.cards = () => { let name = ''; try { name = localStorage.getItem('maak.v2.name') || ''; } catch (e) {}
  return `<div class="top"><button class="iconbtn" data-a="home" aria-label="Back">${ico('back')}</button><h1>My cards</h1></div>
  <div class="rows"><button class="rowbtn" data-a="idinfo">${ico('id-card')}<div><b>National ID</b><span>Not kept by Maak</span></div><span class="chev">${ico('lock')}</span></button>
  <button class="rowbtn" data-a="showdeaf">${ico('ear-off')}<div><b>I’m deaf · I sign</b><span>Show to any staff</span></div><span class="chev">${ico('chevron-right')}</span></button>
  <button class="rowbtn" data-a="myname">${ico('message')}<div><b>My name</b><span>${name ? esc(name) : 'In Arabic, for forms'}</span></div><span class="chev">${ico('chevron-right')}</span></button></div>
  <div class="label">${ico('hand')}<span>My usual requests</span></div>
  <div class="tiles" style="justify-content:flex-start">${tile({art:'bank', text:'Open an account', a:'usepack', v:'bank'})}${tile({art:'hospital', text:'Clinic visit', a:'usepack', v:'hospital'})}</div>
  <div class="lockpill">${ico('lock')}<span>Saved only on this phone</span></div>
  ${bar(btn('p', 'phone-turn', 'Show a card to staff', 'showdeaf'))}`; };

V.mascots = () => `<h1 style="font-size:18px;margin:24px 0 8px">Maak · one character. The eyes show what it is doing. It never signs.</h1><div class="msheet">${
  [['ready','Ready'],['watching','Watching your hands'],['thinking','Checking'],['unsure','Not sure'],['waiting','Waiting for staff'],['showing','Answer is here'],['done','Done']].map(([s, t]) => `<div>${mascot(s, 110)}<span>${t}</span></div>`).join('')}</div>`;

function render(focus){
  if (S._last !== S.screen) document.querySelectorAll('.toast').forEach(x => x.remove()); S._last = S.screen;
  document.body.classList.toggle('turnbg', S.screen === 'turn');
  const el = $('#scr');
  el.className = S.screen === 'turn' ? '' : 'scr';
  el.innerHTML = V[S.screen]();
  el.dataset.screen = S.screen;
  if (focus !== false){ window.scrollTo(0, 0); el.focus({preventScroll:true}); }
}
function go(s){ if (S.screen !== 'point' && S.screen !== 'turn') S.prev = S.screen; S.screen = s; render(); }

/* ---------- the agent ---------- */
async function agent(task, payload, signal){
  const r = await fetch(AGENT.url, {method:'POST', signal, headers:{'content-type':'application/json', apikey:AGENT.key, authorization:'Bearer ' + AGENT.key},
    body:JSON.stringify({task, payload:Object.assign({lang:'en'}, payload)})});
  let j = null; try { j = await r.json(); } catch (e) {}
  return {status:r.status, j};
}

/** Run the errand agent. Stop (or the 30 s client limit) aborts the request; nothing is sent to the staff from here. */
async function runErrand(payload){
  if (S.ctl) S.ctl.abort();
  const ctl = new AbortController(); S.ctl = ctl; S.busy = true; S.res = null; S.oos = null;
  if (payload.goal !== HELP_GOAL){ S.turns = []; S.rephrase = 0; S.have = startHave(); }
  go('check');
  const timer = setTimeout(() => ctl.abort('timeout'), 30000);
  let out;
  try {
    if (navigator.onLine === false) throw new TypeError('offline');
    out = await agent('errand', Object.assign({pack:P().id}, payload), ctl.signal);
  } catch (e) {
    clearTimeout(timer); S.busy = false;
    if (S.ctl !== ctl) return;   // a newer run or Stop took over
    S.ctl = null;
    if (ctl.signal.aborted && ctl.signal.reason !== 'timeout') return;   // Stop: handled in stop()
    S.saved = ctl.signal.aborted ? 'failed' : 'offline'; return go('saved');
  }
  clearTimeout(timer);
  if (S.ctl !== ctl) return;
  S.ctl = null; S.busy = false;
  const j = out.j;
  if (out.status !== 200 || !j || j.error){ S.saved = 'failed'; return go('saved'); }
  S.res = j;
  if (j.fallback){ S.saved = j.reason === 'limit' ? 'limit' : 'failed'; render(false); return later(() => go('saved')); }
  (j.log || []).forEach(l => { if (l.state === 'ok' && l.source) S.lastChecked = 'Checked: ' + src(l.source); });
  event(P().kind === 'bank' ? 'landmark' : 'help', 'Checked the ' + P().kind + ' rules', (j.log || []).filter(l => l.state === 'ok').length + ' checks · read only');
  render(false);
  later(() => handle(j));
}
const later = f => setTimeout(f, reduced() ? 0 : 900);

function handle(j){
  const p = P();
  if (j.status === 'out_of_scope'){ S.oos = (j.message && j.message.en) || 'Maak helps at bank and hospital counters.'; S.choices = []; return go('unsure'); }
  if (j.status === 'unsure'){
    S.unsure++; S.sure = 'low';
    S.choices = (j.choices || []).slice(0, 3).map(c => ({id:c.id, art:artFor(c.art || c.id, S.pack), text:SHORT[c.id] || c.text_en, goal:c.id === p.goal ? c.id : null, phrase:c}));
    return go('unsure');
  }
  if (j.status === 'handoff'){
    S.action = Object.assign({}, j.proposed_action || {}, {options:j.interpreter || [], token:j.proposed_action && j.proposed_action.token});
    if (!S.action.token) S.action.error = 'Maak can’t ask for an interpreter right now. Nothing was sent.';
    return go('action');
  }
  S.unsure = 0;
  const staff = j.staff || p.staff;
  const tiles = S.signed.slice(0, 1).concat((j.tiles || []).slice(0, 2).map(t => ({art:tileArt(t, S.pack), text:t.text_en})));
  S.review = {id:staff.id, ar:staff.ar, en:staff.en, clip_id:staff.clip_id, tiles, qs:(j.staff_questions || []).slice(0, 2),
    replies:(j.staff_replies && j.staff_replies.length ? j.staff_replies : p.replies.map(id => Object.assign({id}, QR[id])))};
  go('review');
}

/* ---------- reading signs ---------- */
function startSign(mode){
  S.mode = mode || 'goal';
  window.MaakSign.open({onResult:onRead, onClose:() => { if (S.mode === 'goal') pickInstead(); }});
}
function pickInstead(){
  S.sure = 'medium'; S.oos = null;
  S.choices = [{art:'bank', text:'Open an account', pack:'bank', goal:'open_savings'}, {art:'hospital', text:'Clinic visit', pack:'hospital', goal:'register_visit'}];
  go('unsure');
}
function onRead(r){
  if (!r || !r.top || !r.top.length) return pickInstead();
  event('hand-dots', 'Read your signs', 'Camera dots only, no video kept');
  const top = r.top[0];
  if (S.mode === 'reply'){
    if (r.sure){ S.sure = 'high'; return reviewPhrase({ar:top.ar, en:top.en}); }
    S.sure = 'low'; S.oos = null;
    S.choices = r.top.slice(0, 3).map(t => ({art:artFor((READ_MAP[t.en] || {}).id, S.pack), text:t.en, phrase:t}));
    return go('unsure');
  }
  if (!r.sure){
    // the reader is not sure: no agent call, no guess. The person picks; nothing is sent.
    S.unsure++; S.sure = 'low'; S.oos = null;
    const ch = [];
    for (const t of r.top){ const m = READ_MAP[t.en]; if (m && m.goal && !ch.some(c => c.goal === m.goal)) ch.push({art:PACKS[m.pack].art, text:SHORT[m.goal], pack:m.pack, goal:m.goal}); }
    for (const t of r.top){ if (ch.length >= 2) break; if (!READ_MAP[t.en] || !READ_MAP[t.en].goal) ch.push({art:artFor((READ_MAP[t.en] || {}).id, S.pack), text:t.en, free:t.en}); }
    ch.push({art:'more', text:'Something else', other:true});
    S.choices = ch.slice(0, 3);
    return go('unsure');
  }
  S.sure = 'high';
  const m = READ_MAP[top.en];
  const read = {confidence:Math.max(0, Math.min(1, top.score || 0)), guesses:r.top.map(t => ({id:(READ_MAP[t.en] || {}).goal || (READ_MAP[t.en] || {}).id || 'other', score:Math.max(0, Math.min(1, t.score || 0))})).slice(0, 3)};
  if (m && m.goal){ setPack(m.pack); S.signed = [{art:PACKS[m.pack].art, text:SHORT[m.goal]}]; return runErrand({goal_id:m.goal, read}); }
  S.signed = [{art:'more', text:top.en}];
  return runErrand({goal:String(top.en).slice(0, 120), read});
}
function choose(i){
  const c = (S.choices || [])[i]; if (!c) return;
  if (c.other) return pickInstead();
  if (S.mode === 'reply' && c.phrase) return reviewPhrase({ar:c.phrase.ar || c.phrase.text_ar, en:c.phrase.en || c.phrase.text_en});
  S.sure = 'medium';
  if (c.goal){ if (c.pack) setPack(c.pack); S.signed = [{art:PACKS[S.pack].art, text:SHORT[c.goal]}]; return runErrand({goal_id:c.goal, unsure_turns:Math.min(S.unsure, 20)}); }
  const text = c.free || (c.phrase && (c.phrase.text_en || c.phrase.en)) || c.text;
  S.signed = [{art:c.art || 'more', text:c.text}];
  return runErrand({goal:String(text).slice(0, 120), unsure_turns:Math.min(S.unsure, 20)});
}
function reviewPhrase(ph){
  S.review = {ar:ph.ar, en:ph.en, tiles:[], qs:[], replies:S.review ? S.review.replies : P().replies.map(id => Object.assign({id}, QR[id]))};
  go('review');
}
function setPack(k){ if (!PACKS[k] || S.pack === k) return; S.pack = k; S.lastChecked = null; try { localStorage.setItem('maak.v2.pack', k); } catch (e) {} }

/* ---------- staff side (only after the person's OK) ---------- */
function sendToStaff(){
  const v = S.review; if (!v) return;
  S.staff = {ar:v.ar, en:v.en, qs:v.qs || [], replies:v.replies, rephrase:false}; S.sel = [];
  addTurn(v.id && /^[a-z0-9_]{1,40}$/.test(v.id) ? {who:'customer', id:v.id} : {who:'customer', text:String(v.en || v.ar).slice(0, 300)});
  event('phone-turn', 'Showed the staff your message', 'You said OK first');
  go('staff');
}
function staffReply(id){
  const r = (S.staff.replies || []).find(x => x.id === id) || Object.assign({id}, QR[id]); if (!r || !r.ar) return;
  const q = QR[id] || {};
  nextStep({kind:'reply', id}, [{icon:q.icon || 'message', text:r.en}], () => {
    S.answer = {ar:r.ar, en:r.en, icon:q.icon || 'message', clip_id:r.clip_id && CLIP_OK.includes(r.clip_id) ? r.clip_id : null};
    event('eye', 'Showed you the staff answer', S.answer.clip_id ? 'In sign + pictures' : 'Pictures and words');
    go('answer');
  }, {who:'staff', id});
}
function pickStep(id){
  const t = P().steps.find(x => x.id === id); if (!t) return;
  const i = S.sel.findIndex(x => x.id === id);
  if (i >= 0){ S.sel.splice(i, 1); return render(false); }
  if (!t.num){ S.sel.push({id}); return render(false); }
  const d = sheet(`<h2>${esc(t.num)}</h2><div class="nums">${[1,2,3,4,5,6,7,8,9].map(n => `<button type="button" class="btn s" data-n="${n}"><span>${n}</span></button>`).join('')}</div>
    <button type="button" class="btn s" data-x>${ico('x', 18)}<span>Cancel</span></button>`, () => false);
  d.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (!b) return; S.sel.push({id, n:+b.dataset.n}); d.close(); render(false); });
}
function showSteps(){
  const p = P(); if (!S.sel.length) return;
  const steps = S.sel.map(x => { const t = p.steps.find(y => y.id === x.id); return {art:t.art, text:fill(t.step, x.n), ar:fill(t.ar, arDigits(x.n)), en:fill(t.en, x.n)}; });
  const ids = S.sel.map(x => x.n ? x.id + ':' + x.n : x.id); S.sel = [];
  nextStep({kind:'steps', ids}, steps.slice(0, 3).map(t => ({art:t.art, text:t.text})), () => {
    S.answer = {steps, ar:steps.map(t => t.ar).join('، ') + '.', en:steps.map(t => t.en).join(', ') + '.'};
    S.lastSteps = steps;
    event('eye', 'Showed you the staff answer', 'Pictures in order');
    go('answer');
  }, {who:'staff', text:steps.map(t => t.ar).join('، ').slice(0, 300)});
}
function sheet(html, onSubmit){
  const opener = document.activeElement;
  const d = document.createElement('div'); d.className = 'sheet'; d.innerHTML = `<form class="in" role="dialog" aria-modal="true" aria-labelledby="sheet-h">${html}</form>`;
  const h = d.querySelector('h2'); if (h) h.id = 'sheet-h';
  document.body.appendChild(d);
  d.close = () => { if (!d.isConnected) return; d.remove(); if (opener && opener.isConnected && opener.focus) opener.focus({preventScroll:true}); };
  const f = d.querySelector('form'); const first = f.querySelector('textarea,input,[data-n]'); if (first) first.focus();
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-x]')) d.close(); });
  d.addEventListener('keydown', e => { if (e.key === 'Escape') d.close(); });
  f.addEventListener('submit', e => { e.preventDefault(); if (onSubmit(f) !== false) d.close(); });
  return d;
}
/* an empty field says so (red edge, focus back on it) instead of doing nothing */
function need(el){ if (el.value.trim()){ el.removeAttribute('aria-invalid'); return true; } el.setAttribute('aria-invalid', 'true'); el.focus(); return false; }
function talk(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const d = sheet(`<h2>Type or say your answer</h2><textarea name="t" lang="ar" dir="rtl" aria-label="Your answer in Arabic" maxlength="300"></textarea>
    <div class="row" style="display:flex;gap:12px">${SR ? `<button type="button" class="btn s" data-mic>${ico('ear', 18)}<span>Speak</span></button>` : ''}<button type="button" class="btn s" data-x>${ico('x', 18)}<span>Cancel</span></button><button class="btn p">${ico('check', 18)}<span>Show the ${P().who}</span></button></div>`,
    f => { if (!need(f.t)) return false; const t = f.t.value.trim().slice(0, 300);
      nextStep({kind:'text', text_ar:t}, [{art:'other', text:'Their words'}], () => {
        S.answer = {ar:t, en:'', free:true, icon:'message'}; event('eye', 'Showed you the staff answer', 'Words only, no sign video'); go('answer');
      }, {who:'staff', text:t}); });
  const mic = d.querySelector('[data-mic]');
  if (mic) mic.addEventListener('click', () => { try { const rec = new SR(); rec.lang = 'ar-EG'; rec.interimResults = false;
    rec.onresult = e => { d.querySelector('textarea').value = e.results[0][0].transcript; }; rec.start(); mic.querySelector('span').textContent = 'Listening…'; rec.onend = () => { mic.querySelector('span').textContent = 'Speak'; }; } catch (e) {} });
}
function ticket(){
  sheet(`<h2>Call the ${P().who}'s number</h2><input name="n" aria-label="Ticket number" placeholder="A 042" maxlength="8" autocomplete="off"><input name="w" aria-label="Window number" placeholder="Window (optional)" inputmode="numeric" maxlength="3" autocomplete="off">
    <div style="display:flex;gap:12px"><button type="button" class="btn s" data-x>${ico('x', 18)}<span>Cancel</span></button><button class="btn p">${ico('smartphone', 18)}<span>Call</span></button></div>`,
    f => { if (!need(f.n)) return false; const n = f.n.value.trim().toUpperCase(); S.ticket = {num:n, win:f.w.value.trim()};
      if ('vibrate' in navigator) try { navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) {}
      S.screen = 'turn'; render(); });
}
function takePhoto(){
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.capture = 'environment';
  i.onchange = () => { const f = i.files && i.files[0]; if (!f) return; if (S.photo) URL.revokeObjectURL(S.photo); S.photo = URL.createObjectURL(f); S.markAt = null; S.screen = 'point'; render(); };
  i.click();
}
function ics(title, said){
  const d = new Date(Date.now() + 864e5); const pad = n => String(n).padStart(2, '0');
  const day = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const body = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Maak//EN','BEGIN:VEVENT','UID:' + Date.now() + '@maaksign.com','DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
    `DTSTART:${day}T090000`, `DTEND:${day}T093000`, 'SUMMARY:' + title, 'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:' + title,'END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], {type:'text/calendar'})); a.download = 'maak-reminder.ics'; a.click();
  toast(said || 'Reminder saved for tomorrow, 9:00');
}
function playClip(clip){
  if (!CLIP_OK.includes(clip)) return;
  const d = document.createElement('div'); d.className = 'player'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Sign video');
  d.innerHTML = `<video src="../clips/${clip}.mp4" autoplay muted loop playsinline controls></video><button class="btn w" style="flex:none;width:200px">${ico('x', 18)}<span>Close</span></button>`;
  const opener = document.activeElement;
  const shut = () => { d.remove(); if (opener && opener.isConnected && opener.focus) opener.focus({preventScroll:true}); };
  d.addEventListener('click', e => { if (e.target.closest('button') || e.target === d) shut(); });
  d.addEventListener('keydown', e => { if (e.key === 'Escape') shut(); });
  document.body.appendChild(d); d.querySelector('button').focus();
}

/* ---------- v36: the agent's next step after every staff answer ---------- */
function addTurn(t){ if (!t) return; S.turns.push(t); if (S.turns.length > 10) S.turns = S.turns.slice(-10); }
/** Ask maak-agent for ONE next step. fixed() = today's fixed answer, used when Maak can't be reached. Stop aborts. */
async function nextStep(staff, asked, fixed, turn){
  if (S.ctl) S.ctl.abort();
  const ctl = new AbortController(); S.ctl = ctl; S.busy = true; S.next = null; S.asked = asked || []; S.lastStaff = staff; S.fixed = fixed;
  go('nscheck');
  const p = P();
  const payload = {pack:p.id, goal_id:p.goal, staff, have:[...new Set(S.have)].filter(id => p.papers.includes(id)).slice(0, 8), turns:S.turns.slice(-10), rephrase_count:Math.min(S.rephrase, 5)};
  const timer = setTimeout(() => ctl.abort('timeout'), 30000);
  let out;
  try {
    if (navigator.onLine === false) throw new TypeError('offline');
    out = await agent('next_step', payload, ctl.signal);
  } catch (e) {
    clearTimeout(timer); S.busy = false;
    if (S.ctl !== ctl) return;
    S.ctl = null;
    if (ctl.signal.aborted && ctl.signal.reason !== 'timeout') return;   // Stop: handled in nstop
    addTurn(turn); return fixedNow();
  }
  clearTimeout(timer);
  if (S.ctl !== ctl) return;
  S.ctl = null; S.busy = false;
  addTurn(turn);
  const j = out.j;
  if (out.status !== 200 || !j || j.error || j.fallback || !j.kind) return fixedNow();
  S.next = j;
  event('list', 'Checked the staff answer', (j.log || []).length + ' checks · read only');
  render(false);
  later(() => { if (S.screen === 'nscheck' && S.next === j) handleNext(j); });
}
function fixedNow(){ const f = S.fixed; S.fixed = null; S.rephrase = 0; if (S.staff) S.staff.rephrase = false; if (f) f(); else go('staff'); }
function handleNext(j){
  S.rephrase = j.rephrase_count || 0; S.fixed = null;
  if (S.staff) S.staff.rephrase = false;
  if (j.kind === 'show'){
    const steps = (j.steps || []).map(t => ({art:fileArt(t.art, S.pack), text:t.text_en, ar:t.ar, en:t.text_en}));
    S.answer = {steps, ar:steps.map(t => t.ar).join('، ') + '.', en:steps.map(t => t.en).join(', ') + '.', clip_id:j.clip_id && CLIP_OK.includes(j.clip_id) ? j.clip_id : null};
    S.lastSteps = steps;
    event('eye', 'Showed you the staff answer', 'Pictures in order');
    return go('answer');
  }
  if (j.kind === 'ask_customer' && (j.choices || []).length){ S.ask = j; return go('ask'); }
  if (j.kind === 'missing_paper' && (j.missing || []).length){
    S.missing = j; const m = j.missing[0];
    S.lastSteps = [{art:fileArt(m.art, S.pack), text:'Bring ' + String(m.en).toLowerCase()}, {art:'calendar', text:'Come back'}];
    return go('missing');
  }
  if (j.kind === 'rephrase'){
    if (!S.staff) S.staff = {ar:'', en:'', qs:[], replies:P().replies.map(id => Object.assign({id}, QR[id]))};
    const rr = (j.staff_replies || []).filter(r => r && r.id && r.ar);
    if (rr.length) S.staff.replies = rr;
    S.staff.rephrase = true; S.sel = [];
    event('message', 'Asked the staff to answer again', 'Maak did not understand');
    return go('staff');
  }
  if (j.kind === 'interpreter'){
    S.action = Object.assign({}, j.proposed_action || {}, {options:j.interpreter || [], token:j.proposed_action && j.proposed_action.token});
    if (!S.action.token) S.action.error = 'Maak can’t call an interpreter right now. Nothing was sent.';
    return go('callask');
  }
  if (j.kind === 'done') return go('after');
  return fixedNow();
}
/** Her answer on 4.20: a paper she has, or "No, I don't". It goes back to the agent, never to the staff. */
function pickPaper(i){
  const a = S.ask, c = a && a.choices[i]; if (!c) return;
  const none = c.other === 'none', id = none ? 'none' : c.paper_id, p = P();
  if (!none && p.papers.includes(id) && !S.have.includes(id)) S.have.push(id);
  if (none){ const gone = (a.asked || a.choices[0] || {}).paper_id; S.have = S.have.filter(x => x !== gone); }
  const pic = {art:fileArt(c.art, S.pack), text:none ? 'No, I don’t' : c.en};
  const fixed = none ? () => { S.missing = {missing:[a.asked || a.choices[0]]}; go('missing'); }
    : () => { const st = {art:fileArt(c.art, S.pack), text:'Hand it over', ar:'اديله ' + c.ar, en:'Hand over your ' + String(c.en).toLowerCase()};
      S.answer = {steps:[st], ar:st.ar + '.', en:st.en + '.'}; S.lastSteps = [st]; go('answer'); };
  nextStep({kind:'customer_pick', id}, [pic], fixed, {who:'customer', id});
}
function showDeafCard(){
  sheet(`<h2 class="sr">I’m deaf · I sign</h2><div class="say deafcard"><div class="ar" lang="ar">${esc(DEAF_CARD.ar)}</div><div class="en">${esc(DEAF_CARD.en)}</div></div>
    <div class="lockpill">${ico('lock')}<span>Shown on this phone only</span></div>
    <button type="button" class="btn s" data-x>${ico('x', 18)}<span>Close</span></button>`, () => false);
  event('ear-off', 'Showed the staff your card', 'On this phone only');
}

/* ---------- interpreter (act only after the review-card OK) ---------- */
async function askPerson(){
  S.signed = []; S.sure = 'medium';
  await runErrand({goal:HELP_GOAL, unsure_turns:Math.min(S.unsure, 20)});
}
async function confirmAct(){
  const a = S.action; if (!a || !a.token || S.busy) return;
  S.busy = true; render(false);
  try {
    const {status, j} = await agent('act', {token:a.token});
    S.busy = false;
    if (status === 200 && j && j.ok){ S.act = j; a.token = null; event('signing', 'Asked for a sign interpreter', 'Demo · simulated, after your OK'); return go('interp'); }
    a.error = (j && j.error === 'expired') ? 'The request timed out. Nothing was sent. Try again.' : (j && j.error === 'used') ? 'This request was already used. Nothing new was sent.' : 'Maak could not ask now. Nothing was sent.';
    a.token = null; render();
  } catch (e) { S.busy = false; a.error = 'No internet. Nothing was sent.'; render(); }
}

/* ---------- Stop ---------- */
function stop(all){
  if (S.ctl){ S.ctl.abort('stop'); S.ctl = null; }
  S.busy = false; S.res = null;
  if (window.MaakSign) window.MaakSign.close(true);
  if (all){ S.events = []; S.review = null; S.staff = null; S.answer = null; S.signed = []; S.unsure = 0; S.turns = []; S.rephrase = 0; S.have = startHave(); }
  S.screen = 'home'; render();
  toast('Stopped. Nothing was sent.');
}

/* ---------- taps ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || !b.dataset.a) return;
  const a = b.dataset.a, v = b.dataset.v;
  switch (a){
    case 'start': S.oos = null; return startSign('goal');
    case 'activity': return go('activity');
    case 'cards': return go('cards');
    case 'home': S.screen = 'home'; return render();
    case 'ready': return go('ready');
    case 'havethem': event('check', 'Checked what to bring', 'You said you have them'); S.screen = 'home'; return render();
    case 'remind': return ics(S.screen === 'after' ? 'Maak: come back to the ' + P().kind : 'Maak: ' + P().visit.toLowerCase() + ' – bring your ID');
    case 'stop': return stop(false);
    case 'stopall': return stop(true);
    case 'change': return startSign(S.mode);
    case 'send': return sendToStaff();
    case 'reply': return staffReply(v);
    case 'pick': return pickStep(v);
    case 'showsteps': return showSteps();
    case 'talk': return talk();
    case 'askagain': S.sel = []; if (S.staff) S.staff.rephrase = false; S.screen = 'staff'; return render();
    case 'replysign': return startSign('reply');
    case 'after': return go('after');
    case 'fb': S.feedback = v; try { localStorage.setItem('maak.v2.worked', v); } catch (e) {} render(false); return toast('Thank you');
    case 'choose': return choose(+v);
    case 'person': return askPerson();
    case 'savedgo': { const p = P(); S.review = {ar:p.staff.ar, en:p.staff.en, tiles:S.signed.slice(0, 1), qs:p.qs, replies:p.replies.map(id => Object.assign({id}, QR[id]))}; return go('review'); }
    case 'cancelact': S.action = null; S.screen = 'home'; render(); return toast('Nothing was sent.');
    case 'confirmact': return confirmAct();
    case 'askstaff': S.review = {ar:SIGN_Q.ar, en:SIGN_Q.en, tiles:[], qs:[], replies:P().replies.map(id => Object.assign({id}, QR[id]))}; return go('review');
    case 'endcall': S.screen = 'home'; return render();
    case 'clip': return playClip(b.dataset.clip);
    case 'nstop': if (S.ctl){ S.ctl.abort('stop'); S.ctl = null; } S.busy = false; S.next = null; S.fixed = null; S.screen = S.staff ? 'staff' : 'home'; render(); return toast('Stopped. Nothing was sent.');
    case 'paper': return pickPaper(+v);
    case 'remindpaper': { const m = S.missing, paper = m && m.missing && m.missing[0]; if (!paper) return;
      const t = 'Bring ' + String(paper.en).toLowerCase() + ' to the ' + P().kind;
      event('calendar', 'Saved a reminder on your phone', 'After your tap · nothing sent');
      return ics(t, 'Saved on this phone: ' + t + ' · tomorrow, 9:00'); }
    case 'notnow': S.action = null; S.rephrase = 0; if (S.staff) S.staff.rephrase = false; S.screen = S.staff ? 'staff' : 'home'; render(); return toast('Nothing was sent.');
    case 'deafcard': return showDeafCard();
    case 'photo': return takePhoto();
    case 'mark': { const r = b.getBoundingClientRect(); S.markAt = {x:Math.max(.08, Math.min(.92, (e.clientX - r.left) / r.width)), y:Math.max(.12, Math.min(.92, (e.clientY - r.top) / r.height))};
      event('camera', 'Showed you where to go', 'The staff pointed on your photo'); return render(); }
    case 'pulse': { const m = document.querySelector('.mark'); if (m){ m.classList.remove('pulse'); void m.offsetWidth; m.classList.add('pulse'); } return; }
    case 'gotit': S.screen = S.answer ? 'answer' : 'staff'; return render();
    case 'staffback': if (S.staff) S.staff.rephrase = false; S.screen = S.staff ? 'staff' : 'home'; return render();
    case 'ticket': return ticket();
    case 'going': S.screen = 'home'; return render();
    case 'usepack': setPack(v); S.screen = 'home'; return render();
    case 'showdeaf': S.review = {ar:DEAF.ar, en:DEAF.en, tiles:[], qs:[], replies:P().replies.map(id => Object.assign({id}, QR[id]))}; return go('review');
    case 'idinfo': return toast('Maak does not keep your ID card. Show the card itself.');
    case 'myname': { let n = ''; try { n = localStorage.getItem('maak.v2.name') || ''; } catch (e) {}
      return sheet(`<h2>Your name, for forms</h2><input name="n" lang="ar" dir="rtl" aria-label="Your name in Arabic" maxlength="60" value="${esc(n)}"><div style="display:flex;gap:12px"><button type="button" class="btn s" data-x>${ico('x', 18)}<span>Cancel</span></button><button class="btn p">${ico('check', 18)}<span>Save on this phone</span></button></div>`,
        f => { try { localStorage.setItem('maak.v2.name', f.n.value.trim()); } catch (e) {} render(false); }); }
  }
});

document.addEventListener('touchstart', () => {}, {passive:true});   // iOS Safari: lets :active (press feedback) show on touch
S.screen = location.hash === '#mascots' ? 'mascots' : 'home';
render(false);
window.MaakApp = {state:S};   // read by the offline walk-through only
})();
