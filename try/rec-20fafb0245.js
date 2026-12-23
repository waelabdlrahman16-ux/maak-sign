// Stable meaning IDs. Never reuse retired IDs or infer the label from the display order.
// Each row is [id, Egyptian Arabic prompt, visual, qualifier, optional scenario hint].
const LIST='savings-eg-v3-local', TARGET=3;
const GROUPS=[
 ['فتح الحساب',[
  ['s31','عايز أفتح حساب','bank','plus'],
  ['s32','عايز أفتح حساب توفير','savings-account','plus'],
  ['s33','محتاج مساعدة','ask-staff']
 ]],
 ['الورق المطلوب',[
  ['s36','إيه الورق المطلوب؟','papers','ask'],
  ['s34','معايا البطاقة الشخصية','national-id','check'],
  ['s55','مش معايا البطاقة الشخصية','national-id','cross'],
  ['s56','معايا إثبات عنوان','proof-of-address','check'],
  ['s35','مش معايا إثبات عنوان','proof-of-address','cross'],
  ['s57','إيه اللي ينفع إثبات عنوان؟','proof-of-address','ask'],
  ['s58','فيه ورقة تانية تنفع بدلها؟','papers','swap','الموظف طلب ورقة مش معاك.']
 ]],
 ['مصاريف الحساب والكارت',[
  ['s37','المصاريف كام؟','account-fee','ask','بتسأل عن مصاريف الحساب.'],
  ['s59','فيه مصاريف شهرية أو سنوية؟','recurring-fee','ask','بتسأل عن مصاريف الحساب.'],
  ['s38','أقل مبلغ لفتح الحساب كام؟','minimum-deposit','ask'],
  ['s60','أنهي مبلغ هو الصح؟','account-fee','compare','الموظف قال رقمين لنفس المصاريف.'],
  ['s61','مصاريف الكارت كام؟','payment-card','ask'],
  ['s62','ينفع أفتح الحساب من غير الكارت؟','payment-card','cross','الموظف عرض عليك كارت مع الحساب.']
 ]],
 ['الكلام مع الموظف',[
  ['s39','ممكن تعيد تاني؟','RotateCcw'],
  ['s40','ممكن تكتبلي؟','Pencil'],
  ['s43','أيوه','check'],
  ['s44','لأ','cross'],
  ['s47','فاهم','idea','check'],
  ['s48','مش فاهم','idea','cross']
 ]],
 ['آخر الزيارة',[
  ['s41','الحساب اتفتح؟','savings-account','ask'],
  ['s42','أعمل إيه بعد كده؟','route','ask']
 ]]
];
const PHRASES=Object.freeze(GROUPS.flatMap(([,rows])=>rows.map(Object.freeze)));
const GROUP_START=new Map(GROUPS.map(([name,rows])=>[rows[0][0],name]));
if(typeof module!=='undefined')module.exports={LIST,TARGET,PHRASES,GROUP_START};

;
'use strict';
const quality=(()=>{
 const finite=n=>Number.isFinite(n)&&Math.abs(n)<100;
 const valid=f=>!!f&&Number.isFinite(f.t)&&f.t>=0&&f.t<=12&&
  Object.keys(f).every(k=>['L','R','F','hipY','t'].includes(k))&&
  (Object.keys(f).length===1||(finite(f.hipY)&&['L','R','F'].every(k=>{
   const a=f[k];return a===null||(Array.isArray(a)&&a.length===(k==='F'?20:21)&&a.every(p=>Array.isArray(p)&&p.length===2&&p.every(finite)))
  })));
 function stage(f){
  if(!f.F||(!f.L&&!f.R))return 'lost';
  return [f.L,f.R].some(h=>h&&h[0][1]<f.hipY-0.55)?'up':'down'
 }
 function acceptable(frames){
  if(!Array.isArray(frames)||frames.length<5||frames.length>200)return false;
  let last=-1,up=0,peak=0;
  for(const f of frames){
   if(!valid(f)||f.t<=last||f.t-last>1.75)return false;
   up=stage(f)==='up'?up+1:0;peak=Math.max(up,peak);last=f.t
  }
  return peak>=5&&frames.at(-1).t-frames[0].t>=.3&&JSON.stringify(frames).length<390000
 }
 function watch(lowerMs=800){
  let last=-1,up=0,ready=false,down=null;
  return (time,f)=>{
   if(!Number.isFinite(time)||time<=last)return 'duplicate';
   last=time;
   const state=stage(f);up=state==='up'?up+1:0;
   ready ||= up>=5;
   if(state!=='down'||!ready)down=null;
   else{down??=time;if(time-down>=lowerMs)return 'stop'}
   return state
  }
 }
 return {valid,stage,acceptable,watch}
})();
if(typeof module!=='undefined')module.exports=quality;

