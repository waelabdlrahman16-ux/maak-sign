"""No-Arabic check for the competition (English-only) version of Maak.
Walks every screen/state of agent.html, index.html (customer app + teller), staff/ and tests/,
with ?lang=ar in the URL and maakLang='ar' stored, and asserts no Arabic letters are visible.
AI server is stubbed (English-mode answers; the letter stub mirrors the server's English mode:
cards English, paper body Arabic). Usage: python3 check.py [--shots]"""
import json, time, sys, os, re
from playwright.sync_api import sync_playwright

ROOT = "http://127.0.0.1:8790/"
SHOT = "/tmp/eng/"
ARX = re.compile(r"[؀-ۿ]")
JPG = open('/tmp/aq/px.jpg', 'rb').read() if os.path.exists('/tmp/aq/px.jpg') else b''

# ---- stubbed AI answers (what the server gives with lang 'en') ----
PLAN = {"title": "Lost card: stop it and replace it", "fee": {"text": "100 EGP", "sure": True},
        "steps": [{"id": "s1", "text": "Ask staff to stop the card", "icon": "call", "ask": "Can you please stop the lost card for me today?"},
                  {"id": "s2", "text": "Ask for a replacement card", "icon": "credit_card"}, {"id": "s3", "text": "Ask about a new PIN", "icon": "pin"}],
        "bring": [{"text": "Your national ID", "icon": "badge"}], "warn": "You can pause the card in the app.", "words": ["bta2a"]}
NEXT1 = {"done": ["s1"], "todo": ["s2"], "tell_customer": "Bring your ID", "cards": [{"icon": "badge", "text": "Bring your ID", "word": "shokran"}],
         "replies": ["Yes, I have it", "No, I do not"], "ask_staff": "Can you please stop the lost card for me today?",
         "facts": [{"icon": "payments", "label": "Fee", "value": "100 EGP"}], "words": ["shokran", "fein", "mo7tag"], "finished": False}
NEXT2 = dict(NEXT1, cards=[], finished=True, ask_staff="", done=["s1", "s2", "s3"], todo=[])
SUMMARY = {"title": "Card stopped, new card coming", "lines": [{"icon": "credit_card_off", "text": "Your old card is stopped"}],
           "remind": {"date": "2026-12-12", "text": "Pick up your new card"}, "words": ["shokran"],
           "cards": [{"icon": "schedule", "big": "7", "text": "days to wait"}]}
READ = {"kind": "receipt", "title": "Card replacement receipt", "facts": [{"icon": "payments", "label": "Fee", "value": "100 EGP"}],
        "next": "Keep this paper", "words": ["shokran"], "unclear": False}
LETTER_SERVER_EN = {"kind": "request", "to": "السيد مدير الفرع", "subject": "طلب إيقاف بطاقة وإصدار بدل فاقد",
                    "lines": ["أنا عميل أصم وبطاقة البنك بتاعتي ضاعت.", "أرجو إيقاف البطاقة وإصدار بطاقة بدل فاقد."],
                    "cards": [{"icon": "sign_language", "text": "I'm deaf, write please", "word": "asam"},
                              {"icon": "credit_card_off", "text": "Lost bank card", "word": "bta2a"}]}
COMPOSE = {"text": "Thank you, where do I go?"}
ST = {"next": 0, "langs": [], "letter": LETTER_SERVER_EN}


def install_routes(ctx):
    def route(r):
        u = r.request.url
        if "functions/v1/maak-agent" in u:
            body = json.loads(r.request.post_data or "{}")
            task = body.get("task"); ST["langs"].append((task, body.get("payload", {}).get("lang")))
            time.sleep(0.4)
            if task == "plan": out = PLAN
            elif task == "next":
                out = NEXT1 if ST["next"] == 0 else NEXT2; ST["next"] += 1
            elif task == "summary": out = SUMMARY
            elif task == "read": out = READ
            elif task == "letter": out = ST["letter"]
            elif task == "compose": out = COMPOSE
            elif task == "simplify": out = {"text": "Your new card arrives in a week", "words": ["gedid", "bta2a"]}
            elif task == "match": out = {"index": -1}
            else: out = {"fallback": True}
            return r.fulfill(status=200, content_type="application/json", body=json.dumps(out))
        if "functions/v1/maak-case" in u:
            op = json.loads(r.request.post_data or "{}").get("op")
            return r.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True} if op == "put" else {"found": False}))
        if "functions/v1/maak-push" in u:
            return r.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": False}))
        if "supabase.co/storage" in u: return r.fulfill(status=200, content_type="image/jpeg", body=JPG)
        if u.startswith("http://127.0.0.1"): return r.continue_()
        return r.abort()
    ctx.route("**/*", route)


