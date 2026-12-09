// v36 walk-through of the agent's next step at the counter (Figma page 09, 4.19-4.23), offline.
// Mocked maak-agent (shapes as the v36 server returns them), the sign reader stub, no camera, no network.
// Path A: staff asks for proof of address -> 4.19 -> 4.20 -> "No, I don't" -> 4.21 -> reminder.
// Path B: unclear staff answer x2 (4.22 rephrase on the staff view) -> 3rd -> 4.23 -> Not now. Plus show, Stop, "I'm deaf".
// Every state is shot twice: as is, and with all text transparent (pictures must carry the meaning).
// Also writes every next_step payload the app sent to tests/fixtures/app_next_payloads.json (replayed through the real
// handler by tests/app_errand_contract_test.ts). Usage: node tools/qa/next_step_ui.js [repo root] [screenshot dir]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '../..'));
const out = process.argv[3] || '/home/claude/work/review/build';
fs.mkdirSync(out, {recursive:true});
const TYPES = {'.html':'text/html', '.js':'text/javascript', '.svg':'image/svg+xml', '.json':'application/json', '.css':'text/css', '.png':'image/png', '.webmanifest':'application/manifest+json'};
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(root, u.endsWith('/') ? u + 'index.html' : u);
  fs.readFile(f, (e, d) => { if (e){ r.writeHead(404); r.end(); return; } r.writeHead(200, {'content-type':TYPES[path.extname(f)] || 'application/octet-stream'}); r.end(d); }); }).listen(8791);

const LOG = {
  papers:{state:'ok', title_en:'Your papers: National ID', title_ar:'ورقك: البطاقة', source:{publisher:'My cards', checked_on:'2026-12-10'}, topic_icon:'description'},
  list:{state:'unsure', title_en:'Papers not confirmed: Maak will ask the staff', title_ar:'', source:null, topic_icon:'description'},
  rules:{state:'ok', title_en:'Checked: Sign-language help', title_ar:'', source:{publisher:'Bankygate (clause summary)', checked_on:'2026-12-09'}, topic_icon:'sign_language'},
};
const KIND = {national_id:{paper_id:'national_id', art:'national_id', en:'National ID', ar:'البطاقة'}, proof_of_address:{paper_id:'proof_of_address', art:'proof_of_address', en:'Proof of address', ar:'إثبات سكن'}, proof_of_income:{paper_id:'proof_of_income', art:'proof_of_income', en:'Proof of income', ar:'إثبات دخل'}};
const NONE = {other:'none', art:'none', en:'No, I don’t', ar:'لأ، مش معايا'};
const REPLIES = [{id:'qr_yes', ar:'أيوه', en:'Yes'}, {id:'qr_no', ar:'لأ', en:'No'}, {id:'qr_write', ar:'اكتبها لي لو سمحت', en:'Please write it'}, {id:'qr_repeat', ar:'ممكن تعيد تاني؟', en:'Can you repeat?'}];
const base = {status:'ok', rephrase_count:0, pack:{id:'bank_savings', version:'2026-12-09.2'}, _u:[{m:'claude-sonnet-5-5', i:2100, o:180}, {m:'claude-sonnet-5-5', i:2600, o:140}]};
const payloads = [];
let delay = 1200;
function nextReply(p){
  const st = p.staff;
  if (st.kind === 'text' && /إثبات سكن/.test(st.text_ar)) return {...base, kind:'ask_customer', question:{en:'Do you have one of these with you?', ar:'معاك واحدة من دول؟'}, asked:KIND.proof_of_address, choices:[KIND.proof_of_address, KIND.proof_of_income, NONE], log:[LOG.papers, LOG.list]};
  if (st.kind === 'customer_pick' && st.id === 'none') return {...base, kind:'missing_paper', missing:[KIND.proof_of_address], window:'4', log:[LOG.papers]};
  if (st.kind === 'text' && /بعدين/.test(st.text_ar)) {
    if (p.rephrase_count < 2) return {...base, kind:'rephrase', status:'ok', rephrase_count:p.rephrase_count + 1, staff:{ar:'معاك ما فهمش الرد. اختار رد، أو قوله تاني.', en:'Maak didn’t understand the answer. Tap a reply or say it again.'}, staff_replies:REPLIES, log:[LOG.papers]};
    return {...base, kind:'interpreter', interpreter:[{id:'bank_sign_service', kind:'ask_staff', text_en:'Ask the bank for its sign-language help', simulated:false}, {id:'maak_demo', kind:'simulated', text_en:'Demo: no real interpreter yet', simulated:true}],
      proposed_action:{kind:'interpreter_handoff', preview_en:'Ask for a sign-language interpreter. Demo: no real interpreter yet, nothing is sent.', token:'eyJtb2NrIjp0cnVlfQ.mock-signature', expires:new Date(Date.now() + 3e5).toISOString()},
      log:[LOG.papers, {state:'unsure', title_en:'Still unclear: offering an interpreter', title_ar:'', source:null, topic_icon:'support_agent'}, LOG.rules]};
  }
  if (st.kind === 'steps') return {...base, kind:'show', steps:[{art:'id', text_en:'Give your ID', ar:'اديله البطاقة'}, {art:'roomsign', text_en:'Go to window 3', ar:'روح شباك ٣'}], log:[LOG.papers]};
  return {...base, kind:'show', steps:[{art:'id', text_en:'Give your ID', ar:'اديله البطاقة'}], log:[LOG.papers]};
}
const ERRAND = {status:'ok', staff:{id:'sp_open_savings', ar:'عايز أفتح حساب توفير.', en:'I want to open a savings account.'}, staff_replies:REPLIES, staff_questions:[], tiles:[], steps:[], log:[LOG.rules], interpreter:[], pack:{id:'bank_savings'}, bank:null, _u:[]};