;
// Visual task cues only. No generated sign language or claims of equivalence.
const cues=(()=>{
 const svg=(paths,box='0 0 24 24')=>'<svg viewBox="'+box+'" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">'+paths+'</svg>';
 const glyph={
  age:'<circle cx="12" cy="12" r="10"/><path d="M5.5 10 7 8v8M10 10c0-3 5-3 5 0s-5 2-5 4 5 3 5 0-5-1-5-4ZM17 11h4m-2-2v4"/>',
  track:'<path d="M6 15V7a1.4 1.4 0 0 1 2.8 0v5-8a1.5 1.5 0 0 1 3 0v8-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v8c0 8-8 9-11 5L2 14q-1-3 2-2Z" stroke-width="1.5"/><path d="m8 15 4 3 4-4" stroke="#ac5f24"/><g fill="#ac5f24" stroke="none"><circle cx="8" cy="15" r="1.45"/><circle cx="12" cy="18" r="1.45"/><circle cx="16" cy="14" r="1.45"/></g>',
  movie:'<rect x="2" y="6" width="14" height="12" rx="3"/><path d="m16 10 6-3v10l-6-3z"/>',
  mute:'<path d="M10 6v-1a2.5 2.5 0 0 1 5 0v6M5 10a7 7 0 0 0 12 5m2-4v-1M12 17v4m-4 0h8M3 3l18 18M10 10v1a2.5 2.5 0 0 0 4 2"/>',
  skip:'<path d="m5 5 11 7-11 7zM19 5v14"/>',
  play:'<path d="m7 4 12 8-12 8z" fill="currentColor"/>',
  album:'<rect x="6" y="6" width="15" height="15" rx="3"/><path d="M17 3H6a3 3 0 0 0-3 3v11m9-7 5 3.5-5 3.5z"/>',
  assist:'<circle cx="8" cy="8" r="3"/><path d="M2 20v-2c0-5 12-5 12 0v2M15 6c.5-4 7-3 6 1-.4 1.5-3 1.2-3 4m0 3h.1"/>',
  bank:'<path d="m2 8 10-6 10 6H2zm3 3v7m5-7v7m4-7v7m5-7v7M2 21h20"/>',
  papers:'<rect x="7" y="3" width="13" height="16" rx="2"/><path d="M4 6v14q0 2 2 2h11M10 7h7m-7 4h7m-7 4h4"/>',
  swap:'<path d="M3 7h17l-4-4m5 14H4l4 4" stroke-width="1.5"/>',
  compare:'<path d="M12 21v-6q0-4-4-4H3m0 0 4-4m-4 4 4 4m5 0q0-4 4-4h5m0 0-4-4m4 4-4 4" stroke-width="1.5"/>',
  idea:'<path d="M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9h-6Zm1 4h4"/>',
  check:'<path d="m4 12 5 5L20 6" stroke-width="1.5"/>',
  cross:'<path d="M5 5l14 14M19 5 5 19" stroke-width="1.5"/>',
  plus:'<path d="M4 12h16M12 4v16" stroke-width="1.5"/>',
  ask:'<path d="M6.5 7a5.5 5.5 0 0 1 11 0c0 5-5.5 3-5.5 8m0 5v.1" stroke-width="1.5"/>',
  route:'<path d="M4 12h15m-6-6 6 6-6 6M4 6v12"/>'
 };
 const mark=k=>'<span class="symbol '+k+'">'+svg(glyph[k])+'</span>';
 const art=k=>{
  const [,,base,badge]=PHRASES[k];
  const figure=glyph[base]?mark(base):'<img alt="" src="/try/a/'+(/^[A-Z]/.test(base)?'Icons/'+base+'.svg':'Objects/'+base+'.png')+'">';
  return '<span class="figure">'+figure+(badge?'<span class="qualifier">'+mark(badge)+'</span>':'')+'</span>'
 };
 const pose=(raised=false)=>svg('<g stroke-width="2.5"><path d="M7 21V9h12m62 0h12v12m0 38v12H81m-62 0H7V59" opacity=".42"/><path fill="#f6ba8e" d="M45 30v10h10V30"/><path d="M40 22q0-12 10-12t10 12v3c0 15-20 15-20 0z" fill="#ffd2a9"/><path d="M40 23q-4-15 10-15 13 0 10 15l-6-7q-4 6-14 7Z" fill="#5d426e"/><path d="M45 37q5 6 10 0 12 2 13 9l5 20H62v6H38v-6H27l5-20q1-7 13-9Z" fill="#c6b5db"/><path d="M38 66V51m24 15V51"/>'+(raised?'<path d="M32 50 23 38l-7 4 11 21q4 7 10-1l2-9m29-3 9-12 7 4-11 21q-4 7-10-1l-2-9" fill="#c6b5db"/><path d="M17 42q-8-7-3-14 2-2 4 4 2-5 4-2l2 8zM83 42q8-7 3-14-2-2-4 4-2-5-4-2l-2 8z" fill="#ffd2a9"/>':'<path d="M28 66h7v4q-4 8-7 0zm44 0h-7v4q4 8 7 0z" fill="#ffd2a9"/>')+'</g>','0 0 100 80');
 return {mark,art,pose}
})();