# stored Arabic preference + a fake relay room over BroadcastChannel (customer <-> teller in one browser)
INIT = r"""
try{localStorage.setItem('maakLang','ar')}catch(e){}
document.addEventListener('DOMContentLoaded',()=>{new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(n=>{if(n.classList&&n.classList.contains('snack'))setTimeout(()=>(window.__snacks=window.__snacks||[]).push(n.textContent),30)}))).observe(document.body,{childList:true})});
if(/index\.html|\/$|#teller/.test(location.pathname+location.hash) && !/agent/.test(location.pathname) && !/tests/.test(location.pathname)){
 window.claude={use:async n=>{if(n!=='room')return null;return {join:async name=>{const me=Math.random().toString(36).slice(2);const bc=new BroadcastChannel(name);const H={},PF=[];let peers=[],myP=null;
  bc.onmessage=e=>{const m=e.data;if(m.from===me)return;
   if(m.kind==='ev')(H[m.t]||[]).forEach(f=>f({data:m.d,isMe:false,sameTab:false}));
   if(m.kind==='pres'){const p={id:m.from,isMe:false,presence:m.p};peers=peers.filter(x=>x.id!==m.from).concat(p);PF.forEach(f=>f({joined:[p],updated:[],left:[]}));if(!m.reply&&myP)bc.postMessage({kind:'pres',from:me,p:myP,reply:true})}};
  return {emit:async(t,d)=>bc.postMessage({kind:'ev',t,d,from:me}),on:(t,f)=>{(H[t]=H[t]||[]).push(f)},presence:async p=>{myP=p;bc.postMessage({kind:'pres',from:me,p})},onPeers:f=>PF.push(f),peers:()=>peers,leave:async()=>bc.close()}}}}};
}
"""

SCAN = r"""(excl)=>{const RX=/[؀-ۿ]/;const vis=[],attrs=[],dom=[];
 const isEx=el=>excl.some(s=>el.closest(s));
 const shown=el=>{if(!el.isConnected)return false;if(el.checkVisibility&&!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))return false;const r=el.getBoundingClientRect();return r.width>0&&r.height>0};
 const path=el=>{const p=[];while(el&&el!==document.body&&p.length<4){p.unshift(el.id?'#'+el.id:el.tagName.toLowerCase()+(el.className&&typeof el.className==='string'?'.'+el.className.trim().split(/\s+/)[0]:''));if(el.id)break;el=el.parentElement}return p.join('>')};
 const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
 while(n=w.nextNode()){const t=n.nodeValue;if(!RX.test(t))continue;const pe=n.parentElement;if(!pe||/SCRIPT|STYLE|NOSCRIPT/.test(pe.tagName))continue;if(isEx(pe))continue;
  (shown(pe)?vis:dom).push(path(pe)+' :: '+t.trim().slice(0,90))}
 document.querySelectorAll('*').forEach(el=>{if(isEx(el))return;['aria-label','placeholder','title','alt','value'].forEach(a=>{const v=a==='value'&&el.tagName==='INPUT'?el.value:el.getAttribute(a);if(v&&RX.test(v))(shown(el)||el.closest('.screen:not([hidden])')?attrs:dom).push(path(el)+' ['+a+'] :: '+String(v).slice(0,90))})});
 if(RX.test(document.title))vis.push('document.title :: '+document.title);
 return {vis,attrs,dom,lang:document.documentElement.lang,dir:document.documentElement.dir,ML:window.MAAK_LANG}}"""

RESULTS = []; ALLDOM = {}


