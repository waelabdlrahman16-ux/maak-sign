// End-to-end: push video files through the real page code (agent.html → recog.js → sent.js) and record what the customer would get.
// Usage: (python3 -m http.server 8790 in the repo) node sent_e2e.js out.json url1 url2 …   (urls relative to the server root)
const {chromium}=require(process.env.PW||'/opt/npm-tools/node_modules/playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage();
await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs|jsdelivr|supabase/,r=>r.fulfill({body:''}));
p.on('pageerror',e=>console.log('PAGEERR',String(e).slice(0,200)));
await p.goto('http://localhost:8790/agent.html?lang=en');await p.waitForFunction(()=>typeof bootModel==='function'&&Object.keys(BUILTIN).length>10&&NONSIGN.length>10&&SENT.length>0,null,{timeout:60000});
await p.evaluate(()=>bootModel());
const out=fs.existsSync(process.argv[2])?JSON.parse(fs.readFileSync(process.argv[2])):{};
for(const f of process.argv.slice(3)){if(out[f])continue;
 const res=await p.evaluate(async(src)=>{const v=document.createElement('video'),c=document.createElement('canvas'),pill=document.createElement('div'),perf=document.createElement('div');document.body.append(v,c);
  const words=[],sents=[];CAM.lastSent=null;
  attach(v,c,pill,perf,F=>{const r=classify(F);const ask=r.nonSign||r[0][1]>58||(r[1]&&r[1][1]/r[0][1]<1.18);words.push({k:r[0][0],d:+r[0][1].toFixed(1),ask:!!ask})},(s,r)=>sents.push({k:s.k,ar:s.ar}));
  await useFile(new File([await (await fetch(src)).blob()],'x.mp4',{type:'video/mp4'}));
  const log=CAM.sentLog||[];CAM.sentLog=[];const top=(CAM.lastSent||[]).map(x=>[(SENT.find(s=>s.k===x[0])||{}).ar,+x[1].toFixed(2)]);v.remove();c.remove();return {dur:+v.duration.toFixed(1),sents,words,top,log}},f);
 out[f]=res;console.log(f.split('/').pop(),res.dur+'s','SENTENCE:',res.sents.map(s=>s.ar).join(',')||'-','| words:',res.words.map(w=>w.k+(w.ask?'?':'')).join(',')||'-','| top:',JSON.stringify(res.top),"\n  sessions:",JSON.stringify(res.log));fs.writeFileSync(process.argv[2],JSON.stringify(out))}
await b.close()})().catch(e=>{console.error('ERR',e);process.exit(1)});