;
// Only context, never a demonstration of how to sign a target. Keys are stable catalog ids.
// Reviewed, first-party Egyptian Sign Language explanations only. Empty until human review.
// Keys: permission, framing, share, receipt, withdrawal and each target id. No participant footage.
const signedGuides=Object.freeze({});
const stories=(()=>{
 const pic=(src,alt='')=>'<img src="'+src+'" alt="'+alt+'">';
 const obj=k=>pic('/try/a/Objects/'+k+'.png');
 const ic=k=>pic('/try/a/Icons/'+k+'.svg');
 const mark=cues.mark;
 const q='<b class="question">؟</b>';
 const wallet=what=>'<span class="pocket '+(!what?'empty':'')+'">'+(what?obj(what):'<i></i>')+'<span></span></span>';
 const pair=(a,b,mid=ic('ChevronLeft'))=>'<span class="relation">'+a+'<i>'+mid+'</i>'+b+'</span>';
 const doc='national-id',proof='proof-of-address',book='savings-account',fee='account-fee',card='payment-card',money='minimum-deposit';
 const ask=k=>pair(obj(k),q,'');
 const have=(k,yes)=>pair(obj(k),wallet(yes?k:null));
 const speech=inside=>'<span class="speech">'+inside+'</span>';
 const calendar=n=>'<span class="cal">'+n+'</span>';
 const price=n=>'<span class="price">'+obj(fee)+'<b>'+n+'</b>'+ic('CalendarDays')+'</span>';
 const sets={
  s31:['01','إنت في البنك وعايز تبدأ حساب جديد.',pair(mark('bank'),mark('plus'))],
  s32:['01','عايز تحوّش فلوسك في حساب جديد.',pair(obj(money),obj(book))],
  s33:['01','مش عارف تبدأ منين. بتطلب مساعدة الموظفة.',pair(q,obj('ask-staff'))],
  s36:['01','بتسأل الموظفة إيه اللي تجيبه معاك.',pair(mark('papers'),q,'')],
  s34:['01','الموظفة طلبت البطاقة. لقيتها في محفظتك.',have(doc,true)],
  s55:['07','بتدور على البطاقة. المحفظة فاضية.',have(doc,false)],
  s56:['06','الموظفة طلبت إثبات العنوان. الورقة معاك.',have(proof,true)],
  s35:['07','دوّرت على ورقة العنوان وملقتهاش.',have(proof,false)],
  s57:['06','بتسأل عن نوع الورقة اللي تثبت مكان سكنك.',pair(obj(proof),mark('papers'),q)],
  s58:['08','الورقة المطلوبة مش معاك. بتسأل عن بديل.',pair(mark('papers'),speech(q),mark('swap'))],
  s37:['p3','بتسأل عن تكلفة الحساب نفسه.',ask(fee)],
  s59:['p4','بتسأل لو مصاريف الحساب بتتكرر كل شهر أو سنة.',pair(calendar('١ شهر'),calendar('١٢ شهر'),q)],
  s38:['10','بتسأل عن أقل فلوس تحطها في الحساب أول مرة.',ask(money)],
  s60:['p3','الموظفة قالت مبلغين لنفس المصاريف الشهرية.',pair(price('٢٠'),price('٣٠'),q)],
  s61:['p5','الموظفة عرضت عليك كارت. بتسأل عن سعره.',pair(obj(card),obj(fee),q)],
  s62:['p5','عايز الحساب لوحده. بتسأل لو الكارت اختياري.',pair('<span class="both">'+obj(book)+obj(card)+'</span>',obj(book),q)],
  s39:['04','فاتك كلام الموظفة. عايزها تقوله تاني.',pair(speech('<em>•••</em>'),ic('RotateCcw'))],
  s40:['04','عايز تشوف كلام الموظفة مكتوب قدامك.',pair(speech('<em>•••</em>'),ic('Pencil'))],
  s43:['12','الموظفة عرضت الكارت وإنت موافق.',pair(obj(card),mark('check'))],
  s44:['13','الموظفة عرضت الكارت وإنت رافض.',pair(obj(card),mark('cross'))],
  s47:['04','الموظفة شرحت. المعنى واضح ليك.',pair(speech('<em>•••</em>'),speech(mark('check')))],
  s48:['04','الموظفة شرحت. المعنى لسه مش واضح ليك.',pair(speech('<em>•••</em>'),speech(q))],
  s41:['14','سلّمت الورق ومستني تعرف نتيجة فتح الحساب.',ask(book)],
  s42:['01','خلّصت تسليم الورق وعايز تعرف الخطوة الجاية.',pair(mark('papers'),speech(q))]
 };
 function scene(i){
  const [id,label]=PHRASES[i], [file,desc,meaning]=sets[id];
  return '<figure class="scene" aria-label="'+desc+'">'+pic('img/visit/'+id+'.webp',desc)+ '</figure>' 
 }
 return {sets,scene}
})();