def scan(p, page, state, excl=(), shot=None):
    p.wait_for_timeout(250)
    r = p.evaluate(SCAN, list(excl))
    RESULTS.append((page, state, r["vis"], r["attrs"], r["lang"], r["ML"]))
    for d in r["dom"]: ALLDOM.setdefault(page, set()).add(d)
    if shot and "--shots" in sys.argv: p.screenshot(path=SHOT + shot + ".png")
    mark = "OK " if not r["vis"] and not r["attrs"] else "AR!"
    print(f"{mark} {page:8} {state:34} lang={r['lang']} MAAK_LANG={r['ML']} visible={len(r['vis'])} attrs={len(r['attrs'])}")
    for v in r["vis"]: print("      VIS  ", v)
    for v in r["attrs"]: print("      ATTR ", v)


def snack_check(p, page, state):
    p.wait_for_timeout(120)
    s = p.evaluate("()=>{const a=window.__snacks||[];window.__snacks=[];return a}")
    bad = [x for x in s if ARX.search(x)]
    RESULTS.append((page, state + " (snack)", bad, [], "", ""))
    print(f"{'OK ' if not bad else 'AR!'} {page:8} {state+' (snack)':34} {s}")


def cur(p): return p.evaluate("()=>[...document.querySelectorAll('.screen')].find(s=>!s.hidden)?.id")