(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({viewport:{width:402, height:874}, deviceScaleFactor:2, acceptDownloads:true}); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text()); });
  await p.route('https://fonts.**', r => r.fulfill({status:200, contentType:'text/css', body:''}));
  await p.route('**/functions/v1/maak-agent', async r => {
    const h = {'access-control-allow-origin':'*', 'access-control-allow-headers':'*', 'access-control-allow-methods':'POST, OPTIONS'};
    if (r.request().method() === 'OPTIONS') return r.fulfill({status:204, headers:h});
    const {task, payload} = JSON.parse(r.request().postData());
    let body;
    if (task === 'errand') body = ERRAND;
    else if (task === 'act') body = {ok:true, kind:'interpreter_handoff', simulated:true, text_en:'Demo: the interpreter request was only logged.'};
    else { payloads.push(payload); body = nextReply(payload); await new Promise(res => setTimeout(res, delay)); }
    try { await r.fulfill({status:200, contentType:'application/json', headers:h, body:JSON.stringify(body)}); } catch (e) { /* aborted by Stop */ }
  });
  await p.addInitScript(() => { window.__maakReaderStub = {result:{sure:true, top:[{en:'I want to open an account', ar:'عايز أفتح حساب', score:0.95}]}}; });
  await p.goto('http://localhost:8791/app/index.html'); await p.waitForTimeout(300);
  const hide = `*{color:transparent!important;text-shadow:none!important;caret-color:transparent!important}svg.ico,svg.ico *{color:#5E4074!important}.btn.p svg.ico,.btn.p svg.ico *,.btn.red svg.ico,.btn.red svg.ico *,.chip .pl svg.ico,.chip .pl svg.ico *{color:#fff!important}`;
  const shots = [];
  const shot = async n => {
    await p.waitForTimeout(150);
    await p.screenshot({path:path.join(out, n + '.png'), fullPage:true});
    const tag = await p.addStyleTag({content:hide}); await p.waitForTimeout(50);
    await p.screenshot({path:path.join(out, n + '_textoff.png'), fullPage:true});
    await tag.evaluate(t => t.remove()); shots.push(n);
  };
  const screen = () => p.$eval('#scr', e => e.dataset.screen);
  const talk = async t => { await p.click('[data-a="talk"]'); await p.fill('.sheet textarea', t); await p.click('.sheet button.btn.p'); };
  const expect = async (want, label) => { const s = await screen(); if (s !== want) errs.push(`${label}: screen ${s}, want ${want}`); };
  // to the staff view: sign -> errand -> review -> Send to staff
  await p.click('[data-a="start"]'); await p.click('[data-sg="finish"]');
  await p.waitForSelector('#scr[data-screen="review"]', {timeout:8000}); await p.click('[data-a="send"]');
  await p.waitForSelector('#scr[data-screen="staff"]'); await shot('00_staff_view');
  await p.click('[data-a="deafcard"]'); await p.waitForSelector('.sheet .deafcard'); await shot('01_deaf_card'); await p.click('.sheet [data-x]');
  // Path A
  await talk('محتاج إثبات سكن لو العنوان مش زي البطاقة');
  await p.waitForSelector('#scr[data-screen="nscheck"] .spin'); await shot('4.19a_checking_busy');
  await p.waitForSelector('#scr[data-screen="nscheck"] .step .st:not(.work)', {timeout:5000}); await shot('4.19b_checking_log');
  await p.waitForSelector('#scr[data-screen="ask"]', {timeout:5000}); await shot('4.20_ask_customer');
  await p.click('[data-a="paper"][data-v="2"]');
  await p.waitForSelector('#scr[data-screen="missing"]', {timeout:8000}); await shot('4.21_missing_paper');
  const dl = p.waitForEvent('download'); await p.click('[data-a="remindpaper"]'); const d = await dl;
  const ics = fs.readFileSync(await d.path(), 'utf8'); if (!/SUMMARY:Bring proof of address to the bank/.test(ics)) errs.push('ics title wrong: ' + ics);
  await p.waitForSelector('.toast'); await shot('4.21b_reminder_saved');
  // Path B: back to the staff, unclear answer x2, then interpreter
  await p.click('[data-a="staffback"]'); await p.waitForSelector('#scr[data-screen="staff"]');
  delay = 300;
  await talk('اه ماشي بعدين'); await p.waitForSelector('#scr[data-screen="staff"] .say[role="status"]', {timeout:8000}); await shot('4.22a_rephrase_1');
  await talk('اه ماشي بعدين'); await p.waitForTimeout(400); await p.waitForSelector('#scr[data-screen="staff"] .say[role="status"]', {timeout:8000}); await shot('4.22b_rephrase_2');
  await talk('اه ماشي بعدين'); await p.waitForSelector('#scr[data-screen="callask"]', {timeout:8000}); await shot('4.23_call_interpreter');
  await p.click('[data-a="notnow"]'); await expect('staff', 'Not now'); await shot('4.23b_not_now_back_to_staff');
  // the confirmed path: unclear -> interpreter -> Call interpreter -> simulated call (4.11)
  await talk('اه ماشي بعدين'); await p.waitForSelector('#scr[data-screen="staff"] .say[role="status"]', {timeout:8000});
  await talk('اه ماشي بعدين'); await p.waitForTimeout(400); await talk('اه ماشي بعدين'); await p.waitForSelector('#scr[data-screen="callask"]', {timeout:8000});
  await p.click('[data-a="confirmact"]'); await p.waitForSelector('#scr[data-screen="interp"]', {timeout:8000}); await shot('4.11_simulated_call');
  await p.click('[data-a="endcall"]');
  // show path: the staff pick 2 steps (window 3)
  await p.click('[data-a="start"]'); await p.click('[data-sg="finish"]'); await p.waitForSelector('#scr[data-screen="review"]', {timeout:8000}); await p.click('[data-a="send"]');
  await p.click('[data-a="pick"][data-v="st_id"]'); await p.click('[data-a="pick"][data-v="st_window"]'); await p.click('.sheet [data-n="3"]');
  await p.click('[data-a="showsteps"]'); await p.waitForSelector('#scr[data-screen="answer"]', {timeout:8000}); await shot('show_answer_pictures');
  // a reply tap, then Stop while Maak checks: nothing sent, back to the staff
  await p.click('[data-a="askagain"]'); delay = 3000;
  await p.click('[data-a="reply"][data-v="qr_yes"]'); await p.waitForSelector('#scr[data-screen="nscheck"]'); await p.click('[data-a="nstop"]');
  await expect('staff', 'Stop'); await p.waitForSelector('.toast'); await shot('stop_nothing_sent');
  await p.waitForTimeout(3200);
  await expect('staff', 'after Stop the late answer is ignored');
  fs.mkdirSync(path.join(root, 'tests/fixtures'), {recursive:true});
  fs.writeFileSync(path.join(root, 'tests/fixtures/app_next_payloads.json'), JSON.stringify(payloads, null, 1) + '\n');
  console.log('screens', shots.length, shots.join(', '));
  console.log('next_step payloads recorded', payloads.length);
  console.log('errors', errs.length, errs.join(' | '));
  await b.close(); srv.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