;
'use strict';
(()=>{
const $=s=>document.querySelector(s),app=$('#app');
const num=x=>String(x).replace(/[0-9]/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
let demo=false, videoOK=false, consent=null, page='home', i=0, kept=[], pending=null;
const sample=false;
let plan=null, selected=-1, idleTimer;
let tickTimer,warningTimer,chosen=new Set(),pointsOpt=false;
let cancelFrame=()=>{};
let epoch=0,stream,tracker,rec,clipURL,aborter,clock,raf,active=false;
const btn=(id,label,kind='')=>'<button data-id="'+id+'" class="'+kind+'">'+label+'</button>',
 primary=(id,label)=>btn(id,label,'primary'), link=(id,label)=>btn(id,label,'link'),
 icon=name=>'<img alt="" class="ic" src="/try/a/Icons/'+name+'.svg">',
 item=(ic,title,body)=>'<div class="item">'+icon(ic)+'<div><strong>'+title+'</strong><p>'+body+'</p></div></div>',
 group=x=>'<div class="panel">'+x+'</div>', sub=x=>'<p>'+x+'</p>',
 line=(a,b)=>'<div class="line">'+a+b+'</div>',
 title=x=>'<h1 tabindex="-1">'+x+'</h1>',row=x=>'<div class="row">'+x+'</div>',
 hero=src=>'<img alt="" class="hero" src="'+src+'">',
 cameraMode=()=>'<div class="mode">'+icon(videoOK?'Camera':'Sign')+(videoOK?'فيديو صامت وحركة':'نقاط الحركة')+'</div>',
 count=k=>kept.filter(x=>x.sentence===PHRASES[k][0]).length,
 choice=(id,label,explain,pic)=>'<label class="item">'+(pic||cues.mark(id==='adult'?'age':id==='film'?'movie':'track'))+'<input id="'+id+'" type="checkbox"><div><strong>'+label+'</strong><p>'+explain+'</p></div></label>';
let pauseTimer,framed=false;
function stopCamera(){
 clearTimeout(pauseTimer);stream?.getTracks().forEach(t=>{t.onended=null;t.stop()});stream=null;
 document.querySelector('[data-id=closeCamera]')?.remove()
}
function release(hold=false){
 epoch++;clearInterval(tickTimer);cancelFrame();cancelFrame=()=>{};clearTimeout(clock);active=false;
 aborter?.abort();aborter=null;
 if(rec){rec.ondataavailable=null;rec.onstop=null;rec.onerror=null;if(rec.state!=='inactive')try{rec.stop()}catch{}}
 rec=null;clearTimeout(pauseTimer);
 if(hold&&!document.hidden&&stream?.getVideoTracks().some(t=>t.readyState==='live')){
  stream.getTracks().forEach(t=>{t.onended=null;t.enabled=false});
  pauseTimer=setTimeout(stopCamera,30000)
 }else stopCamera();
 if($('#live'))$('#live').srcObject=null;
 if(clipURL){URL.revokeObjectURL(clipURL);clipURL=null}
}
function clear(){
 framed=false;
 document.querySelectorAll('dialog').forEach(d=>d.remove())
 chosen.clear();pointsOpt=false;clearTimeout(idleTimer);clearTimeout(warningTimer);plan=null;selected=-1;release();kept=[];pending=null;consent=null;videoOK=false;i=0;demo=false;
 try{tracker?.close()}catch{}tracker=null
}
const more=(label,items)=>'<details class="more"><summary aria-label="'+label+'">'+icon('Menu')+'</summary><div>'+items+'</div></details>';
const action=(id,ic,label)=>link(id,icon(ic)+label);
const hint=x=>'<p class="note">'+x+'</p>';
const {art,mark,pose}=cues;
const forward=()=>icon('ChevronLeft');
const guide=(id)=>signedGuides[id]?'<details class="help"><summary>'+icon('Sign')+'الشرح بالإشارة</summary><video muted controls playsinline preload="none" src="'+signedGuides[id]+'"></video></details>':'';
const batch=k=>GROUPS.find(([,rows])=>rows.some(p=>p[0]===PHRASES[k][0]));
const progress=()=>{const [name,rows]=batch(i),n=rows.indexOf(PHRASES[i]);return '<span class="progress"><span>'+name+' · '+num(n+1)+' من '+num(rows.length)+'</span><span class="ticks">'+rows.map((x,k)=>'<i class="'+(k===n?'here':count(PHRASES.indexOf(x))?'kept':'')+'"></i>').join('')+'</span></span>'};


const keyOf=x=>PHRASES.findIndex(p=>p[0]===x.sentence);
const paused=()=>stream?action('closeCamera','VideoOff','اقفل الكاميرا'):'';
const off=()=>demo?'':line(cameraMode(),stream?paused():videoOK?action('remove','VideoOff','إيقاف الفيديو'):'');
function paint(name,body,actions='',mood='Ready'){
 if(page==='sum'&&clipURL){URL.revokeObjectURL(clipURL);clipURL=null}
 page=name;document.documentElement.dir='rtl';document.documentElement.lang='ar';
 const back='رجوع', exit=link('sum',mark('album')+'محاولاتي'+(kept.length?' · '+num(kept.length):''));
 const tools={
  prompt:exit,list:exit,pause:action('list','ClipboardList','المواقف'),
  camera:exit,
  review:more('خيارات التسجيل',(pending?.video?action('strip','VideoOff','امسح الفيديو بس'):'')+action('discard','Trash2','احذف المحاولة')+paused()),
  sum:sample?'':action('list','ClipboardList','المواقف'),issue:exit,edit:link('sum',back),remove:link('sum',back),
  withdraw:link('receipt',back),recover:link('home',back),stored:link('home','إغلاق'),
  deleting:link('showStored',back),receipt:link('finish','إنهاء'),failure:link('home',back)
 };
 const backs={permission:'home',prompt:'quit',list:'backList',pause:'previousGroup',camera:'prompt',sum:sample?'home':'backSession',edit:'sum',issue:'prompt',remove:removeFrom==='prompt'?'prompt':'sum',recover:'home',withdraw:'receipt',deleting:'showStored'};
 const hide=['permission','edit','remove','recover','withdraw','deleting'];

 const backButton=backs[name]?'<button aria-label="رجوع" class="back" data-id="'+backs[name]+'">'+icon('ChevronRight')+'</button>':'';
 app.dataset.screen=name;
 app.innerHTML='<header><div class="leading">'+backButton+'</div><div class="brand"><img alt="" src="/try/a/Mascot/'+mood+'-small.svg"><div>معاك</div></div><div class="nav">'+(hide.includes(name)?'':tools[name]||'')+'</div></header><div class="rail '+name+'">'+body+
 (actions?'<footer>'+actions+'</footer>':'')+'</div>';

 window.scrollTo(0,0);$('h1')?.focus({preventScroll:true})
}
let listFrom="prompt",sessionFrom="prompt";
const photo=(file,desc)=>'<img class="painted" src="img/'+file+'.webp" alt="'+desc+'">';
const frameCue=()=>'<div class="portrait">'+photo('visit/frame','مثال للكادر، الوش والإيدين ظاهرين بالكامل')+'<span class="corners"></span></div>';
function thumbs(){
 app.querySelectorAll('canvas[data-take]').forEach(el=>{
  const blob=kept[+el.dataset.take]?.blob;if(!blob)return;
  const v=document.createElement('video'),url=URL.createObjectURL(blob);
  const done=()=>{URL.revokeObjectURL(url);v.removeAttribute('src');v.load()};
  let closed=false;const cleanup=()=>{if(closed)return;closed=true;clearTimeout(kill);v.onloadeddata=v.onerror=null;done()};
  const kill=setTimeout(cleanup,4000);
  v.playsInline=true;v.preload='auto';v.muted=true;v.onerror=cleanup;
  v.onloadeddata=()=>{try{if(el.isConnected&&v.videoWidth){const w=v.videoWidth,h=v.videoHeight,sz=Math.min(w,h);el.getContext('2d').drawImage(v,(w-sz)/2,(h-sz)/2,sz,sz,0,0,112,112)}}finally{cleanup()}};
  v.src=url;
 })
}
function takeIcon(x,k){
 return '<span class="thumb">'+(x.blob?'<canvas data-take="'+k+'" width="112" height="112"></canvas>':x.preview?icon('Image'):'')+(x.video?mark('play'):mark('track'))+'</span>'
}
function leave(){
 if(kept.length)return summary();
 home()
}
function ask(text,yes,run){
 const box=document.createElement('dialog');box.setAttribute('aria-label',text);
 box.innerHTML='<h2>'+text+'</h2><div>'+btn('no','رجوع')+btn('yes',yes,'warn')+'</div>';
 document.body.append(box);box.onclose=()=>box.remove();
 const dismiss=()=>{box.close();box.remove()};box.querySelector('[data-id=no]').onclick=dismiss;
 box.querySelector('[data-id=yes]').onclick=()=>{dismiss();run()};box.showModal()
}

document.addEventListener('click',e=>{const menu=$('details.more[open]');if(menu&&!menu.contains(e.target))menu.open=false});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const menu=$('details.more[open]');if(menu){menu.open=false;menu.querySelector('summary').focus()}}});
function home(){
 clear();sessionFrom=listFrom='prompt';demo=false;permission(true)
}
function permission(first=false){
 
 paint(first?'home':'permission','<div class="welcome">'+photo('visit/stand','ثبّت الموبايل قدامك وخلي وشّك وإيديك ظاهرين')+
 title('هتقولها إزاي بالإشارة؟')+sub('شوف موقف في البنك وعبّر عنه بطريقتك.')+'</div>'+
 guide('permission')+
 group(choice('adult','عمري ١٨ سنة أو أكتر','بشارك باختياري.','<span dir="ltr" class="symbol age">١٨+</span>')+
 choice('points','موافق أسجّل الحركة','نقاط بتحدّد مكان إيدي ووشّي وجسمي.')+
 choice('film','أسجّل فيديو كمان','اختياري. وشّي هيبان، من غير صوت.'))+
 hint('التجربة على موبايلك بس. مفيش رفع أو تدريب.')+
 (!demo?'<details class="help"><summary>'+icon('LockKeyhole')+'خصوصية التسجيل</summary><div>'+sub('الكاميرا بتشوف وشّك وإيديك وجسمك حتى لو اخترت النقاط بس. بين المحاولات بنوقّف الصورة وبنقفل الكاميرا بعد ٣٠ ثانية. بنمسح المحاولات المحلية عند الإنهاء أو تحديث الصفحة أو بعد ١٠ دقايق من غير استخدام.')+'</div></details>':''),
 primary('agree','شوف أول موقف'+forward()),'Welcome')
 const sync=()=>{$('[data-id=agree]').disabled=!$('#adult').checked||!$('#points').checked;
 $('#film').disabled=!$('#adult').checked||!$('#points').checked;
 if($('#film').disabled)$('#film').checked=false};
 app.querySelectorAll('input').forEach(x=>x.onchange=sync);sync()
}