def agent_flow(b):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, permissions=["camera"])
    install_routes(ctx); ctx.add_init_script(INIT)
    p = ctx.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)[:200]))
    P = "agent"
    p.goto(ROOT + "agent.html?lang=ar"); p.wait_for_timeout(1500)
    assert p.evaluate("()=>localStorage.getItem('maakLang')") == "ar", "stored ar pref not set"
    assert p.locator("#langBtn").count() == 0, "language button still there"
    scan(p, P, "sGoal home (?lang=ar, stored ar)", shot="a1-home")
    p.locator("#goals .tile[data-place=other]").click(); p.wait_for_timeout(200)
    p.locator("#places .tile").first.click(); snack_check(p, P, "other: no text")
    scan(p, P, "sGoal other box open")
    p.locator("#restoreBtn").click(); p.fill("#restoreIn", "AB"); p.locator("#restoreGo").click(); snack_check(p, P, "restore: short code")
    scan(p, P, "sGoal restore box open")
    p.reload(); p.wait_for_timeout(1200)
    p.locator("#goals .tile").first.click(); p.wait_for_selector("#bankBox:not([hidden])")
    scan(p, P, "bank sheet", shot="a2-banksheet")
    p.locator("#banks .tile").first.click(); p.wait_for_timeout(150)
    scan(p, P, "loading overlay (plan)")
    p.wait_for_selector("#sPlan:not([hidden])"); p.wait_for_timeout(400)
    scan(p, P, "sPlan", shot="a3-plan")
    # letter from the plan
    p.locator("#planPaper").click(); p.wait_for_selector("#sLetter:not([hidden])"); p.wait_for_timeout(400)
    scan(p, P, "sLetter (fold closed)", shot="a4-letter")
    # the paper opens by default since the iPhone fixes (PR #18); only click the summary if it is closed
    if not p.evaluate("()=>document.getElementById('ltFold').open"): p.locator("#ltFold summary").click()
    p.fill("#ltName", "Wael"); p.wait_for_timeout(300)
    scan(p, P, "sLetter (paper open)", shot="a5-letter-paper")
    p.locator("#sLetter [data-back]").click(); p.wait_for_selector("#sPlan:not([hidden])")
    p.locator("#toCounter").click(); p.wait_for_selector("#sStaff:not([hidden])", timeout=5000); p.wait_for_timeout(300)
    scan(p, P, "sStaff (first turn)", shot="a6-staff")
    p.locator("#staffBack").click(); p.wait_for_selector("#sCust:not([hidden])"); p.wait_for_timeout(300)
    scan(p, P, "sCust before any staff reply")
    p.locator("#cuDone").click(); snack_check(p, P, "finish before staff replied")
    p.set_input_files("#cuFile", {"name": "bad.jpg", "mimeType": "image/jpeg", "buffer": b"not an image"}); p.wait_for_timeout(600); snack_check(p, P, "unreadable photo")
    p.locator("#cuShow").click(); p.wait_for_selector("#sStaff:not([hidden])", timeout=5000)
    # Send is aria-disabled while empty (PR #18) but a tap still shows the hint
    p.locator("#stSend").click(force=True); snack_check(p, P, "staff: empty send")
    p.fill("#stIn", "Do you have your national ID with you?"); p.locator("#stSend").click()
    p.wait_for_selector("#sCust:not([hidden])", timeout=8000); p.wait_for_timeout(500)
    scan(p, P, "sCust (cards)", shot="a7-cust")
    p.locator("#cuMore summary").click(); scan(p, P, "sCust (full text open)")
    p.locator("#cuCards .pcP").first.click(); p.wait_for_timeout(600)
    scan(p, P, "sign player sheet (shokran)", shot="a8-signsheet")
    p.evaluate("()=>{const s=document.querySelector('#signSheet');s.hidden=true}")
    p.evaluate("()=>playSign('bta2a')"); p.wait_for_timeout(300)
    scan(p, P, "sign player sheet (word only: bta2a)")
    p.evaluate("()=>{const s=document.querySelector('#signSheet');s.hidden=true}")
    p.locator("#cuReplies .reply").first.click(); p.wait_for_selector("#sStaff:not([hidden])", timeout=5000); p.wait_for_timeout(300)
    scan(p, P, "sStaff (customer said)", shot="a9-staff-said")
    p.locator("#staffBack").click(); p.wait_for_selector("#sCust:not([hidden])")
    # sign screen
    p.locator("#cuSign").click(); p.wait_for_selector("#sSign:not([hidden])")
    p.wait_for_function("()=>document.querySelector('#sgPh').hidden || !document.querySelector('#sgPh').classList.contains('starting')", timeout=60000)
    p.wait_for_timeout(800)
    scan(p, P, "sSign camera on", shot="a10-sign")
    p.evaluate("()=>{SG.push('shokran','fein','raqam_serri','msh_shaghal','3amel_eh');sgShow()}")
    scan(p, P, "sSign word chips (RAR)", shot="a11-sign-chips")
    p.evaluate("()=>{const L=window.MaakLive;const was=L&&L.ready;if(L)L.ready=false;window.__cl=window.classify;window.classify=()=>[['shokran',70],['fein',72],['bdal_fa2ed',75]];sgOnSign([]);window.classify=window.__cl;if(L)L.ready=was}")
    scan(p, P, "sSign 'did you mean' (word reader)")
    p.evaluate("()=>sgOnDeep({sure:false,top:[{ar:'شكراً',en:'Thank you'},{ar:'فين',en:'Where'},{ar:'محتاج مساعدة',en:'I need help'}]})")
    scan(p, P, "sSign 'did you mean' (counter model)", shot="a12-sign-alts")
    p.evaluate("()=>{const L=window.MaakLive;const was=L&&L.ready;if(L)L.ready=false;sgOnSentence({k:'s0',ar:'اهلا وسهلا',en:'Hello, welcome'});if(L)L.ready=was}")
    scan(p, P, "sSign sentence chip")
    for t in ["ارفع إيدك وابدأ الإشارة", "بسجّل الإشارة…", "بيحمّل النموذج…", "الكاميرا مقفولة هنا", "مقدرتش أقرا الفيديو", "خلص التحليل", "بحلل الفيديو… ٤٠٪"]:
        p.evaluate("t=>{document.querySelector('#sgPill').textContent=t}", t)
        v = p.evaluate("()=>document.querySelector('#sgPill').textContent")
        bad = bool(ARX.search(v)); RESULTS.append((P, "pill: " + t, [v] if bad else [], [], "", ""))
        print(f"{'AR!' if bad else 'OK '} {P:8} pill text -> {v}")
    p.evaluate("()=>{const s=document.createElement('div');s.textContent='x';}")
    p.locator("#sgSend").click(); p.wait_for_selector("#sStaff:not([hidden])", timeout=8000); p.wait_for_timeout(300)
    scan(p, P, "sStaff (signed text)")
    p.fill("#stIn", "Your new card will be ready next week."); p.locator("#stSend").click()
    p.wait_for_selector("#sCust:not([hidden])", timeout=8000); p.wait_for_timeout(400)
    scan(p, P, "sCust (finished, no cards)", shot="a13-cust-finished")
    # photo of a paper
    p.set_input_files("#cuFile", "/tmp/aq/px.jpg"); p.wait_for_selector("#sRead:not([hidden])", timeout=8000); p.wait_for_timeout(300)
    scan(p, P, "sRead", shot="a14-read")
    p.locator("#sRead .foot [data-back]").click(); p.wait_for_selector("#sCust:not([hidden])")
    p.locator("#cuShow").click(); p.wait_for_selector("#sSum:not([hidden])", timeout=8000); p.wait_for_timeout(400)
    scan(p, P, "sSum", shot="a15-summary")
    p.locator("#smFold summary").click(); scan(p, P, "sSum written summary open")
    p.locator("#smSave").click(); p.wait_for_selector("#smCodeBox:not([hidden])", timeout=15000); snack_check(p, P, "save copy")
    scan(p, P, "sSum code box", shot="a16-summary-code")
    p.locator("#smPush").click(); p.wait_for_timeout(800); snack_check(p, P, "push reminder (denied)")
    p.locator("#sSum .foot [data-home]").click(); p.wait_for_selector("#sGoal:not([hidden])"); p.wait_for_timeout(400)
    scan(p, P, "sGoal with pickup case card", shot="a17-home-case")
    # open (unfinished) case card + end sheet
    p.locator("#goals .tile[data-place=hospital]").click(); p.wait_for_selector("#sPlan:not([hidden])", timeout=8000)
    p.locator("#toCounter").click(); p.wait_for_selector("#sStaff:not([hidden])", timeout=5000)
    p.fill("#stIn", "Please wait"); ST["next"] = 0; p.locator("#stSend").click(); p.wait_for_selector("#sCust:not([hidden])", timeout=8000)
    p.locator("#sCust [data-home]").click(); p.wait_for_timeout(300)
    scan(p, P, "end-visit sheet", shot="a18-end-sheet")
    p.locator("#endX").click()
    p.evaluate("()=>{const s=JSON.parse(localStorage.getItem('maak_agent'));s.at=Date.now()-7200000;localStorage.setItem('maak_agent',JSON.stringify(s))}")
    p.reload(); p.wait_for_timeout(1200)
    scan(p, P, "sGoal with open + pickup cases")
    # civil registry paper (two kinds of paper)
    p.locator("#goals .tile[data-place=civil_registry]").first.click(); p.wait_for_selector("#sPlan:not([hidden])", timeout=8000)
    p.locator("#planPaper").click(); p.wait_for_selector("#sLetter:not([hidden])"); p.wait_for_timeout(300)
    scan(p, P, "sLetter civil registry (kinds)", shot="a19-letter-registry")
    p.locator("#ltKinds [data-want=police_statement]").click(); p.wait_for_timeout(1200)
    scan(p, P, "sLetter police statement")
    p.locator("#ltShare").click(); p.wait_for_timeout(300); snack_check(p, P, "share paper")
    p.evaluate("()=>localStorage.removeItem('maak_agent')"); p.goto(ROOT + "agent.html"); p.wait_for_timeout(1000)
    # server failure snack
    ctx.unroute("**/*")
    def fail(r):
        u = r.request.url
        if "maak-agent" in u: return r.fulfill(status=500, content_type="application/json", body='{"error":"x"}')
        if u.startswith("http://127.0.0.1"): return r.continue_()
        return r.abort()
    ctx.route("**/*", fail)
    p.locator("#goals .tile[data-place=hospital]").click(); p.wait_for_timeout(900); snack_check(p, P, "server down")
    # /agent/ redirect
    p.goto(ROOT + "agent/?lang=ar"); p.wait_for_timeout(1500)
    assert "agent.html" in p.url, p.url
    scan(p, P + "/", "agent/ redirect -> home")
    if errs: print("   PAGE ERRORS (agent):", errs)
    ctx.close()


