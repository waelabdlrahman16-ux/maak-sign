// Sentence reader: hold-out test + build sentences.json from tracked clips.
// Usage: node sent_build.js <feat.json> <labels.json> [out sentences.json]
// feat.json: {clipFile:{frames:[{L,R,hipY}…]}} made by sent_feat.js (Maak's own tracker at 12 frames a second). Private data, kept in Dubai/_work.
const fs=require('fs'),S=require('../../sent.js');
const D=JSON.parse(fs.readFileSync(process.argv[2])),LAB=JSON.parse(fs.readFileSync(process.argv[3])).clips;
const POSW=0.6;
// a "take" = a stretch where a hand is up (wrist above the resting place), at least 5 frames, gaps up to 3 frames
function takes(F){const act=F.map(f=>Math.min(f[1]/POSW,f[43]/(0.5*POSW))<0.62);const runs=[];let s=-1,last=-1;act.forEach((a,i)=>{if(a){if(s<0)s=i;last=i}else if(s>=0&&i-last>3){runs.push([s,last]);s=-1}});if(s>=0)runs.push([s,last]);return runs.filter(r=>r[1]-r[0]+1>=5)}
const clips=Object.keys(D).sort().map(k=>{const i=+k.match(/_(\d+)\.mp4$/)[1],F=S.perFrame(D[k].frames);return {i,ar:LAB[i].ar,en:LAB[i].en,F,F2:S.bothSides(D[k].frames),tk:takes(F)}});
// hold-out: one take is the stored example, the rest of the same clip (other repeats) is the test recording
const pick=c=>{const n=c.F.length,inner=c.tk.filter(t=>t[0]>0&&t[1]<n-1),cand=inner.length?inner:c.tk;return cand.slice().sort((a,b)=>(a[1]-a[0])-(b[1]-b[0]))[cand.length>>1]};
const SENT=clips.map(c=>{const t=pick(c);return {k:'s'+c.i,T:[c.F.slice(t[0],t[1]+1)],t}});
let ok=0,tot=0,sure=0,sureWrong=0;const rows=[];
for(const c of clips){if(c.tk.length<2)continue;const t=SENT.find(s=>s.k==='s'+c.i).t;const parts=[];for(const G of c.F2)for(const q of [G.slice(0,Math.max(0,t[0]-2)),G.slice(t[1]+3)])if(q.length>=8)parts.push(q);if(!parts.length)continue;
  const best={};for(const p of parts)for(const [k,d] of S.match(p,SENT))if(best[k]===undefined||d<best[k])best[k]=d;
  const r=Object.entries(best).sort((a,b)=>a[1]-b[1]);const rank=r.findIndex(x=>x[0]==='s'+c.i)+1;tot++;if(rank===1)ok++;const dec=S.decide(r);if(dec){sure++;if(dec!=='s'+c.i)sureWrong++}
  rows.push([c.ar,'rank',rank,'best',r[0][1].toFixed(2),'next',r[1][1].toFixed(2),'gap',(r[1][1]/r[0][1]).toFixed(2),dec?(dec==='s'+c.i?'STATED right':'STATED WRONG'):'asks'])}
rows.forEach(r=>console.log(r.join(' ')));
console.log(`hold-out: right first ${ok}/${tot}; stated ${sure} (wrong among stated: ${sureWrong}); asks ${tot-sure}`);
if(process.argv[4]){const DROP=new Set(['سيف صلاح']);
  // one-sign entries stay in the file only to compete (x: never stated — single words belong to the word reader)
  const ONE=new Set(['ممكن','مبسوط','اكيد','اسمع','ده غريب']); // ده غريب: 34 false statements in 2 h of other signers (Dr Nadia's channel), never stated right on hold-out
  const SHORT={'السلام عليكم ورحمة الله وبركاته':'السلام عليكم','وعليكم السلام ورحمة الله وبركاته':'وعليكم السلام','اسمي ايه':'اسمي','دقيقة واحد':'دقيقة واحدة','ده غريب!!':'ده غريب'};
  // no video id in the output: clips from video sites are for training only and are never named in the repo
  const out=clips.filter(c=>!DROP.has(c.ar)).map(c=>{const n=c.F.length,inner=c.tk.filter(t=>t[0]>0&&t[1]<n-1&&t[1]-t[0]+1>=8),use=inner.length?inner:[pick(c)];const o={k:'s'+c.i,ar:SHORT[c.ar]||c.ar,en:c.en,T:use.map(t=>c.F.slice(t[0],t[1]+1).map(f=>f.map(x=>+x.toFixed(3))))};if(ONE.has(c.ar))o.x=1;return o});
  fs.writeFileSync(process.argv[4],JSON.stringify(out));console.log('wrote',out.length,'sentences (',out.filter(o=>!o.x).length,'can be stated ),',out.reduce((a,s)=>a+s.T.length,0),'examples,',fs.statSync(process.argv[4]).size,'bytes')}