function idle(){
 clearTimeout(idleTimer);clearTimeout(warningTimer);
 document.getElementById('idle')?.remove();
 if(consent){
  warningTimer=setTimeout(()=>{
   if(page==='pending')return;
   const el=document.createElement('div');el.id='idle';el.setAttribute('role','alert');
   el.innerHTML=icon('Clock')+'هنقفل الجلسة بعد دقيقة'+link('stay','كمّل');app.prepend(el)
  },540000);
  idleTimer=setTimeout(()=>{if(page==='pending')return idle();document.querySelectorAll('dialog').forEach(d=>d.remove());home()},600000)
 }
}
for(const event of ['click','keydown','input','touchstart'])document.addEventListener(event,idle);
const nextSlot=id=>[1,2,3].find(n=>!kept.some(x=>x.sentence===id&&x.take===n));
function phrase(){
 const p=PHRASES[i];
 return '<div class="activePhrase"><img class="context" alt="" src="img/visit/'+p[0]+'.webp">'+title(p[1])+'</div>'
}
function prompt(last=null){
 release(true);pending=null;
 if(count(i)>=TARGET){listFrom='sum';return list()}
 const p=PHRASES[i], prev=last&&kept.indexOf(last);
 const note=last?'<div class="notice" role="status">'+icon('CircleCheck')+'تمام، المحاولة على موبايلك'+link('revisit'+prev,'راجعها')+'</div>':'';
 paint('prompt',line(link('list',progress()+icon('ChevronLeft')),link('skip','تخطّي'+mark('skip')))+
 '<div class="story">'+stories.scene(i)+title(p[1])+guide(p[0])+'<details class="explain"><summary>'+icon('CircleHelp')+'وضّح الموقف</summary><div class="meaning">'+stories.sets[p[0]][2]+'</div>'+sub(stories.sets[p[0]][1])+'</details>'+'</div>'+
 note+off(),
 primary('open',framed?'<span class="record"></span>سجّل الإشارة':icon('Camera')+'افتح الكاميرا'),'Watching-signs')
}