def index_flow(b):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, permissions=["camera"])
    install_routes(ctx); ctx.add_init_script(INIT)
    p = ctx.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)[:200]))
    P = "index"
    p.goto(ROOT + "index.html?lang=ar"); p.wait_for_timeout(1500)
    assert p.locator(".langBtn").count() == 0
    scan(p, P, "welcome (auto, first visit)", shot="i2-welcome")
    p.evaluate("()=>document.querySelectorAll('.wel [data-wclose]').forEach(x=>x.click())"); p.wait_for_timeout(500)
    p.evaluate("()=>document.querySelectorAll('.wel').forEach(x=>x.remove())")
    scan(p, P, "c0 home (?lang=ar, stored ar)", shot="i1-home")
    go = lambda s: p.evaluate("id=>{const b=document.createElement('button');b.dataset.go=id;document.querySelector('.phone').appendChild(b);b.click();b.remove()}", s)
    p.locator("#c0talk").click(); p.wait_for_timeout(300); scan(p, P, "c1 start", shot="i3-c1")
    go("c2"); scan(p, P, "c2 privacy", shot="i4-c2")
    p.locator("#c2ok").click(); p.wait_for_timeout(1500); scan(p, P, "c3 teach (practice)", shot="i5-c3")
    p.locator("#c3cam").click(); p.wait_for_timeout(2500); scan(p, P, "c3 teach camera on")
    go("c4"); scan(p, P, "c4 home (no visits)", shot="i6-c4")
    go("c5"); scan(p, P, "c5 plan"); p.locator("#c5edit").click(); scan(p, P, "c5 amount edit", shot="i7-c5")
    p.locator("#c5ok").click(); p.locator("[data-intent=card]").click(); scan(p, P, "c5 plan (card)")
    p.locator("[data-intent=ashab]").click()
    go("c6"); scan(p, P, "c6 visit card", shot="i8-c6")
    p.locator("#c6 [data-voice]").click(); snack_check(p, P, "voice on"); p.locator("#c6 [data-voice]").click()
    # teller in a second tab
    t = ctx.new_page(); t.on("pageerror", lambda e: errs.append("teller: " + str(e)[:200]))
    t.goto(ROOT + "staff/?lang=ar"); t.wait_for_timeout(1500)
    assert "#teller" in t.url, t.url
    scan(t, "staff", "t1 connect (via /staff/)", shot="s1-connect")
    t.fill("#t1code", "12"); t.locator("#t1go").click(); t.wait_for_timeout(200); scan(t, "staff", "t1 wrong code")
    go("c7"); p.wait_for_timeout(800); scan(p, P, "c7 pairing (waiting)", shot="i9-c7")
    code = p.evaluate("()=>document.querySelector('#c7code').textContent.replace(/\\D/g,'')")
    t.fill("#t1code", code); t.locator("#t1go").click(); t.wait_for_timeout(1500)
    p.wait_for_timeout(800)
    scan(t, "staff", "t2 connected (visit card)", shot="s2-thread")
    print("   customer screen now:", cur(p))
    if cur(p) != "c8": go("c8")
    p.wait_for_timeout(500); scan(p, P, "c8 at counter (connected)", shot="i10-c8")
    p.evaluate("()=>{document.querySelector('[data-pick]').click()}"); p.wait_for_timeout(300)
    scan(p, P, "word picker sheet", shot="i11-picker")
    p.locator(".sheet [data-words] button").first.click(); p.wait_for_timeout(300)
    p.locator(".sheet [data-words] button", has_text="").count()
    p.evaluate("()=>{document.querySelector('[data-pick]').click()}"); p.locator(".sheet [data-words] button").nth(3).click(); p.wait_for_timeout(300)
    scan(p, P, "c8 chips", shot="i12-c8-chips")
    p.locator("#c8send").click(); p.wait_for_timeout(1200); scan(p, P, "c9 check", shot="i13-c9")
    p.locator("#c9yes").click(); p.wait_for_timeout(800)
    t.wait_for_timeout(500); scan(t, "staff", "t2 customer said")
    t.locator("#t2phr [data-p]").nth(1).click(); t.wait_for_timeout(300); scan(t, "staff", "t2 phrase picked", shot="s3-phrase")
    t.fill("#t2in", "Your card will arrive in about a week, please bring your ID"); t.locator("#t2send").click(); t.wait_for_timeout(1500)
    scan(t, "staff", "t2 confirm dialog (simplified)", shot="s4-confirm")
    t.locator("[data-yes]").click(); t.wait_for_timeout(800)
    scan(t, "staff", "t2 reply sent")
    p.wait_for_timeout(800); scan(p, P, "c8 teller reply shown", shot="i14-c8-reply")
    # c10 not sure
    p.evaluate("()=>{document.querySelector('[data-pick]')}")
    t.locator("#t2end").click(); t.wait_for_timeout(800); scan(t, "staff", "t4 visit summary", shot="s5-summary")
    p.wait_for_timeout(800); scan(p, P, "c8 visit ended banner")
    go("c11"); p.wait_for_timeout(300); scan(p, P, "c11 summary", shot="i15-c11")
    go("c12"); scan(p, P, "c12 my visits", shot="i16-c12")
    go("c13"); scan(p, P, "c13 practice list", shot="i17-c13")
    go("c14"); scan(p, P, "c14 settings", shot="i18-c14")
    p.locator("#c14reset").click(); snack_check(p, P, "reset signs")
    go("c10"); scan(p, P, "c10 not sure (empty)")
    t.locator("#t4new").click(); scan(t, "staff", "t1 after new customer")
    # c7 with no relay available + recorder (?rec) screens
    ctx2 = b.new_context(viewport={"width": 390, "height": 844}, permissions=["camera"]); install_routes(ctx2)
    ctx2.add_init_script("try{localStorage.setItem('maakLang','ar')}catch(e){}")
    q = ctx2.new_page(); q.goto(ROOT + "?lang=ar"); q.wait_for_timeout(1200)
    q.evaluate("()=>{const b=document.createElement('button');b.dataset.go='c7';document.querySelector('.phone').appendChild(b);b.click()}"); q.wait_for_timeout(2500)
    scan(q, P, "c7 relay unavailable")
    q.goto(ROOT + "?rec&lang=ar"); q.wait_for_timeout(1200); scan(q, P, "rv recorder consent (?rec)", shot="i19-rv")
    q.locator("[data-rvpick=hand] [data-v=R]").click(); q.locator("[data-rvpick=rel] [data-v=deaf]").click()
    q.locator("[data-rv=adult]").click(); q.locator("[data-rv=agree]").click(); q.locator("#rvstart").click(); q.wait_for_timeout(1500)
    scan(q, P, "rv recorder teach (c3, YouTube ref)", shot="i20-rv-c3")
    q.evaluate("()=>{const r=JSON.parse(localStorage.getItem('maak_rec'));['ana','asam','3waz','bta2a','msh_shaghal','bdal_fa2ed','bdal_talef','raqam_serri','gedid','estelam','tawqee3','meeza','hesab','emta','tmam'].forEach(k=>r.reps[k]=3);localStorage.setItem('maak_rec',JSON.stringify(r))}")
    q.reload(); q.wait_for_timeout(1500); scan(q, P, "rvdone thank you", shot="i21-rvdone")
    ctx2.close()
    if errs: print("   PAGE ERRORS (index):", errs)
    ctx.close()


