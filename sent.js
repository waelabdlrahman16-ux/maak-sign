/* Maak sentence reader (30 Nov 2026). Reads a whole signed sentence without asking the person to stop after each word.
   Same hand points as the word reader (recog.js); the difference is that the sentence is kept at full length and
   lined up against stored whole-sentence examples (sentences.json), wherever it starts and ends inside the recording.
   Pure maths, no page access: also loaded by the test scripts in tools/eval. Video never leaves the phone. */
(function(root){
  const POSW=0.6,BOOST=6,FPS=12,PEN=0.5;
  function motion(seq){const v=seq.filter(Boolean);if(v.length<2)return 0;let mx=0,my=0;v.forEach(h=>{mx+=h[0][0];my+=h[0][1]});mx/=v.length;my/=v.length;let s=0;v.forEach(h=>{s+=Math.hypot(h[0][0]-mx,h[0][1]-my)});return s/v.length+v.length/seq.length}
  function fillGaps(seq){const idx=seq.map((h,i)=>h?i:-1).filter(i=>i>=0);if(!idx.length)return null;return seq.map((h,i)=>{if(h)return h;let a=idx.filter(j=>j<i).pop(),b=idx.find(j=>j>i);if(a===undefined)return seq[b];if(b===undefined)return seq[a];const t=(i-a)/(b-a);return seq[a].map((p,k)=>[p[0]+(seq[b][k][0]-p[0])*t,p[1]+(seq[b][k][1]-p[1])*t])})}
  function shape(h){const o=h[0];let m=1e-6;const r=h.map(p=>[p[0]-o[0],p[1]-o[1]]);r.forEach(p=>m=Math.max(m,Math.hypot(p[0],p[1])));const f=[];for(let i=1;i<21;i++){f.push(r[i][0]/m,r[i][1]/m)}return f}
  /* one 84-number row per frame: main hand place + shape, second hand place + shape (same layout as the word reader) */
  function perFrame(frames,side){
    const Ls=frames.map(f=>f.L||null),Rs=frames.map(f=>f.R||null);let D=Ls,N=Rs,mir=false;if(side==='R'||(side!=='L'&&motion(Rs)>motion(Ls))){D=Rs;N=Ls;mir=true}
    const flip=h=>h&&mir?h.map(p=>[-p[0],p[1]]):h;const Df=fillGaps(D.map(flip));if(!Df)return null;const Nf=N.some(Boolean)?fillGaps(N.map(flip)):null;
    return Df.map((h,i)=>{const f=[h[0][0]*POSW,h[0][1]*POSW,...shape(h)];if(Nf)f.push(Nf[i][0][0]*0.5*POSW,Nf[i][0][1]*0.5*POSW,...shape(Nf[i]).map(x=>x*0.3));else f.push(0,0.9*0.5*POSW,...new Array(40).fill(0));return f})}
  /* bring any camera speed to 12 rows a second (times in ms) */
  function toRate(F,times){if(F.length<2)return F;const t0=times[0],t1=times[times.length-1],n=Math.max(2,Math.round((t1-t0)/1000*FPS)+1),out=[];let j=0;
    for(let i=0;i<n;i++){const t=t0+i*1000/FPS;while(j<times.length-2&&times[j+1]<t)j++;const a=times[j],b=times[j+1],w=b>a?Math.min(1,Math.max(0,(t-a)/(b-a))):0;out.push(F[j].map((x,k)=>x*(1-w)+F[j+1][k]*w))}return out}
  const weigh=F=>F.map(f=>{const g=Float32Array.from(f);g[0]*=BOOST;g[1]*=BOOST;g[42]*=BOOST;g[43]*=BOOST;return g});
  /* cost of the best place for the whole example T inside the recording Q, per example row */
  function inside(T,Q){const m=T.length,n=Q.length;if(m<3||n<3)return Infinity;let prev=new Float64Array(n),cur=new Float64Array(n);
    const dist=(a,b)=>{let s=0;for(let k=0;k<84;k++){const d=a[k]-b[k];s+=d*d}return Math.sqrt(s)};
    for(let j=0;j<n;j++)prev[j]=dist(T[0],Q[j]);
    for(let i=1;i<m;i++){cur[0]=dist(T[i],Q[0])+prev[0]+PEN;for(let j=1;j<n;j++){cur[j]=dist(T[i],Q[j])+Math.min(prev[j-1],prev[j]+PEN,cur[j-1]+PEN)}const t=prev;prev=cur;cur=t}
    let best=Infinity;for(let j=0;j<n;j++)if(prev[j]<best)best=prev[j];return best/m}
  const _w=new WeakMap();const W=t=>{let g=_w.get(t);if(!g){g=weigh(t);_w.set(t,g)}return g};
  /* rank the stored sentences for a recording (rows at 12 a second). Returns [[key, cost], …] best first. */
  function match(F,SENT){const Qs=(Array.isArray(F[0][0])?F:[F]).map(weigh),best={};for(const Q of Qs)for(const s of SENT)for(const t of s.T){if(t.length>Q.length*1.6+4)continue;const d=inside(W(t),Q);if(best[s.k]===undefined||d<best[s.k])best[s.k]=d}
    return Object.entries(best).sort((a,b)=>a[1]-b[1])}
  /* both readings of the hands (which one leads can flip between recordings of the same signer); match() keeps the better one */
  function bothSides(frames,times){return ['L','R'].map(s=>perFrame(frames,s)).filter(Boolean).map(F=>times?toRate(F,times):F)}
  /* sure enough to state the sentence? (set from the hold-out test, see tools/eval/sent_eval.js) */
  const SURE={max:1.45,gap:1.08};
  function decide(r){if(!r.length||r[0][1]>SURE.max)return null;if(r[1]&&r[1][1]/r[0][1]<SURE.gap)return null;return r[0][0]}
  const api={perFrame,bothSides,toRate,match,decide,inside,weigh,FPS,SURE};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MaakSent=api;
})(typeof window!=='undefined'?window:globalThis);