function list(){
 release();pending=null;
 paint('list',title('المواقف')+sub('اختار موقف أو ارجع تكمّل من مكانك.')+
 '<section class="list">'+PHRASES.map((p,k)=>(GROUP_START.has(p[0])?'<h2>'+GROUP_START.get(p[0])+'</h2>':'')+
 btn('pick'+k,art(k)+p[1]+'<span class="mini">'+(count(k)?icon('CircleCheck')+' '+num(count(k)):forward())+'</span>')).join('')+'</section>');
}
function issue(msg){
 framed=false;
 release();pending=null;try{tracker?.close()}catch{}tracker=null;paint('issue',(msg.includes('الكاميرا مش مسموح')?photo('visit/28-blocked','السماح للكاميرا'):frameCue())+title('خلّينا نجرّب تاني')+sub(msg)+group(item('LockKeyhole','المحاولة دي ما اتحفظتش','الكاميرا اتقفلت.'))+(videoOK?action('remove','VideoOff','كمّل بالنقاط بس'):'')+link('skip',mark('skip')+'عدّي'),
 primary('open',icon('RotateCcw')+'حاول تاني'),'Connection-lost')
}
async function initReader(token){
 if(tracker)return;
 aborter=new AbortController();
 const r=await fetch('/models/holistic_model.wasm',{signal:aborter.signal});if(!r.ok)throw Error();
 const modelAssetBuffer=new Uint8Array(await r.arrayBuffer());
 if(token!==epoch)return;
 const V=await import('/vendor/vision_bundle.mjs');
 const fs=await V.FilesetResolver.forVisionTasks(new URL('/vendor/wasm',location.href).href);
 if(token!==epoch)return;
 const next=await V.HolisticLandmarker.createFromOptions(fs,{baseOptions:{modelAssetBuffer,delegate:'CPU'},runningMode:'VIDEO'});
 if(token!==epoch){next.close();return}tracker=next
}
function status(s,live=false){
 const tag=$('#status');if(tag){tag.className='tag'+(live?' live':/^[123]$/.test(s)?' counting':'');tag.textContent=num(s);$('#countdown').textContent=/^[123]$/.test(s)?num(s):''}
}
async function open(){
 const direct=framed;
 release(true);clearTimeout(pauseTimer);pending=null;
 if(!consent?.adult||!consent.points||videoOK&&!consent.video)return home();
 const tok=epoch;
 paint('camera',phrase()+line(cameraMode(),'<span role="status" class="tag" id="status"></span>')+'<div class="stage">'+(demo?frameCue():'<video id="live" autoplay playsinline muted></video>')+
 '<span class="frameguide" aria-hidden="true"></span><span aria-hidden="true" id="countdown"></span></div><div class="duration" aria-hidden="true"><i></i></div><p id="hint"></p>'+guide('framing'),
 '<section id="controls"></section>','Watching-signs');
 if(!demo){
  if(videoOK&&!window.MediaRecorder)return issue('الفيديو مش متاح على الجهاز ده.');
  status('مستني إذن الكاميرا');
  try{
   const incoming=stream||await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false});
   if(tok!==epoch){incoming.getTracks().forEach(k=>k.stop());return}
   stream=incoming;stream?.getTracks().forEach(t=>t.enabled=true);
   if(incoming.getAudioTracks().length || !incoming.getVideoTracks().length)throw Error('Unexpected stream');
   const v=$('#live');v.srcObject=stream;
   stream.getVideoTracks()[0].onended=()=>{if(tok===epoch)issue('الكاميرا وقفت.')};
   status('بنجهّز تتبّع الحركة لأول مرة');
   clock=setTimeout(()=>{if(tok===epoch)issue('التجهيز أخد وقت طويل. جرّب تاني.')},150000);
   await v.play();if(tok!==epoch)return;
   await initReader(tok);if(tok!==epoch)return;clearTimeout(clock);
  }catch(e){if(tok===epoch)issue(e.name==='NotAllowedError'?'الكاميرا مش مسموح بيها.':'مش قادرين نشغّل الكاميرا أو القارئ.');return}
 }
 if(!demo){
  const v=$('#live');
  let lastTime=-1,pts=-1;
  const inspect=t=>{
   if(tok!==epoch||active)return;
   if(t-lastTime>160&&v.readyState>=2&&v.currentTime>pts){
    lastTime=t;pts=v.currentTime;
    try{
     const result=tracker.detectForVideo(v,t);
     const face=result.faceLandmarks?.[0],hands=[result.leftHandLandmarks?.[0],result.rightHandLandmarks?.[0]].filter(Boolean);
     const visible=a=>a&&a.length&&a.every(p=>p.x>.015&&p.x<.985&&p.y>.015&&p.y<.985);
     const aligned=visible(face)&&hands.length&&hands.every(visible);
     $('.stage').dataset.tracking=aligned?'ok':'lost';
     status(!visible(face)?'اظهر وشّك':!hands.length?'ارفع إيدك':!aligned?'ابعد شوية':'الكادر مناسب');
    }catch{status('راجع الكادر')}
   }
   raf=requestAnimationFrame(inspect)
  };
  raf=requestAnimationFrame(inspect);cancelFrame=()=>cancelAnimationFrame(raf)
 }
 if(!demo&&!direct)clock=setTimeout(()=>{if(tok===epoch&&!active)issue('قفلنا الكاميرا عشان مفيش تسجيل.')},60000);
 if(direct)return start();
 status('راجع الكادر');
 $('#hint').innerHTML='خلّي وشّك وإيديك في الكادر.'+'<span class="how"><span dir="ltr">٣ ٢ ١</span>'+forward()+icon('Sign')+'اعمل الإشارة'+forward()+icon('Square')+'نزّل إيديك</span>';
 $('#controls').innerHTML=primary('start','<span class="record"></span>'+'سجّل الإشارة')
}
function start(){
 const tok=epoch;if(page!=='camera'||active||!consent)return;cancelFrame();cancelFrame=()=>{};
 clearTimeout(clock);framed=true;active=true;$('#controls').innerHTML='';
 if(!stream||!tracker)return issue('الكاميرا مش جاهزة.');
 let left=3;
 const step=()=>{
  if(tok!==epoch)return;
  if(left){$('.stage').dataset.tracking='';$('#hint').textContent='استنّى لحد ما العدّ يخلص';status(num(left--));clock=setTimeout(step,1000)}
  else capture(tok)
 };step()
}
function capture(tok){
 const began=performance.now(), frames=[],chunks=[];
 let last=-1000,finishing=false;const watch=quality.watch(1450);
 const fail=()=>{if(tok===epoch)issue('المحاولة ما اكتملتش. خلّي وشك وإيديك واضحين.')};
 function finish(){
  if(tok!==epoch||finishing)return;finishing=true;clearTimeout(clock);clearInterval(tickTimer);cancelFrame();
  if(!quality.acceptable(frames)||performance.now()-began-frames.at(-1).t*1000>1450)return fail();
  const complete=blob=>{
   if(tok!==epoch)return;
   if(videoOK&&(!blob?.size||blob.size>4194304||!/^video\/(webm|mp4)(;|$)/i.test(blob.type)))return fail();
   if(kept.reduce((total,k)=>total+(k.blob?.size||0),0)+(blob?.size||0)>48*1024*1024)
     return issue('مساحة تجربة الفيديو خلصت. امسح بعض الفيديوهات أو كمّل بالنقاط.');
   pending={frames,blob,video:!!blob,limit:frames.at(-1).t>11.3};review()
  };
  if(rec){
   const type=rec.mimeType;
   rec.onstop=()=>complete(new Blob(chunks,{type:chunks[0]?.type||type}));
   clock=setTimeout(fail,3500);
   try{rec.stop()}catch{fail()}
  }else complete(null)
 }
 try{
  if(videoOK&&consent.video){
   const mimeType=['video/webm;codecs=vp8','video/mp4','video/webm'].find(x=>MediaRecorder.isTypeSupported(x));
   if(!mimeType)return issue('الفيديو مش مدعوم. تقدر تكمّل بالنقاط.');
   rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:500000});
   rec.ondataavailable=e=>{if(tok===epoch&&e.data.size)chunks.push(e.data)};
   rec.onerror=fail;rec.onstop=fail;rec.start()
  }
 }catch{return fail()}
 status(videoOK?'تسجيل فيديو ونقاط':'تسجيل نقاط بس',true);
 $('#hint').textContent='اعمل الإشارة وبعدين نزّل إيديك عشان توقف.';
 $('#controls').innerHTML=primary('manual','<span class="record stop"></span>'+'إيقاف');
 $('[data-id=manual]').onclick=finish;
 const v=$('#live');
 function next(){
  if(v.requestVideoFrameCallback){
   raf=v.requestVideoFrameCallback(tick);cancelFrame=()=>v.cancelVideoFrameCallback(raf)
  }else{raf=requestAnimationFrame(tick);cancelFrame=()=>cancelAnimationFrame(raf)}
 }
 function tick(ts,meta){
  if(tok!==epoch||finishing)return;
  const source=1000*(meta?.mediaTime??v.currentTime);
  if(ts-last>=76&&v.readyState>=2&&source>lastSource){
   last=ts;lastSource=source;let f;
   try{f=MaakDeep.frameRawFace(tracker.detectForVideo(v,ts),v.videoWidth,v.videoHeight)||{}}catch{return fail()}
   f.t=+(Math.max(0,ts-began)/1000).toFixed(3);
   if(f.t>=12)return finish();
   if(!quality.valid(f))return fail();
   frames.push(f);
   const state=watch(source,f);
   if(state==='stop')return finish();
   $('.stage').dataset.tracking=state;
   $('#hint').textContent=state==='lost'?'رجّع وشّك وإيديك جوّه الكادر.':state==='down'?'ارفع إيديك لو لسه مكمّلتش.':'نزّل إيديك أو اضغط إيقاف.';
  }
  next()
 }
 let lastSource=-1;
 tickTimer=setInterval(()=>{
  const elapsed=performance.now()-began;
  const bar=$('.duration i');if(!bar)return;
  bar.style.width=Math.min(100,100*elapsed/12000)+'%';
  if(elapsed>=9000)status('باقي '+num(Math.max(1,Math.ceil((12000-elapsed)/1000)))+' ث',true)
 },150);
 clock=setTimeout(finish,11900);next()
}
function review(){
 release(true);if(!pending)return prompt();
 const panel=pending.blob?'<div class="stage"><video id="replay" controls muted playsinline disablepictureinpicture controlslist="nodownload"></video></div>':
 '<div class="traced">'+mark('track')+'<strong>اتسجّلت نقاط الحركة</strong><canvas id="motion" width="620" height="370" aria-label="معاينة حركة إيديك من النقط"></canvas>'+link('trace',mark('play')+'شوف الحركة تاني')+'</div>';
 paint('review',phrase()+panel+(pending.limit?hint('وصلت لنهاية الوقت. راجع آخر الحركة قبل ما تكمّل.'):'')+
  action('retry','record-again','سجّل تاني'),
  primary('keep',icon('Check')+'احتفظ وكمّل'),'Confirm');
 if(pending.blob){playback(pending.blob);$('#replay').play().catch(()=>{})}else if(!pending.video)trace()
}
function trace(frames=pending?.frames){
 clearTimeout(clock);
 const el=$('#motion');
 if(!el||!frames?.length)return;
 const view=el.getContext('2d'),pts=frames.flatMap(f=>[...(f.L||[]),...(f.R||[])]);if(!pts.length)return;
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
 const zoom=Math.min(550/Math.max(.5,Math.max(...xs)-Math.min(...xs)),300/Math.max(.5,Math.max(...ys)-Math.min(...ys)));
 const draw=j=>{
  if(!el.isConnected)return;
  const f=frames[j];if(f.L||f.R)view.clearRect(0,0,620,370);
  for(const hand of [f.L,f.R]){
   if(!hand)continue;
   const p=hand.map(([x,y])=>[310-(x-cx)*zoom,185+(y-cy)*zoom]);
   view.lineWidth=4;view.strokeStyle='#967bb0';view.fillStyle='#56356b';
   for(const id of [1,5,9,13,17]){view.beginPath();view.moveTo(...p[0]);for(let a=id;a<id+4;a++)view.lineTo(...p[a]);view.stroke()}
   for(const xy of p){view.beginPath();view.arc(...xy,5,0,Math.PI*2);view.fill()}
  }
  if(frames[j+1])clock=setTimeout(()=>draw(j+1),Math.min(500,(frames[j+1].t-f.t)*1000))
 };draw(0)
}