def tests_flow(b):
    ctx = b.new_context(viewport={"width": 390, "height": 844}); install_routes(ctx); ctx.add_init_script(INIT)
    p = ctx.new_page(); p.goto(ROOT + "tests/?lang=ar"); p.wait_for_timeout(1200)
    p.evaluate("()=>document.querySelectorAll('details').forEach(d=>d.open=true)")
    scan(p, "tests", "tests page (all details open)", shot="t1-tests")
    ctx.close()


with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
    only = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not only or "agent" in only: agent_flow(b)
    if not only or "index" in only: index_flow(b)
    if not only or "tests" in only: tests_flow(b)
    b.close()

bad = [r for r in RESULTS if r[2] or r[3]]
langs = sorted(set(ST["langs"]))
print("\n==== SUMMARY ====")
print("states checked:", len(RESULTS), " with visible Arabic:", len(bad))
print("server payload (task, lang):", langs)
print("every server call lang=en:", all(l == "en" for _, l in ST["langs"]))
print("html lang/MAAK_LANG not en:", [(r[0], r[1], r[4], r[5]) for r in RESULTS if r[4] and (r[4] != "en" or (r[0] != "tests" and r[5] != "en"))])
for pg, d in ALLDOM.items():
    print(f"hidden-in-DOM Arabic ({pg}): {len(d)}")
    for x in sorted(d)[:60]: print("    ", x)