function keep(){
 if(!pending||page!=='review'||count(i)>=TARGET)return;
 const p=PHRASES[i];
 chosen.clear();pointsOpt=false;
 kept.push({...pending,sentence:p[0],take:nextSlot(p[0]),meta:{list:LIST,ar:p[1],consent:{...consent},reviewed:false,training:false}});
 pending=null;advance(kept.at(-1))
}
let nextGroup=-1;
function advance(last=null){
 const group=batch(i);
 do{i++}while(i<PHRASES.length&&count(i)>=TARGET);
 if(i===PHRASES.length||batch(i)!==group){
  nextGroup=i<PHRASES.length?i:-1;
  if(i===PHRASES.length)i=PHRASES.length-1;
  sessionFrom='batch';
  if(nextGroup<0)return summary();
  release();pending=null;
  const unique=new Set(kept.map(x=>x.sentence)).size;
  const amount=group[1].filter(x=>kept.some(k=>k.sentence===x[0])).length;
  const label=amount?'شكرًا لمجهودك':'خلصت المجموعة';
  const steps=group[1].map(x=>'<span class="'+(kept.some(k=>k.sentence===x[0])?'filled':'')+'"></span>').join('');
  paint('pause','<div class="moment"><img alt="" src="/try/a/Mascot/Completed-small.svg">'+title(label)+'<p>'+group[0]+' · '+num(amount)+' من '+num(group[1].length)+'</p><div class="stepsMade">'+steps+'</div><small>مواقف سجّلتها · '+num(unique)+' من '+num(PHRASES.length)+'</small></div>'+
  link('sum',mark('album')+(kept.length?'راجع محاولاتك':'محاولاتي')),primary('nextGroup','كمّل مع '+batch(nextGroup)[0]+forward()),'Ready');return
 }
 prompt(last)
}
function summary(){
 release();pending=null;plan=null;selected=-1;
 const clipsCount=kept.filter(x=>x.video).length;
 const rows=kept.map((x,k)=>{
  const name=PHRASES[keyOf(x)][1];
  return '<article class="take">'+btn('edit'+k,takeIcon(x,k)+'<span>'+name+'<small>'+(x.video?'فيديو وحركة':'حركة بس')+' · محاولة '+num(x.take)+'</small></span>'+forward())+'</article>'
 }).join('');
 const unique=new Set(kept.map(x=>x.sentence)).size;
 const milestone=sessionFrom==='batch'&&nextGroup<0&&unique?'<div class="milestone" role="status"><img src="/try/a/Mascot/Completed-small.svg" alt=""><div><strong>شكرًا لمجهودك</strong><p>مواقف سجّلتها · '+num(unique)+' من '+num(PHRASES.length)+'</p></div></div>':'';
 paint('sum',milestone+title('محاولاتك')+
 sub(!kept.length?'لسه مفيش محاولات.':'المحاولات على الجهاز بس. مفيش رفع أو تدريب.')+
 '<div class="takes">'+rows+'</div>'+
 (videoOK&&clipsCount?action('remove','VideoOff','امسح الفيديوهات وخلّي الحركة'):''),
 primary('finish',icon('Trash2')+'إنهاء الجلسة ومسحها'),'Confirm');
 thumbs()
}
function remove(){
 kept.forEach(k=>{k.blob=null;k.video=false;k.meta.consent.video=false});videoOK=false;consent.video=false;
 if(removeFrom==='sum')summary();else prompt()
}
let removeFrom='sum';
function playback(blob){
 const v=$('#replay');clipURL=URL.createObjectURL(blob);
 v.onerror=()=>{if(v.isConnected)v.parentNode.innerHTML=group(sub('مش قادرين نعرض الفيديو. امسحه أو أعد المحاولة.'))};
 v.src=clipURL
}
function editTake(k){
 release();const x=kept[k];if(!x)return summary();selected=k;
 const name=PHRASES[keyOf(x)][1];
 paint('edit',title(name)+line('<span>محاولة '+num(x.take)+'</span>',icon(x.video?'Camera':'Sign'))+
 (x.blob?'<div class="stage"><video id="replay" muted playsinline controls disablepictureinpicture controlslist="nodownload"></video></div>':
 x.frames?'<div class="traced"><canvas id="motion" width="620" height="370" aria-label="حركة الإيدين"></canvas>'+link('trace',mark('play')+'شوف الحركة تاني')+'</div>':stories.scene(keyOf(x)))+
 (x.video?action('oneVideo','VideoOff','امسح الفيديو وخلّي الحركة'):'')+action('drop','Trash2','امسح المحاولة')+
 (!sample&&count(keyOf(x))<TARGET?action('repeat','RotateCcw','سجّل محاولة إضافية'):''),
 primary('sum',icon('Check')+'رجوع للمحاولات'),'Confirm');
 if(x.blob)playback(x.blob);else if(x.frames)trace(x.frames)
}

function askRemove(){
 release();paint('remove',title('تمسح كل الفيديوهات؟')+
 group(item('VideoOff','هنوقف تسجيل الفيديو','نقاط الحركة هتفضل لحد ما تنهي الجلسة.')),
 btn('removeAll',icon('Trash2')+'امسح الفيديوهات','warn'),'Confirm')
}
function finish(){
 clear();paint('done',icon('CircleCheck')+title('خلصنا، شكرًا ليك')+sub('مسحنا المحاولات من الصفحة. مفيش حاجة اتبعتت.'),primary('home',icon('Check')+'شخص جديد'),'Completed')
}
app.addEventListener('click',e=>{
 const b=e.target.closest('button[data-id]');if(!b||b.disabled)return;
 const id=b.dataset.id;
 if(id.startsWith('revisit'))return editTake(+id.slice(7));
 if(id.startsWith('pick')){sessionFrom='prompt';nextGroup=-1;i=Number(id.slice(4));if(count(i)>=TARGET)editTake(kept.findIndex(x=>x.sentence===PHRASES[i][0]));else prompt();return}
 if(id.startsWith('edit')){editTake(Number(id.slice(4)));return}
 switch(id){
 case 'home':home();break;
 case 'agree':
  if(!$('#adult').checked||!$('#points').checked)return;
  videoOK=$('#film').checked;consent={adult:true,points:true,video:videoOK,at:new Date().toISOString(),training:false,publication:false};nextGroup=-1;sessionFrom='prompt';prompt();break;
 case 'list':listFrom=(page==='sum'||page==='pause')?'sum':'prompt';list();break;
 case 'backList':if(listFrom==='sum')summary();else prompt();break;
 case 'quit':leave();break;
 case 'previousGroup':i=Math.max(0,i-1);nextGroup=-1;sessionFrom='prompt';prompt();break;
 case 'nextGroup':if(nextGroup!==-1){i=nextGroup;nextGroup=-1;sessionFrom='prompt';prompt()}break;
 case 'backSession':if(count(i)>=TARGET){listFrom='sum';list()}else prompt();break;
 case 'repeat':if(kept[selected]){i=keyOf(kept[selected]);prompt()}break;
 case 'closeCamera':stopCamera();break;
 case 'discard':ask('تمسح المحاولة دي وتعدّي؟','احذف',()=>{pending=null;advance()});break;
 case 'retry':open();break;
 case 'prompt':stopCamera();framed=false;prompt();break;
 case 'open':open();break;
 case 'start':start();break;
 case 'strip':pending.blob=null;pending.video=false;review();break;
 case 'trace':trace(page==='edit'?kept[selected]?.frames:pending?.frames);break;
 case 'keep':keep();break;
 case 'skip':release(true);pending=null;advance();break;
 case 'sum':if(['prompt','list','camera','issue'].includes(page))sessionFrom=page;summary();break;
 case 'remove':removeFrom=['retained','issue'].includes(page)?'prompt':page;if(kept.some(x=>x.video))askRemove();else remove();break;
 case 'removeAll':remove();break;
 case 'oneVideo':ask('تمسح الفيديو وتسيب نقاط الحركة؟','امسح الفيديو',()=>{if(kept[selected]){kept[selected].blob=null;kept[selected].video=false}summary()});break;
 case 'drop':ask('تمسح المحاولة دي؟','امسح',()=>{if(kept[selected])kept.splice(selected,1);chosen.clear();pointsOpt=false;summary()});break;
 case 'finish':if(kept.length)ask('تنهي الجلسة وتمسح المحاولات؟','امسح وأنهي',finish);else finish();break;
 }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopCamera();framed=false;if(page==='camera')issue('التجربة اتوقفت لما خرجت من الصفحة.');else if(page==='prompt')prompt()}});
window.addEventListener('pagehide',clear);
window.addEventListener('pageshow',e=>{if(e.persisted)home()});
home();
})();
